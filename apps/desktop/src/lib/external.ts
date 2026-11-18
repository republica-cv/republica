import { isTauri } from '@tauri-apps/api/core';
import { openUrl } from '@tauri-apps/plugin-opener';

/**
 * Ligações externas abrem no navegador do sistema, nunca dentro da app (docs/desktop.md).
 * Só endereços web: outros esquemas (file:, ms-settings:, …) são ignorados.
 */
export async function openExternal(url: string) {
  if (!/^https?:\/\//i.test(url)) return;
  if (isTauri()) await openUrl(url);
  else window.open(url, '_blank', 'noopener,noreferrer');
}
