import type { ApiErrorCode } from '@republica/validation';
import type { FastifyError, FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { ApiHttpError, statusForCode, type ErrorDetail } from '../lib/errors.ts';
import { errorMessage } from '../lib/messages.ts';

function send(
  request: FastifyRequest,
  reply: FastifyReply,
  code: ApiErrorCode,
  details: ErrorDetail[] = [],
) {
  return reply.status(statusForCode(code)).send({
    error: {
      code,
      message: errorMessage(code, request.headers['accept-language']),
      details,
      requestId: request.id,
    },
  });
}

/** Formato de erro único para toda a API (docs/api.md). Nunca expõe stack traces nem SQL. */
export function registerErrorHandling(app: FastifyInstance) {
  app.setErrorHandler((error: FastifyError | ApiHttpError, request, reply) => {
    if (error instanceof ApiHttpError) {
      return send(request, reply, error.code, error.details);
    }

    if ('validation' in error && Array.isArray(error.validation)) {
      const context = error.validationContext ?? 'request';
      const details = error.validation.map((v) => ({
        path: [
          context,
          ...String(v.instancePath ?? '')
            .split('/')
            .filter(Boolean),
        ].join('.'),
        issue: v.message ?? 'invalid',
      }));
      return send(request, reply, 'VALIDATION_ERROR', details);
    }

    const status = 'statusCode' in error ? (error.statusCode ?? 500) : 500;
    if (status === 429) return send(request, reply, 'RATE_LIMITED');
    if (status === 404) return send(request, reply, 'NOT_FOUND');
    if (status >= 400 && status < 500) return send(request, reply, 'BAD_REQUEST');

    request.log.error({ err: error }, 'erro não tratado');
    return send(request, reply, 'INTERNAL_ERROR');
  });

  app.setNotFoundHandler((request, reply) => send(request, reply, 'NOT_FOUND'));
}
