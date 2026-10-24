'use client';

import { Button } from '@republica/ui';
import { SerwistProvider, useSerwist } from '@serwist/turbopack/react';
import { CloudOff, RefreshCw, Wifi } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';

/**
 * PWA (docs/pwa.md): regista o service worker (só em produção), mostra sempre o
 * estado offline e propõe atualizar quando há uma versão nova — nunca recarrega
 * sozinha (quem está a escrever não perde nada).
 */
export function PwaProvider({ children }: { children: ReactNode }) {
  return (
    <SerwistProvider
      swUrl="/serwist/sw.js"
      disable={process.env.NODE_ENV !== 'production'}
      // Nada de guardar páginas "à força": o worker decide o que pode ficar no dispositivo.
      cacheOnNavigation={false}
      reloadOnOnline={false}
    >
      {children}
      <UpdatePrompt />
    </SerwistProvider>
  );
}

const subscribe = (notify: () => void) => {
  window.addEventListener('online', notify);
  window.addEventListener('offline', notify);
  return () => {
    window.removeEventListener('online', notify);
    window.removeEventListener('offline', notify);
  };
};

/** true quando o navegador diz que não há rede (no servidor: sempre online). */
export function useOffline() {
  return useSyncExternalStore(
    subscribe,
    () => !navigator.onLine,
    () => false,
  );
}

/**
 * Faixa de estado da ligação. Offline: sempre visível (a especificação proíbe
 * escondê-lo). Ao voltar a ligação: aviso breve.
 */
export function ConnectionStatus() {
  const t = useTranslations();
  const offline = useOffline();
  const [showOnline, setShowOnline] = useState(false);

  // A ligação voltou: aviso breve (só depois de ter estado offline).
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onOnline = () => {
      setShowOnline(true);
      clearTimeout(timer);
      timer = setTimeout(() => setShowOnline(false), 4000);
    };
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('online', onOnline);
      clearTimeout(timer);
    };
  }, []);

  return (
    // Região "aria-live" (sem role="status"): anuncia a mudança sem competir com as
    // mensagens de estado dos formulários.
    <div aria-live="polite" aria-atomic="true">
      {offline ? (
        <p className="flex items-center justify-center gap-2 bg-fg px-4 py-2 text-center text-body-sm font-semibold text-canvas">
          <CloudOff aria-hidden className="size-4 shrink-0" />
          {t('states.offline')}
        </p>
      ) : showOnline ? (
        <p className="flex items-center justify-center gap-2 bg-positive/10 px-4 py-2 text-center text-body-sm text-fg">
          <Wifi aria-hidden className="size-4 shrink-0 text-positive" />
          {t('pwa.online')}
        </p>
      ) : null}
    </div>
  );
}

/** "Há uma versão nova · Atualizar": a pessoa escolhe quando. */
function UpdatePrompt() {
  const t = useTranslations('pwa.update');
  const { serwist } = useSerwist();
  const [waiting, setWaiting] = useState(false);
  // Só se recarrega depois de a pessoa escolher "Atualizar" (na primeira instalação,
  // o worker também passa a controlar a página e isso não pode recarregar nada).
  const accepted = useRef(false);

  useEffect(() => {
    if (!serwist) return;
    const onWaiting = () => setWaiting(true);
    const onControlling = () => {
      if (accepted.current) window.location.reload();
    };
    serwist.addEventListener('waiting', onWaiting);
    serwist.addEventListener('controlling', onControlling);
    return () => {
      serwist.removeEventListener('waiting', onWaiting);
      serwist.removeEventListener('controlling', onControlling);
    };
  }, [serwist]);

  if (!waiting) return null;
  return (
    <div
      role="status"
      className="fixed inset-x-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-40 mx-auto flex max-w-md flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-card p-4 shadow-lg desktop:bottom-6"
    >
      <p className="text-body-sm text-fg">{t('available')}</p>
      <Button
        size="sm"
        onClick={() => {
          accepted.current = true;
          serwist?.messageSkipWaiting();
        }}
      >
        <RefreshCw aria-hidden />
        {t('action')}
      </Button>
    </div>
  );
}
