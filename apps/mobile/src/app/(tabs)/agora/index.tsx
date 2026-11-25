import { MessagesSquare } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useTranslations } from 'use-intl';
import { ComingSoon } from '@/components/coming-soon';
import { ConsultationsScreen } from '@/components/consultations';
import { PollsScreen } from '@/components/polls';
import { Body } from '@/components/text';
import { useFlag } from '@/lib/flags';
import { radius, touchMin, useTheme } from '@/theme';

type Section = 'polls' | 'consultations';

/**
 * Ágora: por agora, as sondagens (2.6c, flag `polls`) e as consultas (2.7c, flag
 * `consultations`); com as duas, escolhe-se no topo. Debates e grupos chegam depois.
 */
export default function AgoraScreen() {
  const t = useTranslations();
  const { colors } = useTheme();
  const polls = useFlag('polls');
  const consultations = useFlag('consultations');
  const [section, setSection] = useState<Section>('polls');

  if (!polls && !consultations) return <ComingSoon icon={MessagesSquare} message="agora" />;
  const current: Section = !polls ? 'consultations' : !consultations ? 'polls' : section;

  const switcher =
    polls && consultations ? (
      <View
        accessibilityRole="tablist"
        accessibilityLabel={t('mobile.agoraSections')}
        style={{
          flexDirection: 'row',
          borderRadius: radius.md,
          borderWidth: 1,
          borderColor: colors.border,
          overflow: 'hidden',
        }}
      >
        {(['polls', 'consultations'] as const).map((s) => {
          const active = s === current;
          return (
            <Pressable
              key={s}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => setSection(s)}
              style={{
                flex: 1,
                minHeight: touchMin,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: active ? colors.accent : 'transparent',
              }}
            >
              <Body
                strong
                style={{ color: active ? colors['text-on-accent'] : colors['text-primary'] }}
              >
                {t(`${s}.title`)}
              </Body>
            </Pressable>
          );
        })}
      </View>
    ) : null;

  return current === 'polls' ? (
    <PollsScreen header={switcher} />
  ) : (
    <ConsultationsScreen header={switcher} />
  );
}
