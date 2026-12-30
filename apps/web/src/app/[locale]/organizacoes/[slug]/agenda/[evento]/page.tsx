import { permanentRedirect } from 'next/navigation';
import { getPathname } from '@/i18n/navigation';
import { eventPath } from '@/lib/agenda/paths';

/**
 * A página de cada evento passou para a Ágora (3B.8a): a ligação que se partilha é a mesma
 * para os da plataforma e os de cada organização. As ligações de antes continuam a abrir (o
 * mesmo idioma e os parâmetros, como o resultado da inscrição).
 */
export default async function LegacyEventPage({
  params,
  searchParams,
}: PageProps<'/[locale]/organizacoes/[slug]/agenda/[evento]'>) {
  const { locale, evento } = await params;
  const query = Object.fromEntries(
    Object.entries(await searchParams).flatMap(([k, v]) =>
      typeof v === 'string' ? [[k, v]] : Array.isArray(v) && v[0] ? [[k, v[0]]] : [],
    ),
  );
  permanentRedirect(getPathname({ href: eventPath(evento, query), locale }));
}
