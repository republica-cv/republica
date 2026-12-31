import multipart from '@fastify/multipart';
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
import { createSupabaseAccountProvider, type AccountProvider } from './auth/accounts.ts';
import { createTurnstileVerifier, noCaptcha, type CaptchaVerifier } from './auth/captcha.ts';
import {
  createGoogleAuthClient,
  createSignupTickets,
  type GoogleAuthClient,
} from './auth/google.ts';
import { createAuthService, type AuthService } from './auth/service.ts';
import { createSupabaseSessionStore, type AuthSessionStore } from './auth/sessions.ts';
import { createTokenVerifier } from './auth/token.ts';
import type { AppConfig } from './config/env.ts';
import { createLogSender, createSmtpSender, type EmailSender } from './email/sender.ts';
import { createNotifier, type Notifier } from './notifications/notifier.ts';
import { ApiHttpError } from './lib/errors.ts';
import { registerAccessPolicy } from './plugins/access-policy.ts';
import { registerErrorHandling } from './plugins/error-handler.ts';
import { healthRoutes } from './routes/health.ts';
import { commentRoutes } from './routes/v1/comments.ts';
import { contentRoutes } from './routes/v1/content.ts';
import { endorsementRoutes } from './routes/v1/endorsements.ts';
import { flagRoutes } from './routes/v1/flags.ts';
import { i18nRoutes } from './routes/v1/i18n.ts';
import { cmsDocumentRoutes } from './routes/v1/cms/documents.ts';
import { cmsPostRoutes } from './routes/v1/cms/posts.ts';
import { cmsProposalRoutes } from './routes/v1/cms/proposals.ts';
import { meRoutes } from './routes/v1/me.ts';
import { moderationRoutes } from './routes/v1/moderation.ts';
import { notificationRoutes } from './routes/v1/notifications.ts';
import { pollRoutes } from './routes/v1/polls.ts';
import { consultationRoutes } from './routes/v1/consultations.ts';
import { agoraRoutes } from './routes/v1/agora.ts';
import { eventRoutes } from './routes/v1/events.ts';
import { volunteeringRoutes } from './routes/v1/volunteering.ts';
import { indicatorRoutes } from './routes/v1/indicators.ts';
import { financeRoutes } from './routes/v1/finance.ts';
import { territoryRoutes } from './routes/v1/territory.ts';
import { membershipRoutes } from './routes/v1/membership.ts';
import { organizationRoutes } from './routes/v1/organizations.ts';
import { consoleRoutes } from './routes/v1/console.ts';
import { organizationRequestRoutes } from './routes/v1/organization-requests.ts';
import { organizationMemberRoutes } from './routes/v1/organization-members.ts';
import { googleAuthRoutes } from './routes/v1/google-auth.ts';
import { createEmailThrottle, registerRoutes } from './routes/v1/register.ts';
import { syncRoutes } from './routes/v1/sync.ts';
import { createS3FileStore, type FileStore } from './storage/file-store.ts';
import { createTranslationService, type TranslationService } from './translation/service.ts';
import { createPrismaTranslationStore } from './translation/store.ts';
import { createGoogleTranslator } from './translation/translator.ts';

export interface AppDependencies {
  config: AppConfig;
  db: Database;
  /** Verificação de prontidão da BD (substituível nos testes). */
  checkDatabase?: () => Promise<void>;
  /** Sessões do fornecedor de autenticação (por defeito: Supabase, auth.sessions). */
  sessions?: AuthSessionStore;
  /** Autenticação (por defeito: tokens do Supabase Auth verificados por JWKS). */
  auth?: AuthService;
  /** Tradução automática (por defeito: Google + cache na BD; sem chave, desligada). */
  translation?: TranslationService;
  /** Ficheiros privados (por defeito: S3 se configurado; senão, indisponível). */
  fileStore?: FileStore | null;
  /** Contas no registo (por defeito: Supabase Admin, se houver chave secreta). */
  accounts?: AccountProvider | null;
  /** CAPTCHA do registo (por defeito: Turnstile; sem chave, só fora de staging/produção). */
  captcha?: CaptchaVerifier | null;
  /** Entrar com Google (por defeito: cliente OAuth da configuração; sem ele, indisponível). */
  google?: GoogleAuthClient | null;
  /** Email (por defeito: SMTP; sem SMTP, log em desenvolvimento e indisponível no resto). */
  email?: EmailSender | null;
  /** Notificações (por defeito: dentro da app + email com o mesmo envio). */
  notifier?: Notifier;
}

