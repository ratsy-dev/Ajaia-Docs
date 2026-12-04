import sanitizeHtml from 'sanitize-html';

// Allowlist matches what the TipTap editor can produce. Anything else (scripts,
// inline event handlers, iframes, styles) is stripped before it hits the database.
const OPTIONS = {
  allowedTags: [
    'p', 'br', 'h1', 'h2', 'h3', 'strong', 'b', 'em', 'i', 'u', 's',
    'ul', 'ol', 'li', 'blockquote', 'code', 'pre', 'hr', 'a',
  ],
  allowedAttributes: { a: ['href', 'target', 'rel'] },
  allowedSchemes: ['http', 'https', 'mailto'],
  transformTags: {
    b: 'strong',
    i: 'em',
    h4: 'h3', h5: 'h3', h6: 'h3',
  },
};

export function sanitizeDocumentHtml(html) {
  return sanitizeHtml(String(html ?? ''), OPTIONS);
}
