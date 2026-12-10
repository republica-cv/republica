import { mobilePath, type LinkTarget } from '@republica/deep-links';
import { CAPE_VERDE, CAPE_VERDE_VIEW_BOX, findIsland, viewBoxOf } from '@republica/geo';
import { formatDate, formatEventStart } from '@republica/localization/format';
import type { Chapter, ChapterDetail, Community, TerritorySummary } from '@republica/validation';
import { useRouter } from 'expo-router';
import { Mail, Users } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import Svg, { G, Path } from 'react-native-svg';
import { useLocale, useTranslations } from 'use-intl';
import { fonts, radius, space, textStyle, touchMin, useTheme } from '@/theme';
import { OfflineNote as SharedOfflineNote } from './offline-note';
import { ShareButton } from './share';
import { Body, Heading } from './text';

/** Território e Diáspora no telemóvel (entrega 3.3d): os mesmos caminhos da web. */
export const TERRITORY_PATH = '/territorio' as const;
export const DIASPORA_PATH = '/diaspora' as const;
export const islandPath = (slug: string) => `/territorio/${slug}` as const;
export const chapterPath = (slug: string) => `/territorio/nucleos/${slug}` as const;
export const communityPath = (slug: string) => `/diaspora/${slug}` as const;

export function Card({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        backgroundColor: colors.surface,
        borderColor: colors.border,
        borderWidth: 1,
        borderRadius: radius.lg,
        padding: space[4],
        gap: space[2],
      }}
    >
      {children}
    </View>
  );
}

/** Sem rede: a cópia guardada no dispositivo, com a data. */
export function OfflineNote({ since, detail }: { since: string | null; detail?: boolean }) {
  const t = useTranslations('territory');
  const locale = useLocale();
  if (!since) return null;
  const date = formatDate(since, locale) ?? '';
  return <SharedOfflineNote message={t(detail ? 'offlineDetail' : 'offline', { date })} />;
}

/** Concelhos com pelo menos um núcleo publicado. */
export const activeMunicipalities = (summary: TerritorySummary) =>
  new Set(
    summary.regions.flatMap((r) =>
      r.municipalities.filter((m) => m.chapters > 0).map((m) => m.slug),
    ),
  );

/** Nome do país na língua de quem lê ("Portugal", "Estados Unidos"). */
export function countryName(code: string, locale: string): string {
  try {
    return new Intl.DisplayNames([locale], { type: 'region' }).of(code) ?? code;
  } catch {
    return code;
  }
}

const LABEL_WIDTH = 120;

/**
 * O mapa das ilhas (Natural Earth, desenhado no telemóvel, sem serviços de terceiros):
 * concelhos com núcleo na cor da série, os outros neutros, e a legenda em texto. É um
 * atalho para o toque (no arquipélago, tocar numa ilha abre-a); os leitores de ecrã usam
 * a lista que o ecrã mostra a seguir, com os mesmos dados.
 */
export function IslandsMap({
  island,
  active,
  names,
}: {
  island?: string;
  active: ReadonlySet<string>;
  names: Readonly<Record<string, string>>;
}) {
  const t = useTranslations('territory');
  const { colors } = useTheme();
  const router = useRouter();
  const [width, setWidth] = useState(0);
  const one = island ? findIsland(island) : undefined;
  const islands = one ? [one] : CAPE_VERDE.islands;
  const viewBox = one
    ? viewBoxOf(one.box, Math.max(one.box.width, one.box.height) * 0.06)
    : CAPE_VERDE_VIEW_BOX;
  const height = one ? 240 : (width * CAPE_VERDE.height) / CAPE_VERDE.width;
  const scale = width / CAPE_VERDE.width;
  const line = textStyle('caption').lineHeight;

  return (
    <View style={{ gap: space[2] }}>
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        style={{ height: height || 1 }}
      >
        {width > 0 && (
          <Svg width={width} height={height} viewBox={viewBox}>
            {islands.map((i) => (
              <G key={i.slug} onPress={one ? undefined : () => router.push(islandPath(i.slug))}>
                {i.municipalities.map((m) => (
                  <Path
                    key={m.slug}
                    d={m.d}
                    fill={active.has(m.slug) ? colors['chart-series'] : colors['text-primary']}
                    fillOpacity={active.has(m.slug) ? 1 : 0.2}
                    stroke={colors.surface}
                    strokeWidth={1.5}
                    strokeLinejoin="round"
                    vectorEffect="non-scaling-stroke"
                  />
                ))}
              </G>
            ))}
          </Svg>
        )}
        {!one &&
          width > 0 &&
          islands.map((i) => {
            const x = i.label.x * scale;
            const left =
              i.label.align === 'start'
                ? x
                : i.label.align === 'end'
                  ? x - LABEL_WIDTH
                  : x - LABEL_WIDTH / 2;
            return (
              <Text
                key={i.slug}
                onPress={() => router.push(islandPath(i.slug))}
                style={[
                  textStyle('caption'),
                  {
                    position: 'absolute',
                    left: Math.max(0, Math.min(left, width - LABEL_WIDTH)),
                    top: i.label.y * scale - (i.label.position === 'above' ? line : 0),
                    width: LABEL_WIDTH,
                    textAlign:
                      i.label.align === 'start'
                        ? 'left'
                        : i.label.align === 'end'
                          ? 'right'
                          : 'center',
                    fontFamily: fonts.bodyStrong,
                    color: colors['text-primary'],
                  },
                ]}
              >
                {names[i.slug] ?? i.slug}
              </Text>
            );
          })}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[4] }}>
        <Legend color={colors['chart-series']} label={t('legend.active')} />
        <Legend color={colors['text-primary']} opacity={0.2} label={t('legend.inactive')} />
      </View>
      <Body size="caption" muted>
        {t('mapSource')}
      </Body>
    </View>
  );
}

