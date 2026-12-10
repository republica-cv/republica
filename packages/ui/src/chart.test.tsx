import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import axe from 'axe-core';
import { afterEach, describe, expect, it } from 'vitest';
import {
  BarList,
  IslandsMap,
  labelIndices,
  LineChart,
  niceScale,
  type MapLinkProps,
} from './index';

afterEach(cleanup);

/** Gráfico de linha do Observatório (3.1). */
describe('gráfico de linha', () => {
  it('escala redonda que inclui o zero quando os valores têm o mesmo sinal', () => {
    expect(niceScale([11.4, 14.2]).ticks).toEqual([0, 5, 10, 15]);
    expect(niceScale([43000, 66000]).ticks).toEqual([0, 20000, 40000, 60000, 80000]);
    expect(niceScale([-1.5, 2.4]).ticks).toEqual([-2, -1, 0, 1, 2, 3]);
    expect(niceScale([0.1, 0.3]).ticks).toEqual([0, 0.1, 0.2, 0.3]);
    expect(niceScale([]).ticks).toEqual([0, 1]);
  });

  it('rótulos do eixo sem sobreposição: o primeiro, o último e espaçados', () => {
    expect(labelIndices(4, 6)).toEqual([0, 1, 2, 3]);
    expect(labelIndices(12, 4)).toEqual([0, 4, 7, 11]);
  });

  it('descreve-se a leitores de ecrã e as setas percorrem os períodos', async () => {
    const points = ['2022', '2023', '2024'].map((key, i) => ({
      key,
      label: key,
      short: key,
      value: 10 + i,
      display: `${10 + i} %`,
      note: i === 2 ? 'provisório' : null,
    }));
    const { container } = render(
      <LineChart
        points={points}
        ticks={[0, 5, 10, 15].map((value) => ({ value, label: String(value) }))}
        label="Taxa de desemprego, de 2022 a 2024"
      />,
    );
    const chart = screen.getByRole('slider', { name: 'Taxa de desemprego, de 2022 a 2024' });
    expect(chart.getAttribute('aria-valuetext')).toBe('2024: 12 % (provisório)');
    fireEvent.keyDown(chart, { key: 'Home' });
    expect(chart.getAttribute('aria-valuetext')).toBe('2022: 10 %');
    fireEvent.keyDown(chart, { key: 'ArrowRight' });
    expect(chart.getAttribute('aria-valuetext')).toBe('2023: 11 %');
    expect(screen.getByText('11 %')).toBeTruthy();
    // O contraste é validado nos tokens; o jsdom não calcula estilos Tailwind.
    const { violations } = await axe.run(container, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(violations.map((v) => v.id)).toEqual([]);
  });

  it('barras: lista com rótulo e valor; a barra é decorativa', async () => {
    const { container } = render(
      <BarList
        label="Despesas por categoria"
        items={[
          { key: 'rent', label: 'Renda', value: 30000, display: '30 000,00 CVE' },
          {
            key: 'travel',
            label: 'Deslocações',
            value: 8200,
            display: '8200,00 CVE',
            detail: '1 entrada',
          },
        ]}
      />,
    );
    const list = screen.getByRole('list', { name: 'Despesas por categoria' });
    expect(list.querySelectorAll('li')).toHaveLength(2);
    expect(screen.getByText('Renda')).toBeTruthy();
    const { violations } = await axe.run(container, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(violations.map((v) => v.id)).toEqual([]);
  });
});

/** Mapa das ilhas (Território, 3.3b). */
describe('mapa das ilhas', () => {
  const props = {
    names: { santiago: 'Santiago', praia: 'Praia', sal: 'Sal' },
    active: new Set(['praia']),
    hrefOf: (m: string, i: string) => `/territorio/${i}/${m}`,
    renderLink: ({ href, className, tabIndex, children }: MapLinkProps) => (
      <a href={href} className={className} tabIndex={tabIndex}>
        {children}
      </a>
    ),
    legend: { active: 'Concelho com núcleo', inactive: 'Sem núcleo', current: 'Este concelho' },
  };

  it('arquipélago: um atalho fora do teclado e dos leitores de ecrã; legenda em texto', async () => {
    const { container } = render(<IslandsMap {...props} />);
    const hidden = container.querySelector('[aria-hidden="true"]');
    const links = [...(hidden?.querySelectorAll('a') ?? [])];
    // 22 concelhos e os nomes das 9 ilhas, todos com tabindex=-1.
    expect(links).toHaveLength(31);
    expect(links.every((a) => a.getAttribute('tabindex') === '-1')).toBe(true);
    expect(
      container.querySelector('a[href="/territorio/santiago/praia"] path')?.getAttribute('class'),
    ).toContain('fill-chart');
    expect(screen.getByText('Concelho com núcleo')).toBeTruthy();
    // Sem concelho em destaque, a legenda não o mostra.
    expect(screen.queryByText('Este concelho')).toBeNull();
    const { violations } = await axe.run(container, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(violations.map((v) => v.id)).toEqual([]);
  });

  it('uma ilha: só os seus concelhos, com o atual em destaque', () => {
    const { container } = render(<IslandsMap {...props} island="santiago" current="praia" />);
    expect(container.querySelectorAll('svg a')).toHaveLength(9);
    expect(
      container.querySelector('a[href="/territorio/santiago/praia"] path')?.getAttribute('class'),
    ).toContain('fill-brand');
    expect(screen.getByText('Este concelho')).toBeTruthy();
  });
});
