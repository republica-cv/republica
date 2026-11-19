import type { AuthResult, MfaStatus } from '@republica/auth/gateway';
import type { NativeAuthGateway } from '@republica/auth/native';
import { describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';
import { SignInForm, VerifyForm } from '@/components/auth-forms';
import { SavedList, SaveButton } from '@/components/saved';
import { SavedProvider } from '@/lib/saved';
import { secureStorage } from '@/lib/secure-storage';
import { SessionProvider, useSession } from '@/lib/session';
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
    confirmEmail: jest.fn(async () => ok(undefined)),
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

jest.mock('expo-router', () => ({
  Link: ({ children }: { children: unknown }) => children,
  useRouter: () => ({ push: jest.fn() }),
}));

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

describe('guardados', () => {
  const PROPOSAL_ID = '00000000-0000-4000-8000-0000000000aa';
  const target = {
    targetType: 'proposal' as const,
    targetId: PROPOSAL_ID,
    title: '[DEMO] Água para todos',
    slug: 'agua-para-todos',
  };

  it('Guardar marca logo, envia à API e aparece na lista com o estado da sincronização', async () => {
    const calls: string[] = [];
    const respond = (body: unknown, status = 200) => ({
      ok: status < 400,
      status,
      headers: { get: () => null },
      json: async () => body,
    });
    globalThis.fetch = jest.fn(async (input: unknown, init?: { method?: string }) => {
      const url = new URL(String(input));
      calls.push(`${init?.method ?? 'GET'} ${url.pathname}`);
      if (url.pathname.startsWith('/api/v1/me/saved/')) {
        return respond({ ...target, savedAt: '2026-11-19T10:00:00.000Z' });
      }
      if (url.pathname === '/api/v1/sync/changes') {
        return respond({
          cursor: '2026-11-19T10:00:01.000Z',
          preferences: null,
          saved: { upserts: [], deletes: [] },
        });
      }
      return respond(
        { error: { code: 'NOT_FOUND', message: 'x', details: [], requestId: 't' } },
        404,
      );
    }) as unknown as typeof fetch;

    const gateway = fakeGateway({
      getAccessToken: async () => 'token',
      mfaStatus: async () => ok(aal('aal2', 'aal2')),
    });
    await renderWithIntl(
      <QueryClientProvider client={new QueryClient()}>
        <SessionProvider
          gateway={gateway}
          fetchMe={async () => ({ mfa: { required: false, aal: 'aal2' } })}
        >
          <SavedProvider>
            <SaveButton item={target} />
            <SavedList />
          </SavedProvider>
        </SessionProvider>
      </QueryClientProvider>,
    );

    expect(await screen.findByText(/Ainda não guardou nada/)).toBeTruthy();
    await fireEvent.press(await screen.findByRole('button', { name: 'Guardar' }));
    expect(await screen.findByRole('button', { name: 'Guardado' })).toBeTruthy();
    expect(await screen.findByText('[DEMO] Água para todos')).toBeTruthy();
    await waitFor(() => expect(calls).toContain(`PUT /api/v1/me/saved/proposal/${PROPOSAL_ID}`));
    expect(await screen.findByText('Sincronizado')).toBeTruthy();
  });
});
