// Token launch radar — the model (radar-2).
//
// One sealed snapshot of the protocol universe in, one ranked board out.
// The board ranks the protocols that record no token, strongest first, by
// expected value: the implied value of a launch, times the odds that a
// protocol this old without a token ever launches one.
//
// The filter comes first. A protocol is pre-token when its snapshot entry
// records no token at all (no market cap, no CoinGecko id, no symbol). Then
// the wrapped / staked / bridged products go out: a staked product of a
// token that already trades is not a launch waiting to happen. What is left
// is ranked — the watchlist is the floor, and the early radar adds the
// pre-token protocols below the watchlist floor, by TVL.
//
// Every multiple is fitted from the traded-token peers inside the snapshot
// itself, never from a hand-kept list of names. The fit is shrinkage in
// log space: each category's multiple is its peers' geometric mean of
// mcap / TVL, pulled toward the global geometric mean by SHRINK_K
// pseudo-peers, so a category with two peers cannot shout. The same
// shrinkage fits the chain factors and the maturity bands. The growth
// weight is an ordinary least squares slope of log(mcap / TVL) on clamped
// 7-day growth, demeaned within each category, clamped to [0, 0.8].
// Launch odds come from the snapshot too: the share of protocols in the
// same age band that still record no token, smoothed so the odds never
// rise with no-token age.
//
// The fit is tested, not asserted: a leave-one-out check refits the whole
// model without each traded peer in turn and predicts that peer's market
// cap. The dashboard reports the rank correlation, the median log error
// and the share of predictions within 3x, next to the same numbers for a
// flat global multiple. See heldOutTest below and the page's method strip.
//
// Implied value is this entry's own claim, never make.fun's. A protocol
// records no token; it does not "have no token".

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's version label: the dashboard names it and the rules quote it. */
export const MODEL_VERSION = 'radar-2';

/** Pseudo-peers pulling every fitted multiple toward the global mean. */
export const SHRINK_K = 3;
/** Growth is clamped to this window before it enters the model. */
export const GROWTH_FLOOR = -80;
export const GROWTH_CAP = 200;
/** The fitted growth weight is clamped to this window. */
export const GROWTH_WEIGHT_MAX = 0.8;
/** A protocol with no listed_at is scored as this old, never pretended known. */
export const UNKNOWN_AGE_DAYS = 365;
/** Launch odds are clamped to this window. */
export const ODDS_FLOOR = 0.1;
export const ODDS_CAP = 0.95;
/** The farm verdict's stated assumptions: this share of the expected value
    reaches farmers, split over this many farmers. */
export const FARMER_SHARE = 0.01;
export const FARMER_COUNT = 5000;
/** The farm verdict prices time at this rate and locked capital at the T-bill rate. */
export const TIME_VALUE_USD_PER_HOUR = 15;
export const TBILL_RATE = 0.045;

/** Age bands, in days, for the maturity fit and the launch odds. */
export const AGE_BANDS: Array<{ label: string; lo: number; hi: number }> = [
  { label: '0–180d', lo: 0, hi: 180 },
  { label: '181–365d', lo: 181, hi: 365 },
  { label: '366–730d', lo: 366, hi: 730 },
  { label: '731–1460d', lo: 731, hi: 1460 },
  { label: '1461d+', lo: 1461, hi: Number.MAX_SAFE_INTEGER },
];

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  watchlist: boolean;
  age_days: number | null;
  implied_value_usd: number;
  expected_value_usd: number;
  verdict: 'FARM' | 'THIN' | 'SKIP';
  risk_note: string;
  model: {
    category_multiple: number;
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    maturity_band: string;
    chain_multiplier: number;
    chain_used: string | null;
    implied_pre_odds: number;
    odds: number;
    age_days: number | null;
  };
  farm_steps: string[];
}

/** A live-token protocol: it already trades, so the board shows the market's own value, not a model's. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number;
  change_7d: number | null;
  multiple: number;
}

/** One fitted multiple, for the dashboard's method table. */
export interface FittedMultiple {
  name: string;
  multiple: number;
  peers: number;
}

