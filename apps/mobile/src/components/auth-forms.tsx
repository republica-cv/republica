import type { TotpEnrollment } from '@republica/auth/gateway';
import { signInSchema, totpCodeSchema } from '@republica/validation';
import { useState, type ReactNode } from 'react';
import { Linking, Pressable, ScrollView, View } from 'react-native';
import { useTranslations } from 'use-intl';
import { config } from '@/lib/config';
import { useSession } from '@/lib/session';
import { space, useTheme } from '@/theme';
import { Button } from './button';
import { Field } from './field';
import { Body, Heading } from './text';

/**
 * Formulários de autenticação. Validação local com os mesmos esquemas da API; os erros
 * do fornecedor chegam como códigos nossos (`auth.errors.*`), nunca como texto dele.
 */

function FormScreen({
  title,
  intro,
  children,
}: {
  title: string;
  intro: string;
  children: ReactNode;
}) {
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ padding: space[4], gap: space[4] }}
    >
      <Heading level="h4">{title}</Heading>
      <Body muted>{intro}</Body>
      {children}
    </ScrollView>
  );
}

/** Erro geral do formulário (anunciado). */
function FormError({ message }: { message: string | undefined }) {
  const { colors } = useTheme();
  if (!message) return null;
  return (
    <View
      accessibilityRole="alert"
      style={{ borderLeftWidth: 4, borderColor: colors.danger, padding: space[3] }}
    >
      <Body>{message}</Body>
    </View>
  );
}

/** Ligação de texto (só para endereços web conhecidos). */
function TextLink({ label, url }: { label: string; url: string }) {
  const { colors } = useTheme();
  return (
    <Pressable accessibilityRole="link" hitSlop={8} onPress={() => void Linking.openURL(url)}>
      <Body style={{ color: colors['accent-secondary'], textDecorationLine: 'underline' }}>
        {label}
      </Body>
    </Pressable>
  );
}

export function SignInForm() {
  const t = useTranslations('auth');
  const tm = useTranslations('mobile');
  const session = useSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function submit() {
    setError(undefined);
    const parsed = signInSchema.safeParse({ email, password });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const field = String(issue.path[0]);
        next[field] = field === 'email' ? 'invalidEmail' : 'required';
      }
      setFields(next);
      return;
    }
    setFields({});
    setBusy(true);
    const outcome = await session.signIn(parsed.data.email, parsed.data.password);
    setBusy(false);
    if (outcome) setError(t(`errors.${outcome}`));
  }

  const fieldError = (name: string) => (fields[name] ? t(`errors.${fields[name]}`) : undefined);
  return (
    <FormScreen title={t('signIn.title')} intro={t('signIn.intro')}>
      <FormError message={error} />
      <Field
        label={t('fields.email')}
        value={email}
        onChangeText={setEmail}
        autoComplete="email"
        textContentType="username"
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        error={fieldError('email')}
      />
      <Field
        label={t('fields.password')}
        value={password}
        onChangeText={setPassword}
        autoComplete="current-password"
        textContentType="password"
        secureTextEntry
        onSubmitEditing={() => void submit()}
        error={fieldError('password')}
      />
      <Button
        label={busy ? t('signIn.pending') : t('signIn.submit')}
        disabled={busy}
        onPress={() => void submit()}
      />
      {config.webUrl && (
        <TextLink label={tm('forgotOnWeb')} url={`${config.webUrl}/recuperar-password`} />
      )}
      {/* O registo faz-se na web (Turnstile, ADR-016); depois entra-se aqui. */}
      {config.webUrl && (
        <View style={{ gap: space[1] }}>
          <Body size="body-sm" muted>
            {t('signIn.noAccount')}
          </Body>
          <TextLink label={t('signIn.createAccount')} url={`${config.webUrl}/criar-conta`} />
        </View>
      )}
    </FormScreen>
  );
}

/** Código de 6 dígitos (teclado numérico; o sistema pode sugerir o código). */
function useCodeField() {
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState<string>();
  const parse = () => {
    const parsed = totpCodeSchema.safeParse(code);
    setCodeError(parsed.success ? undefined : 'codeFormat');
    return parsed.success ? parsed.data : null;
  };
  return { code, setCode, codeError, parse };
}

