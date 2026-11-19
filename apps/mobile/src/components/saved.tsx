import type { SavedItem, SavedItemRef } from '@republica/validation';
import { Link, useRouter } from 'expo-router';
import { Bookmark, BookmarkCheck, CloudOff, RefreshCw } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { useTranslations } from 'use-intl';
import { useSaved } from '@/lib/saved';
import { useSession } from '@/lib/session';
import { radius, space, touchMin, useTheme } from '@/theme';
import { Body, Heading } from './text';

/**
 * Guardar ou retirar (fica logo marcado; o envio segue pela fila, também sem rede).
 * Sem sessão, leva ao Perfil para entrar.
 */
export function SaveButton({ item }: { item: SavedItemRef & Pick<SavedItem, 'title' | 'slug'> }) {
  const t = useTranslations('saved');
  const { status } = useSession();
  const { isSaved, setSaved } = useSaved();
  const router = useRouter();
  const { colors } = useTheme();
  const saved = status === 'signedIn' && isSaved(item);
  const Icon = saved ? BookmarkCheck : Bookmark;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={saved ? t('saved') : t('save')}
      accessibilityState={{ selected: saved }}
      accessibilityHint={status === 'signedIn' ? undefined : t('signInToSave')}
      onPress={() => {
        if (status !== 'signedIn') router.push('/perfil');
        else void setSaved(item, !saved);
      }}
      style={({ pressed }) => ({
        minHeight: touchMin,
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[2],
        alignSelf: 'flex-start',
        paddingHorizontal: space[3],
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: saved ? colors['accent-secondary'] : colors.border,
        opacity: pressed ? 0.8 : 1,
      })}
    >
      <Icon color={colors['accent-secondary']} size={20} aria-hidden />
      <Body strong>{saved ? t('saved') : t('save')}</Body>
    </Pressable>
  );
}

/** Estado da sincronização, sempre visível (nunca esconder que se está offline). */
function SyncStatusLine() {
  const t = useTranslations('saved.status');
  const { status, retry } = useSaved();
  const { colors } = useTheme();
  const text =
    status.state === 'offline'
      ? t('offline', { count: status.pending })
      : status.state === 'error'
        ? t('error')
        : status.state === 'syncing'
          ? t('syncing')
          : status.pending > 0
            ? t('pending', { count: status.pending })
            : t('idle');
  const Icon = status.state === 'offline' ? CloudOff : RefreshCw;
  return (
    <Pressable
      accessibilityRole={status.state === 'error' ? 'button' : 'text'}
      accessibilityLiveRegion="polite"
      disabled={status.state !== 'error'}
      onPress={() => void retry()}
      style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}
    >
      <Icon color={colors['text-secondary']} size={16} aria-hidden />
      <Body size="caption" muted>
        {text}
      </Body>
    </Pressable>
  );
}

/** Lista dos guardados (iguais em todos os dispositivos da conta). */
export function SavedList() {
  const t = useTranslations('saved');
  const { items } = useSaved();
  const { colors } = useTheme();
  return (
    <View
      style={{
        backgroundColor: colors.surface,
        borderColor: colors.border,
        borderWidth: 1,
        borderRadius: radius.lg,
        padding: space[4],
        gap: space[3],
      }}
    >
      <Heading level="h6">{t('title')}</Heading>
      <SyncStatusLine />
      {items.length === 0 ? (
        <Body muted>{t('empty')}</Body>
      ) : (
        items.map((item) =>
          item.targetType === 'proposal' ? (
            <Link
              key={`${item.targetType}:${item.targetId}`}
              href={{ pathname: '/propostas/[slug]', params: { slug: item.slug } }}
              asChild
            >
              <Pressable accessibilityRole="link" hitSlop={8}>
                <Body style={{ color: colors['accent-secondary'] }}>{item.title}</Body>
              </Pressable>
            </Link>
          ) : (
            // Notícias e documentos ainda não têm ecrã na app: mostra-se o título.
            <Body key={`${item.targetType}:${item.targetId}`}>{item.title}</Body>
          ),
        )
      )}
    </View>
  );
}
