// Fields shared by the hand-kept registries (suspensions.json, exits.json).

import { z } from 'zod';

export const isoDay = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'expected YYYY-MM-DD')
  .refine((d) => {
    const t = Date.parse(`${d}T00:00:00Z`);
    return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === d;
  }, 'not a calendar date');
export const text = z.string().trim().min(1);

export const SourceSchema = z.strictObject({
  title: text,
  url: z.url({ protocol: /^https$/ }),
  date: isoDay,
});
