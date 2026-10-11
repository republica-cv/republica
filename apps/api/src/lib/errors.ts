import type { ApiErrorCode } from '@republica/validation';

export interface ErrorDetail {
  path: string;
  issue: string;
}

const STATUS_BY_CODE: Record<ApiErrorCode, number> = {
  VALIDATION_ERROR: 400,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  MFA_REQUIRED: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  RATE_LIMITED: 429,
  SERVICE_UNAVAILABLE: 503,
  INTERNAL_ERROR: 500,
};

/** Erro de domínio com código estável. O error handler converte-o no formato único da API. */
export class ApiHttpError extends Error {
  readonly statusCode: number;

  constructor(
    readonly code: ApiErrorCode,
    readonly details: ErrorDetail[] = [],
  ) {
    super(code);
    this.name = 'ApiHttpError';
    this.statusCode = STATUS_BY_CODE[code];
  }
}

export const statusForCode = (code: ApiErrorCode) => STATUS_BY_CODE[code];
