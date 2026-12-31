import type { ApiClient } from '@republica/api-client';
import {
  CONTENT_STATUSES,
  documentCreateSchema,
  documentNewVersionSchema,
  documentUpdateSchema,
  postCreateSchema,
  postUpdateSchema,
  PROPOSAL_STATUSES,
  proposalCreateSchema,
  proposalUpdateSchema,
} from '@republica/validation';
import { redirect } from 'next/navigation';
import type { z } from 'zod';
import {
  apiErrorState,
  changedFields,
  DOCUMENT_MAX_MB,
  documentFromForm,
  fileError,
  formValues,
  pdfProblem,
  postFromForm,
  proposalFromForm,
  text,
  zodFieldErrors,
  type EditorState,
} from '../form';

/**
 * Ações do editor de conteúdo (propostas, notícias e documentos), no painel de cada
 * organização (3B.8c): a API da organização (`console.cms(slug)`) e os caminhos das secções
 * nele; as Server Actions do painel só chamam estas funções. Validação local com os
 * mesmos esquemas Zod da API (erros junto aos campos, sem ida à rede); a API volta a validar e
 * decide permissões e estados. Edição: só se envia o que mudou, com a `version` lida
 * (conflito → aviso).
 */

/** O CMS de uma organização (`console.cms(slug)`). */
export type CmsApi = ReturnType<ApiClient['console']['cms']>;
export type ContentSection = 'proposals' | 'posts' | 'documents';
/** O caminho de cada secção no painel (ex.: `/propostas` ou `/<organização>/propostas`). */
export type ContentPaths = Record<ContentSection, string>;

/** Falha com os valores enviados (o formulário não perde o que se escreveu). */
const failed = (prev: EditorState, form: FormData, state: EditorState): EditorState => ({
  ...state,
  values: formValues(form),
  attempt: (prev.attempt ?? 0) + 1,
});

function validate<S extends z.ZodType>(schema: S, data: unknown) {
  const parsed = schema.safeParse(data);
  return parsed.success
    ? ({ ok: true, data: parsed.data } as const)
    : ({
        ok: false,
        fields: zodFieldErrors(parsed.error, data as Record<string, unknown>),
      } as const);
}

const versionOf = (form: FormData) => Number(text(form, 'version'));
const changeNote = (form: FormData) => text(form, 'changeNote') || undefined;

// ───────────────────────── Propostas ─────────────────────────

export async function createProposal(
  api: CmsApi,
  paths: ContentPaths,
  prev: EditorState,
  form: FormData,
): Promise<EditorState> {
  const v = validate(proposalCreateSchema, proposalFromForm(form));
  if (!v.ok) return failed(prev, form, { error: 'form', fields: v.fields });
  let id: string;
  try {
    id = (await api.proposals.create(v.data)).id;
  } catch (e) {
    return failed(prev, form, apiErrorState(e));
  }
  redirect(`${paths.proposals}/${id}?criado=1`);
}

export async function updateProposal(
  api: CmsApi,
  paths: ContentPaths,
  prev: EditorState,
  form: FormData,
): Promise<EditorState> {
  const id = text(form, 'id');
  try {
    const current = await api.proposals.get(id);
    if (current.version !== versionOf(form)) return failed(prev, form, { error: 'conflict' });
    const diff = changedFields(proposalFromForm(form), {
      ...current,
      municipality: current.municipality?.slug ?? null,
    });
    if (Object.keys(diff).length === 0) return failed(prev, form, { error: 'noChanges' });
    const note = changeNote(form);
    const v = validate(proposalUpdateSchema, {
      ...diff,
      version: current.version,
      ...(note && { changeNote: note }),
    });
    if (!v.ok) return failed(prev, form, { error: 'form', fields: v.fields });
    await api.proposals.update(id, v.data);
  } catch (e) {
    return failed(prev, form, apiErrorState(e));
  }
  redirect(`${paths.proposals}/${id}?guardado=1`);
}

// ───────────────────────── Notícias e artigos ─────────────────────────

