// Read-only wallet connection, in the header of every page. Asks the wallet for its address and nothing else:
// no signature, no transaction, no chain switch.
import { shortAddr } from '../lib/format.ts';
import { firstAccount, parseStored, type StoredWallet } from '../lib/positions.ts';

interface Provider {
  request(args: { method: string; params?: unknown[] }): Promise<unknown>;
  on?(event: string, fn: (x: unknown) => void): void;
  removeListener?(event: string, fn: (x: unknown) => void): void;
}
interface Wallet { name: string; icon: string; rdns: string | null; provider: Provider }

const KEY = 'mw-wallet';
const btn = document.getElementById('wallet-btn') as HTMLButtonElement;
const link = document.getElementById('wallet-link') as HTMLAnchorElement;
const pop = document.getElementById('wallet-pop') as HTMLElement;

/** Announced wallets (EIP-6963), by uuid. */
const announced = new Map<string, Wallet>();
const listeners: ((address: string | null) => void)[] = [];
let wallet: StoredWallet | null = read();
/** Provider of the connected wallet, once found. */
let bound: Provider | null = null;

function read(): StoredWallet | null {
  try { return parseStored(localStorage.getItem(KEY)); } catch { return null; }
}
function save(w: StoredWallet | null): boolean {
  try {
    if (w) localStorage.setItem(KEY, JSON.stringify(w));
    else localStorage.removeItem(KEY);
    return true;
  } catch {
    return false;
  }
}

const isProvider = (x: unknown): x is Provider => typeof x === 'object' && x !== null && typeof (x as Provider).request === 'function';
const injected = (): Provider | null => {
  const e = (window as { ethereum?: unknown }).ethereum;
  return isProvider(e) ? e : null;
};
const providerOf = (rdns: string | null): Provider | null =>
  rdns === null ? injected() : [...announced.values()].find((w) => w.rdns === rdns)?.provider ?? null;

function render() {
  btn.hidden = wallet !== null;
  link.hidden = wallet === null;
  link.textContent = wallet ? shortAddr(wallet.address) : '';
}

/** Changes the connected wallet everywhere on the page. */
function set(next: StoredWallet | null) {
  const changed = next?.address !== wallet?.address;
  wallet = next;
  render();
  attach();
  if (changed) for (const fn of listeners) fn(next?.address ?? null);
}

function onAccounts(accounts: unknown) {
  if (!wallet) return;
  const address = firstAccount(accounts);
  if (address === wallet.address) return;
  if (!address && !(Array.isArray(accounts) && accounts.length === 0)) return;
  const next = address ? { address, rdns: wallet.rdns } : null;
  save(next);
  set(next);
}

/** Follows the account of the connected wallet, as soon as its provider is there. */
function attach() {
  const p = wallet ? providerOf(wallet.rdns) : null;
  if (p === bound) return;
  bound?.removeListener?.('accountsChanged', onAccounts);
  bound = p;
  if (!p) return;
  p.on?.('accountsChanged', onAccounts);
  // Silent. A locked wallet returns no account: the known address is kept.
  p.request({ method: 'eth_accounts' }).then((a) => { if (bound === p && firstAccount(a)) onAccounts(a); }, () => { /* address kept */ });
}

function message(text: string) {
  const p = document.createElement('p');
  p.setAttribute('role', 'alert');
  p.textContent = text;
  if (!pop.matches(':popover-open')) pop.showPopover({ source: btn });
  pop.replaceChildren(p);
}

async function connect(w: Wallet) {
  pop.hidePopover();
  btn.disabled = true;
  let error = '';
  try {
    const address = firstAccount(await w.provider.request({ method: 'eth_requestAccounts' }));
    if (!address) throw new Error('no account');
    const next = { address, rdns: w.rdns };
    const here = link.hasAttribute('aria-current');
    if (save(next) || here) {
      set(next);
      if (!here) location.assign(link.href);
    } else error = 'This browser blocks site storage, which is needed to stay connected.';
  } catch (e) {
    const code = (e as { code?: unknown } | null)?.code;
    if (code === -32002) error = 'A connection request is already open. Open your wallet to answer it.';
    else if (code !== 4001) error = 'The wallet could not be connected.';
  }
  btn.disabled = false;
  if (error) message(error);
}

function choice(w: Wallet): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  if (w.icon.startsWith('data:image/')) {
    const img = document.createElement('img');
    img.className = 'logo';
    img.alt = '';
    img.src = w.icon;
    b.append(img);
  }
  const name = document.createElement('span');
  name.textContent = w.name;
  b.append(name);
  b.addEventListener('click', () => void connect(w));
  return b;
}

// The button opens the popover by itself (popovertarget), unless there is nothing to choose.
btn.addEventListener('click', (e) => {
  window.dispatchEvent(new Event('eip6963:requestProvider'));
  const list = [...announced.values()];
  const fallback = injected();
  if (list.length === 0 && fallback) list.push({ name: '', icon: '', rdns: null, provider: fallback });
  const [only] = list;
  if (only && list.length === 1) {
    e.preventDefault();
    void connect(only);
  } else if (only) {
    pop.replaceChildren(...list.map(choice));
  } else {
    const p = document.createElement('p');
    p.textContent = 'No wallet was found in this browser. Install a wallet extension, or open this site in the browser of a wallet app.';
    pop.replaceChildren(p);
  }
});

window.addEventListener('eip6963:announceProvider', (e) => {
  const { info, provider } = ((e as CustomEvent<unknown>).detail ?? {}) as { info?: Record<string, unknown>; provider?: unknown };
  const uuid = info?.['uuid'], name = info?.['name'], rdns = info?.['rdns'], icon = info?.['icon'];
  if (typeof uuid !== 'string' || typeof name !== 'string' || typeof rdns !== 'string' || rdns === '' || !isProvider(provider)) return;
  if (announced.has(uuid)) return;
  announced.set(uuid, { name, icon: typeof icon === 'string' ? icon : '', rdns, provider });
  attach();
});

// Another tab connected or disconnected, or the page comes back from the history cache.
window.addEventListener('storage', (e) => { if (e.key === KEY || e.key === null) set(read()); });
window.addEventListener('pageshow', (e) => { if (e.persisted) set(read()); });

/** Calls `fn` now and at every change of account; null when disconnected. */
export function onAddress(fn: (address: string | null) => void) {
  listeners.push(fn);
  fn(wallet?.address ?? null);
}

export function disconnect() {
  const p = bound;
  save(null);
  set(null);
  // Best effort: many wallets do not support it.
  p?.request({ method: 'wallet_revokePermissions', params: [{ eth_accounts: {} }] }).catch(() => { /* already disconnected here */ });
}

render();
window.dispatchEvent(new Event('eip6963:requestProvider'));
attach();
// window.ethereum may be injected late.
window.addEventListener('load', attach);
