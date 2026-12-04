import path from 'node:path';
import mammoth from 'mammoth';
import { marked } from 'marked';
import { sanitizeDocumentHtml } from './sanitize.js';
import { badRequest } from './errors.js';

export const SUPPORTED_EXTENSIONS = ['.txt', '.md', '.docx'];
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

const escapeHtml = (s) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function textToHtml(text) {
  // Blank lines separate paragraphs; single newlines become line breaks.
  return text
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map((para) => para.trim())
    .filter(Boolean)
    .map((para) => `<p>${escapeHtml(para).replace(/\n/g, '<br>')}</p>`)
    .join('');
}

/**
 * Convert an uploaded file into { title, html } the editor can load.
 * @param {{ originalname: string, buffer: Buffer }} file
 */
export async function convertUpload(file) {
  if (!file) throw badRequest('No file uploaded. Use the "file" form field.');
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (!SUPPORTED_EXTENSIONS.includes(ext)) {
    throw badRequest(`Unsupported file type "${ext || 'unknown'}". Supported: ${SUPPORTED_EXTENSIONS.join(', ')}`);
  }
  if (!file.buffer || file.buffer.length === 0) throw badRequest('The uploaded file is empty.');

  let html;
  if (ext === '.docx') {
    try {
      const result = await mammoth.convertToHtml({ buffer: file.buffer });
      html = result.value;
    } catch {
      throw badRequest('Could not read that .docx file. Is it a valid Word document?');
    }
  } else {
    const text = file.buffer.toString('utf8');
    if (text.includes('\u0000')) throw badRequest('That file does not look like plain text.');
    html = ext === '.md' ? await marked.parse(text) : textToHtml(text);
  }

  const clean = sanitizeDocumentHtml(html);
  if (!clean.replace(/<[^>]*>/g, '').trim()) {
    throw badRequest('No readable text was found in that file.');
  }
  const title = path.basename(file.originalname, ext).slice(0, 200) || 'Imported document';
  return { title, html: clean };
}
