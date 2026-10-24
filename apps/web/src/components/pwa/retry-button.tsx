'use client';

import { Button } from '@republica/ui';
import { RefreshCw } from 'lucide-react';

/** Volta a tentar abrir a página (útil quando a ligação regressa). */
export function RetryButton({ label }: { label: string }) {
  return (
    <Button onClick={() => window.location.reload()}>
      <RefreshCw aria-hidden />
      {label}
    </Button>
  );
}