function Legend({ color, opacity = 1, label }: { color: string; opacity?: number; label: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: color, opacity }}
      />
      <Body size="caption" muted>
        {label}
      </Body>
    </View>
  );
}

/** Uma linha que abre outro ecrã (alvo de toque de 44 pt). */
function RowLink({
  label,
  detail,
  onPress,
}: {
  label: string;
  detail?: string | undefined;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={detail ? `${label}, ${detail}` : label}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: touchMin,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: space[3],
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Body strong style={{ color: colors['accent-secondary'], flex: 1 }}>
        {label}
      </Body>
      {detail && (
        <Body size="body-sm" muted>
          {detail}
        </Body>
      )}
    </Pressable>
  );
}

/** As ilhas com o número de núcleos (a navegação acessível do território). */
export function IslandList({ summary }: { summary: TerritorySummary }) {
  const t = useTranslations('territory');
  const router = useRouter();
  return (
    <View style={{ gap: space[1] }}>
      {summary.regions.map((r) => (
        <View key={r.slug}>
          <RowLink
            label={r.name}
            detail={t('chaptersCount', { count: r.chapters })}
            onPress={() => router.push(islandPath(r.slug))}
          />
          {r.municipalities.length > 1 && (
            <Body size="body-sm" muted>
              {r.municipalities.map((m) => m.name).join(' · ')}
            </Body>
          )}
        </View>
      ))}
    </View>
  );
}