function CodeField({
  value,
  onChange,
  error,
  onSubmit,
}: {
  value: string;
  onChange: (v: string) => void;
  error: string | undefined;
  onSubmit: () => void;
}) {
  const t = useTranslations('auth');
  return (
    <Field
      label={t('fields.code')}
      value={value}
      onChangeText={onChange}
      keyboardType="number-pad"
      autoComplete="one-time-code"
      textContentType="oneTimeCode"
      maxLength={7}
      onSubmitEditing={onSubmit}
      error={error ? t(`errors.${error}`) : undefined}
    />
  );
}

export function VerifyForm() {
  const t = useTranslations('auth');
  const session = useSession();
  const { code, setCode, codeError, parse } = useCodeField();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function submit() {
    setError(undefined);
    const valid = parse();
    if (!valid) return;
    setBusy(true);
    const outcome = await session.verifyCode(valid);
    setBusy(false);
    if (outcome) setError(t(`errors.${outcome}`));
  }

  return (
    <FormScreen title={t('verify.title')} intro={t('verify.intro')}>
      <FormError message={error} />
      <CodeField value={code} onChange={setCode} error={codeError} onSubmit={() => void submit()} />
      <Button
        label={busy ? t('verify.pending') : t('verify.submit')}
        disabled={busy}
        onPress={() => void submit()}
      />
      <Button
        label={t('verify.otherAccount')}
        variant="secondary"
        onPress={() => void session.signOut()}
      />
    </FormScreen>
  );
}

/**
 * Ativação obrigatória do MFA (papéis administrativos). No telemóvel não se lê um QR
 * do próprio ecrã: o botão abre a aplicação autenticadora (otpauth://) e a chave pode
 * ser introduzida à mão.
 */
export function EnrollForm() {
  const t = useTranslations('mfaSetup');
  const ta = useTranslations('auth');
  const tm = useTranslations('mobile.enroll');
  const session = useSession();
  const { colors } = useTheme();
  const { code, setCode, codeError, parse } = useCodeField();
  const [enrollment, setEnrollment] = useState<TotpEnrollment>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function start() {
    setError(undefined);
    setBusy(true);
    const result = await session.startEnroll();
    setBusy(false);
    if (result.ok) setEnrollment(result.data);
    else setError(ta(`errors.${result.error}`));
  }

  async function confirm() {
    if (!enrollment) return;
    setError(undefined);
    const valid = parse();
    if (!valid) return;
    setBusy(true);
    const outcome = await session.confirmEnroll(enrollment.factorId, valid);
    setBusy(false);
    if (outcome) setError(ta(`errors.${outcome}`));
  }

  return (
    <FormScreen title={t('title')} intro={t('required')}>
      <Body muted>{t('intro')}</Body>
      <FormError message={error} />
      {!enrollment ? (
        <Button
          label={busy ? t('pending') : t('start')}
          disabled={busy}
          onPress={() => void start()}
        />
      ) : (
        <>
          <Body>{tm('step1')}</Body>
          <Button
            label={tm('openApp')}
            variant="secondary"
            onPress={() => void Linking.openURL(enrollment.uri).catch(() => undefined)}
          />
          <Body size="body-sm" muted>
            {t('secret')}
          </Body>
          <Body
            selectable
            style={{ fontFamily: 'monospace', color: colors['text-primary'], letterSpacing: 1 }}
          >
            {enrollment.secret}
          </Body>
          <Body>{t('step2')}</Body>
          <CodeField
            value={code}
            onChange={setCode}
            error={codeError}
            onSubmit={() => void confirm()}
          />
          <Button
            label={busy ? t('verifying') : t('verify')}
            disabled={busy}
            onPress={() => void confirm()}
          />
        </>
      )}
      <Button
        label={ta('verify.otherAccount')}
        variant="secondary"
        onPress={() => void session.signOut()}
      />
    </FormScreen>
  );
}
