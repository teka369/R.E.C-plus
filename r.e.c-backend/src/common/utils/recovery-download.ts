import type { Response } from 'express';

const SCHEDULE_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

export function isRecoveryScheduleMimeType(value: string) {
  return SCHEDULE_MIME_TYPES.has(value);
}

export const RECOVERY_ATTACHMENT_MIME_TYPES = new Set([
  ...SCHEDULE_MIME_TYPES,
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'image/webp',
  'text/plain',
  'application/zip',
  'application/x-zip-compressed',
]);

/** Do not execute user-supplied content on the authenticated API/BFF origin.
 * Old rows with unsupported MIME types remain downloadable as opaque data.
 * Express encodes Content-Disposition filenames without header injection. */
export function setRecoveryDownloadHeaders(
  res: Response,
  file: { originalName: string; mimeType: string },
  allowed: (mimeType: string) => boolean,
) {
  res.attachment(file.originalName);
  res.setHeader(
    'Content-Type',
    allowed(file.mimeType) ? file.mimeType : 'application/octet-stream',
  );
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
}
