/** Campos escondidos dos formulários de gestão (ex.: a organização, no painel dela). */
export function HiddenFields({ fields }: { fields: Record<string, string> | undefined }) {
  return Object.entries(fields ?? {}).map(([name, value]) => (
    <input key={name} type="hidden" name={name} value={value} />
  ));
}