export async function createPost(
  api: CmsApi,
  paths: ContentPaths,
  prev: EditorState,
  form: FormData,
): Promise<EditorState> {
  const v = validate(postCreateSchema, postFromForm(form));
  if (!v.ok) return failed(prev, form, { error: 'form', fields: v.fields });
  let id: string;
  try {
    id = (await api.posts.create(v.data)).id;
  } catch (e) {
    return failed(prev, form, apiErrorState(e));
  }
  redirect(`${paths.posts}/${id}?criado=1`);
}

export async function updatePost(
  api: CmsApi,
  paths: ContentPaths,
  prev: EditorState,
  form: FormData,
): Promise<EditorState> {
  const id = text(form, 'id');
  try {
    const current = await api.posts.get(id);
    if (current.version !== versionOf(form)) return failed(prev, form, { error: 'conflict' });
    const diff = changedFields(postFromForm(form), current);
    if (Object.keys(diff).length === 0) return failed(prev, form, { error: 'noChanges' });
    const note = changeNote(form);
    const v = validate(postUpdateSchema, {
      ...diff,
      version: current.version,
      ...(note && { changeNote: note }),
    });
    if (!v.ok) return failed(prev, form, { error: 'form', fields: v.fields });
    await api.posts.update(id, v.data);
  } catch (e) {
    return failed(prev, form, apiErrorState(e));
  }
  redirect(`${paths.posts}/${id}?guardado=1`);
}

// ───────────────────────── Documentos ─────────────────────────

export async function createDocument(
  api: CmsApi,
  paths: ContentPaths,
  prev: EditorState,
  form: FormData,
): Promise<EditorState> {
  const note = changeNote(form);
  const v = validate(documentCreateSchema, {
    ...documentFromForm(form),
    ...(note && { changeNote: note }),
  });
  if (!v.ok) return failed(prev, form, { error: 'form', fields: v.fields });

  // PDF opcional, escolhido logo na criação. Verificado antes de criar o documento,
  // para um ficheiro inválido não deixar um rascunho a meio (a API volta a verificar).
  // Com JavaScript, o navegador tira o ficheiro do pedido (pdf=1) e envia-o diretamente
  // para o storage depois de o documento existir; sem JavaScript, vem neste pedido.
  const file = form.get('file');
  const pdf = file instanceof File && file.size > 0 ? file : null;
  if (pdf) {
    const problem = await pdfProblem(pdf);
    if (problem) return failed(prev, form, fileError(problem));
  }

  let id: string;
  try {
    id = (await api.documents.create(v.data)).id;
  } catch (e) {
    return failed(prev, form, apiErrorState(e));
  }
  if (!pdf && text(form, 'pdf') === '1') return { created: id };
  let target = `${paths.documents}/${id}?criado=1`;
  if (pdf) {
    try {
      await api.documents.uploadFile(id, 1, pdf, pdf.name);
    } catch (e) {
      // O documento já existe: abre-se o editor com o erro, para tentar de novo.
      target += `&erro=${apiErrorState(e).error ?? 'unavailable'}`;
    }
  }
  redirect(target);
}

export async function updateDocument(
  api: CmsApi,
  paths: ContentPaths,
  prev: EditorState,
  form: FormData,
): Promise<EditorState> {
  const id = text(form, 'id');
  try {
    const current = await api.documents.get(id);
    if (current.version !== versionOf(form)) return failed(prev, form, { error: 'conflict' });
    const diff = changedFields(documentFromForm(form), current);
    if (Object.keys(diff).length === 0) return failed(prev, form, { error: 'noChanges' });
    const note = changeNote(form);
    const v = validate(documentUpdateSchema, {
      ...diff,
      version: current.version,
      ...(note && { changeNote: note }),
    });
    if (!v.ok) return failed(prev, form, { error: 'form', fields: v.fields });
    await api.documents.update(id, v.data);
  } catch (e) {
    return failed(prev, form, apiErrorState(e));
  }
  redirect(`${paths.documents}/${id}?guardado=1`);
}

