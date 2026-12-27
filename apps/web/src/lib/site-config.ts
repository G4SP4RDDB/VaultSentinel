// Site display settings (not scoring: those live in packages/core/src/config.ts).

export const siteConfig = {
  /** From this share not lent (idle), the vault is flagged "x% in cash" in the list and on its page. */
  cashMarkerMinShare: 0.5,
  /** Default sort of the vault list. TVL descending: sorting by score would put small or empty vaults first, which would read as a recommendation. */
  defaultSort: 'tvl:desc',
} as const;
