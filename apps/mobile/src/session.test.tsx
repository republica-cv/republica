import type { AuthResult, MfaStatus } from '@republica/auth/gateway';
import type { NativeAuthGateway } from '@republica/auth/native';
import { describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, screen } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';
import { SignInForm, VerifyForm } from '@/components/auth-forms';
import { secureStorage } from '@/lib/secure-storage';
import { resolveStatus, SessionProvider, useSession } from '@/lib/session';
import { renderWithIntl } from '@/test-utils';

const ok = <T,>(data: T): AuthResult<T> => ({ ok: true, data });
const aal = (current: 'aal1' | 'aal2', next: 'aal1' | 'aal2', factors = 1): MfaStatus => ({
  current,
  next,
  factors: Array.from({ length: factors }, (_, i) => ({ id: `f${i}`, createdAt: '2026-01-01' })),
});

/** Fornecedor simulado: um utilizador com MFA, password "certa" e código "123456". */
function fakeGateway(overrides: Partial<NativeAuthGateway> = {}) {
  let token: string | null = null;
  let level: 'aal1' | 'aal2' = 'aal1';
  const gateway: NativeAuthGateway = {
    signInWithPassword: jest.fn(async (_email: string, password: string) => {
      if (password !== 'certa') return { ok: false, error: 'INVALID_CREDENTIALS' } as const;
      token = 'token';
      return ok(undefined);
    }),
    signOut: jest.fn(async () => {
      token = null;
      level = 'aal1';
    }),
    getAccessToken: jest.fn(async () => token),
    mfaStatus: jest.fn(async () => ok(aal(level, 'aal2'))),
    enrollTotp: jest.fn(async () => ({ ok: false, error: 'UNAVAILABLE' }) as const),
    verifyTotp: jest.fn(async (_factorId: string, code: string) => {
      if (code !== '123456') return { ok: false, error: 'INVALID_CODE' } as const;
      level = 'aal2';
      return ok(undefined);
    }),
    requestPasswordReset: jest.fn(async () => ok(undefined)),
    exchangeCode: jest.fn(async () => ok(undefined)),
    updatePassword: jest.fn(async () => ok(undefined)),
    onSignedOut: () => () => undefined,
    setForeground: () => undefined,
    ...overrides,
  };
  return gateway;
}

function Screen() {
  const { status } = useSession();
  return status === 'needsCode' ? <VerifyForm /> : <SignInForm />;
}

async function renderSession(gateway: NativeAuthGateway) {
  const client = new QueryClient();
  return renderWithIntl(
    <QueryClientProvider client={client}>
      <SessionProvider
        gateway={gateway}
        fetchMe={async () => ({ mfa: { required: false, aal: 'aal1' } })}
      >
        <Screen />
      </SessionProvider>
    </QueryClientProvider>,
  );
}

describe('armazenamento seguro', () => {
  it('guarda sessões grandes em partes (limite do SecureStore) e apaga tudo ao sair', async () => {
    const big = 'x'.repeat(5000);
    await secureStorage.setItem('sb-teste-auth-token', big);
    expect(await secureStorage.getItem('sb-teste-auth-token')).toBe(big);

    await secureStorage.setItem('sb-teste-auth-token', 'curta');
    expect(await secureStorage.getItem('sb-teste-auth-token')).toBe('curta');

    await secureStorage.removeItem('sb-teste-auth-token');
    expect(await secureStorage.getItem('sb-teste-auth-token')).toBeNull();
    // Nenhuma parte fica para trás no Keychain/Keystore.
    const store = (SecureStore as unknown as { __store: Map<string, string> }).__store;
    expect([...store.keys()].filter((k) => k.startsWith('sb-teste'))).toEqual([]);
  });
});

describe('estado da sessão', () => {
  const me = (required: boolean) => async () => ({ mfa: { required, aal: 'aal1' as const } });

  it('sem token: fora da sessão', async () => {
    expect(await resolveStatus(fakeGateway(), me(false))).toBe('signedOut');
  });

  it('com segundo fator por verificar: pede o código', async () => {
    const g = fakeGateway({ getAccessToken: async () => 't' });
    expect(await resolveStatus(g, me(false))).toBe('needsCode');
  });

  it('papel que exige MFA e sem fator: ativação obrigatória', async () => {
    const g = fakeGateway({
      getAccessToken: async () => 't',
      mfaStatus: async () => ok(aal('aal1', 'aal1', 0)),
    });
    expect(await resolveStatus(g, me(true))).toBe('needsEnroll');
    expect(await resolveStatus(g, me(false))).toBe('signedIn');
  });

  it('sessão terminada no fornecedor: fora; sem rede: erro (nunca "entrou")', async () => {
    const t = { getAccessToken: async () => 't' };
    const gone = fakeGateway({ ...t, mfaStatus: async () => ({ ok: false, error: 'NO_SESSION' }) });
    const offline = fakeGateway({
      ...t,
      mfaStatus: async () => ({ ok: false, error: 'UNAVAILABLE' }),
    });
    expect(await resolveStatus(gone, me(false))).toBe('signedOut');
    expect(await resolveStatus(offline, me(false))).toBe('error');
  });
});

describe('login', () => {
  it('valida o email antes de qualquer pedido', async () => {
    const gateway = fakeGateway();
    await renderSession(gateway);
    await fireEvent.changeText(screen.getByLabelText('Email'), 'nao-e-email');
    await fireEvent.changeText(screen.getByLabelText('Password'), 'x');
    await fireEvent.press(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByText('Indique um email válido.')).toBeTruthy();
    expect(gateway.signInWithPassword).not.toHaveBeenCalled();
  });

  it('credenciais erradas: mensagem nossa (nunca diz qual dos dois está errado)', async () => {
    await renderSession(fakeGateway());
    await fireEvent.changeText(screen.getByLabelText('Email'), 'demo@republica.cv');
    await fireEvent.changeText(screen.getByLabelText('Password'), 'errada');
    await fireEvent.press(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByText('Email ou password incorretos.')).toBeTruthy();
  });

  it('password certa → pede o código; código errado recusado; código certo conclui', async () => {
    const gateway = fakeGateway();
    await renderSession(gateway);
    await fireEvent.changeText(screen.getByLabelText('Email'), ' Demo@Republica.cv ');
    await fireEvent.changeText(screen.getByLabelText('Password'), 'certa');
    await fireEvent.press(screen.getByRole('button', { name: 'Entrar' }));
    // O email é normalizado antes de enviar (espaços e maiúsculas).
    expect(gateway.signInWithPassword).toHaveBeenCalledWith('demo@republica.cv', 'certa');

    expect(await screen.findByText('Verificação em dois passos')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Código de 6 dígitos'), '12345');
    await fireEvent.press(screen.getByRole('button', { name: 'Verificar' }));
    expect(await screen.findByText('O código tem 6 dígitos.')).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText('Código de 6 dígitos'), '654321');
    await fireEvent.press(screen.getByRole('button', { name: 'Verificar' }));
    expect(await screen.findByText(/Código incorreto/)).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText('Código de 6 dígitos'), '123 456');
    await fireEvent.press(screen.getByRole('button', { name: 'Verificar' }));
    expect(gateway.verifyTotp).toHaveBeenLastCalledWith('f0', '123456');
  });
});
