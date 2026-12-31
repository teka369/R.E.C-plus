import { ArgumentMetadata, BadRequestException } from '@nestjs/common';
import { SanitizeInputPipe } from '../../../../src/common/pipes/sanitize-input.pipe';
import { CreateSyllabusDto } from '../../../../src/materials/dto/create-syllabus.dto';
import { UpdateSyllabusDto } from '../../../../src/materials/dto/update-syllabus.dto';

describe('SanitizeInputPipe', () => {
  const pipe = new SanitizeInputPipe();
  const bodyMeta: ArgumentMetadata = {
    type: 'body',
    metatype: Object,
    data: '',
  };

  it('debe recortar cadenas y limpiar caracteres de control', () => {
    const input = { nombre: '  Ana\u0000  ' };
    const output = pipe.transform(input, bodyMeta) as { nombre: string };
    expect(output.nombre).toBe('Ana');
  });

  it('debe lanzar error con claves peligrosas', () => {
    const input = { constructor: { polluted: true } };
    expect(() => pipe.transform(input, bodyMeta)).toThrow(BadRequestException);
  });

  it('retains intended syllabus line breaks and tabs only in explicitly annotated body fields', () => {
    const input = {
      content: '  ## Objetivos\r\nLínea 1\tTexto\u0000\rLínea 2\u007f  ',
      title: 'Título\nSin\tControles\u0000',
      nested: { content: 'a\nb' },
    };
    for (const metatype of [CreateSyllabusDto, UpdateSyllabusDto]) {
      expect(pipe.transform(input, { ...bodyMeta, metatype })).toEqual({
        content: '## Objetivos\nLínea 1\tTexto\nLínea 2',
        title: 'TítuloSinControles',
        nested: { content: 'ab' },
      });
      expect(
        pipe.transform(
          { content: 'a\nb' },
          { ...bodyMeta, metatype, type: 'query' },
        ),
      ).toEqual({ content: 'ab' });
      expect(() =>
        pipe.transform(
          {
            content: JSON.parse('{"__proto__": {"polluted": true}}') as unknown,
          },
          { ...bodyMeta, metatype },
        ),
      ).toThrow(BadRequestException);
    }
    expect(pipe.transform({ content: 'a\nb' }, bodyMeta)).toEqual({
      content: 'ab',
    });
  });

  it('preserves only string credential leaves in body, including nested arrays, not query', () => {
    const secret = '  a b\u0000 c  ';
    const input = {
      password: secret,
      name: secret,
      secretarias: [
        {
          currentPassword: secret,
          newPassword: secret,
          confirmPassword: secret,
        },
      ],
    };
    expect(pipe.transform(input, bodyMeta)).toEqual({
      password: secret,
      name: 'a b c',
      secretarias: input.secretarias,
    });
    expect(pipe.transform(secret, { ...bodyMeta, data: 'password' })).toBe(
      secret,
    );
    expect(
      pipe.transform(secret, { ...bodyMeta, type: 'query', data: 'password' }),
    ).toBe('a b c');
    expect(pipe.transform([{ password: secret }], bodyMeta)).toEqual([
      { password: secret },
    ]);
    expect(pipe.transform(input, { ...bodyMeta, type: 'query' })).toEqual({
      password: 'a b c',
      name: 'a b c',
      secretarias: [
        {
          currentPassword: 'a b c',
          newPassword: 'a b c',
          confirmPassword: 'a b c',
        },
      ],
    });
    expect(() =>
      pipe.transform(
        JSON.parse('[{"password":{"constructor":{}}}]') as unknown,
        bodyMeta,
      ),
    ).toThrow(BadRequestException);
  });

  it('debe preservar payload en params', () => {
    const output = pipe.transform('   10   ', {
      type: 'param',
      metatype: String,
      data: 'id',
    });
    expect(output).toBe('   10   ');
  });
});
