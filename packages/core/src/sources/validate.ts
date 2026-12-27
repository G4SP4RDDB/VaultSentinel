// Zod helpers shared by sources. A row that fails validation is logged and counted, never silently dropped:
// the per-source IssueLog ends up in snapshot.sources[].note.

import type { z } from 'zod';

export class IssueLog {
  readonly items: string[] = [];
  constructor(public source: string) {}
  add(msg: string) {
    this.items.push(msg);
    console.warn(`[${this.source}] ${msg}`);
  }
  get count() {
    return this.items.length;
  }
  /** Compact text for SourceStatus.note (first few issues + count). */
  summary(max = 8): string | null {
    if (this.items.length === 0) return null;
    const head = this.items.slice(0, max).join(' | ');
    return this.items.length > max ? `${head} | ... (+${this.items.length - max} more)` : head;
  }
}

function zodMsg(err: z.ZodError): string {
  return err.issues
    .slice(0, 3)
    .map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`)
    .join('; ');
}

/** Validate a whole object response. Returns null (and logs) on failure. */
export function parseOne<S extends z.ZodTypeAny>(schema: S, data: unknown, log: IssueLog, ctx: string): z.infer<S> | null {
  const r = schema.safeParse(data);
  if (r.success) return r.data;
  log.add(`invalid response ${ctx}: ${zodMsg(r.error)}`);
  return null;
}

/** Validate rows one by one: valid rows are kept, each invalid row is logged with its index. */
export function parseRows<S extends z.ZodTypeAny>(schema: S, rows: unknown[], log: IssueLog, ctx: string): z.infer<S>[] {
  const out: z.infer<S>[] = [];
  rows.forEach((row, i) => {
    const r = schema.safeParse(row);
    if (r.success) out.push(r.data);
    else log.add(`invalid row ${ctx}[${i}] dropped: ${zodMsg(r.error)}`);
  });
  return out;
}

/**
 * Compile-time conformance: Zod output (the subset of fields we use) must be assignable to the
 * OpenAPI-generated type made deeply partial. A drift between the two fails `tsc`.
 */
export type DeepPartial<T> = T extends readonly (infer U)[]
  ? DeepPartial<U>[]
  : T extends object
    ? { [K in keyof T]?: DeepPartial<T[K]> }
    : T;
/** String enums are widened: we accept values added to an enum after the OpenAPI snapshot. */
export type Widen<T> = T extends string
  ? string
  : T extends readonly (infer U)[]
    ? Widen<U>[]
    : T extends object
      ? { [K in keyof T]: Widen<T[K]> }
      : T;
export type Conforms<Z extends DeepPartial<Widen<O>>, O> = Z;
