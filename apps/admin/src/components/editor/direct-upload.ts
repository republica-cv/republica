import { completeDocumentUploadAction, prepareDocumentUploadAction } from '@/lib/cms/actions';
import { fileError, pdfProblem, type EditorState } from '@republica/management/form';

/**
 * Envia o PDF de uma versão diretamente do navegador para o storage (o ficheiro não
 * passa pelo servidor do painel): autorização na API → PUT para a ligação assinada →
 * confirmação na API, que verifica o ficheiro guardado. Devolve null se correu bem,
 * ou o estado de erro a mostrar no formulário.
 */
export async function uploadPdfDirect(
  id: string,
  version: number,
  file: File,
): Promise<EditorState | null> {
  const problem = await pdfProblem(file);
  if (problem) return fileError(problem);

  const ticket = await prepareDocumentUploadAction(id, version, file.size);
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

  const done = await completeDocumentUploadAction(id, version, ticket.uploadId);
  return 'ok' in done ? null : done;
}
