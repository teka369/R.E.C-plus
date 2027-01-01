import { BadRequestException } from '@nestjs/common';
import { createRequestPipes } from '../../../src/common/pipes/request-pipes';
import { UpdateGroupInfoDto } from '../../../src/materials/dto/update-group-info.dto';

describe('Group info HTTP validation', () => {
  const validate = async (body: object) => {
    const metadata = { type: 'body' as const, metatype: UpdateGroupInfoDto };
    const [sanitize, validation] = createRequestPipes();
    return await validation.transform(
      sanitize.transform(body, metadata),
      metadata,
    );
  };

  it.each([
    { highlights: null },
    { links: null },
    { highlights: [42] },
    { links: [{ url: 'https://fixture.invalid' }] },
    { links: [null] },
    { highlights: 'not an array' },
    { highlights: Array.from({ length: 101 }, () => 'x') },
    { links: ['x'.repeat(2049)] },
    { highlights: ['x'.repeat(1001)] },
    { summary: 'x'.repeat(5001) },
    { metrics: [] },
    { metrics: [{ asistencia: 0 }] },
    { metrics: { asistencia: 101 } },
    { metrics: { promedio_general: -1 } },
    { metrics: { asistencia: '0' } },
    { metrics: { unexpected: 1 } },
  ])('rejects malformed or oversized input %#', async (body) => {
    await expect(validate(body)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('preserves omitted and explicit empty collections, numeric zero, and legacy null metrics no-op', async () => {
    expect(await validate({})).toMatchObject({
      highlights: undefined,
      links: undefined,
      metrics: undefined,
    });
    expect(
      await validate({ highlights: [], links: [], metrics: {} }),
    ).toMatchObject({
      highlights: [],
      links: [],
      metrics: {},
    });
    expect(
      await validate({ metrics: { asistencia: 0 }, highlights: ['Avance'] }),
    ).toMatchObject({
      metrics: { asistencia: 0 },
      highlights: ['Avance'],
    });
    expect(await validate({ metrics: null })).toMatchObject({ metrics: null });
  });
});
