import type { UploadTicket } from '../cms/actions';
import { fileError, pdfProblem, type EditorState } from '../form';

/** Os dois passos do envio direto na API, pelas Server Actions do painel. */
export interface DirectUpload {
  prepare: (id: string, version: number, sizeBytes: number) => Promise<UploadTicket | EditorState>;
  complete: (id: string, version: number, uploadId: string) => Promise<{ ok: true } | EditorState>;
}

/**
 * Envia o PDF de uma versão diretamente do navegador para o storage (o ficheiro não
 * passa pelo servidor do painel): autorização na API → PUT para a ligação assinada →
 * confirmação na API, que verifica o ficheiro guardado. Devolve null se correu bem,
 * ou o estado de erro a mostrar no formulário.
 */
export async function uploadPdfDirect(
  upload: DirectUpload,
  id: string,
  version: number,
  file: File,
): Promise<EditorState | null> {
  const problem = await pdfProblem(file);
  if (problem) return fileError(problem);

  const ticket = await upload.prepare(id, version, file.size);
  if (!('ok' in ticket)) return ticket;

  try {
    const res = await fetch(ticket.url, {
      method: 'PUT',
      headers: { 'Content-Type': ticket.contentType },
      body: file,
    });
    if (!res.ok) return fileError('uploadFailed');
  } catch {
    // Sem rede ou ligação cortada a meio.
    return fileError('uploadFailed');
  }

  const done = await upload.complete(id, version, ticket.uploadId);
  return 'ok' in done ? null : done;
}
