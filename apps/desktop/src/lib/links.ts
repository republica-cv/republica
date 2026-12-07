import { desktopPath, parseLink, shareUrl } from '@republica/deep-links';
import { isTauri } from '@tauri-apps/api/core';
import { getCurrent, onOpenUrl } from '@tauri-apps/plugin-deep-link';
import { useRouter } from '@tanstack/react-router';
import { useEffect } from 'react';
import { config } from './config';
import { openExternal } from './external';

/** Domínios aceites: o site oficial e o desta build (staging ou desenvolvimento). */
const HOSTS = [
  'republica.cv',
  'www.republica.cv',
  /^https?:\/\/([^/?#]+)/i.exec(config.webUrl)?.[1]?.toLowerCase() ?? '',
].filter(Boolean);

/** O que fazer com uma ligação: abrir uma página da app ou o site (sem página própria). */
export type LinkAction = { to: string } | { web: string };

/**
 * Ligação do site, `republica://` ou caminho → onde abrir (entrega 2.11b); null se não
 * for uma ligação nossa válida. A validação é a de @republica/deep-links.
 */
export function resolveLink(link: string): LinkAction | null {
  const target = parseLink(link.trim(), { hosts: HOSTS });
  if (!target) return null;
  const path = desktopPath(target);
  return path ? { to: path } : { web: shareUrl(config.webUrl, target) };
}

/** Abre a ligação: na app quando tem página; senão, no navegador. */
function openWith(router: ReturnType<typeof useRouter>, action: LinkAction) {
  if ('to' in action) router.history.push(action.to);
  else void openExternal(action.web);
}

export function useOpenLink() {
  const router = useRouter();
  return (action: LinkAction) => openWith(router, action);
}

/**
 * Ligações `republica://` abertas no sistema (navegador, email, outra app): a que
 * arrancou a app e as que chegam com ela já aberta. Fora do Tauri não faz nada.
 */
export function useSystemLinks() {
  const router = useRouter();
  useEffect(() => {
    if (!isTauri()) return;
    let active = true;
    const handle = (urls: string[] | null) => {
      if (!active) return;
      for (const url of urls ?? []) {
        const action = resolveLink(url);
        if (action) return openWith(router, action);
      }
    };
    void getCurrent().then(handle);
    const unlisten = onOpenUrl(handle);
    return () => {
      active = false;
      void unlisten.then((stop) => stop());
    };
  }, [router]);
}
