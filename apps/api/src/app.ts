import { randomUUID } from 'node:crypto';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import type { Database } from '@republica/database';
import Fastify from 'fastify';
import {
  jsonSchemaTransform,
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from 'fastify-type-provider-zod';
import type { AppConfig } from './config/env.ts';
import { ApiHttpError } from './lib/errors.ts';
import { registerAccessPolicy } from './plugins/access-policy.ts';
import { registerErrorHandling } from './plugins/error-handler.ts';
import { healthRoutes } from './routes/health.ts';
import { contentRoutes } from './routes/v1/content.ts';

export interface AppDependencies {
  config: AppConfig;
  db: Database;
  /** Verificação de prontidão da BD (substituível nos testes). */
  checkDatabase?: () => Promise<void>;
}

export async function buildApp({ config, db, checkDatabase }: AppDependencies) {
  const app = Fastify({
    logger: {
      level: config.logLevel,
      // Nunca registar credenciais nem cookies.
      redact: ['req.headers.authorization', 'req.headers.cookie', 'req.headers["x-api-key"]'],
    },
    // Ids gerados no servidor; não se aceitam ids enviados pelo cliente (evita injeção nos logs).
    genReqId: () => randomUUID(),
    requestIdHeader: false,
    trustProxy: config.trustProxy,
    bodyLimit: 1_048_576,
  }).withTypeProvider<ZodTypeProvider>();

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  registerErrorHandling(app);
  registerAccessPolicy(app);

  app.addHook('onSend', async (request, reply) => {
    reply.header('x-request-id', request.id);
  });

  await app.register(helmet, {
    // A API só devolve JSON; a CSP restritiva fica para a documentação (abaixo).
    contentSecurityPolicy: false,
    hsts: { maxAge: 63_072_000, includeSubDomains: true, preload: true },
  });

  await app.register(cors, {
    origin: config.corsOrigins,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Authorization',
      'Content-Type',
      'Accept-Language',
      'Idempotency-Key',
      'If-Match',
    ],
    exposedHeaders: ['x-request-id', 'retry-after'],
    credentials: false,
    maxAge: 600,
  });

  await app.register(rateLimit, {
    max: config.rateLimit.max,
    timeWindow: config.rateLimit.timeWindow,
    errorResponseBuilder: () => new ApiHttpError('RATE_LIMITED'),
  });

  if (config.appEnv !== 'production') {
    await app.register(swagger, {
      openapi: {
        info: {
          title: 'REPÚBLICA API',
          version: '1.0.0',
          description: 'API pública e privada /api/v1',
        },
        servers: [{ url: '/' }],
      },
      transform: jsonSchemaTransform,
    });
    await app.register(swaggerUi, { routePrefix: '/api/v1/docs' });
  }

  await app.register(healthRoutes, {
    checkDatabase:
      checkDatabase ??
      (async () => {
        await db.$queryRaw`select 1`;
      }),
  });
  await app.register(contentRoutes, { prefix: '/api/v1', db });

  return app;
}

export type App = Awaited<ReturnType<typeof buildApp>>;
