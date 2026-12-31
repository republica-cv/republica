'use server';

import {
  completeDocumentUpload,
  createDocument,
  createPost,
  createProposal,
  newDocumentVersion,
  prepareDocumentUpload,
  runTransition,
  updateDocument,
  updatePost,
  updateProposal,
  uploadDocumentFile,
} from '@republica/management/cms/actions';
import type { EditorState } from '@republica/management/form';
import { slugSchema } from '@republica/validation';
import { redirect } from 'next/navigation';
import { authedApi } from '../auth/server';
import { contentPaths } from './content-paths';

/**
 * Propostas, notícias e documentos de uma organização (3B.8c-2): a lógica é a partilhada com
 * o painel da plataforma (@republica/management); aqui só a API e os caminhos de cada
 * organização. A organização vem do formulário (o campo `organization`: `slug` é o endereço
 * do conteúdo; ou, no envio direto do PDF, do primeiro argumento) e a API decide o que a conta pode fazer nela (a direção e os editores, com o
 * segundo fator; os filiados, as suas propostas; suspensa ou arquivada: só leitura).
 */

function slugOf(value: unknown) {
  const slug = slugSchema.safeParse(value);
  if (!slug.success) redirect('/');
  return slug.data;
}

async function contentOf(form: FormData) {
  const slug = slugOf(form.get('organization'));
  return { api: (await authedApi()).console.cms(slug), paths: contentPaths(slug) };
}

export async function createProposalAction(prev: EditorState, form: FormData) {
  const { api, paths } = await contentOf(form);
  return createProposal(api, paths, prev, form);
}

export async function updateProposalAction(prev: EditorState, form: FormData) {
  const { api, paths } = await contentOf(form);
  return updateProposal(api, paths, prev, form);
}

export async function createPostAction(prev: EditorState, form: FormData) {
  const { api, paths } = await contentOf(form);
  return createPost(api, paths, prev, form);
}

export async function updatePostAction(prev: EditorState, form: FormData) {
  const { api, paths } = await contentOf(form);
  return updatePost(api, paths, prev, form);
}

export async function createDocumentAction(prev: EditorState, form: FormData) {
  const { api, paths } = await contentOf(form);
  return createDocument(api, paths, prev, form);
}

export async function updateDocumentAction(prev: EditorState, form: FormData) {
  const { api, paths } = await contentOf(form);
  return updateDocument(api, paths, prev, form);
}

export async function newDocumentVersionAction(prev: EditorState, form: FormData) {
  const { api, paths } = await contentOf(form);
  return newDocumentVersion(api, paths, prev, form);
}

export async function uploadDocumentFileAction(prev: EditorState, form: FormData) {
  const { api, paths } = await contentOf(form);
  return uploadDocumentFile(api, paths, prev, form);
}

/** Envio direto do PDF, passo 1 (a página liga a organização com `bind`). */
export async function prepareDocumentUploadAction(
  slug: string,
  id: string,
  version: number,
  sizeBytes: number,
) {
  return prepareDocumentUpload(
    (await authedApi()).console.cms(slugOf(slug)),
    id,
    version,
    sizeBytes,
  );
}

/** Envio direto do PDF, passo 3. */
export async function completeDocumentUploadAction(
  slug: string,
  id: string,
  version: number,
  uploadId: string,
) {
  return completeDocumentUpload(
    (await authedApi()).console.cms(slugOf(slug)),
    id,
    version,
    uploadId,
  );
}

/** Mudar o estado (botões do painel de estado); o resultado volta pelo URL. */
export async function transitionAction(form: FormData) {
  const { api, paths } = await contentOf(form);
  await runTransition(api, paths, form);
}
