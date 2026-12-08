/**
 * Escala de um gráfico de linha (Observatório, 3.1): marcas "redondas" (1, 2, 2,5 ou 5
 * vezes uma potência de 10). Quando os valores têm todos o mesmo sinal, a escala inclui o
 * zero: a área por baixo da linha diz então a verdade sobre a grandeza.
 */
export function niceScale(values: readonly number[], count = 5): { ticks: number[] } {
  const finite = values.filter(Number.isFinite);
  if (finite.length === 0) return { ticks: [0, 1] };
  let min = Math.min(...finite, 0);
  let max = Math.max(...finite, 0);
  if (min === max) max = min + 1;
  const step = niceStep((max - min) / Math.max(1, count - 1));
  min = Math.floor(min / step) * step;
  max = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  // Arredonda para não acumular erros de vírgula flutuante (0.1 + 0.2…).
  const decimals = Math.max(0, -Math.floor(Math.log10(step)) + 1);
  for (let v = min; v <= max + step / 2; v += step) ticks.push(Number(v.toFixed(decimals)));
  return { ticks };
}

function niceStep(raw: number): number {
  const power = 10 ** Math.floor(Math.log10(raw));
  const fraction = raw / power;
  const nice =
    fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 2.5 ? 2.5 : fraction <= 5 ? 5 : 10;
  return nice * power;
}

/**
 * Que rótulos do eixo X mostrar sem se sobreporem: o primeiro, o último e outros a
 * espaços iguais, no máximo `max`.
 */
export function labelIndices(count: number, max: number): number[] {
  if (count <= 0) return [];
  if (count <= max) return Array.from({ length: count }, (_, i) => i);
  const slots = Math.max(2, max);
  const step = (count - 1) / (slots - 1);
  return [...new Set(Array.from({ length: slots }, (_, i) => Math.round(i * step)))];
}
