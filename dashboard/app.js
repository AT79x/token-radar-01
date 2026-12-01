// Token Radar dashboard (radar-2): no framework, no network. Reads window.RADAR from
// data.js, written by main.ts from the same board the gate checks. Everything on this
// page is derived from the sealed snapshot dated 2026-11-14; nothing is fetched.

const D = window.RADAR;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** $313.9M, $2.75B, $842K, $12,400. */
function money(n) {
  if (n === null || n === undefined) return '—';
  const abs = Math.abs(n);
  if (abs >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  if (abs >= 1e3) return `$${(n / 1e3).toFixed(0)}K`;
  return `$${Math.round(n)}`;
}
function int(n) { return n === null || n === undefined ? '—' : Math.round(n).toLocaleString('en-US'); }
function pct(n, digits) {
  if (n === null || n === undefined) return '—';
  return `${n > 0 ? '+' : ''}${n.toFixed(digits === undefined ? 1 : digits)}%`;
}
function trend(g) {
  if (g === null || g === undefined) return ['flat', 'no data'];
  if (g > 2) return ['up', 'rising'];
  if (g < -2) return ['down', 'falling'];
  return ['flat', 'flat'];
}
function ageLabel(days) {
  if (days === null || days === undefined) return 'unknown';
  if (days < 365) return `${days}d`;
  return `${(days / 365).toFixed(1)}y`;
}
function verdictBadge(v) {
  return `<span class="badge ${v.toLowerCase()}">${esc(v)}</span>`;
}
function chainsShort(chains) {
  if (!chains || chains.length === 0) return 'no chain';
  if (chains.length <= 3) return chains.join(', ');
  return `${chains.slice(0, 3).join(', ')} +${chains.length - 3} more`;
}

const state = { view: 'board', sort: { key: 'ev', dir: -1 }, q: '', cat: '', chain: '', watchonly: false, mintvl: 0, selected: null };

function sortRows(rows) {
  const { key, dir } = state.sort;
  const val = (r) => key === 'ev' ? r.expected_value_usd : key === 'tvl' ? r.tvl_usd : key === 'growth' ? (r.change_7d ?? -9999) : (r.age_days ?? -1);
  return [...rows].sort((a, b) => (val(a) - val(b)) * dir || (a.slug < b.slug ? -1 : 1));
}
function filteredRows() {
  const q = state.q.trim().toLowerCase();
  return D.rows.filter((r) =>
    (!q || r.name.toLowerCase().includes(q) || r.slug.toLowerCase().includes(q)) &&
    (!state.cat || r.category === state.cat) &&
    (!state.chain || r.chains.includes(state.chain)) &&
    (!state.watchonly || r.watchlist) &&
    r.tvl_usd >= state.mintvl);
}

function renderMeta() {
  $('meta').textContent = `Snapshot ${esc(D.as_of)} · model ${esc(D.model_version)} · ${int(D.board_size)} ranked rows`;
}

function renderIntegrity() {
  const L = D.lanes;
  $('integrity').innerHTML =
    `<span><b>${int(L.scanned)}</b> protocols scanned</span>` +
    `<span><b>${int(L.watchlist)}/${int(L.watchlist)}</b> watchlist covered</span>` +
    `<span><b>${int(L.ranked)}</b> ranked (${int(L.watchlist)} watchlist + ${int(L.early)} early)</span>` +
    `<span><b>${int(L.live_mcap)}</b> live tokens set aside</span>` +
    `<span><b>${int(L.token_no_mcap)}</b> token recorded, no market cap</span>` +
    `<span class="warn"><b>${int(L.excluded)}</b> excluded — ${L.excluded_reasons.map((r) => `${esc(r.reason)} ${int(r.count)}`).join(', ')}</span>`;
}

function renderKpis() {
  const h = D.held_out;
  $('kpis').innerHTML =
    `<span>Median traded multiple <b>${D.model.median_multiple.toFixed(3)}×</b> mcap/TVL</span>` +
    `<span>Held-out leave-one-out, ${int(h.peers)} peers: rank correlation <b>${h.rank_correlation.toFixed(2)}</b> (flat multiple ${h.baseline_rank_correlation.toFixed(2)})</span>` +
    `<span>Median log error <b>${h.median_log_error_pct.toFixed(0)}%</b> · within 3× <b>${h.within_3x_pct.toFixed(0)}%</b> (flat: ${h.baseline_median_log_error_pct.toFixed(0)}%, ${h.baseline_within_3x_pct.toFixed(0)}%)</span>` +
    `<span>Top expected value <b>${money(D.top_expected_value_usd)}</b></span>` +
    `<span>Verdicts: <b>${int(D.verdicts.FARM)}</b> FARM · ${int(D.verdicts.THIN)} THIN · ${int(D.verdicts.SKIP)} SKIP</span>`;
}

function fillControls() {
  const cats = [...new Set(D.rows.map((r) => r.category).filter(Boolean))].sort();
  $('cat').innerHTML = '<option value="">All categories</option>' + cats.map((c) => `<option>${esc(c)}</option>`).join('');
  const chains = [...new Set(D.rows.flatMap((r) => r.chains))].sort();
  $('chain').innerHTML = '<option value="">All chains</option>' + chains.map((c) => `<option>${esc(c)}</option>`).join('');
  $('q').addEventListener('input', (e) => { state.q = e.target.value; renderMain(); });
  $('cat').addEventListener('change', (e) => { state.cat = e.target.value; renderMain(); });
  $('chain').addEventListener('change', (e) => { state.chain = e.target.value; renderMain(); });
  $('watchonly').addEventListener('change', (e) => { state.watchonly = e.target.checked; renderMain(); });
  $('mintvl').addEventListener('input', (e) => { state.mintvl = Number(e.target.value) || 0; renderMain(); });
  document.querySelectorAll('#views button').forEach((b) => b.addEventListener('click', () => setView(b.dataset.view)));
}

function setView(v) {
  state.view = v;
  document.querySelectorAll('#views button').forEach((b) => b.classList.toggle('active', b.dataset.view === v));
  $('controls').style.display = v === 'board' ? '' : 'none';
  renderMain();
}

function sortButton(key, label) {
  const arrow = state.sort.key === key ? (state.sort.dir === -1 ? ' ↓' : ' ↑') : '';
  return `<button data-sort="${key}">${esc(label)}${arrow}</button>`;
}

function renderBoard() {
  const rows = sortRows(filteredRows());
  const head = `<table><thead><tr>
    <th>#</th><th>Protocol</th>
    <th class="num">${sortButton('ev', 'Expected value')}</th>
    <th class="num">${sortButton('tvl', 'TVL')}</th>
    <th class="num">${sortButton('growth', '7d')}</th>
    <th class="num">${sortButton('age', 'Age')}</th>
    <th>Verdict</th></tr></thead><tbody>`;
  const body = rows.map((r) => {
    const [cls, word] = trend(r.change_7d);
    return `<tr class="${r.watchlist ? 'wl' : ''}">
      <td class="rank">${int(r.rank)}</td>
      <td class="name"><button class="rowbtn" data-slug="${esc(r.slug)}">${esc(r.name)}</button>${r.watchlist ? '<span class="badge wl">WATCHLIST</span>' : ''}
        <small>${esc(r.slug)} · ${esc(r.category || 'no category')} · ${esc(chainsShort(r.chains))}</small></td>
      <td class="num"><b>${money(r.expected_value_usd)}</b></td>
      <td class="num">${money(r.tvl_usd)}</td>
      <td class="num"><span class="trend ${cls}">${pct(r.change_7d)} ${word}</span></td>
      <td class="num">${ageLabel(r.age_days)}</td>
      <td>${verdictBadge(r.verdict)}</td></tr>`;
  }).join('');
  $('board').innerHTML = head + body + `</tbody></table>
    <p class="count">Showing ${int(rows.length)} of ${int(D.board_size)} ranked protocols. Expected value = implied value × launch odds. Board ranks by expected value, strongest first.</p>`;
  $('board').querySelectorAll('[data-sort]').forEach((b) => b.addEventListener('click', () => {
    const key = b.dataset.sort;
    state.sort = state.sort.key === key ? { key, dir: -state.sort.dir } : { key, dir: -1 };
    renderMain();
  }));
  $('board').querySelectorAll('[data-slug]').forEach((b) => b.addEventListener('click', () => openDrawer(b.dataset.slug)));
}

function renderLive() {
  const rows = D.live;
  const body = rows.map((r, i) => `<tr>
      <td class="rank">${int(i + 1)}</td>
      <td class="name">${esc(r.name)}<small>${esc(r.slug)} · ${esc(r.category || 'no category')} · ${esc(chainsShort(r.chains))}</small></td>
      <td class="num"><b>${money(r.mcap_usd)}</b></td>
      <td class="num">${money(r.tvl_usd)}</td>
      <td class="num">${r.multiple.toFixed(3)}×</td>
      <td class="num"><span class="trend ${trend(r.change_7d)[0]}">${pct(r.change_7d)}</span></td></tr>`).join('');
  $('board').innerHTML = `<table><thead><tr><th>#</th><th>Protocol</th><th class="num">Market cap</th><th class="num">TVL</th><th class="num">mcap / TVL</th><th class="num">7d</th></tr></thead><tbody>${body}</tbody></table>
    <p class="count">${int(rows.length)} protocols record a token with a usable market cap, shown at the market's own value — never ranked by the model. A further ${int(D.lanes.token_no_mcap)} record a token but no market cap, so no value is shown for them.</p>`;
}

function renderLanes() {
  const L = D.lanes;
  const reasonRows = L.excluded_reasons.map((r) => `<tr><td>${esc(r.reason)}</td><td class="num">${int(r.count)}</td></tr>`).join('');
  $('board').innerHTML = `<div class="method"><h2>All ${int(L.scanned)} protocols, accounted for</h2>
    <p>Every protocol in the snapshot sits in exactly one lane. The board ranks ${int(L.ranked)}; the rest are set aside with the reason on screen, so no protocol silently vanishes.</p>
    <table><thead><tr><th>Lane</th><th class="num">Protocols</th><th>What it means</th></tr></thead><tbody>
    <tr><td>Ranked — watchlist</td><td class="num">${int(L.watchlist)}</td><td>TVL at or above the $${int(D.floor_usd)} floor, records no token, not a wrapped / staked / bridged product.</td></tr>
    <tr><td>Ranked — early</td><td class="num">${int(L.early)}</td><td>Pre-token, rankable, below the floor — the radar's early finds, by TVL.</td></tr>
    <tr><td>Live tokens</td><td class="num">${int(L.live_mcap)}</td><td>Record a token with a market cap; shown at market value in the Live view, never ranked.</td></tr>
    <tr><td>Token recorded, no market cap</td><td class="num">${int(L.token_no_mcap)}</td><td>A token is recorded (a symbol or CoinGecko id) but no market cap is — no value can be shown, so they are not ranked either.</td></tr>
    <tr><td>Excluded pre-token</td><td class="num">${int(L.excluded)}</td><td>Record no token, but are a product of a token that already trades, or a versioned name.</td></tr>
    </tbody></table>
    <h3>Why the ${int(L.excluded)} were excluded</h3>
    <table><thead><tr><th>Reason</th><th class="num">Protocols</th></tr></thead><tbody>${reasonRows}</tbody></table>
    <p class="note">Check: ${int(L.ranked)} + ${int(L.live_mcap)} + ${int(L.token_no_mcap)} + ${int(L.excluded)} = ${int(L.scanned)}.</p></div>`;
}

function renderMethod() {
  const m = D.model;
  const h = D.held_out;
  const catRows = D.category_multiples.map((c) => `<tr><td>${esc(c.name)}</td><td class="num">${c.multiple.toFixed(3)}×</td><td class="num">${int(c.peers)}</td></tr>`).join('');
  const bandRows = D.age_bands.map((b) => `<tr><td>${esc(b.band)}</td><td class="num">${b.maturity_multiplier.toFixed(3)}×</td><td class="num">${b.odds.toFixed(2)}</td><td class="num">${int(b.peers)}</td><td class="num">${int(b.protocols)}</td></tr>`).join('');
  $('board').innerHTML = `<div class="method"><h2>Method — how the radar scores</h2>
  <p><b>Implied value</b> = TVL × category multiple × growth × maturity × chain factor.
  <b>Expected value</b> = implied value × launch odds. The board ranks by expected value, strongest first.</p>
  <div class="formula">implied  = tvl_usd × category_multiple × (1 + ${m.growth_weight.toFixed(2)} × clamp(change_7d, ${m.growth_floor}, ${m.growth_cap}) / 100)
           × maturity(age band) × chain_factor
expected = implied × launch_odds(age band)</div>
  <h3>Where the multiples come from</h3>
  <p>Every multiple is fitted from the ${int(h.peers)} traded-token peers inside this snapshot — protocols with a positive market cap and TVL, not an exchange, not a versioned pool. Each multiple is the peers' geometric mean of mcap / TVL, pulled toward the global geometric mean (${m.global_multiple.toFixed(3)}×) by ${m.shrink_k} pseudo-peers, so a category with two peers cannot shout. The median traded multiple is ${m.median_multiple.toFixed(3)}×. The growth weight (${m.growth_weight.toFixed(2)}) is the within-category slope of log(mcap / TVL) on clamped 7-day growth. A protocol with no listing date scores as ${m.unknown_age_days} days old, never pretended known.</p>
  <h3>Fitted category multiples</h3>
  <table><thead><tr><th>Category</th><th class="num">Multiple</th><th class="num">Peers</th></tr></thead><tbody>${catRows}</tbody></table>
  <p class="note">Each multiple is shrunk toward the global multiple by ${m.shrink_k} pseudo-peers — the table shows the shrunk value each category actually scores with. A category with one peer still moves the multiple, but only a little.</p>
  <h3>Age bands — maturity and launch odds</h3>
  <table><thead><tr><th>Age band</th><th class="num">Maturity</th><th class="num">Launch odds</th><th class="num">Peers</th><th class="num">Protocols</th></tr></thead><tbody>${bandRows}</tbody></table>
  <p class="note">Launch odds are the share of protocols in the band that still record no token, smoothed so the odds never rise with no-token age. Older without a token, lower odds.</p>
  <h3>Held-out test — the fit is tested, not asserted</h3>
  <p>Leave-one-out: the whole model is refitted without each of the ${int(h.peers)} traded peers in turn, then predicts that peer's market cap. Rank correlation <b>${h.rank_correlation.toFixed(2)}</b> (a flat global multiple scores ${h.baseline_rank_correlation.toFixed(2)}), median log error <b>${h.median_log_error_pct.toFixed(0)}%</b> (flat: ${h.baseline_median_log_error_pct.toFixed(0)}%), predictions within 3× of the true market cap <b>${h.within_3x_pct.toFixed(0)}%</b> (flat: ${h.baseline_within_3x_pct.toFixed(0)}%). The fitted terms add ranking signal; the error stays wide because market caps spread over two hundred-fold around their TVL — the test reports that plainly instead of hiding it.</p>
  <h3>Farm plans and the verdict</h3>
  <p>Every ranked protocol gets seven steps, each with a cost and a time, derived from its category, chains, TVL and age — never from a hand-written list of names. The last step is a net verdict: gas plus time at $${m.time_value_usd_per_hour} an hour plus locked capital at the ${(m.tbill_rate * 100).toFixed(1)}% T-bill rate, against an expected share stated as ${(m.farmer_share * 100).toFixed(0)}% of the expected value split over ${int(m.farmer_count)} farmers. <b>FARM</b> when the share is more than twice the cost, <b>THIN</b> when it covers the cost, <b>SKIP</b> otherwise.</p>
  <h3>What the snapshot cannot say</h3>
  <p>The snapshot records no airdrop, no points program and no token launch date. Implied value is this entry's own claim, never the snapshot's and never make.fun's. A protocol records no token; it does not "have no token".</p></div>`;
}

function openDrawer(slug) {
  const r = D.rows.find((x) => x.slug === slug);
  if (!r) return;
  state.selected = slug;
  const mo = r.model;
  const [cls, word] = trend(r.change_7d);
  const steps = r.farm_steps.map((s) => {
    const m = s.match(/^(.*?) Cost: (.*?)\. Time: (.*?)\.$/);
    if (!m) return `<li>${esc(s)}</li>`;
    return `<li>${esc(m[1])}<span class="ct">Cost: ${esc(m[2])} · Time: ${esc(m[3])}</span></li>`;
  }).join('');
  $('drawer').innerHTML = `<button class="close" id="drawer-close">Close ✕</button>
    <h2>${esc(r.name)} <small>#${int(r.rank)}</small></h2>
    <div class="sub">${esc(r.slug)} · ${esc(r.category || 'no category')} · ${esc(chainsShort(r.chains))}${r.watchlist ? ' · WATCHLIST' : ''}</div>
    <h3>Value breakdown</h3>
    <table><tbody>
    <tr><td>TVL</td><td class="num">${money(r.tvl_usd)}</td></tr>
    <tr><td>× category multiple (${esc(r.category || 'no category')})</td><td class="num">${mo.category_multiple.toFixed(3)}×</td></tr>
    <tr><td>× growth (${pct(mo.growth_pct)})</td><td class="num">${mo.growth_multiplier.toFixed(3)}×</td></tr>
    <tr><td>× maturity (${esc(mo.maturity_band)})</td><td class="num">${mo.maturity_multiplier.toFixed(3)}×</td></tr>
    <tr><td>× chain factor (${esc(mo.chain_used || 'none')})</td><td class="num">${mo.chain_multiplier.toFixed(3)}×</td></tr>
    <tr><td><b>Implied value</b></td><td class="num"><b>${money(mo.implied_pre_odds)}</b></td></tr>
    <tr><td>× launch odds (age ${ageLabel(r.age_days)})</td><td class="num">${mo.odds.toFixed(2)}</td></tr>
    <tr><td><b>Expected value</b></td><td class="num"><b>${money(r.expected_value_usd)}</b></td></tr>
    </tbody></table>
    <h3>Farm plan ${verdictBadge(r.verdict)}</h3>
    <ol>${steps}</ol>
    <h3>Risk</h3>
    <p class="risk">${esc(r.risk_note)}</p>
    <p class="note">7-day TVL change: <span class="trend ${cls}">${pct(r.change_7d)} ${word}</span>. Age: ${r.age_days === null ? 'unknown — scored at 365 days' : `${int(r.age_days)} days`}.</p>`;
  $('drawer').hidden = false;
  $('drawer-close').addEventListener('click', closeDrawer);
}
function closeDrawer() { state.selected = null; $('drawer').hidden = true; $('drawer').innerHTML = ''; }

function renderMain() {
  if (state.view === 'board') renderBoard();
  else if (state.view === 'live') renderLive();
  else if (state.view === 'lanes') renderLanes();
  else renderMethod();
}

function init() {
  const params = new URLSearchParams(location.search);
  if (params.get('view')) state.view = params.get('view');
  if (params.get('q')) { state.q = params.get('q'); $('q').value = state.q; }
  if (params.get('category')) { state.cat = params.get('category'); $('cat').value = state.cat; }
  if (params.get('chain')) { state.chain = params.get('chain'); $('chain').value = state.chain; }
  if (params.get('watchlist') === '1') { state.watchonly = true; $('watchonly').checked = true; }
  if (params.get('mintvl')) { state.mintvl = Number(params.get('mintvl')) || 0; $('mintvl').value = String(state.mintvl); }
  const sort = params.get('sort');
  if (sort && ['ev', 'tvl', 'growth', 'age'].includes(sort)) state.sort.key = sort;
  renderMeta();
  renderIntegrity();
  renderKpis();
  fillControls();
  if (state.cat) $('cat').value = state.cat;
  if (state.chain) $('chain').value = state.chain;
  setView(state.view);
  const detail = params.get('detail');
  if (detail) openDrawer(detail);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeDrawer(); });
}

init();
