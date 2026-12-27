// Site display settings (not scoring: those live in packages/core/src/config.ts).

export const siteConfig = {
  /** From this share not lent (idle), the vault is flagged as cash in the list and on its page. */
  cashMarkerMinShare: 0.5,
  /** Rows shown before "Show all" in the long lists. */
  listRows: 50,
  /** Markets shown before "Show more" in each group of a vault page. */
  groupRows: 6,
  /** A registry entry checked longer ago than this shows its date. */
  recheckDays: 14,
} as const;
