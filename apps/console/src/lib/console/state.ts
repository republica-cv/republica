/**
 * Estado dos formulários do painel das organizações. Os erros são chaves de
 * `console.errors.*`, nunca texto da API.
 */
export interface ConsoleFormState {
  /** Chave de erro geral (topo do formulário). */
  error?: string | undefined;
  /** Erros por campo. */
  fields?: Record<string, string> | undefined;
  /** O que foi enviado, para não perder o que a pessoa escreveu quando há erros. */
  values?: Record<string, string> | undefined;
  /** Muda a cada envio: remonta o formulário (com os valores enviados ou os guardados). */
  attempt?: number | undefined;
  /** Guardado com sucesso (mensagem de confirmação). */
  done?: boolean | undefined;
}

export type ConsoleAction = (state: ConsoleFormState, form: FormData) => Promise<ConsoleFormState>;
