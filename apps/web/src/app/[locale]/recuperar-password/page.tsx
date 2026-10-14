import { getTranslations, setRequestLocale } from 'next-intl/server';
import { AuthCard, privateMetadata } from '@/components/auth/auth-card';
import { ForgotPasswordForm } from '@/components/auth/forms';
import { Link } from '@/i18n/navigation';

export async function generateMetadata({ params }: PageProps<'/[locale]/recuperar-password'>) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'auth.forgot' });
  return privateMetadata(t('title'));
}

export default async function ForgotPasswordPage({
  params,
}: PageProps<'/[locale]/recuperar-password'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('auth.forgot');
  return (
    <AuthCard
      title={t('title')}
      intro={t('intro')}
      footer={
        <Link
          href="/entrar"
          className="inline-flex min-h-11 items-center font-semibold text-link underline underline-offset-2"
        >
          {t('back')}
        </Link>
      }
    >
      <ForgotPasswordForm />
    </AuthCard>
  );
}
