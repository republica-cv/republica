import { MessagesSquare } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useTranslations } from 'use-intl';
import { ComingSoon } from '@/components/coming-soon';
import { DebatesScreen } from '@/components/agora';
import { ConsultationsScreen } from '@/components/consultations';
import { PollsScreen } from '@/components/polls';
import { Body } from '@/components/text';
import { useFlag } from '@/lib/flags';
import { radius, touchMin, useTheme } from '@/theme';

type Section = 'debates' | 'polls' | 'consultations';

/**
 * Ágora: debates e grupos (2.8c, flag `agora`), sondagens (2.6c, flag `polls`) e consultas
 * (2.7c, flag `consultations`). Com mais de uma secção ligada, escolhe-se no topo.
 */
export default function AgoraScreen() {
  const t = useTranslations();
  const { colors } = useTheme();
  const enabled = {
    debates: useFlag('agora'),
    polls: useFlag('polls'),
    consultations: useFlag('consultations'),
  };
  const sections = (['debates', 'polls', 'consultations'] as const).filter((s) => enabled[s]);
  const [section, setSection] = useState<Section>('debates');

  const first = sections[0];
  if (!first) return <ComingSoon icon={MessagesSquare} message="agora" />;
  const current: Section = sections.includes(section) ? section : first;

  const switcher =
    sections.length > 1 ? (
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
        {sections.map((s) => {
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
                {s === 'debates' ? t('agora.debates.title') : t(`${s}.title`)}
              </Body>
            </Pressable>
          );
        })}
      </View>
    ) : null;

  if (current === 'debates') return <DebatesScreen header={switcher} />;
  return current === 'polls' ? (
    <PollsScreen header={switcher} />
  ) : (
    <ConsultationsScreen header={switcher} />
  );
}
