export class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export const badRequest = (msg, details) => new HttpError(400, msg, details);
export const unauthorized = (msg = 'Authentication required') => new HttpError(401, msg);
export const forbidden = (msg = 'You do not have permission to do that') => new HttpError(403, msg);
// We return 404 (not 403) when a user has no access at all, so document IDs don't leak.
export const notFound = (msg = 'Document not found') => new HttpError(404, msg);
export const conflict = (msg, details) => new HttpError(409, msg, details);