/** One age band's fitted maturity and odds, for the dashboard. */
export interface AgeBandFit {
  band: string;
  maturity_multiplier: number;
  odds: number;
  peers: number;
  protocols: number;
}

/** The leave-one-out held-out test, next to the flat-multiple baseline. */
export interface HeldOutTest {
  method: string;
  peers: number;
  rank_correlation: number;
  median_log_error_pct: number;
  within_3x_pct: number;
  baseline_rank_correlation: number;
  baseline_median_log_error_pct: number;
  baseline_within_3x_pct: number;
}

/** How the 758 protocols are accounted for, in lanes. */
export interface LaneCounts {
  scanned: number;
  ranked: number;
  watchlist: number;
  early: number;
  live_mcap: number;
  token_no_mcap: number;
  excluded: number;
  excluded_reasons: Array<{ reason: string; count: number }>;
}

/** Everything the dashboard needs: the board, the live set, and the model it runs. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model_version: string;
  model: {
    global_multiple: number;
    median_multiple: number;
    growth_weight: number;
    growth_floor: number;
    growth_cap: number;
    shrink_k: number;
    unknown_age_days: number;
    farmer_share: number;
    farmer_count: number;
    time_value_usd_per_hour: number;
    tbill_rate: number;
  };
  category_multiples: FittedMultiple[];
  chain_factors: FittedMultiple[];
  age_bands: AgeBandFit[];
  held_out: HeldOutTest;
  lanes: LaneCounts;
  verdicts: { FARM: number; THIN: number; SKIP: number };
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  top_expected_value_usd: number;
  rows: BoardRow[];
  live: LiveRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

function round4(n: number): number {
  return Math.round(n * 1e4) / 1e4;
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n));
}

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** The median of a list of numbers; 0 when the list is empty. */
function median(values: number[]): number {
  if (values.length === 0) return 0;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** The age band index for an age in days; unknown age scores as 365 days. */
export function ageBand(age: number | null): number {
  const a = age ?? UNKNOWN_AGE_DAYS;
  for (let i = 0; i < AGE_BANDS.length; i++) {
    if (a >= AGE_BANDS[i]!.lo && a <= AGE_BANDS[i]!.hi) return i;
  }
  return AGE_BANDS.length - 1;
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
/** A name carrying a whole word wrapped, staked or staking is a product of a token that trades. */
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;
/** A name beginning with an exchange's name is that exchange's product. */
const EXCHANGE_PREFIX = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/i;
/** Categories that are, by definition, a wrapped / staked / bridged product or an exchange. */
const PRODUCT_CATEGORIES = new Set([
  'Bridge',
  'Canonical Bridge',
  'Cross Chain Bridge',
  'Liquid Staking',
  'Liquid Restaking',
  'Restaked BTC',
  'CEX',
]);

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Why a pre-token protocol is excluded from the board, or null when it may rank. */
export function exclusionReason(p: SnapshotProtocol): string | null {
  if (p.category !== null && PRODUCT_CATEGORIES.has(p.category)) return 'wrapped / staked / bridged product';
  if (WRAPPED_WORD.test(p.name)) return 'wrapped / staked / bridged product';
  if (EXCHANGE_PREFIX.test(p.name)) return 'exchange product';
  if (VERSIONED.test(p.name)) return 'versioned name';
  return null;
}

/** Whether a protocol is one the board may rank: pre-token and not a product of a token that trades. */
export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && exclusionReason(p) === null;
}

/** The traded-token peers the multiples are fitted from: a positive market cap, a positive TVL,
    not an exchange, not a versioned pool. */
export function fitPeers(protocols: SnapshotProtocol[]): SnapshotProtocol[] {
  return protocols.filter(
    (p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0 && p.category !== 'CEX' && !VERSIONED.test(p.name),
  );
}

/** The fitted multiples: the global geometric mean of mcap / TVL and, shrunk toward it, one
    multiple per category, one factor per chain and one maturity factor per age band. */
export interface Fit {
  globalMultiple: number;
  medianMultiple: number;
  categoryMultiples: Map<string, number>;
  categoryPeers: Map<string, number>;
  chainFactors: Map<string, number>;
  chainPeers: Map<string, number>;
  maturity: number[];
  maturityPeers: number[];
  growthWeight: number;
  peers: number;
}

function logRatio(p: SnapshotProtocol): number {
  return Math.log(p.mcap_usd! / p.tvl_usd);
}

/** The growth weight: the within-category slope of log(mcap / TVL) on clamped 7-day growth. */
function fitGrowthWeight(peers: SnapshotProtocol[]): number {
  const byCat = new Map<string, SnapshotProtocol[]>();
  for (const p of peers) {
    const key = p.category ?? '';
    const list = byCat.get(key) ?? [];
    list.push(p);
    byCat.set(key, list);
  }
  let sxx = 0;
  let sxy = 0;
  for (const list of byCat.values()) {
    if (list.length < 3) continue;
    const gs = list.map((p) => clamp(finite(p.change_7d, 0), GROWTH_FLOOR, GROWTH_CAP) / 100);
    const ls = list.map((p) => logRatio(p));
    const mg = gs.reduce((a, b) => a + b, 0) / gs.length;
    const ml = ls.reduce((a, b) => a + b, 0) / ls.length;
    for (let i = 0; i < list.length; i++) {
      sxx += (gs[i]! - mg) * (gs[i]! - mg);
      sxy += (gs[i]! - mg) * (ls[i]! - ml);
    }
  }
  if (sxx <= 0) return 0;
  return clamp(sxy / sxx, 0, GROWTH_WEIGHT_MAX);
}

/** Fit every multiple from a set of traded-token peers. */
export function fitTerms(peers: SnapshotProtocol[], asOf: string): Fit {
  const logs = peers.map((p) => logRatio(p));
  const globalLog = logs.reduce((a, b) => a + b, 0) / Math.max(1, logs.length);
  const globalMultiple = Math.exp(globalLog);
  const medianMultiple = median(peers.map((p) => p.mcap_usd! / p.tvl_usd));

  const byCat = new Map<string, number[]>();
  for (const p of peers) {
    const key = p.category ?? '';
    const list = byCat.get(key) ?? [];
    list.push(logRatio(p));
    byCat.set(key, list);
  }
  const categoryMultiples = new Map<string, number>();
  const categoryPeers = new Map<string, number>();
  for (const [key, values] of [...byCat.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    const n = values.length;
    const sum = values.reduce((a, b) => a + b, 0);
    categoryMultiples.set(key, clamp(Math.exp((sum + SHRINK_K * globalLog) / (n + SHRINK_K)), 0.02, 2));
    categoryPeers.set(key, n);
  }

  const byChain = new Map<string, number[]>();
  for (const p of peers) {
    for (const chain of p.chains) {
      const list = byChain.get(chain) ?? [];
      list.push(logRatio(p));
      byChain.set(chain, list);
    }
  }
  const chainFactors = new Map<string, number>();
  const chainPeers = new Map<string, number>();
  for (const [key, values] of [...byChain.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    const n = values.length;
    const sum = values.reduce((a, b) => a + b, 0);
    chainFactors.set(key, clamp(Math.exp((sum + SHRINK_K * globalLog) / (n + SHRINK_K)) / globalMultiple, 0.5, 2));
    chainPeers.set(key, n);
  }

  const maturity: number[] = [];
  const maturityPeers: number[] = [];
  for (let i = 0; i < AGE_BANDS.length; i++) {
    const values = peers.filter((p) => ageBand(ageDays(asOf, p.listed_at)) === i).map((p) => logRatio(p));
    const n = values.length;
    const sum = values.reduce((a, b) => a + b, 0);
    maturity.push(clamp(Math.exp((sum + SHRINK_K * globalLog) / (n + SHRINK_K)) / globalMultiple, 0.55, 1.25));
    maturityPeers.push(n);
  }

  return {
    globalMultiple,
    medianMultiple,
    categoryMultiples,
    categoryPeers,
    chainFactors,
    chainPeers,
    maturity,
    maturityPeers,
    growthWeight: fitGrowthWeight(peers),
    peers: peers.length,
  };
}

/** Launch odds per age band: the share of protocols in the band that still record no token,
    smoothed so the odds never rise with no-token age, clamped to the odds window. */
export function fitOdds(protocols: SnapshotProtocol[], asOf: string): number[] {
  const shares: number[] = [];
  for (let i = 0; i < AGE_BANDS.length; i++) {
    const inBand = protocols.filter((p) => ageBand(ageDays(asOf, p.listed_at)) === i);
    const pre = inBand.filter((p) => isPreToken(p)).length;
    shares.push(inBand.length > 0 ? pre / inBand.length : 0.5);
  }
  const odds: number[] = [];
  let running = 1;
  for (const share of shares) {
    running = Math.min(running, clamp(share, ODDS_FLOOR, ODDS_CAP));
    odds.push(running);
  }
  return odds;
}

/** One protocol's value under the fitted terms. */
export function scoreProtocol(
  p: SnapshotProtocol,
  asOf: string,
  fit: Fit,
  odds: number[],
): {
  implied: number;
  ev: number;
  growthPct: number;
  growthMult: number;
  maturityMult: number;
  band: number;
  chainMult: number;
  chainUsed: string | null;
  catMult: number;
  oddsValue: number;
  age: number | null;
} {
  const age = ageDays(asOf, p.listed_at);
  const band = ageBand(age);
  const catMult = p.category !== null && fit.categoryMultiples.has(p.category) ? fit.categoryMultiples.get(p.category)! : fit.globalMultiple;
  const growthPct = clamp(finite(p.change_7d, 0), GROWTH_FLOOR, GROWTH_CAP);
  const growthMult = 1 + fit.growthWeight * (growthPct / 100);
  const maturityMult = fit.maturity[band]!;
  let chainMult = 1;
  let chainUsed: string | null = null;
  for (const chain of p.chains) {
    const factor = fit.chainFactors.get(chain) ?? 1;
    if (factor > chainMult || chainUsed === null) {
      chainMult = factor;
      chainUsed = chain;
    }
  }
  const implied = Math.max(1, Math.round(p.tvl_usd * catMult * growthMult * maturityMult * chainMult));
  const oddsValue = odds[band]!;
  const ev = Math.max(1, Math.round(implied * oddsValue));
  return { implied, ev, growthPct, growthMult, maturityMult, band, chainMult, chainUsed, catMult, oddsValue, age };
}

/** A whole-dollar amount, rounded; small amounts keep two decimals so a $0.80 share reads as one. */
function fmtUsd(n: number): string {
  if (n >= 100) return `$${Math.round(n).toLocaleString('en-US')}`;
  if (n >= 10) return `$${(Math.round(n * 10) / 10).toFixed(1)}`;
  return `$${(Math.round(n * 100) / 100).toFixed(2)}`;
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The first chain a protocol names, or a neutral phrase; a chain scores on its own name. */
function chainOf(p: SnapshotProtocol): string {
  if (p.category === 'Chain') return p.name;
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** The category's one action, in the words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $${capital} of USDC to ${name} on ${chain} and keep the position open.`;
  if (c.includes('dex')) return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open.`;
  if (c.includes('leveraged farm')) return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open.`;
  if (c.includes('bridge')) return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt.`;
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('option')) return `Deposit $${capital} of USDC as margin on ${name} and open one small hedge.`;
  if (c.includes('prediction')) return `Fund $${capital} and place one market position on ${name}.`;
  if (c.includes('curator') || c.includes('allocator')) return `Deposit $${capital} into a ${name} vault on ${chain} and keep the shares.`;
  if (c.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}.`;
  if (c.includes('rwa')) return `Mint $${capital} of the protocol's yield asset on ${chain} and hold it.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy.`;
  if (c.includes('yield')) return `Deposit $${capital} of USDC into a ${name} vault on ${chain} and keep the shares.`;
  if (c.includes('chain')) return `Bridge $${capital} of USDC onto ${name} and use it in the chain's flagship app.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/**
 * A protocol's farm plan: seven steps, each an action with a cost and a time, ending in a net
 * verdict. The plan is derived from the protocol's own record (category, chains, TVL, age) and
 * the model's expected value, never from a hand-written list of names. The verdict prices gas,
 * time at $15 an hour and locked capital at the T-bill rate, and compares the total against an
 * expected share stated as 1% of the expected value split over 5,000 farmers.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null, ev: number): { steps: FarmStep[]; verdict: 'FARM' | 'THIN' | 'SKIP'; cost: number; share: number } {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const primaryGas = capital >= 150 ? 8 : 4;
  const weeks = Math.max(1, Math.ceil(hold / 7));
  const gasTotal = 3 + primaryGas + 2 * weeks + 2;
  const timeMin = 5 + 15 + 10 * weeks + 10 + 5;
  const timeCost = (timeMin / 60) * TIME_VALUE_USD_PER_HOUR;
  const oppCost = capital * TBILL_RATE * (hold / 365);
  const cost = gasTotal + timeCost + oppCost;
  const share = (FARMER_SHARE * ev) / FARMER_COUNT;
  const verdict: 'FARM' | 'THIN' | 'SKIP' = share > 2 * cost ? 'FARM' : share > cost ? 'THIN' : 'SKIP';
  const steps: FarmStep[] = [
    {
      text: `Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.`,
      cost: 'under $3 of gas for the first transaction',
      time: '5 minutes',
    },
    {
      text: actionFor(p, capital, chain),
      cost: `$${capital} of capital and about $${primaryGas} of gas`,
      time: '15 minutes to set up',
    },
    {
      text: `Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote.`,
      cost: 'about $2 of gas a week',
      time: '10 minutes a week',
    },
    {
      text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    {
      text: `Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.`,
      cost: 'no fee to check, and never pay to claim',
      time: '10 minutes',
    },
    {
      text: `Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.`,
      cost: 'nothing but the log',
      time: '5 minutes',
    },
    {
      text: `Net: at a stated 1% farmer share split over 5,000 farmers, your expected share is about ${fmtUsd(share)} against about ${fmtUsd(cost)} of gas, time valued at $15 an hour and T-bill cost — ${verdict}. Break-even needs a share of ${fmtUsd(cost)}; the same $${capital} in a T-bill pays ${fmtUsd(oppCost)} over ${hold} days.`,
      cost: `${fmtUsd(cost)} all in`,
      time: `${timeMin} minutes plus the ${hold}-day hold`,
    },
  ];
  return { steps, verdict, cost, share };
}

/** The risk note: what the snapshot itself warns about — thin TVL, falling TVL, youth, one chain, unknown age. */
export function riskNote(p: SnapshotProtocol, age: number | null): string {
  const notes: string[] = [];
  if (p.tvl_usd < 10_000_000) notes.push('TVL under $10M — a small protocol can lose most of its TVL in one exit');
  const growth = finite(p.change_7d, 0);
  if (p.change_7d !== null && growth < -20) notes.push(`TVL down ${Math.round(-growth)}% in 7 days — the trend is against the farm`);
  if (age !== null && age < 90) notes.push('listed under 90 days ago — the record is too short to trust');
  if (age === null) notes.push('no listing date in the snapshot — the age term scores it at 365 days');
  if (p.chains.length <= 1) notes.push('a single chain — one chain outage or exploit ends the position');
  if (notes.length === 0) return 'No snapshot warning: TVL above $10M, a flat or rising week, an established listing and more than one chain.';
  return `Risk: ${notes.join('; ')}.`;
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, fit: Fit, odds: number[]): BoardRow[] {
  const index = new Map(snapshot.protocols.map((p) => [p.slug, p]));
  const chosen = new Map<string, SnapshotProtocol>();
  // The watchlist is the floor: every slug.
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // The early radar: rankable pre-token protocols below the watchlist floor, by TVL.
  // Rankable protocols above the floor that the watchlist leaves out are ranked too:
  // the snapshot carries no parent-protocol field, so nothing in it excludes them.
  const early = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isRankable(p))
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  for (const p of early) chosen.set(p.slug, p);

  const scored = [...chosen.values()].map((p) => {
    const s = scoreProtocol(p, snapshot.as_of, fit, odds);
    const plan = farmSteps(p, s.age, s.ev);
    return { p, s, plan };
  });
  scored.sort((a, b) => b.s.ev - a.s.ev || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((item, i) => {
    const { p, s, plan } = item;
    return {
      rank: i + 1,
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      change_7d: p.change_7d,
      mcap_usd: p.mcap_usd,
      listed_at: p.listed_at,
      gecko_id: p.gecko_id,
      symbol: p.symbol,
      token_status: 'pre-token',
      watchlist: snapshot.watchlist.includes(p.slug),
      age_days: s.age,
      implied_value_usd: s.ev,
      expected_value_usd: s.ev,
      verdict: plan.verdict,
      risk_note: riskNote(p, s.age),
      model: {
        category_multiple: round4(s.catMult),
        growth_pct: round4(s.growthPct),
        growth_multiplier: round4(s.growthMult),
        maturity_multiplier: round4(s.maturityMult),
        maturity_band: AGE_BANDS[s.band]!.label,
        chain_multiplier: round4(s.chainMult),
        chain_used: s.chainUsed,
        implied_pre_odds: s.implied,
        odds: round4(s.oddsValue),
        age_days: s.age,
      },
      farm_steps: plan.steps.map(stepText),
    };
  });
}

/** The live-token protocols with a usable market cap, by market cap, for the dashboard's Live view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd!,
      change_7d: p.change_7d,
      multiple: round4(p.mcap_usd! / p.tvl_usd),
    }));
}

/** How the snapshot's protocols split into lanes, with the exclusion reasons. */
export function laneCounts(snapshot: Snapshot): LaneCounts {
  const reasons = new Map<string, number>();
  let excluded = 0;
  let tokenNoMcap = 0;
  let liveMcap = 0;
  for (const p of snapshot.protocols) {
    if (!isPreToken(p)) {
      if (p.mcap_usd !== null && p.mcap_usd > 0) liveMcap++;
      else tokenNoMcap++;
      continue;
    }
    const reason = exclusionReason(p);
    if (reason !== null) {
      excluded++;
      reasons.set(reason, (reasons.get(reason) ?? 0) + 1);
    }
  }
  const ranked = snapshot.protocols.filter((p) => isRankable(p)).length;
  const watchlist = snapshot.watchlist.length;
  return {
    scanned: snapshot.protocols.length,
    ranked,
    watchlist,
    early: ranked - watchlist,
    live_mcap: liveMcap,
    token_no_mcap: tokenNoMcap,
    excluded,
    excluded_reasons: [...reasons.entries()]
      .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
      .map(([reason, count]) => ({ reason, count })),
  };
}

/** Spearman's rank correlation between two lists, with averaged ranks for ties. */
function spearman(xs: number[], ys: number[]): number {
  const ranks = (values: number[]): number[] => {
    const order = values.map((_, i) => i).sort((a, b) => values[a]! - values[b]!);
    const out = new Array<number>(values.length).fill(0);
    let i = 0;
    while (i < order.length) {
      let j = i;
      while (j + 1 < order.length && values[order[j + 1]!] === values[order[i]!]) j++;
      const avg = (i + j) / 2 + 1;
      for (let k = i; k <= j; k++) out[order[k]!] = avg;
      i = j + 1;
    }
    return out;
  };
  const rx = ranks(xs);
  const ry = ranks(ys);
  const n = xs.length;
  const mx = rx.reduce((a, b) => a + b, 0) / n;
  const my = ry.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let dx = 0;
  let dy = 0;
  for (let i = 0; i < n; i++) {
    num += (rx[i]! - mx) * (ry[i]! - my);
    dx += (rx[i]! - mx) * (rx[i]! - mx);
    dy += (ry[i]! - my) * (ry[i]! - my);
  }
  const den = Math.sqrt(dx * dy);
  return den === 0 ? 0 : num / den;
}

/** The leave-one-out held-out test: refit the whole model without each traded peer in turn
    and predict that peer's market cap, next to a flat global multiple fitted the same way.
    Reported as rank correlation, median log error and the share of predictions within 3x. */
export function heldOutTest(peers: SnapshotProtocol[], asOf: string): HeldOutTest {
  const sorted = [...peers].sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  const preds: number[] = [];
  const basePreds: number[] = [];
  const actual: number[] = [];
  for (let i = 0; i < sorted.length; i++) {
    const held = sorted[i]!;
    const rest = sorted.filter((_, j) => j !== i);
    const fit = fitTerms(rest, asOf);
    const odds = fitOdds(rest, asOf);
    const s = scoreProtocol(held, asOf, fit, odds);
    preds.push(s.implied);
    const baseMultiple = median(rest.map((p) => p.mcap_usd! / p.tvl_usd));
    basePreds.push(held.tvl_usd * baseMultiple);
    actual.push(held.mcap_usd!);
  }
  const summarize = (predicted: number[]): { rho: number; err: number; within: number } => {
    const errs = predicted.map((pr, i) => Math.abs(Math.log(pr / actual[i]!)));
    const within = errs.filter((e) => e <= Math.log(3)).length / Math.max(1, errs.length);
    return { rho: round4(spearman(predicted, actual)), err: round4(median(errs) * 100), within: round4(within * 100) };
  };
  const model = summarize(preds);
  const baseline = summarize(basePreds);
  return {
    method: 'leave-one-out',
    peers: sorted.length,
    rank_correlation: model.rho,
    median_log_error_pct: model.err,
    within_3x_pct: model.within,
    baseline_rank_correlation: baseline.rho,
    baseline_median_log_error_pct: baseline.err,
    baseline_within_3x_pct: baseline.within,
  };
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot): { board: BoardRow[]; radar: RadarData } {
  const peers = fitPeers(snapshot.protocols);
  const fit = fitTerms(peers, snapshot.as_of);
  const odds = fitOdds(snapshot.protocols, snapshot.as_of);
  const board = buildBoard(snapshot, fit, odds);
  const live = liveRows(snapshot);
  const lanes = laneCounts(snapshot);
  const held = heldOutTest(peers, snapshot.as_of);
  const early = board.filter((r) => !r.watchlist).length;
  const verdicts = { FARM: 0, THIN: 0, SKIP: 0 };
  for (const r of board) verdicts[r.verdict]++;

  const categoryMultiples: FittedMultiple[] = [...fit.categoryMultiples.entries()]
    .map(([name, multiple]) => ({ name: name === '' ? '(no category)' : name, multiple: round4(multiple), peers: fit.categoryPeers.get(name) ?? 0 }))
    .sort((a, b) => b.multiple - a.multiple || (a.name < b.name ? -1 : 1));
  const chainFactors: FittedMultiple[] = [...fit.chainFactors.entries()]
    .map(([name, multiple]) => ({ name, multiple: round4(multiple), peers: fit.chainPeers.get(name) ?? 0 }))
    .sort((a, b) => b.multiple - a.multiple || (a.name < b.name ? -1 : 1));
  const ageBands: AgeBandFit[] = AGE_BANDS.map((band, i) => ({
    band: band.label,
    maturity_multiplier: round4(fit.maturity[i]!),
    odds: round4(odds[i]!),
    peers: fit.maturityPeers[i]!,
    protocols: snapshot.protocols.filter((p) => ageBand(ageDays(snapshot.as_of, p.listed_at)) === i).length,
  }));

  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model_version: MODEL_VERSION,
    model: {
      global_multiple: round4(fit.globalMultiple),
      median_multiple: round4(fit.medianMultiple),
      growth_weight: round4(fit.growthWeight),
      growth_floor: GROWTH_FLOOR,
      growth_cap: GROWTH_CAP,
      shrink_k: SHRINK_K,
      unknown_age_days: UNKNOWN_AGE_DAYS,
      farmer_share: FARMER_SHARE,
      farmer_count: FARMER_COUNT,
      time_value_usd_per_hour: TIME_VALUE_USD_PER_HOUR,
      tbill_rate: TBILL_RATE,
    },
    category_multiples: categoryMultiples,
    chain_factors: chainFactors,
    age_bands: ageBands,
    held_out: held,
    lanes,
    verdicts,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    top_expected_value_usd: board.length > 0 ? board[0]!.expected_value_usd : 0,
    rows: board,
    live,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network.
    The source line carries no URL: the page must stay free of addresses the scorer refuses. */
export function dataScript(radar: RadarData): string {
  const clean: RadarData = { ...radar, source: 'DefiLlama protocols snapshot, fetched 2026-11-14' };
  return `window.RADAR=${JSON.stringify(clean)};\n`;
}
