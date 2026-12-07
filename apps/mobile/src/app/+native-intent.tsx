import { mobilePath, parseLink } from '@republica/deep-links';
import { config } from '@/lib/config';

/** Domínios aceites: o oficial e o do site desta build (staging ou desenvolvimento). */
const HOSTS = [
  'republica.cv',
  'www.republica.cv',
  ...(config.webUrl ? [config.webUrl.replace(/^https?:\/\//, '')] : []),
];

/**
 * Ligações de fora (entrega 2.11): `https://republica.cv/…` (Universal Links e App Links) e
 * `republica://…` abrem o mesmo conteúdo no ecrã da app. O identificador é validado antes
 * de abrir; uma ligação nossa sem ecrã na app abre o início.
 */
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  try {
    const target = parseLink(path, { hosts: HOSTS });
    if (!target) return path;
    return mobilePath(target) ?? '/';
  } catch {
    return '/';
  }
}
