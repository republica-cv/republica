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
import { authedApi } from '../auth/server';
import { CONTENT_PATHS } from './paths';

/**
 * Ações do editor no painel da plataforma: a lógica é a partilhada com o painel das
 * organizações (@republica/management); aqui só a API (`cms`) e os caminhos das secções.
 */

const cms = async () => (await authedApi()).cms;

export async function createProposalAction(prev: EditorState, form: FormData) {
  return createProposal(await cms(), CONTENT_PATHS, prev, form);
}

export async function updateProposalAction(prev: EditorState, form: FormData) {
  return updateProposal(await cms(), CONTENT_PATHS, prev, form);
}

export async function createPostAction(prev: EditorState, form: FormData) {
  return createPost(await cms(), CONTENT_PATHS, prev, form);
}

export async function updatePostAction(prev: EditorState, form: FormData) {
  return updatePost(await cms(), CONTENT_PATHS, prev, form);
}

export async function createDocumentAction(prev: EditorState, form: FormData) {
  return createDocument(await cms(), CONTENT_PATHS, prev, form);
}

export async function updateDocumentAction(prev: EditorState, form: FormData) {
  return updateDocument(await cms(), CONTENT_PATHS, prev, form);
}

export async function newDocumentVersionAction(prev: EditorState, form: FormData) {
  return newDocumentVersion(await cms(), CONTENT_PATHS, prev, form);
}

export async function uploadDocumentFileAction(prev: EditorState, form: FormData) {
  return uploadDocumentFile(await cms(), CONTENT_PATHS, prev, form);
}

export async function prepareDocumentUploadAction(id: string, version: number, sizeBytes: number) {
  return prepareDocumentUpload(await cms(), id, version, sizeBytes);
}

export async function completeDocumentUploadAction(id: string, version: number, uploadId: string) {
  return completeDocumentUpload(await cms(), id, version, uploadId);
}

/** Mudar o estado (botões do painel de estado); o resultado volta pelo URL. */
export async function transitionAction(form: FormData) {
  await runTransition(await cms(), CONTENT_PATHS, form);
}
