import { z } from 'zod';

/**
 * Quem participa e quem vê, nas organizações (ADR-019): as sondagens e as consultas (3B.7), os
 * eventos (3B.8a) e as notícias e os documentos (3B.8d) partilham estes valores. Na plataforma,
 * sempre para qualquer conta e públicos.
 */

/**
 * Quem responde (3B.7): qualquer conta, os filiados e simpatizantes da organização dona, ou
 * só os filiados. As da plataforma são sempre para qualquer conta.
 */
export const POLL_AUDIENCES = ['everyone', 'supporters', 'members'] as const;
export const pollAudienceSchema = z.enum(POLL_AUDIENCES);
export type PollAudience = z.infer<typeof pollAudienceSchema>;

/**
 * Quem vê a pergunta e os resultados (3B.7): qualquer pessoa, ou só quem pode responder (e a
 * equipa da organização). As da plataforma são sempre públicas.
 */
export const POLL_VISIBILITIES = ['public', 'internal'] as const;
export const pollVisibilitySchema = z.enum(POLL_VISIBILITIES);
export type PollVisibility = z.infer<typeof pollVisibilitySchema>;
