import { Card } from '@republica/ui';
import type { ReactNode } from 'react';

/** Cartão centrado das páginas de autenticação do painel, com o símbolo oficial. */
export function AuthCard({
  title,
  intro,
  children,
  footer,
}: {
  title: string;
  intro?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <main
      id="conteudo"
      tabIndex={-1}
      className="mx-auto flex w-full max-w-md flex-col gap-4 px-4 py-10 focus:outline-none desktop:py-16"
    >
      <img
        src="/images/republica-symbol.svg"
        alt=""
        width={56}
        height={56}
        className="self-center"
      />
      <Card className="flex flex-col gap-5 p-6 desktop:p-8">
        <header className="flex flex-col gap-2">
          <h1 className="font-editorial text-h2 text-fg">{title}</h1>
          {intro && <p className="text-body-sm text-fg-muted">{intro}</p>}
        </header>
        {children}
      </Card>
      {footer && <div className="flex flex-col items-center gap-2 text-center">{footer}</div>}
    </main>
  );
}
