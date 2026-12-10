import 'server-only';
import { DIASPORA_COUNTRIES, type Me, type Territory } from '@republica/validation';
import { scopeOf } from '@/lib/access';
import { loadTerritory } from '@/lib/cms/load';

const LOCALE = 'pt-PT';

/**
 * Ilhas e concelhos onde esta conta pode criar núcleos: tudo na equipa nacional; só as
 * suas ilhas (ou concelhos) na coordenação. Só ajuda quem preenche: a API volta a decidir.
 */
export async function loadScopedTerritory(me: Me): Promise<Territory> {
  const territory = await loadTerritory();
  const scope = scopeOf(me, 'territory:manage');
  if (!scope) return territory;
  return {
    regions: territory.regions
      .map((r) =>
        scope.regions.includes(r.slug)
          ? r
          : {
              ...r,
              municipalities: r.municipalities.filter((m) => scope.municipalities.includes(m.slug)),
            },
      )
      .filter((r) => r.municipalities.length > 0),
  };
}

/** Países da diáspora com o nome em português, por ordem alfabética. */
export function diasporaCountries(): { code: string; name: string }[] {
  const names = new Intl.DisplayNames([LOCALE], { type: 'region' });
  return DIASPORA_COUNTRIES.map((code) => ({ code, name: names.of(code) ?? code })).sort((a, b) =>
    a.name.localeCompare(b.name, LOCALE),
  );
}

export const countryName = (code: string) =>
  new Intl.DisplayNames([LOCALE], { type: 'region' }).of(code) ?? code;
