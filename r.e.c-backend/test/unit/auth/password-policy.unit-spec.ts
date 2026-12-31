import {
  assertNewPassword,
  verifyPassword,
} from '../../../src/auth/password-policy.util';
import * as bcrypt from 'bcryptjs';

describe('Password issuance and exact verification', () => {
  it('does not change printable spaces or Unicode and rejects aliases', async () => {
    const password = '  Sintética🙂 exacta  ';
    assertNewPassword(password);
    const hash = await bcrypt.hash(password, 4);
    expect(await verifyPassword(password, hash, true)).toBe(true);
    expect(await verifyPassword(password.trim(), hash, true)).toBe(false);
    expect(await verifyPassword(password + '\u0000', hash, true)).toBe(false);
  });
  it('checks the bcrypt byte limit on verification, not just issuance', async () => {
    const password = '🙂'.repeat(18);
    const hash = await bcrypt.hash(password, 4);
    expect(await bcrypt.compare(password + 'x', hash)).toBe(true);
    expect(await verifyPassword(password + 'x', hash, true)).toBe(false);
    expect(await verifyPassword(password, hash, true)).toBe(true);
    expect(() => assertNewPassword(password + 'x')).toThrow(/72 bytes/);
  });
  it.each([
    '      ',
    '            ',
    'Synthetic\u0000Test',
    'Synthetic\u007fTest',
    'Synthetic\u0085Test',
    'Synthetic\ud800Test',
  ])('rejects invalid new values', (password) => {
    expect(() => assertNewPassword(password)).toThrow();
  });
  it('legacy uses exactly the previous input normalization, but it never applies to newly issued secrets', async () => {
    const password = 'SyntheticLegacy123!';
    const hash = await bcrypt.hash(password, 4);
    const oldInput = ' ' + password + '\u0000 ';
    expect(await verifyPassword(oldInput, hash, false)).toBe(true);
    expect(await verifyPassword(oldInput, hash, true)).toBe(false);
  });
});
