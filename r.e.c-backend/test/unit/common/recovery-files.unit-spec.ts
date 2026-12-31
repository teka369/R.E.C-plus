import { BadRequestException } from '@nestjs/common';
import { promises as fs } from 'node:fs';
import * as path from 'node:path';
import { tmpdir } from 'node:os';
import {
  discardUnpublishedRecoveryFile,
  readRecoveryFile,
  recoveryAttachmentDirectory,
  stageRecoveryFile,
  validateRecoveryUpload,
  RECOVERY_FILE_LIMIT,
} from '../../../src/common/utils/recovery-files';
import { RECOVERY_ATTACHMENT_MIME_TYPES } from '../../../src/common/utils/recovery-download';

const allowed = (mime: string) => RECOVERY_ATTACHMENT_MIME_TYPES.has(mime);
const file = (name: string, mime: string, buffer: Buffer) =>
  validateRecoveryUpload(
    { originalname: name, mimetype: mime, buffer },
    allowed,
  );

describe('Recovery file storage (real temporary filesystem)', () => {
  let root: string;
  beforeEach(async () => {
    root = await fs.mkdtemp(path.join(tmpdir(), 'rec34-files-'));
  });
  afterEach(async () => {
    await fs.rm(root, { recursive: true, force: true });
  });

  it.each([
    ['application/pdf', 'pdf', Buffer.from('%PDF-1.7\n')],
    ['image/png', 'png', Buffer.from('89504e470d0a1a0a', 'hex')],
    ['image/jpeg', 'jpg', Buffer.from('ffd8ff', 'hex')],
    ['image/webp', 'webp', Buffer.from('RIFFxxxxWEBP')],
    ['application/msword', 'doc', Buffer.from('d0cf11e0a1b11ae1', 'hex')],
    ['application/vnd.ms-excel', 'xls', Buffer.from('d0cf11e0a1b11ae1', 'hex')],
    [
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'docx',
      Buffer.from('504b0304', 'hex'),
    ],
    [
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'xlsx',
      Buffer.from('504b0304', 'hex'),
    ],
    ['application/zip', 'zip', Buffer.from('504b0506', 'hex')],
    ['text/plain', 'txt', Buffer.from('Texto sintético, español')],
  ])(
    'checks header plausibility for %s without trusting extension',
    (mime, ext, bytes) => {
      expect(file('nombre.exe', mime, bytes).originalName).toBe(
        'nombre.' + ext,
      );
      if (mime !== 'text/plain')
        expect(() =>
          file('falso.' + ext, mime, Buffer.from('<html>mal</html>')),
        ).toThrow(BadRequestException);
    },
  );

  it('rejects empty/oversized and unsupported uploads including binary plain text', () => {
    expect(() => file('empty.txt', 'text/plain', Buffer.alloc(0))).toThrow(
      BadRequestException,
    );
    expect(() =>
      file('big.txt', 'text/plain', Buffer.alloc(RECOVERY_FILE_LIMIT + 1)),
    ).toThrow(BadRequestException);
    expect(() =>
      file('active.html', 'text/html', Buffer.from('<html>')),
    ).toThrow(BadRequestException);
    expect(() =>
      file('binary.txt', 'text/plain', Buffer.from([0x00, 0x01])),
    ).toThrow(BadRequestException);
  });

  it('writes unique private files, reads only exact activity directory and rejects traversal/symlinks', async () => {
    const directory = recoveryAttachmentDirectory(8);
    const bytes = Buffer.from('Contenido propio');
    const staged = await stageRecoveryFile(
      root,
      directory,
      file('../taller.txt', 'text/plain', bytes),
    );
    expect(staged.filePath).toMatch(
      /^attachments\/activity-8\/[a-f0-9-]+\.txt$/,
    );
    expect(await readRecoveryFile(root, staged.filePath, [directory])).toEqual(
      bytes,
    );
    expect(
      await readRecoveryFile(root, staged.filePath.replaceAll('/', '\\'), [
        directory,
      ]),
    ).toEqual(bytes);
    await expect(
      readRecoveryFile(root, staged.filePath, [recoveryAttachmentDirectory(9)]),
    ).rejects.toThrow();
    await expect(
      readRecoveryFile(root, directory + '/../../' + staged.filePath, [
        directory,
      ]),
    ).rejects.toThrow();
    await expect(
      readRecoveryFile(root, staged.diskPath, [directory]),
    ).rejects.toThrow();
    const alias = path.join(root, directory, 'alias.txt');
    await fs.symlink(staged.diskPath, alias);
    await expect(
      readRecoveryFile(root, directory + '/alias.txt', [directory]),
    ).rejects.toThrow();
    const linked = path.join(root, 'attachments', 'activity-9');
    await fs.symlink(path.join(root, directory), linked);
    await expect(
      stageRecoveryFile(
        root,
        recoveryAttachmentDirectory(9),
        file('a.txt', 'text/plain', bytes),
      ),
    ).rejects.toThrow();
    await expect(
      readRecoveryFile(
        root,
        'attachments/activity-9/' + path.basename(staged.diskPath),
        [recoveryAttachmentDirectory(9)],
      ),
    ).rejects.toThrow();
    expect((await fs.stat(staged.diskPath)).mode & 0o777).toBe(0o600);
  });

  it('rejects oversized stored file or directory and preserves committed or uncertain publication', async () => {
    const directory = recoveryAttachmentDirectory(3);
    const staged = await stageRecoveryFile(
      root,
      directory,
      file('a.txt', 'text/plain', Buffer.from('prueba')),
    );
    await discardUnpublishedRecoveryFile(staged, () => Promise.resolve(true));
    expect(await fs.readFile(staged.diskPath, 'utf8')).toBe('prueba');
    await discardUnpublishedRecoveryFile(staged, () =>
      Promise.reject(new Error('DB unavailable')),
    );
    expect(await fs.readFile(staged.diskPath, 'utf8')).toBe('prueba');
    await discardUnpublishedRecoveryFile(staged, () => Promise.resolve(false));
    await expect(fs.stat(staged.diskPath)).rejects.toThrow();
    const big = path.join(root, directory, 'oversized.txt');
    await fs.writeFile(big, Buffer.alloc(RECOVERY_FILE_LIMIT + 1));
    await expect(
      readRecoveryFile(root, directory + '/oversized.txt', [directory]),
    ).rejects.toThrow();
    await fs.mkdir(path.join(root, directory, 'not-a-file'));
    await expect(
      readRecoveryFile(root, directory + '/not-a-file', [directory]),
    ).rejects.toThrow();
  });
});
