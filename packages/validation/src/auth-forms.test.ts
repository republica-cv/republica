import { describe, expect, it } from 'vitest';
import { newPasswordFormSchema, PASSWORD_MAX, signInSchema, totpCodeSchema } from './index';

describe('formulários de autenticação', () => {
  it('normaliza o email do login', () => {
    expect(signInSchema.parse({ email: '  Ana@Republica.CV ', password: 'x' }).email).toBe(
      'ana@republica.cv',
    );
    expect(signInSchema.safeParse({ email: 'nao-e-email', password: 'x' }).success).toBe(false);
  });

  it('código TOTP: 6 dígitos, espaços ignorados', () => {
    expect(totpCodeSchema.parse('123 456')).toBe('123456');
    for (const bad of ['12345', '1234567', 'abcdef', '']) {
      expect(totpCodeSchema.safeParse(bad).success).toBe(false);
    }
  });

  it('nova password: comprimento e confirmação', () => {
    const ok = 'uma frase longa';
    expect(newPasswordFormSchema.safeParse({ password: ok, confirm: ok }).success).toBe(true);
    expect(newPasswordFormSchema.safeParse({ password: 'curta', confirm: 'curta' }).success).toBe(
      false,
    );
    const long = 'a'.repeat(PASSWORD_MAX + 1);
    expect(newPasswordFormSchema.safeParse({ password: long, confirm: long }).success).toBe(false);
    const mismatch = newPasswordFormSchema.safeParse({ password: ok, confirm: `${ok}!` });
    expect(mismatch.error?.issues[0]?.path).toEqual(['confirm']);
  });
});