export async function newDocumentVersion(
  api: CmsApi,
  paths: ContentPaths,
  prev: EditorState,
  form: FormData,
): Promise<EditorState> {
  const id = text(form, 'id');
  const v = validate(documentNewVersionSchema, {
    version: versionOf(form),
    changeNote: text(form, 'changeNote'),
  });
  if (!v.ok) return failed(prev, form, { error: 'form', fields: v.fields });
  try {
    await api.documents.newVersion(id, v.data.version, v.data.changeNote);
  } catch (e) {
    return failed(prev, form, apiErrorState(e));
  }
  redirect(`${paths.documents}/${id}?versao=1`);
}

/**
 * Carregar o PDF de uma versão pelo servidor do painel (sem JavaScript). Com JavaScript,
 * o navegador envia diretamente para o storage (prepare/complete abaixo): o servidor do
 * painel aceita pedidos pequenos (na Vercel, até 4,5 MB).
 */
export async function uploadDocumentFile(
  api: CmsApi,
  paths: ContentPaths,
  prev: EditorState,
  form: FormData,
): Promise<EditorState> {
  const id = text(form, 'id');
  const version = Number(text(form, 'fileVersion'));
  const file = form.get('file');
  const attempt = (prev.attempt ?? 0) + 1;
  if (!(file instanceof File) || file.size === 0) return { ...fileError('fileRequired'), attempt };
  if (file.size > DOCUMENT_MAX_MB * 1024 * 1024) return { ...fileError('fileTooLarge'), attempt };
  try {
    await api.documents.uploadFile(id, version, file, file.name);
  } catch (e) {
    return { ...apiErrorState(e), attempt };
  }
  redirect(`${paths.documents}/${id}?ficheiro=1`);
}

export type UploadTicket = { ok: true; url: string; uploadId: string; contentType: string };

/** Envio direto, passo 1: a API autoriza (permissões, estado, tamanho) e assina o envio. */
export async function prepareDocumentUpload(
  api: CmsApi,
  id: string,
  version: number,
  sizeBytes: number,
): Promise<UploadTicket | EditorState> {
  try {
    const t = await api.documents.uploadTicket(id, version, sizeBytes);
    return { ok: true, url: t.url, uploadId: t.uploadId, contentType: t.contentType };
  } catch (e) {
    return apiErrorState(e);
  }
}

/** Envio direto, passo 3: a API verifica o ficheiro guardado e regista-o na versão. */
export async function completeDocumentUpload(
  api: CmsApi,
  id: string,
  version: number,
  uploadId: string,
): Promise<{ ok: true } | EditorState> {
  try {
    await api.documents.completeUpload(id, version, uploadId);
    return { ok: true };
  } catch (e) {
    return apiErrorState(e);
  }
}

// ───────────────────────── Mudanças de estado ─────────────────────────

/**
 * Mudar o estado (botões do painel de estado). Funciona sem JavaScript: o resultado
 * volta pelo URL (estado alterado, ou erro com os campos em falta para publicar).
 */
export async function runTransition(api: CmsApi, paths: ContentPaths, form: FormData) {
  const section = text(form, 'section');
  if (!(section === 'proposals' || section === 'posts' || section === 'documents')) {
    redirect(paths.proposals);
  }
  const id = text(form, 'id');
  const to = text(form, 'to');
  const version = versionOf(form);
  const base = `${paths[section]}/${encodeURIComponent(id)}`;
  let target = `${base}?estado=1`;
  try {
    if (section === 'proposals') {
      const status = PROPOSAL_STATUSES.find((s) => s === to);
      if (!status) throw new Error('estado desconhecido');
      await api.proposals.transition(id, status, version);
    } else {
      const status = CONTENT_STATUSES.find((s) => s === to);
      if (!status) throw new Error('estado desconhecido');
      await (section === 'posts' ? api.posts : api.documents).transition(id, status, version);
    }
  } catch (e) {
    const state = apiErrorState(e);
    const params = new URLSearchParams({ erro: state.error ?? 'unavailable' });
    if (state.fields) params.set('campos', Object.keys(state.fields).join(','));
    target = `${base}?${params.toString()}`;
  }
  redirect(target);
}
