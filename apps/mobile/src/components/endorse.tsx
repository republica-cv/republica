import type { EndorsementState } from '@republica/validation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { ThumbsUp } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { useTranslations } from 'use-intl';
import { useApi } from '@/lib/api';
import { useSession } from '@/lib/session';
import { radius, space, touchMin, useTheme } from '@/theme';
import { Body } from './text';

/**
 * Apoiar uma proposta (nível 1 de voto, entrega 2.3): muda logo ao tocar; se a API
 * recusar (ou não houver rede), volta atrás com aviso. Só a contagem é pública.
 * Sem sessão, leva ao Perfil para entrar.
 */
export function EndorseButton({
  proposalId,
  initialCount,
}: {
  proposalId: string;
  /** Contagem da lista ou do detalhe; a atual chega com o estado. */
  initialCount: number;
}) {
  const t = useTranslations('endorsements');
  const { status } = useSession();
  const signedIn = status === 'signedIn';
  const router = useRouter();
  const api = useApi();
  const client = useQueryClient();
  const { colors } = useTheme();
  // Na chave "me": sair da sessão apaga-a com o resto dos dados da conta.
  const key = ['me', 'endorsement', proposalId];
  const state = useQuery({
    queryKey: key,
    queryFn: () => api.me.endorsements.get(proposalId),
    enabled: signedIn,
  });
  const count = state.data?.supportCount ?? initialCount;
  const endorsed = signedIn && (state.data?.endorsed ?? false);

  const toggle = useMutation({
    mutationFn: (endorse: boolean) =>
      endorse ? api.me.endorsements.endorse(proposalId) : api.me.endorsements.withdraw(proposalId),
    onMutate: async (endorse: boolean) => {
      await client.cancelQueries({ queryKey: key });
      const previous = client.getQueryData<EndorsementState>(key);
      client.setQueryData<EndorsementState>(key, {
        endorsed: endorse,
        supportCount: count + (endorse ? 1 : -1),
      });
      return { previous };
    },
    onError: (_error, _endorse, context) => client.setQueryData(key, context?.previous),
    onSuccess: (next) => client.setQueryData(key, next),
  });

  return (
    <View style={{ gap: space[1] }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3], flexWrap: 'wrap' }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={endorsed ? t('endorsed') : t('endorse')}
          accessibilityState={{ selected: endorsed, disabled: signedIn && state.isPending }}
          accessibilityHint={signedIn ? undefined : t('signInToEndorse')}
          disabled={signedIn && (state.isPending || toggle.isPending)}
          onPress={() => {
            if (!signedIn) router.push('/perfil');
            else toggle.mutate(!endorsed);
          }}
          style={({ pressed }) => ({
            minHeight: touchMin,
            flexDirection: 'row',
            alignItems: 'center',
            gap: space[2],
            paddingHorizontal: space[3],
            borderRadius: radius.md,
            borderWidth: 1,
            borderColor: endorsed ? colors.accent : colors.border,
            backgroundColor: endorsed ? colors.accent : 'transparent',
            opacity: pressed ? 0.8 : 1,
          })}
        >
          <ThumbsUp
            color={endorsed ? colors['text-on-accent'] : colors['accent-secondary']}
            size={20}
            aria-hidden
          />
          <Body strong style={endorsed ? { color: colors['text-on-accent'] } : undefined}>
            {endorsed ? t('endorsed') : t('endorse')}
          </Body>
        </Pressable>
        <Body size="body-sm" muted accessibilityLiveRegion="polite">
          {t('count', { count })}
        </Body>
      </View>
      {toggle.isError && (
        <Body size="caption" style={{ color: colors.danger }} accessibilityRole="alert">
          {t('error')}
        </Body>
      )}
    </View>
  );
}
