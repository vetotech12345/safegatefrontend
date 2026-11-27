// Runtime shape checks for contract tests. A spec lists every field of a TS type (the compiler enforces that), so a
// field added to the type but not to the spec, or a response field missing / mistyped / undocumented, fails a test.
import type { FlatRef, Page, TimelineEvent } from '../api/types';

export type Rule =
  | 'string' | 'number' | 'boolean' | 'instant'
  | readonly string[]
  | { nullable: Rule }
  | { array: Rule }
  | { object: Record<string, Rule> };

export type Spec<T> = { [K in keyof T]-?: Rule };

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
// Array.isArray does not narrow readonly arrays out of a union, hence a guard.
const isEnumRule = (r: Rule): r is readonly string[] => Array.isArray(r);

/** Problems found in `value` (empty when it matches). */
export function shapeProblems(value: unknown, rule: Rule, path = '$'): string[] {
  if (typeof rule === 'string') {
    if (rule === 'instant') {
      return typeof value === 'string' && !Number.isNaN(Date.parse(value)) && value.includes('T')
        ? [] : [`${path}: expected an ISO-8601 instant, got ${JSON.stringify(value)}`];
    }
    return typeof value === rule ? [] : [`${path}: expected ${rule}, got ${JSON.stringify(value)}`];
  }
  if (isEnumRule(rule)) {
    return typeof value === 'string' && rule.includes(value) ? [] : [`${path}: expected one of ${rule.join('|')}, got ${JSON.stringify(value)}`];
  }
  if ('nullable' in rule) return value === null ? [] : shapeProblems(value, rule.nullable, path);
  if ('array' in rule) {
    if (!Array.isArray(value)) return [`${path}: expected an array`];
    return value.flatMap((v, i) => shapeProblems(v, rule.array, `${path}[${i}]`));
  }
  if (!isRecord(value)) return [`${path}: expected an object`];
  const spec = rule.object;
  const missing = Object.keys(spec).filter((k) => !(k in value)).map((k) => `${path}.${k}: missing`);
  const extra = Object.keys(value).filter((k) => !(k in spec)).map((k) => `${path}.${k}: not in the contract`);
  const wrong = Object.keys(spec).filter((k) => k in value).flatMap((k) => shapeProblems(value[k], spec[k], `${path}.${k}`));
  return [...missing, ...extra, ...wrong];
}

export const object = <T>(spec: Spec<T>): Rule => ({ object: spec });
export const nullable = (rule: Rule): Rule => ({ nullable: rule });
export const arrayOf = (rule: Rule): Rule => ({ array: rule });

// ---------------------------------------------------------------- shared shapes
export const flatRefRule = object<FlatRef>({ id: 'string', tower: 'string', wing: nullable('string'), number: 'string', label: 'string' });
export const timelineRule = object<TimelineEvent>({
  title: 'string', at: 'instant', actor: nullable('string'), status: nullable('string'), description: nullable('string'),
});

export function pageRule(item: Rule): Rule {
  return object<Page<unknown>>({
    content: arrayOf(item), number: 'number', size: 'number', totalElements: 'number', totalPages: 'number',
    first: 'boolean', last: 'boolean', numberOfElements: 'number', empty: 'boolean',
  });
}
