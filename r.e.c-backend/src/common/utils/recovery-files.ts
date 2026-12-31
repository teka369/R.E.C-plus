import { BadRequestException } from '@nestjs/common';
import { constants, promises as fs } from 'node:fs';
import * as path from 'node:path';
import { randomUUID } from 'node:crypto';

export const RECOVERY_FILE_LIMIT = 10 * 1024 * 1024;

type UploadedFile = { originalname: string; mimetype: string; buffer: Buffer };

const prefix = (data: Buffer, bytes: number[]) =>
  data.subarray(0, bytes.length).equals(Buffer.from(bytes));
const asciiAt = (data: Buffer, text: string, offset = 0) =>
  data
    .subarray(offset, offset + text.length)
    .equals(Buffer.from(text, 'ascii'));
const ole = (data: Buffer) =>
  prefix(data, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
const zip = (data: Buffer) => prefix(data, [0x50, 0x4b, 0x03, 0x04]);

// Only format plausibility, not malware scanning or complete document parsing.
// Office containers can have the same header; we never unzip untrusted data here.
const formats: Record<
  string,
  { ext: string; signature: (data: Buffer) => boolean }
> = {
  'application/pdf': {
    ext: '.pdf',
    signature: (data) => asciiAt(data, '%PDF-'),
  },
  'image/png': {
    ext: '.png',
    signature: (data) =>
      prefix(data, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  },
  'image/jpeg': {
    ext: '.jpg',
    signature: (data) => prefix(data, [0xff, 0xd8, 0xff]),
  },
  'image/webp': {
    ext: '.webp',
    signature: (data) => asciiAt(data, 'RIFF') && asciiAt(data, 'WEBP', 8),
  },
  'application/msword': { ext: '.doc', signature: ole },
  'application/vnd.ms-excel': { ext: '.xls', signature: ole },
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': {
    ext: '.docx',
    signature: zip,
  },
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': {
    ext: '.xlsx',
    signature: zip,
  },
  'application/zip': {
    ext: '.zip',
    signature: (data) => zip(data) || prefix(data, [0x50, 0x4b, 0x05, 0x06]),
  },
  'application/x-zip-compressed': {
    ext: '.zip',
    signature: (data) => zip(data) || prefix(data, [0x50, 0x4b, 0x05, 0x06]),
  },
  // Keep legacy Latin-1 text, and UTF-16 when it has a BOM. A NUL byte
  // otherwise is a strong signal that the upload isn't plain text.
  'text/plain': {
    ext: '.txt',
    signature: (data) =>
      !data.includes(0) ||
      prefix(data, [0xff, 0xfe]) ||
      prefix(data, [0xfe, 0xff]),
  },
};

export function validateRecoveryUpload(
  file: UploadedFile,
  allowed: (mime: string) => boolean,
) {
  if (
    !file ||
    !Buffer.isBuffer(file.buffer) ||
    !file.buffer.length ||
    !file.originalname ||
    !file.mimetype
  )
    throw new BadRequestException('Selecciona un archivo válido y no vacío');
  if (file.buffer.length > RECOVERY_FILE_LIMIT)
    throw new BadRequestException('El archivo supera el límite de 10MB');
  const format = Object.hasOwn(formats, file.mimetype)
    ? formats[file.mimetype]
    : undefined;
  if (!allowed(file.mimetype) || !format)
    throw new BadRequestException('Tipo de archivo no permitido');
  if (!format.signature(file.buffer))
    throw new BadRequestException(
      'El contenido del archivo no coincide con su formato. Verifica el archivo antes de subirlo.',
    );

  // User-visible names keep accents and the original stem, but not path
  // components, control characters or a misleading executable extension.
  const name = Array.from(
    path.posix.basename(file.originalname.replaceAll('\\', '/')),
  )
    .filter((char) => char.charCodeAt(0) >= 32 && char.charCodeAt(0) !== 127)
    .join('')
    .trim();
  const actualExt = path.extname(name).toLowerCase();
  const keepExt =
    actualExt === format.ext ||
    (format.ext === '.jpg' && actualExt === '.jpeg');
  const stem =
    (actualExt ? name.slice(0, -actualExt.length) : name).trim() || 'archivo';
  const originalName =
    Array.from(stem).slice(0, 180).join('') +
    (keepExt ? actualExt : format.ext);
  return {
    originalName,
    mimeType: file.mimetype,
    extension: format.ext,
    buffer: file.buffer,
  };
}

