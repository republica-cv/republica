import { MessagesSquare } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView } from 'react-native';
import { useTranslations } from 'use-intl';
import { ComingSoon } from '@/components/coming-soon';
import { AgendaScreen } from '@/components/agenda';
import { DebatesScreen } from '@/components/agora';
import { ConsultationsScreen } from '@/components/consultations';
import { PollsScreen } from '@/components/polls';
import { VolunteeringScreen } from '@/components/volunteering';
import { Body } from '@/components/text';
import { useFlag } from '@/lib/flags';
import { radius, space, touchMin, useTheme } from '@/theme';

type Section = 'debates' | 'agenda' | 'volunteering' | 'polls' | 'consultations';

/**
 * Ágora: debates e grupos (2.8c, flag `agora`), sondagens (2.6c, flag `polls`) e consultas
 * (2.7c, flag `consultations`). Com mais de uma secção ligada, escolhe-se no topo.
 */
export default function AgoraScreen() {
  const t = useTranslations();
  const { colors } = useTheme();
  const enabled = {
    debates: useFlag('agora'),
    agenda: useFlag('events'),
    volunteering: useFlag('volunteering'),
    polls: useFlag('polls'),
    consultations: useFlag('consultations'),
  };
  const sections = (
    ['debates', 'agenda', 'volunteering', 'polls', 'consultations'] as const
  ).filter((s) => enabled[s]);
  const [section, setSection] = useState<Section>('debates');

  const first = sections[0];
  if (!first) return <ComingSoon icon={MessagesSquare} message="agora" />;
  const current: Section = sections.includes(section) ? section : first;

  const switcher =
    sections.length > 1 ? (
      // Desliza na horizontal quando as secções não cabem (ecrãs estreitos, letra grande).
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        accessibilityRole="tablist"
        accessibilityLabel={t('mobile.agoraSections')}
        style={{ borderRadius: radius.md, borderWidth: 1, borderColor: colors.border }}
        contentContainerStyle={{ flexGrow: 1 }}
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
                flexGrow: 1,
                minHeight: touchMin,
                paddingHorizontal: space[4],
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
      </ScrollView>
    ) : null;

  if (current === 'debates') return <DebatesScreen header={switcher} />;
  if (current === 'agenda') return <AgendaScreen header={switcher} />;
  if (current === 'volunteering') return <VolunteeringScreen header={switcher} />;
  return current === 'polls' ? (
    <PollsScreen header={switcher} />
  ) : (
    <ConsultationsScreen header={switcher} />
  );
}
