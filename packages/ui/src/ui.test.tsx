import { PROPOSAL_STATUSES } from '@republica/validation';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardTitle,
  cn,
  EmptyState,
  ErrorState,
  LoadingState,
  SelectField,
  StatusBadge,
  TextAreaField,
  TextField,
} from './index';

afterEach(cleanup);

async function expectNoAxeViolations(container: HTMLElement) {
  const { violations } = await axe.run(container, {
    // O contraste é validado nos tokens (design-system); o jsdom não calcula estilos Tailwind.
    rules: { 'color-contrast': { enabled: false } },
  });
  expect(violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
}

describe('cn', () => {
  it('resolve conflitos Tailwind (a última classe ganha)', () => {
    expect(cn('px-4', 'px-6')).toBe('px-6');
  });

  it('mantém tamanho de texto e cor de texto em simultâneo', () => {
    expect(cn('text-body-sm text-fg', 'text-link')).toBe('text-body-sm text-link');
  });
});

describe('Button', () => {
  it('é um botão do tipo "button" por defeito (não submete formulários por engano)', () => {
    render(<Button>Participar</Button>);
    expect(screen.getByRole('button', { name: 'Participar' })).toHaveProperty('type', 'button');
  });

  it('usa o dourado (brand) como variante principal', () => {
    render(<Button>Participar</Button>);
    expect(screen.getByRole('button').className).toContain('bg-brand');
  });

  it('tem área de toque mínima de 44px em todos os tamanhos', () => {
    for (const size of ['sm', 'md', 'icon'] as const) {
      const { unmount } = render(
        <Button size={size} aria-label="ação">
          A
        </Button>,
      );
      expect(screen.getByRole('button').className).toMatch(/min-h-11|size-11/);
      unmount();
    }
  });

  it('chama onClick ao ser ativado por teclado', async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Guardar</Button>);
    await userEvent.tab();
    expect(screen.getByRole('button')).toBe(document.activeElement);
    await userEvent.keyboard('{Enter}');
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('em loading fica desativado, com aria-busy, e mantém o texto', async () => {
    const onClick = vi.fn();
    render(
      <Button loading onClick={onClick}>
        A enviar
      </Button>,
    );
    const button = screen.getByRole('button', { name: 'A enviar' });
    expect(button).toHaveProperty('disabled', true);
    expect(button.getAttribute('aria-busy')).toBe('true');
    await userEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('com asChild renderiza um link com estilo de botão', () => {
    render(
      <Button asChild variant="secondary">
        <a href="/visao">Conheça a nossa visão</a>
      </Button>,
    );
    const link = screen.getByRole('link', { name: 'Conheça a nossa visão' });
    expect(link.getAttribute('href')).toBe('/visao');
    expect(link.className).toContain('rounded-full');
  });

  it('não tem violações de acessibilidade', async () => {
    const { container } = render(
      <div>
        <Button>Participar</Button>
        <Button variant="secondary">Saber mais</Button>
        <Button loading>A enviar</Button>
      </div>,
    );
    await expectNoAxeViolations(container);
  });
});

describe('Card', () => {
  it('usa o nível de título pedido', () => {
    render(
      <Card>
        <CardContent>
          <CardTitle as="h2">Energia renovável</CardTitle>
          <CardDescription>Resumo</CardDescription>
        </CardContent>
      </Card>,
    );
    expect(screen.getByRole('heading', { level: 2, name: 'Energia renovável' })).toBeDefined();
  });
});

describe('StatusBadge', () => {
  it.each(PROPOSAL_STATUSES)('mostra texto e ícone decorativo para "%s"', (status) => {
    render(<StatusBadge status={status} label={`rótulo ${status}`} />);
    const badge = screen.getByText(`rótulo ${status}`);
    expect(badge.dataset.status).toBe(status);
    const icon = badge.querySelector('svg');
    expect(icon?.getAttribute('aria-hidden')).toBe('true');
  });

  it('não tem violações de acessibilidade', async () => {
    const { container } = render(
      <div>
        {PROPOSAL_STATUSES.map((s) => (
          <StatusBadge key={s} status={s} label={s} />
        ))}
      </div>,
    );
    await expectNoAxeViolations(container);
  });
});

describe('estados', () => {
  it('EmptyState mostra a mensagem e a ação', () => {
    render(<EmptyState message="Nada aqui" action={<Button>Criar</Button>} />);
    expect(screen.getByText('Nada aqui')).toBeDefined();
    expect(screen.getByRole('button', { name: 'Criar' })).toBeDefined();
  });

  it('ErrorState é anunciado como alerta', () => {
    render(<ErrorState message="Falhou" />);
    expect(screen.getByRole('alert').textContent).toContain('Falhou');
  });

  it('LoadingState tem rótulo para leitores de ecrã e esconde o esqueleto', () => {
    const { container } = render(<LoadingState label="A carregar" lines={2} />);
    expect(screen.getByRole('status').textContent).toBe('A carregar');
    expect(container.querySelectorAll('[aria-hidden="true"]')).toHaveLength(2);
  });

  it('não têm violações de acessibilidade', async () => {
    const { container } = render(
      <div>
        <EmptyState message="Vazio" />
        <ErrorState message="Erro" />
        <LoadingState label="A carregar" />
      </div>,
    );
    await expectNoAxeViolations(container);
  });
});

describe('campos de formulário', () => {
  it('erro e dica ligados ao campo; sem violações de acessibilidade', async () => {
    const { container } = render(
      <form>
        <TextField name="titulo" label="Título" hint="Até 200 caracteres" error="Obrigatório" />
        <TextAreaField name="sources.0.title" label="Fonte" error="Demasiado curto" />
        <SelectField
          name="concelho"
          label="Concelho"
          placeholder="Nacional"
          options={[{ group: 'Santiago', options: [{ value: 'praia', label: 'Praia' }] }]}
        />
      </form>,
    );
    const description = (el: HTMLElement) =>
      (el.getAttribute('aria-describedby') ?? '')
        .split(' ')
        .map((id) => document.getElementById(id)?.textContent)
        .join(' ');
    const title = screen.getByLabelText('Título');
    expect(title.getAttribute('aria-invalid')).toBe('true');
    expect(description(title)).toBe('Até 200 caracteres Obrigatório');
    expect(description(screen.getByLabelText('Fonte'))).toBe('Demasiado curto');
    expect(screen.getByRole('option', { name: 'Praia' })).toBeTruthy();
    expect(screen.getByRole('group', { name: 'Santiago' })).toBeTruthy();
    await expectNoAxeViolations(container);
  });
});
