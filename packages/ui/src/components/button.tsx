import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { LoaderCircle } from 'lucide-react';
import type { ButtonHTMLAttributes, Ref } from 'react';
import { cn } from '../lib/cn';

export const buttonVariants = cva(
  [
    'inline-flex items-center justify-center gap-2 rounded-full font-heading font-semibold whitespace-nowrap',
    'transition-colors duration-200 ease-standard motion-reduce:transition-none',
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring',
    'disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50',
    '[&_svg]:size-4 [&_svg]:shrink-0',
  ],
  {
    variants: {
      variant: {
        /** CTA principal: dourado com texto escuro (ADR-011). */
        primary: 'bg-brand text-on-brand shadow-sm hover:bg-brand-hover',
        /** Contorno; herda a cor do contexto (claro, escuro ou sobre imagem). */
        secondary: 'border-[1.5px] border-current text-fg hover:bg-fg/5',
        ghost: 'text-fg hover:bg-fg/5',
        link: 'text-link underline-offset-4 hover:underline',
        /** Só para ações irreversíveis, sempre com confirmação. */
        destructive: 'bg-negative text-canvas hover:bg-negative/90',
      },
      size: {
        sm: 'min-h-11 px-4 text-body-sm',
        md: 'min-h-11 px-6 text-body-sm',
        lg: 'min-h-12 px-8 text-body',
        icon: 'size-11',
      },
    },
    compoundVariants: [{ variant: 'link', className: 'min-h-0 px-0' }],
    defaultVariants: { variant: 'primary', size: 'md' },
  },
);

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  /** Renderiza o filho (ex.: `<a>` ou `<Link>`) com o estilo de botão. */
  asChild?: boolean;
  /** Mostra indicador de progresso e desativa o botão; o texto mantém-se visível. */
  loading?: boolean;
  ref?: Ref<HTMLButtonElement>;
}

export function Button({
  className,
  variant,
  size,
  asChild = false,
  loading = false,
  disabled,
  type,
  children,
  ...props
}: ButtonProps) {
  const classes = cn(buttonVariants({ variant, size }), className);

  if (asChild) {
    return (
      <Slot className={classes} {...props}>
        {children}
      </Slot>
    );
  }

  return (
    <button
      type={type ?? 'button'}
      className={classes}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading && <LoaderCircle aria-hidden className="animate-spin motion-reduce:animate-none" />}
      {children}
    </button>
  );
}
