/** Lista (abertas ou fechadas) ou uma consulta, com o resultado no URL. */
export function consultationsPath({
  id,
  closed = false,
  outcome,
}: {
  id?: string;
  closed?: boolean;
  outcome?: Record<string, string>;
}): string {
  const base = id ? `/consultas/${id}` : '/consultas';
  const params = new URLSearchParams({ ...(closed && !id && { fase: 'fechadas' }), ...outcome });
  const query = params.toString();
  return `${base}${query ? `?${query}` : ''}${outcome ? '#consulta' : ''}`;
}
