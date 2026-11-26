import { useTranslations } from 'use-intl';
import { NewGroupForm } from '@/components/agora';
import { SignInPrompt } from '@/components/sign-in-prompt';
import { useSession } from '@/lib/session';

/** Criar um grupo (2.8c): qualquer membro, sobre qualquer tema (a API decide). */
export default function NewGroupScreen() {
  const t = useTranslations('agora');
  const { status } = useSession();
  if (status !== 'signedIn') return <SignInPrompt message={t('debate.signInToAct')} />;
  return <NewGroupForm />;
}