/** Um núcleo ou comunidade numa lista: nome, onde e funções (nunca pessoas). */
export function UnitCard({
  name,
  place,
  functions,
  onPress,
}: {
  name: string;
  place: string;
  functions: readonly string[];
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${name}, ${place}`}
      onPress={onPress}
      style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}
    >
      <Card>
        <Heading level="h6" style={{ color: colors['accent-secondary'] }}>
          {name}
        </Heading>
        <Body size="body-sm" muted>
          {place}
        </Body>
        {functions.length > 0 && (
          <View style={{ flexDirection: 'row', gap: space[2], alignItems: 'center' }}>
            <Users color={colors['text-secondary']} size={16} aria-hidden />
            <Body size="caption" muted style={{ flex: 1 }}>
              {functions.join(' · ')}
            </Body>
          </View>
        )}
      </Card>
    </Pressable>
  );
}

export function ChapterList({ chapters }: { chapters: Chapter[] }) {
  const t = useTranslations('territory');
  const router = useRouter();
  return (
    <View style={{ gap: space[3] }}>
      {chapters.map((c) => (
        <UnitCard
          key={c.id}
          name={c.name}
          place={t('where', { municipality: c.municipality.name, island: c.region.name })}
          functions={c.functions}
          onPress={() => router.push(chapterPath(c.slug))}
        />
      ))}
    </View>
  );
}

/** Comunidades agrupadas por país (nome na língua de quem lê). */
export function CommunitiesByCountry({ communities }: { communities: Community[] }) {
  const locale = useLocale();
  const router = useRouter();
  const groups = new Map<string, Community[]>();
  for (const c of communities) groups.set(c.country, [...(groups.get(c.country) ?? []), c]);
  const countries = [...groups.keys()]
    .map((code) => ({ code, name: countryName(code, locale) }))
    .sort((a, b) => a.name.localeCompare(b.name, locale));
  return (
    <View style={{ gap: space[6] }}>
      {countries.map((country) => (
        <View key={country.code} style={{ gap: space[3] }}>
          <Heading level="h5">{country.name}</Heading>
          {(groups.get(country.code) ?? []).map((c) => (
            <UnitCard
              key={c.id}
              name={c.name}
              place={country.name}
              functions={c.functions}
              onPress={() => router.push(communityPath(c.slug))}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

/** Funções da equipa (sem nomes) e o email genérico. */
function TeamAndContact({
  functions,
  email,
  noContact,
}: {
  functions: readonly string[];
  email: string | null;
  noContact: string;
}) {
  const t = useTranslations('territory');
  const { colors } = useTheme();
  return (
    <>
      <View style={{ gap: space[2] }}>
        <Heading level="h5">{t('functions')}</Heading>
        {functions.length === 0 ? (
          <Body muted>{t('noFunctions')}</Body>
        ) : (
          <>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
              {functions.map((f) => (
                <View
                  key={f}
                  style={{
                    borderColor: colors.border,
                    borderWidth: 1,
                    borderRadius: radius.full,
                    paddingHorizontal: space[3],
                    paddingVertical: space[1],
                  }}
                >
                  <Body size="body-sm">{f}</Body>
                </View>
              ))}
            </View>
            <Body size="caption" muted>
              {t('functionsNote')}
            </Body>
          </>
        )}
      </View>
      <View style={{ gap: space[2] }}>
        <Heading level="h5">{t('contact')}</Heading>
        {email ? (
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={email}
            onPress={() => void Linking.openURL(`mailto:${email}`)}
            style={{
              minHeight: touchMin,
              flexDirection: 'row',
              alignItems: 'center',
              gap: space[2],
            }}
          >
            <Mail color={colors['accent-secondary']} size={20} aria-hidden />
            <Body strong style={{ color: colors['accent-secondary'], flexShrink: 1 }}>
              {email}
            </Body>
          </Pressable>
        ) : (
          <Body muted>{noContact}</Body>
        )}
      </View>
    </>
  );
}

function DemoNote({ children }: { children: string }) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        backgroundColor: colors.surface,
        borderColor: colors.warning,
        borderWidth: 1,
        borderRadius: radius.md,
        padding: space[3],
      }}
    >
      <Body size="body-sm">{children}</Body>
    </View>
  );
}

/** Uma lista de ligações (eventos, propostas, voluntariado) para os ecrãs da app. */
function Links({
  title,
  empty,
  items,
}: {
  title: string;
  empty: string;
  items: { key: string; label: string; detail?: string; target: LinkTarget }[];
}) {
  const router = useRouter();
  return (
    <View style={{ gap: space[1] }}>
      <Heading level="h5">{title}</Heading>
      {items.length === 0 ? (
        <Body muted>{empty}</Body>
      ) : (
        items.map((i) => (
          <RowLink
            key={i.key}
            label={i.label}
            detail={i.detail}
            onPress={() => {
              const path = mobilePath(i.target);
              if (path) router.push(path as never);
            }}
          />
        ))
      )}
    </View>
  );
}

/** Um núcleo: o que faz, onde, a equipa (funções), o email e o que acontece no concelho. */
export function ChapterView({
  chapter,
  offlineSince,
}: {
  chapter: ChapterDetail;
  offlineSince: string | null;
}) {
  const t = useTranslations('territory');
  const locale = useLocale();
  const municipality = chapter.municipality.name;
  return (
    <View style={{ gap: space[6] }}>
      <OfflineNote since={offlineSince} detail />
      <View style={{ gap: space[2] }}>
        <Body size="body-sm" strong muted>
          {t('chapter')} · {t('where', { municipality, island: chapter.region.name })}
        </Body>
        <Heading level="h3">{chapter.name}</Heading>
        {chapter.description && <Body>{chapter.description}</Body>}
        {chapter.isDemo && <DemoNote>{t('demo')}</DemoNote>}
        <ShareButton target={{ kind: 'chapter', slug: chapter.slug }} title={chapter.name} />
      </View>
      <TeamAndContact
        functions={chapter.functions}
        email={chapter.email}
        noContact={t('noContact')}
      />
      {!offlineSince && (
        <>
          <Links
            title={t('events', { municipality })}
            empty={t('noEvents')}
            items={chapter.events.map((e) => ({
              key: e.slug,
              label: e.title,
              detail: formatEventStart(e.startsAt, locale, e.timeZone),
              target: { kind: 'event', slug: e.slug },
            }))}
          />
          <Links
            title={t('proposals', { municipality })}
            empty={t('noProposals')}
            items={chapter.proposals.map((p) => ({
              key: p.slug,
              label: p.title,
              target: { kind: 'proposal', slug: p.slug },
            }))}
          />
          <Links
            title={t('opportunities', { municipality })}
            empty={t('noOpportunities')}
            items={chapter.opportunities.map((o) => ({
              key: o.slug,
              label: o.title,
              target: { kind: 'opportunity', slug: o.slug },
            }))}
          />
        </>
      )}
    </View>
  );
}

export function CommunityView({
  community,
  offlineSince,
}: {
  community: Community;
  offlineSince: string | null;
}) {
  const t = useTranslations('territory');
  const locale = useLocale();
  return (
    <View style={{ gap: space[6] }}>
      <OfflineNote since={offlineSince} />
      <View style={{ gap: space[2] }}>
        <Body size="body-sm" strong muted>
          {t('diaspora.community')} · {countryName(community.country, locale)}
        </Body>
        <Heading level="h3">{community.name}</Heading>
        {community.description && <Body>{community.description}</Body>}
        {community.isDemo && <DemoNote>{t('diaspora.demo')}</DemoNote>}
        <ShareButton target={{ kind: 'community', slug: community.slug }} title={community.name} />
      </View>
      <TeamAndContact
        functions={community.functions}
        email={community.email}
        noContact={t('diaspora.noContact')}
      />
    </View>
  );
}
