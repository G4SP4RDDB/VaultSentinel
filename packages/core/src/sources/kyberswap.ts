// KyberSwap aggregator quotes, used to measure exit slippage of collateral into the loan asset.
// Gentle: one request at a time (RATE_LIMITS), header x-client-id with a generic id.
// Slippage(size) = 1 - (out/in at size) / (out/in at the ~1 000 $ reference quote).
// "No route" is a result (no_route), not an outage. If a live call fails, a cached quote younger
// than KYBER_STALE_MAX_MS is served as `stale`; otherwise `unavailable`.

import { z } from 'zod';
import type { ExitQuote } from '../types.js';
import { HttpClient, HostBlockedError } from './http.js';
import { CLIENT_ID, KYBER_BASE, KYBER_CHAIN_SLUG, KYBER_REFERENCE_USD, KYBER_SIZES_USD, KYBER_STALE_MAX_MS, TTL } from './config.js';
import { IssueLog, parseOne } from './validate.js';

const RouteResp = z.object({
  code: z.number(),
  message: z.string().optional(),
  data: z
    .object({ routeSummary: z.object({ amountIn: z.string().regex(/^\d+$/), amountOut: z.string().regex(/^\d+$/) }) })
    .nullable()
    .optional(),
});

type Raw = { kind: 'ok'; rate: number; stale: boolean } | { kind: 'no_route' } | { kind: 'unavailable' };

const NO_ROUTE = /route not found|no route|token not found|not enough liquidity|insufficient liquidity/i;

export interface QuoteRequest {
  chainId: number;
  tokenIn: string; // collateral
  tokenOut: string; // loan
  inDecimals: number;
  inPriceUsd: number;
  outDecimals: number;
  /** Cap for quote sizes: total collateral of the market, USD. */
  capUsd: number | null;
}

/** Integer amount string for `usd` worth of a token, from its USD price (no float exponent notation). */
export function amountFor(usd: number, priceUsd: number, decimals: number): string | null {
  if (!(priceUsd > 0) || !(usd > 0)) return null;
  const units = usd / priceUsd; // whole tokens
  // 15 significant digits are enough for a quote size.
  const [m, e] = units.toExponential(14).split('e') as [string, string];
  const digits = m.replace('.', '').replace('-', '');
  const exp = Number(e) - 14 + decimals;
  if (exp >= 0) return (digits + '0'.repeat(exp)).replace(/^0+(?=\d)/, '');
  const s = digits.slice(0, digits.length + exp);
  return s.length && BigInt(s) > 0n ? s.replace(/^0+(?=\d)/, '') : null;
}

export class KyberSwap {
  readonly log = new IssueLog('kyberswap');
  counts = { ok: 0, stale: 0, no_route: 0, unavailable: 0 };
  private disabled = false;
  constructor(private http: HttpClient) {}

  private async route(chainId: number, tokenIn: string, tokenOut: string, amountIn: string, inDec: number, outDec: number): Promise<Raw> {
    const slug = KYBER_CHAIN_SLUG[chainId];
    if (!slug) return { kind: 'unavailable' };
    const url = `${KYBER_BASE}/${slug}/api/v1/routes?tokenIn=${tokenIn}&tokenOut=${tokenOut}&amountIn=${amountIn}`;
    const toRate = (b: z.infer<typeof RouteResp>): Raw | null => {
      if (b.code === 0 && b.data?.routeSummary) {
        const ai = Number(b.data.routeSummary.amountIn) / 10 ** inDec;
        const ao = Number(b.data.routeSummary.amountOut) / 10 ** outDec;
        return ai > 0 ? { kind: 'ok', rate: ao / ai, stale: false } : null;
      }
      // 4009 "amountIn is greater than max allowed": this size cannot be sold -> a result, not an outage.
      if (b.code === 4009 || NO_ROUTE.test(b.message ?? '')) return { kind: 'no_route' };
      return null;
    };
    if (!this.disabled) {
      try {
        const r = await this.http.json(url, { ttlMs: TTL.kyber, kind: 'kyber', passStatuses: [400, 404, 422], headers: { 'x-client-id': CLIENT_ID } });
        const b = parseOne(RouteResp, r.data, this.log, `route ${chainId}:${tokenIn}->${tokenOut}`);
        if (b) {
          const v = toRate(b);
          if (v) return v;
          this.log.add(`code ${b.code} "${b.message ?? ''}" for ${chainId}:${tokenIn}->${tokenOut}`);
        }
      } catch (e) {
        if (e instanceof HostBlockedError) this.disabled = true;
        this.log.add(`${(e as Error).message.slice(0, 160)}`);
      }
    }
    // Fallback: any cached answer younger than 7 days.
    const c = this.http.readCache(url);
    if (c && c.status < 500 && Date.now() - c.fetchedAt < KYBER_STALE_MAX_MS) {
      const b = RouteResp.safeParse(c.data);
      if (b.success) {
        const v = toRate(b.data);
        if (v?.kind === 'ok') return { ...v, stale: true };
      }
    }
    return { kind: 'unavailable' };
  }

  /** Reference quote then each size (capped at capUsd, deduplicated). */
  async exitQuotes(q: QuoteRequest): Promise<ExitQuote[]> {
    const sizes = [...new Set(KYBER_SIZES_USD.map((s) => (q.capUsd != null ? Math.min(s, q.capUsd) : s)))].filter((s) => s > 0);
    const refAmt = amountFor(KYBER_REFERENCE_USD, q.inPriceUsd, q.inDecimals);
    const fail = (status: ExitQuote['status']) => sizes.map((sizeUsd) => ({ sizeUsd, slippage: null, status }));
    if (!refAmt) return fail('unavailable');
    const ref = await this.route(q.chainId, q.tokenIn, q.tokenOut, refAmt, q.inDecimals, q.outDecimals);
    if (ref.kind !== 'ok') {
      this.counts[ref.kind] += sizes.length;
      return fail(ref.kind);
    }
    const out: ExitQuote[] = [];
    for (const sizeUsd of sizes) {
      const amt = amountFor(sizeUsd, q.inPriceUsd, q.inDecimals);
      const r = amt ? await this.route(q.chainId, q.tokenIn, q.tokenOut, amt, q.inDecimals, q.outDecimals) : ({ kind: 'unavailable' } as Raw);
      if (r.kind === 'ok') {
        const status = r.stale || ref.stale ? 'stale' : 'ok';
        this.counts[status]++;
        out.push({ sizeUsd, slippage: 1 - r.rate / ref.rate, status });
      } else {
        this.counts[r.kind]++;
        out.push({ sizeUsd, slippage: null, status: r.kind });
      }
    }
    return out;
  }
}