export function recoveryAttachmentDirectory(activityId: number) {
  return `attachments/activity-${activityId}`;
}
export function recoveryScheduleDirectory(periodId: number) {
  return `schedules/period-${periodId}`;
}

/** Accept only one filename inside the exact server-selected directory. A DB
 * row referencing a different activity/period, traversal or absolute path
 * is not an authorization grant. Windows-stored separators are normalized. */
function scopedFilename(storedPath: string, directory: string) {
  const normalized = storedPath.replaceAll('\\', '/');
  const beginning = directory + '/';
  if (!normalized.startsWith(beginning)) throw new Error('Invalid stored path');
  const name = normalized.slice(beginning.length);
  if (
    !name ||
    name === '.' ||
    name === '..' ||
    name.includes('/') ||
    name.includes('\0')
  )
    throw new Error('Invalid stored filename');
  return name;
}

async function actualDirectory(
  root: string,
  directory: string,
  create = false,
) {
  if (create) await fs.mkdir(root, { recursive: true, mode: 0o700 });
  let actual = await fs.realpath(root);
  for (const part of directory.split('/')) {
    if (!part || part === '.' || part === '..' || part.includes('\\'))
      throw new Error('Invalid recovery directory');
    const expected = path.join(actual, part);
    if (create)
      await fs
        .mkdir(expected, { mode: 0o700 })
        .catch((error: NodeJS.ErrnoException) => {
          if (error.code !== 'EEXIST') throw error;
        });
    actual = await fs.realpath(expected);
    if (actual !== expected) throw new Error('Unexpected storage directory');
  }
  return actual;
}

type ValidatedUpload = ReturnType<typeof validateRecoveryUpload>;
type StagedRecoveryFile = { filePath: string; diskPath: string };

export async function stageRecoveryFile(
  root: string,
  directory: string,
  file: ValidatedUpload,
): Promise<StagedRecoveryFile> {
  const folder = await actualDirectory(root, directory, true);
  const filename = randomUUID() + file.extension;
  const diskPath = path.join(folder, filename);
  // Exclusive create means a collision or symlink cannot overwrite a file.
  const handle = await fs.open(diskPath, 'wx', 0o600);
  try {
    await handle.writeFile(file.buffer);
    await handle.close();
    return { filePath: directory + '/' + filename, diskPath };
  } catch (error) {
    await handle.close().catch(() => undefined);
    await fs.unlink(diskPath).catch(() => undefined);
    throw error;
  }
}

export async function readRecoveryFile(
  root: string,
  storedPath: string,
  directories: string[],
) {
  let chosen: { directory: string; name: string } | undefined;
  for (const directory of directories) {
    try {
      chosen = { directory, name: scopedFilename(storedPath, directory) };
      break;
    } catch {
      /* only the expected directories are allowed */
    }
  }
  if (!chosen) throw new Error('Invalid stored path');
  const folder = await actualDirectory(root, chosen.directory);
  // Read only regular files below the per-record directory. Do not follow a
  // last-component symlink even if it points somewhere within uploads.
  const handle = await fs.open(
    path.join(folder, chosen.name),
    constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
  );
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size > RECOVERY_FILE_LIMIT)
      throw new Error('Invalid stored file');
    // Read bounded bytes even if a file unexpectedly grows after the stat.
    const buffer = Buffer.alloc(stat.size + 1);
    let read = 0;
    while (read < buffer.length) {
      const { bytesRead } = await handle.read(
        buffer,
        read,
        buffer.length - read,
        read,
      );
      if (!bytesRead) break;
      read += bytesRead;
    }
    if (read !== stat.size) throw new Error('Stored file changed');
    return buffer.subarray(0, read);
  } finally {
    await handle.close();
  }
}

/** A commit response can be lost. Only remove a staged UUID when a fresh DB
 * read verifies that no row references it; on uncertain DB outcome, retain
 * it for a future orphan reconciler rather than breaking a published file. */
export async function discardUnpublishedRecoveryFile(
  staged: StagedRecoveryFile,
  hasReference: (filePath: string) => Promise<boolean>,
) {
  try {
    if (!(await hasReference(staged.filePath)))
      await fs.unlink(staged.diskPath);
  } catch {
    /* keep file on uncertain commit/storage outcome */
  }
}
