import { shareUrl, type LinkTarget } from '@republica/deep-links';
import { Platform, Share } from 'react-native';
import { useTranslations } from 'use-intl';
import { config } from '@/lib/config';
import { Button } from './button';

/**
 * Partilhar (entrega 2.11): a folha de partilha do sistema com a ligação do site, que abre o
 * mesmo conteúdo na web, no telemóvel (se tiver a app) e no computador. Sem o endereço do
 * site nesta build, não aparece.
 */
export function ShareButton({ target, title }: { target: LinkTarget; title: string }) {
  const t = useTranslations('share');
  if (!config.webUrl) return null;
  const url = shareUrl(config.webUrl, target);
  return (
    <Button
      label={t('label')}
      variant="secondary"
      accessibilityHint={title}
      onPress={() =>
        void Share.share(
          // iOS usa o URL à parte; no Android só há a mensagem.
          Platform.OS === 'ios'
            ? { url, title }
            : {
                message: `${title}
${url}`,
                title,
              },
        ).catch(() => null)
      }
    />
  );
}
