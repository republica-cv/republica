import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

/**
 * tailwind-merge conhece a escala tipográfica da REPÚBLICA (`text-h1`…`text-caption`),
 * para não a confundir com cores de texto (`text-fg`, `text-link`…).
 */
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'body-lg', 'body', 'body-sm', 'caption'],
    },
  },
});

/** Junta classes condicionais e resolve conflitos Tailwind (a última ganha). */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
