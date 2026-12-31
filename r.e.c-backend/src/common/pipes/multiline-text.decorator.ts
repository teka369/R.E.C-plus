import 'reflect-metadata';

const MULTILINE_TEXT_FIELDS = Symbol('multiline-text-fields');

/** Opt-in only for top-level, validated DTO prose fields. This does not
 * bypass the sanitizer or allow arbitrary control characters/query input. */
export function MultilineText(): PropertyDecorator {
  return (target, propertyKey) => {
    const inherited = Reflect.getMetadata(MULTILINE_TEXT_FIELDS, target) as
      ReadonlySet<string | symbol> | undefined;
    Reflect.defineMetadata(
      MULTILINE_TEXT_FIELDS,
      new Set([...(inherited ?? []), propertyKey]),
      target,
    );
  };
}

export function multilineTextFields(
  metatype: object | undefined,
): ReadonlySet<string | symbol> | undefined {
  if (!metatype || typeof metatype !== 'function') return undefined;
  const prototype: unknown = (metatype as { prototype?: unknown }).prototype;
  if (!prototype || typeof prototype !== 'object') return undefined;
  return Reflect.getMetadata(MULTILINE_TEXT_FIELDS, prototype) as
    ReadonlySet<string | symbol> | undefined;
}
