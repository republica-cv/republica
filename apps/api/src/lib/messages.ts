import type { ApiErrorCode } from '@republica/validation';

/**
 * Mensagens de erro por idioma. Os clientes devem traduzir pelo `code`; a mensagem é apoio.
 * Provisório: passa para @republica/localization quando esse package for criado (entrega 1.6).
 */
const MESSAGES = {
  'pt-PT': {
    VALIDATION_ERROR: 'Os dados enviados não são válidos.',
    BAD_REQUEST: 'Pedido inválido.',
    UNAUTHORIZED: 'É necessário iniciar sessão.',
    FORBIDDEN: 'Não tem permissão para esta ação.',
    MFA_REQUIRED: 'Esta ação exige verificação em dois passos.',
    NOT_FOUND: 'Recurso não encontrado.',
    CONFLICT: 'O recurso foi alterado entretanto.',
    RATE_LIMITED: 'Demasiados pedidos. Tente novamente dentro de instantes.',
    SERVICE_UNAVAILABLE: 'Serviço temporariamente indisponível.',
    INTERNAL_ERROR: 'Ocorreu um erro inesperado.',
  },
  en: {
    VALIDATION_ERROR: 'The submitted data is not valid.',
    BAD_REQUEST: 'Bad request.',
    UNAUTHORIZED: 'You need to sign in.',
    FORBIDDEN: 'You do not have permission for this action.',
    MFA_REQUIRED: 'This action requires two-step verification.',
    NOT_FOUND: 'Resource not found.',
    CONFLICT: 'The resource has changed in the meantime.',
    RATE_LIMITED: 'Too many requests. Please try again shortly.',
    SERVICE_UNAVAILABLE: 'Service temporarily unavailable.',
    INTERNAL_ERROR: 'An unexpected error occurred.',
  },
} as const satisfies Record<string, Record<ApiErrorCode, string>>;

type MessageLocale = keyof typeof MESSAGES;

/** Escolhe o idioma da mensagem a partir de Accept-Language (por defeito pt-PT). */
export function messageLocale(acceptLanguage: string | undefined): MessageLocale {
  const first = acceptLanguage?.split(',')[0]?.trim().toLowerCase() ?? '';
  return first.startsWith('en') ? 'en' : 'pt-PT';
}

export function errorMessage(code: ApiErrorCode, acceptLanguage: string | undefined): string {
  return MESSAGES[messageLocale(acceptLanguage)][code];
}