export async function buildApp({ config, db, checkDatabase, ...deps }: AppDependencies) {
  const fileStore =
    deps.fileStore !== undefined
      ? deps.fileStore
      : config.storage
        ? createS3FileStore(config.storage)
        : null;
  const sessions = deps.sessions ?? createSupabaseSessionStore(db);
  const auth =
    deps.auth ??
    createAuthService({
      db,
      sessions,
      verifyToken: createTokenVerifier({ issuer: config.auth.issuer }),
    });
  const translation =
    deps.translation ??
    createTranslationService({
      store: createPrismaTranslationStore(db),
      translator: config.translation.googleApiKey
        ? createGoogleTranslator(config.translation.googleApiKey)
        : null,
      dailyCharLimit: config.translation.dailyCharLimit,
    });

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
  registerAccessPolicy(app, auth);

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
      'X-Device-Id',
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
  // Ficheiros: um por pedido, com tamanho máximo (o conteúdo é verificado na rota).
  await app.register(multipart, {
    limits: { fileSize: config.documentMaxBytes, files: 1, fields: 5, parts: 6 },
  });
  await app.register(contentRoutes, { prefix: '/api/v1', db, translation, fileStore });
  await app.register(i18nRoutes, { prefix: '/api/v1', translation });
  await app.register(meRoutes, { prefix: '/api/v1', db, sessions });
  await app.register(syncRoutes, { prefix: '/api/v1', db });
  // Email: SMTP; sem SMTP, o log em desenvolvimento; nos outros ambientes, nada (o registo
  // responde 503 e as notificações ficam só dentro da app).
  const email =
    deps.email !== undefined
      ? deps.email
      : config.smtp
        ? createSmtpSender({ ...config.smtp, from: config.emailFrom })
        : config.appEnv === 'development'
          ? createLogSender(app.log)
          : null;
  const notifier =
    deps.notifier ??
    createNotifier({
      db,
      email,
      publicWebUrl: config.publicWebUrl,
      consoleUrl: config.consoleUrl,
      log: app.log,
    });
  await app.register(notificationRoutes, { prefix: '/api/v1', db });
  await app.register(membershipRoutes, { prefix: '/api/v1', db });
  // Organizações (ADR-019): partidos e associações com bases na plataforma.
  await app.register(organizationRoutes, { prefix: '/api/v1', db, fileStore });
  await app.register(endorsementRoutes, { prefix: '/api/v1', db });
  await app.register(commentRoutes, { prefix: '/api/v1', db, notifier });
  await app.register(moderationRoutes, { prefix: '/api/v1', db, notifier });
  // Registo (ADR-016). Em staging e produção, sem Turnstile ou SMTP fica indisponível (503).
  const strict = config.appEnv === 'staging' || config.appEnv === 'production';
  const accounts =
    deps.accounts !== undefined
      ? deps.accounts
      : config.supabaseAdmin && createSupabaseAccountProvider(config.supabaseAdmin);
  await app.register(registerRoutes, {
    prefix: '/api/v1',
    db,
    accounts,
    captcha:
      deps.captcha !== undefined
        ? deps.captcha
        : config.turnstileSecret
          ? createTurnstileVerifier({ secret: config.turnstileSecret })
          : strict
            ? null
            : noCaptcha,
    email,
    publicWebUrl: config.publicWebUrl,
    throttle: createEmailThrottle(),
  });
  // Entrar com Google (ADR-017). O bilhete das contas novas assina-se com uma chave derivada
  // da chave secreta do Supabase (sem ela, não há contas a criar nem bilhetes).
  await app.register(googleAuthRoutes, {
    prefix: '/api/v1',
    db,
    google:
      deps.google !== undefined
        ? deps.google
        : config.googleOAuth && createGoogleAuthClient(config.googleOAuth),
    accounts,
    tickets: config.supabaseAdmin ? createSignupTickets(config.supabaseAdmin.secretKey) : null,
    publicWebUrl: config.publicWebUrl,
    allowLocalhost: !strict,
  });
  // Painel das organizações (ADR-019, 3B.3a): perfil e equipa de cada organização.
  await app.register(consoleRoutes, { prefix: '/api/v1', db, accounts, fileStore });
  await app.register(flagRoutes, { prefix: '/api/v1', db, environment: config.appEnv });
  // CMS: fora de produção, tudo o que se cria fica marcado DEMO.
  const isDemo = config.appEnv !== 'production';
  await app.register(cmsProposalRoutes, { prefix: '/api/v1', db, isDemo });
  await app.register(cmsPostRoutes, { prefix: '/api/v1', db, isDemo });
  await app.register(pollRoutes, { prefix: '/api/v1', db, isDemo });
  await app.register(consultationRoutes, { prefix: '/api/v1', db, isDemo });
  await app.register(agoraRoutes, { prefix: '/api/v1', db, notifier, isDemo });
  await app.register(eventRoutes, {
    prefix: '/api/v1',
    db,
    notifier,
    isDemo,
    publicWebUrl: config.publicWebUrl,
  });
  await app.register(volunteeringRoutes, { prefix: '/api/v1', db, notifier, isDemo });
  const publicWebUrl = config.publicWebUrl;
  await app.register(indicatorRoutes, { prefix: '/api/v1', db, isDemo, publicWebUrl });
  await app.register(financeRoutes, { prefix: '/api/v1', db, isDemo, publicWebUrl });
  await app.register(territoryRoutes, { prefix: '/api/v1', db, isDemo });
  await app.register(cmsDocumentRoutes, {
    prefix: '/api/v1',
    db,
    isDemo,
    fileStore,
    documentMaxBytes: config.documentMaxBytes,
  });
  // Filiados e simpatizantes de cada organização (ADR-019, 3B.6a).
  await app.register(organizationMemberRoutes, { prefix: '/api/v1', db, notifier, isDemo });
  // Pedido e verificação das organizações (ADR-019, 3B.4a).
  await app.register(organizationRequestRoutes, {
    prefix: '/api/v1',
    db,
    fileStore,
    notifier,
    documentMaxBytes: config.documentMaxBytes,
    isDemo,
  });

  return app;
}

export type App = Awaited<ReturnType<typeof buildApp>>;
