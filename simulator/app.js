/* ================= Bambam Simulator ================= */
const FLAG = c => FLAGS[c] || `https://cdn.jsdelivr.net/npm/flag-icons@7.2.3/flags/4x3/${c}.svg`;
const app = document.getElementById('app');
const store = {
  get(k, d) { try { const v = localStorage.getItem('bbsim_' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('bbsim_' + k, JSON.stringify(v)); } catch (e) {} }
};
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const byElo = (x, y) => TEAMS[y].elo - TEAMS[x].elo;

/* ---------- payments (set these once the payment account exists) ---------- */
const PAY = {
  live: false,                      // flip to true when payment links are in
  paypal: 'BAAxpHgMAf34WQ6rdowHtkTgb-PgT8HZLjLMwW05qlXyL2wIZDNwdC9il6ahHWPXeVX3EgjCpA7SC5TNkA', // PayPal live Client ID (public)
  api: 'https://bambam-sim.tgf-fundraising-au.workers.dev', // online save + payment checks (Cloudflare Worker), e.g. https://bambam-credits.<name>.workers.dev
  // Stripe payment link success URL: https://bambamexplains.github.io/simulator/?session_id={CHECKOUT_SESSION_ID}
  packs: [
    { id: 'p300', credits: 300, price: 'A$2', link: '' },
    { id: 'p1000', credits: 1000, price: 'A$5', link: '', tag: 'MOST POPULAR', mid: true },
    { id: 'p2200', credits: 2200, price: 'A$10', link: '', tag: 'BEST VALUE' }
  ]
};

/* ---------- online save (Cloudflare Worker) ---------- */
const API = {
  code: store.get('acct', null),
  async call(path, body) {
    const r = await fetch(PAY.api + path, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', ...(API.code ? { 'x-bam': API.code } : {}) }, body: body ? JSON.stringify(body) : undefined });
    let d = {}; try { d = await r.json(); } catch (e) {} d._status = r.status; return d;
  }
};
const ONLINE = () => !!PAY.api && /github\.io$/.test(location.hostname); // the live site; previews stay in test mode
function squadOut() { return { star: D.star, name: D.name, form: D.form, slots: D.slots.map(i => i == null ? null : PKEY(PL[i])), owned: D.owned.map(i => PKEY(PL[i])) }; }
function squadIn(s) { if (!s) return; const k2i = k => k == null ? null : (PIDX[k] ?? null); D.name = s.name || ''; D.form = s.form || '4-3-3'; D.slots = (s.slots || Array(11).fill(null)).map(k2i); D.owned = (s.owned || []).map(k2i).filter(x => x != null); D.star = !!s.star; store.set('dream2', s); dreamReg(); }
let sqT;
// the squad lives on this device and goes up to the server with each paid sim (keeps server writes low)
function pushSquad() {}
// online account is only made when it's first needed (a paid sim or a purchase), not for every visitor
async function ensureAcct() { if (!ONLINE() || API.code) return; const d = await API.call('/init', {}); if (d.code) { API.code = d.code; store.set('acct', d.code); } }
async function syncAccount() {
  if (!ONLINE()) return;
  try {
    if (!API.code) return;
    const d = await API.call('/me');
    if (d._status === 200) { setCredits(d.tokens); if (d.squad && !store.get('dream2', null)) { squadIn(d.squad); if (document.querySelector('.pitch,.big2')) build(); } }
  } catch (e) {}
}
function accountSheet() {
  const d = document.createElement('div'); d.className = 'modal'; springClose(d);
  d.innerHTML = `<div class="sh"><h3 class="H">Your save code</h3><p>Your tokens and club are saved online. Use this code to get them back on another phone, another browser or the home-screen app.</p>
  <div class="code">${esc(API.code || 'Not set up yet')}</div><button class="btn sm" id="cp">Copy code</button>
  <div class="lbl2">Restore on this device</div><input class="inp" id="rc" placeholder="BAM-XXXX-XXXX-XXXX" autocapitalize="characters" autocomplete="off"><div style="height:8px"></div><button class="btn alt sm" id="rs2">Restore</button><div style="height:10px"></div><button class="btn dk sm" id="cl">Close</button></div>`;
  document.body.appendChild(d); d.querySelector('#cl').onclick = () => d.remove(); d.onclick = e => { if (e.target === d) d.remove(); };
  d.querySelector('#cp').onclick = async () => { try { await navigator.clipboard.writeText(API.code); toast('Code copied'); } catch (e) { toast('Copy failed: write it down'); } };
  d.querySelector('#rs2').onclick = async () => {
    const c = d.querySelector('#rc').value.trim().toUpperCase().replace(/\s+/g, ''); const old = API.code; API.code = c;
    const r = await API.call('/me').catch(() => ({}));
    if (r._status === 200) { store.set('acct', c); setCredits(r.tokens); if (r.squad) squadIn(r.squad); d.remove(); toast('Restored!'); build(); } else { API.code = old; toast('That code wasn\'t found'); }
  };
}

/* ---------- teams ---------- */
const TEAMS = {};
NATIONS.forEach(([n, f, e]) => TEAMS['n:' + n] = { id: 'n:' + n, name: n, flag: f, elo: e, kind: 'nation' });
CLUBS_DB.forEach(([n, f, lg, e]) => TEAMS['c:' + n] = { id: 'c:' + n, name: n, flag: f, league: lg, elo: e, kind: 'club' });
const NORM = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
for (const t of Object.values(TEAMS)) t.key = NORM(t.name + ' ' + (t.league || ''));
const NAT_IDS = NATIONS.map(x => 'n:' + x[0]);
const CLUB_IDS = CLUBS_DB.map(x => 'c:' + x[0]);

function hue(s) { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return ((h >>> 0) % 36) * 10; }
function initials(n) {
  const w = n.replace(/\b(FC|CF|AFC|SC|AC|CD|SL|SK|FK|1\.|04|05|de|da|del|la|le|of)\b/gi, '').split(/[\s\-\/&.]+/).filter(Boolean);
  return (w.length > 1 ? w[0][0] + w[1][0] : (w[0] || n).slice(0, 3)).toUpperCase();
}
function crestSVG(t, s) {
  const h = hue(t.name), h2 = (h + 40) % 360, i = initials(t.name);
  return `<svg class="crest" width="${s}" height="${s * 1.15}" viewBox="0 0 40 46"><path d="M20 1 38 7v15c0 12-8 19-18 23C10 41 2 34 2 22V7z" fill="hsl(${h},65%,42%)" stroke="#fff" stroke-width="2.5"/><path d="M20 4v38c8-4 15-10 15-20V9z" fill="hsl(${h2},70%,30%)" opacity=".55"/><text x="20" y="${i.length > 2 ? 28 : 29}" text-anchor="middle" font-family="Anton,Impact,sans-serif" font-size="${i.length > 2 ? 12 : 15}" fill="#fff">${esc(i)}</text></svg>`;
}
// faint pitch with players sliding between formations, behind "Build your club"
function pitchBg() {
  const L = { '4-3-3': [[50,92],[15,74],[38,77],[62,77],[85,74],[28,55],[50,58],[72,55],[20,30],[50,24],[80,30]],
    '4-4-2': [[50,92],[15,74],[38,77],[62,77],[85,74],[14,52],[38,55],[62,55],[86,52],[38,28],[62,28]],
    '3-5-2': [[50,92],[27,76],[50,78],[73,76],[10,50],[32,56],[50,46],[68,56],[90,50],[38,26],[62,26]] };
  const seq = ['4-3-3', '4-4-2', '3-5-2', '4-3-3'], dur = 18;
  const vals = i => seq.map(f => L[f][i]);
  const dots = L['4-3-3'].map((_, i) => { const v = vals(i); return `<circle r="2.6" fill="${i ? '#ffd21f' : '#fff'}"><animate attributeName="cx" dur="${dur}s" repeatCount="indefinite" values="${v.map(p => p[0]).join(';')}" keyTimes="0;.33;.66;1" calcMode="spline" keySplines=".6 0 .3 1;.6 0 .3 1;.6 0 .3 1"/><animate attributeName="cy" dur="${dur}s" repeatCount="indefinite" values="${v.map(p => p[1]).join(';')}" keyTimes="0;.33;.66;1" calcMode="spline" keySplines=".6 0 .3 1;.6 0 .3 1;.6 0 .3 1"/></circle>`; }).join('');
  const ball = `<circle r="1.3" fill="#fff"><animateMotion dur="7s" repeatCount="indefinite" path="M50 60 Q30 40 22 32 T52 26 Q70 40 78 30 T50 60"/></circle>`;
  return `<span class="pbg" aria-hidden="true"><svg viewBox="0 0 100 100" preserveAspectRatio="none"><g fill="none" stroke="#fff" stroke-width=".5" opacity=".7"><rect x="4" y="4" width="92" height="92" rx="1"/><line x1="4" y1="50" x2="96" y2="50"/><circle cx="50" cy="50" r="11"/><rect x="28" y="4" width="44" height="15"/><rect x="40" y="4" width="20" height="6"/><rect x="28" y="81" width="44" height="15"/><rect x="40" y="90" width="20" height="6"/></g>${dots}${ball}</svg></span>`;
}
// club crest for Build your club: Bambam's face on a shield, with the club's name (or MY TEAM)
const DBC = {};
function dreamBadge() {
  const nm = ((D && D.name || '').trim() || 'MY TEAM').toUpperCase().slice(0, 16);
  if (DBC[nm]) return DBC[nm];
  const fs = nm.length > 11 ? 15 : nm.length > 8 ? 18 : 22;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 160 190"><path d="M0 10 L80 0 L160 10 L160 104 L80 190 L0 104Z" fill="#ffd21f"/><path d="M7 15 L80 6 L153 15 L153 101 L80 180 L7 101Z" fill="#0d1b3d"/><path d="M12 19 L80 11 L148 19 L148 99 L80 173 L12 99Z" fill="#17306e"/><circle cx="80" cy="82" r="52" fill="#ffd21f"/><image x="32" y="34" width="96" height="96" href="${IMG.dface}" xlink:href="${IMG.dface}"/><rect x="10" y="128" width="140" height="25" fill="#ffd21f"/><text x="80" y="147" text-anchor="middle" font-family="Anton,Impact,Arial Narrow,sans-serif" font-size="${fs}" fill="#0d1b3d">${esc(nm)}</text><path d="M80 158l2.4 4.9 5.4.8-3.9 3.8.9 5.4-4.8-2.6-4.8 2.6.9-5.4-3.9-3.8 5.4-.8z" fill="#ffd21f"/></svg>`;
  return DBC[nm] = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}
// wall of flags + ChatGPT club badges behind the "Pick a team" button
function mosaic() {
  const fl = ['br', 'gb-eng', 'ar', 'fr', 'es', 'de', 'pt', 'it', 'nl', 'jp', 'us', 'mx', 'be', 'hr', 'ma', 'sn', 'kr', 'au', 'co', 'uy'];
  const items = []; let ci = 0, fi = 0;
  for (let k = 0; k < 110; k++) items.push(k % 2 ? `<img class="mb" src="${IMG.clubs[ci++ % IMG.clubs.length]}" alt="">` : `<img class="mf" src="${FLAG(fl[fi++ % fl.length])}" alt="">`);
  return `<span class="mosw" aria-hidden="true"><span class="mosg">${items.join('')}${items.join('')}</span></span>`;
}
function badge(t, s = 22) {
  if (t.dream) return `<img class="crest" src="${dreamBadge()}" style="width:${Math.round(s * .84)}px;height:${s}px;object-fit:contain;vertical-align:middle" alt="">`;
  if (t.kind === 'nation') return `<img class="flag" src="${FLAG(t.flag)}" style="width:${s}px;height:${Math.round(s * .75)}px" alt="">`;
  return crestSVG(t, s * .82);
}
function stars(e) { const n = Math.max(1, Math.min(5, Math.round((e - 1350) / 170))); return '★'.repeat(n) + '☆'.repeat(5 - n); }
const coin = '<span class="coin">B</span>';

/* ---------- modes ---------- */
const MODES = {
  wc: { t: 'World Cup', s: '48 nations · 12 groups · 1 champion', sizes: [48], cost: () => PRICE_TEAM, pool: 'nations', preset: () => WC26.map(n => 'n:' + n).filter(i => TEAMS[i]), presetName: 'Real 2026 field', big: true },
  ucl: { t: 'Champions League', s: '36 clubs · league phase · knockouts', sizes: [36], cost: () => PRICE_TEAM, pool: 'clubs', preset: () => CLUB_IDS.slice(0, 36), presetName: 'Top 36 clubs' },
  euro: { t: 'The Euros', s: '24 nations · groups · knockouts', sizes: [24], cost: () => PRICE_TEAM, pool: 'nations', preset: () => UEFA.map(n => 'n:' + n).filter(i => TEAMS[i]).sort(byElo).slice(0, 24), presetName: 'Top 24 in Europe' },
  cup: { t: 'Knockout Cup', s: 'Lose once and you\'re out', sizes: [8, 16, 32], cost: () => PRICE_TEAM, pool: 'any' },
  league: { t: 'League Season', s: 'Home and away. Most points wins.', sizes: [6, 10, 20], cost: () => PRICE_TEAM, pool: 'any' },
  custom: { t: 'Custom Tournament', s: 'Any teams, any format, your rules', sizes: [20], cost: () => PRICE_TEAM, pool: 'any', big: true },
  quick: { t: 'Quick Match', s: 'Any two teams. Nations or clubs.', big: true, sizes: [2], cost: () => PRICE_TEAM, pool: 'any' }
};
const EXTRAS = [
  { k: 'odds', t: 'Show the odds', s: 'Runs it 20,000 more times: every team\'s real win chance, and how rare your result was' },
  { k: 'chaos', t: 'Chaos mode', s: 'Red cards, injuries, freak goals. Way more upsets.' },
  { k: 'boost', t: 'Boost a team', s: 'Give one team a +150 rating power-up', c: 100 }
];

/* ---------- state ---------- */
const S = {
  credits: store.get('credits', null), name: store.get('name', ''),
  mode: null, size: null, cfg: { name: '', fmt: 'league', single: false, src: 'pick', key: null }, picked: [], opts: {}, boost: null, follow: null, fieldOpen: false, optsOpen: false, tab: 'nations', q: '', last: null
};
let firstVisit = false;
if (S.credits == null) { S.credits = 0; firstVisit = true; store.set('credits', 0); }
const firstVisitAtLoad = firstVisit;
function setCredits(n) { S.credits = n; store.set('credits', n); document.querySelectorAll('.cr').forEach(e => e.textContent = n); }
const dreamUnpaid = () => 0; // players are free to pick now
const FREE1 = () => !store.get('free1', false); // first ever sim is free
const PRICE_TEAM = 20, PRICE_CLUB = 50; // flat: any tournament
const priceFor = ids => (ids || []).includes('d:dream') ? PRICE_CLUB : PRICE_TEAM;
const simPrice = () => FREE1() ? 0 : priceFor(S.picked);
function totalCost() { return simPrice() + EXTRAS.reduce((a, x) => a + (S.opts && S.opts[x.k] && x.c ? x.c : 0), 0); }

/* ================= ENGINE ================= */
function pois(l) { const L = Math.exp(-l); let k = 0, p = 1; do { k++; p *= Math.random(); } while (p > L); return k - 1; }
function shootout(ea, eb) {
  const pa = Math.min(.88, Math.max(.62, .76 + (ea - eb) / 4000)), pb = Math.min(.88, Math.max(.62, .76 + (eb - ea) / 4000));
  const a = [], b = []; let sa = 0, sb = 0;
  for (let i = 0; i < 5; i++) {
    const ka = Math.random() < pa ? 1 : 0; a.push(ka); sa += ka;
    if (sa > sb + (5 - i) || sb > sa + (5 - i - 1)) break;
    const kb = Math.random() < pb ? 1 : 0; b.push(kb); sb += kb;
    if (sa > sb + (5 - i - 1) || sb > sa + (5 - i - 1)) break;
  }
  while (sa === sb) { const ka = Math.random() < pa ? 1 : 0, kb = Math.random() < pb ? 1 : 0; a.push(ka); b.push(kb); sa += ka; sb += kb; }
  return { a, b, sa, sb };
}
function mins(n, lo, hi) { const m = []; for (let i = 0; i < n; i++) m.push(lo + (Math.random() * (hi - lo + 1) | 0)); return m.sort((x, y) => x - y); }
function play(A, B, o) {
  const ea = A.elo + (o.boost === A.id ? 150 : 0), eb = B.elo + (o.boost === B.id ? 150 : 0);
  const k = o.chaos ? .36 : .5, d = (ea - eb) / 400;
  let la = 1.3 * Math.exp(k * d), lb = 1.3 * Math.exp(-k * d);
  if (o.chaos) { la += .25; lb += .25; }
  const a90 = pois(la), b90 = pois(lb);
  const r = { a: A, b: B, ga: a90, gb: b90 };
  if (o.ko && a90 === b90) {
    r.et = true; const ae = pois(la / 3), be = pois(lb / 3); r.ga += ae; r.gb += be;
    if (r.ga === r.gb) r.pens = shootout(ea, eb);
    if (!o.fast) r.etg = { a: ae, b: be };
  }
  r.w = r.ga > r.gb ? A : r.gb > r.ga ? B : r.pens ? (r.pens.sa > r.pens.sb ? A : B) : null;
  if (!o.fast) {
    const g = [];
    mins(a90, 1, 90).forEach(m => g.push({ s: 'a', m })); mins(b90, 1, 90).forEach(m => g.push({ s: 'b', m }));
    if (r.etg) { mins(r.etg.a, 91, 120).forEach(m => g.push({ s: 'a', m })); mins(r.etg.b, 91, 120).forEach(m => g.push({ s: 'b', m })); }
    r.goals = g.sort((x, y) => x.m - y.m);
    r.ev = [];
    if (o.chaos) {
      if (Math.random() < .4) r.ev.push({ t: 'red', s: Math.random() < .5 ? 'a' : 'b', m: 10 + (Math.random() * 78 | 0) });
      if (Math.random() < .3) r.ev.push({ t: 'inj', s: Math.random() < .5 ? 'a' : 'b', m: 5 + (Math.random() * 80 | 0) });
    }
  }
  return r;
}
function tableOf(teams, matches) {
  const R = new Map(teams.map(t => [t.id, { t, P: 0, W: 0, D: 0, L: 0, GF: 0, GA: 0, Pts: 0, tb: Math.random() }]));
  for (const m of matches) {
    const x = R.get(m.a.id), y = R.get(m.b.id); if (!x || !y) continue;
    x.P++; y.P++; x.GF += m.ga; x.GA += m.gb; y.GF += m.gb; y.GA += m.ga;
    if (m.ga > m.gb) { x.W++; y.L++; x.Pts += 3; } else if (m.ga < m.gb) { y.W++; x.L++; y.Pts += 3; } else { x.D++; y.D++; x.Pts++; y.Pts++; }
  }
  return [...R.values()].sort(cmpRow);
}
const cmpRow = (p, q) => q.Pts - p.Pts || (q.GF - q.GA) - (p.GF - p.GA) || q.GF - p.GF || q.tb - p.tb;
const RN = { 2: 'The Final', 4: 'Semi-finals', 8: 'Quarter-finals', 16: 'Round of 16', 32: 'Round of 32', 64: 'Round of 64' };
const loser = m => m.w === m.a ? m.b : m.a;
function knockout(order, o) {
  const rounds = []; let cur = order;
  while (cur.length > 1) {
    const ms = []; for (let i = 0; i < cur.length; i += 2) ms.push(play(cur[i], cur[i + 1], { ...o, ko: true }));
    rounds.push({ type: cur.length === 2 ? 'final' : 'ko', name: RN[cur.length], ms, m: ms[0] });
    if (cur.length === 4) { const tp = play(loser(ms[0]), loser(ms[1]), { ...o, ko: true }); rounds.push({ type: 'ko', name: 'Third-place play-off', ms: [tp], third: true }); }
    cur = ms.map(m => m.w);
  }
  return rounds;
}
function seedOrder(n) { let o = [0]; while (o.length < n) { const m = o.length * 2; o = o.flatMap(x => [x, m - 1 - x]); } return o; }
function knockoutAny(T, o, seeded) {
  let P = 1; while (P < T.length) P *= 2; const byes = P - T.length, out = [];
  let field = T;
  if (byes) {
    const s = seeded ? T : shuffle([...T]), top = s.slice(0, byes), rest = seeded ? s.slice(byes) : s.slice(byes), pre = [];
    const rr = seeded ? rest : shuffle([...rest]);
    for (let i = 0; i < rr.length / 2; i++) pre.push(play(rr[i], rr[rr.length - 1 - i], { ...o, ko: true }));
    out.push({ type: 'ko', name: 'Preliminary round', ms: pre }); field = [...top, ...pre.map(m => m.w)];
  }
  const order = seeded ? seedOrder(field.length).map(i => field[i]) : shuffle([...field]);
  return [...out, ...knockout(order, o)];
}
function groupStage(T, ng, o) {
  const s = [...T].sort((x, y) => y.elo - x.elo), groups = Array.from({ length: ng }, () => []);
  for (let p = 0; p < 4; p++) shuffle(s.slice(p * ng, (p + 1) * ng)).forEach((t, i) => groups[i].push(t));
  const MD = [[[0, 1], [2, 3]], [[0, 2], [1, 3]], [[0, 3], [1, 2]]];
  const mds = MD.map(md => groups.map(g => md.map(([i, j]) => play(g[i], g[j], { ...o, ko: false }))));
  const st = groups.map((g, gi) => tableOf(g, mds.flatMap(md => md[gi])));
  return { groups, mds, st };
}
function pairUp(W, R, Th) {
  const w = shuffle([...W]), r = shuffle([...R]), th = shuffle([...Th]), P = [];
  th.forEach(t => P.push([w.pop(), t]));
  while (w.length) P.push([w.pop(), r.pop()]);
  while (r.length) P.push([r.pop(), r.pop()]);
  return shuffle(P).flat();
}
function gcd(a, b) { return b ? gcd(b, a % b) : a; }
function uclLeague(T, o) {
  const t = shuffle([...T]), n = t.length, mds = [];
  for (const k of [1, 2, 3, 6]) {
    const g = gcd(k, n), L = n / g, A = [], B = [];
    for (let s = 0; s < g; s++) for (let j = 0; j < L; j++) (j % 2 ? B : A).push([t[(s + j * k) % n], t[(s + (j + 1) * k) % n]]);
    mds.push(A, B);
  }
  shuffle(mds);
  return mds.map(md => md.map(([x, y]) => play(x, y, { ...o, ko: false })));
}
function roundRobin(T, o) {
  const n = T.length, arr = shuffle([...T]), rounds = [];
  for (let r = 0; r < n - 1; r++) {
    const md = []; for (let i = 0; i < n / 2; i++) md.push([arr[i], arr[n - 1 - i]]);
    rounds.push(md); arr.splice(1, 0, arr.pop());
  }
  const all = [...rounds, ...rounds.map(md => md.map(([x, y]) => [y, x]))];
  return all.map(md => md.map(([x, y]) => play(x, y, { ...o, ko: false })));
}
const RANGE = (lo, hi, st = 1) => { const r = []; for (let i = lo; i <= hi; i += st) r.push(i); return r; };
const CFMT = {
  league: { t: 'Premier League style', s: 'Everyone plays everyone. Most points wins', ns: RANGE(4, 48, 2), rr: true },
  arg: { t: 'Argentina style', s: 'Two zones, then the best of each into knockouts', ns: RANGE(8, 40, 2), rr: true },
  groups: { t: 'World Cup style', s: 'Groups of 4, then knockouts', ns: RANGE(8, 64, 4) },
  ucl: { t: 'Champions League style', s: 'One big league phase, play-offs, knockouts', ns: [24, 36, 48] },
  aleague: { t: 'A-League style', s: 'League, then a top-6 finals series', ns: RANGE(8, 48, 2), rr: true },
  po: { t: 'MLS style', s: 'League, then the top 4 play semis and a final', ns: RANGE(6, 48, 2), rr: true },
  fa: { t: 'FA Cup style', s: 'Random draw knockout. Anyone can meet anyone', ns: RANGE(4, 64) },
  ko: { t: 'Seeded knockout', s: 'Best teams kept apart until late', ns: RANGE(4, 64) }
};
const CONF = {
  'South America': ['Argentina', 'Brazil', 'Uruguay', 'Colombia', 'Ecuador', 'Paraguay', 'Chile', 'Peru', 'Venezuela', 'Bolivia'],
  'Africa': ['Morocco', 'Senegal', 'Ivory Coast', 'Nigeria', 'Egypt', 'Mali', 'Cameroon', 'Algeria', 'DR Congo', 'South Africa', 'Cape Verde', 'Ghana', 'Tunisia', 'Angola', 'Burkina Faso', 'Guinea', 'Gambia', 'Benin', 'Libya', 'Uganda', 'Togo', 'Zimbabwe', 'Gabon', 'Zambia', 'Comoros', 'Guinea-Bissau', 'Mozambique', 'Niger', 'Equatorial Guinea', 'Rwanda', 'Madagascar', 'Kenya', 'Sudan', 'Sierra Leone', 'Liberia', 'Botswana', 'Mauritania', 'Burundi', 'Namibia', 'Tanzania', 'Ethiopia', 'Malawi', 'Lesotho', 'Congo', 'Eritrea', 'Central African Republic', 'South Sudan', 'Chad', 'Mauritius', 'São Tomé and Príncipe', 'Somalia', 'Djibouti', 'Seychelles', 'Eswatini'],
  'Asia & Oceania': ['Japan', 'Australia', 'Iran', 'South Korea', 'Uzbekistan', 'Jordan', 'Saudi Arabia', 'United Arab Emirates', 'China', 'Iraq', 'Qatar', 'India', 'New Zealand', 'Palestine', 'Syria', 'Oman', 'Thailand', 'Vietnam', 'North Korea', 'Kyrgyzstan', 'Bahrain', 'Indonesia', 'Malaysia', 'Kuwait', 'Tajikistan', 'Lebanon', 'Yemen', 'Turkmenistan', 'Singapore', 'Philippines', 'Hong Kong', 'Myanmar', 'Afghanistan', 'Pakistan', 'Bangladesh', 'Nepal', 'Cambodia', 'Sri Lanka', 'Chinese Taipei', 'Maldives', 'Mongolia', 'Laos', 'Timor-Leste', 'Guam', 'Bhutan', 'Macau', 'Brunei', 'New Caledonia', 'Tahiti', 'Vanuatu', 'Fiji', 'Papua New Guinea', 'Solomon Islands', 'Samoa', 'Cook Islands', 'Tonga', 'American Samoa'],
  'North & Central America': ['Mexico', 'United States', 'Canada', 'Costa Rica', 'Panama', 'Honduras', 'Jamaica', 'Haiti', 'Curaçao', 'Guatemala', 'Suriname', 'El Salvador', 'Guyana', 'Dominican Republic', 'Trinidad and Tobago', 'Nicaragua', 'Cuba', 'Puerto Rico', 'Saint Vincent and the Grenadines', 'Saint Lucia', 'Saint Kitts and Nevis', 'Aruba', 'Grenada', 'Montserrat', 'Bermuda', 'Belize', 'Barbados', 'Antigua and Barbuda', 'Dominica', 'Cayman Islands', 'Bahamas', 'Turks and Caicos Islands', 'British Virgin Islands', 'US Virgin Islands', 'Anguilla']
};
const LEAGUES = {}, CCLUBS = {};
CLUBS_DB.forEach(([n, f, lg]) => { const id = 'c:' + n, c = lg.split(' · ').pop(); (LEAGUES[lg] = LEAGUES[lg] || []).push(id); (CCLUBS[c] = CCLUBS[c] || []).push(id); });
const SRC = {
  pick: { t: 'Hand-pick', s: 'Choose every team yourself' },
  league: { t: 'A league\'s clubs', s: 'Any of 470+ leagues' },
  country: { t: 'A country\'s clubs', s: 'Every club from one country' },
  wc: { t: 'World Cup nations', s: 'The real 2026 field' },
  europe: { t: 'European nations', s: 'All of UEFA' },
  conf: { t: 'A continent', s: 'South America, Africa, Asia…' },
  bestc: { t: 'Best clubs on Earth', s: 'The top-rated clubs' },
  bestn: { t: 'Best nations', s: 'The top-rated countries' }
};
function srcPool(src, key) {
  switch (src) {
    case 'league': return LEAGUES[key] || [];
    case 'country': return CCLUBS[key] || [];
    case 'wc': return WC26.map(n => 'n:' + n).filter(i => TEAMS[i]);
    case 'europe': return UEFA.map(n => 'n:' + n).filter(i => TEAMS[i]).sort(byElo);
    case 'conf': return (CONF[key] || []).map(n => 'n:' + n).filter(i => TEAMS[i]);
    case 'bestc': return CLUB_IDS.slice(0, 64);
    case 'bestn': return NAT_IDS.slice(0, 64);
    default: return null;
  }
}
function autoName(c) { const s = srcName(c), f = CFMT[c.fmt].t; return s ? `${s}, ${f}` : ''; }
function srcName(c) { return c.src === 'league' ? (c.key || '').split(' · ')[0] : c.src === 'country' ? `${c.key} clubs` : c.src === 'conf' ? c.key : c.src === 'pick' ? '' : SRC[c.src].t; }
const TNAME = { custom: 'Custom Tournament', wc: 'World Cup', ucl: 'Champions League', euro: 'Euros', cup: 'Knockout Cup', league: 'League', quick: 'Match' };
function runSim(mode, ids, o) {
  const T = ids.map(i => TEAMS[i]); const ph = [];
  if (mode === 'custom') {
    const c = o.cfg || { fmt: 'ko' };
    if (c.fmt === 'ko') { const r = knockoutAny([...T].sort((x, y) => y.elo - x.elo), o, true); ph.push(...r); return done(ph, r.at(-1).m.w, r.at(-1).m); }
    if (c.fmt === 'groups') {
      const ng = T.length / 4; let P = 1; while (P * 2 <= 3 * ng) P *= 2;
      const G = groupStage(T, ng, o);
      const W = G.st.map(s => s[0].t);
      const Rr = G.st.map(s => s[1]).sort(cmpRow), R = (P >= 2 * ng ? Rr : Rr.slice(0, P - ng)).map(x => x.t);
      const Th = P > 2 * ng ? G.st.map(s => s[2]).sort(cmpRow).slice(0, P - 2 * ng).map(x => x.t) : [];
      G.adv = new Set([...W, ...R, ...Th].map(t => t.id));
      ph.push({ type: 'groups', name: 'Group stage', ...G });
      let order; if (P < 2 * ng) { const f = [...W, ...R]; order = seedOrder(f.length).map(i => f[i]); } else order = pairUp(W, R, Th);
      const r = knockout(order, o); ph.push(...r); return done(ph, r.at(-1).m.w, r.at(-1).m);
    }
    if (c.fmt === 'fa') { const r = knockoutAny(shuffle([...T]), o, false); ph.push(...r); return done(ph, r.at(-1).m.w, r.at(-1).m); }
    if (c.fmt === 'ucl') {
      const mds = uclLeague(T, o), st = tableOf(T, mds.flat());
      ph.push({ type: 'table', name: 'League phase', teams: T, mds, st, zones: [8, 24], lg: 'ucl' });
      const top = st.slice(0, 8).map(x => x.t), po = st.slice(8, 24).map(x => x.t);
      const pms = []; for (let i = 0; i < 8; i++) pms.push(play(po[i], po[15 - i], { ...o, ko: true }));
      ph.push({ type: 'ko', name: 'Knockout play-offs', ms: pms });
      const order = []; top.forEach((t, i) => order.push(t, pms[7 - i].w));
      const r = knockout(order, o); ph.push(...r); return done(ph, r.at(-1).m.w, r.at(-1).m);
    }
    if (c.fmt === 'arg') {
      const s = [...T].sort((x, y) => y.elo - x.elo), A = [], B = [];
      s.forEach((t, i) => ((i % 4 === 0 || i % 4 === 3) ? A : B).push(t));
      const z = Math.min(A.length, B.length), K = z >= 16 ? 8 : z >= 8 ? 4 : 2;
      const zt = [];
      for (const [nm, Z] of [['Zone A', A], ['Zone B', B]]) {
        let m2 = roundRobin(Z, o); if (c.single) m2 = m2.slice(0, m2.length / 2);
        const st = tableOf(Z, m2.flat()); zt.push(st.slice(0, K).map(x => x.t));
        ph.push({ type: 'table', name: nm, teams: Z, mds: m2, st, zones: [K, 0], lg: 'zone' });
      }
      const [a, b] = zt, top = [], bot = [];
      for (let i = 0; i < K; i++) (i % 2 ? bot : top).push(a[i], b[K - 1 - i]);
      const r = knockout([...top, ...bot], o); ph.push(...r); return done(ph, r.at(-1).m.w, r.at(-1).m);
    }
    let mds = roundRobin(T, o); if (c.single) mds = mds.slice(0, mds.length / 2);
    const st = tableOf(T, mds.flat());
    if (c.fmt === 'aleague') {
      ph.push({ type: 'table', name: 'The season', teams: T, mds, st, zones: [6, 0], lg: 'po6' });
      const e1 = play(st[2].t, st[5].t, { ...o, ko: true }), e2 = play(st[3].t, st[4].t, { ...o, ko: true });
      ph.push({ type: 'ko', name: 'Elimination finals', ms: [e1, e2] });
      const r = knockout([st[0].t, e2.w, st[1].t, e1.w], o); r[0].name = 'Semi-finals'; r.at(-1).name = 'Grand Final'; ph.push(...r); return done(ph, r.at(-1).m.w, r.at(-1).m);
    }
    if (c.fmt === 'league') { ph.push({ type: 'table', name: 'The season', teams: T, mds, st, zones: [1, 0], lg: 'league' }); return done(ph, st[0].t, null, st); }
    ph.push({ type: 'table', name: 'The season', teams: T, mds, st, zones: [4, 0], lg: 'po' });
    const r = knockout([st[0].t, st[3].t, st[1].t, st[2].t], o); r[0].name = 'Play-off semi-finals'; ph.push(...r); return done(ph, r.at(-1).m.w, r.at(-1).m);
  }
  if (mode === 'quick') { const m = play(T[0], T[1], { ...o, ko: true }); ph.push({ type: 'final', name: 'The Match', m }); return done(ph, m.w, m); }
  if (mode === 'cup') { const r = knockout(shuffle([...T]), o); ph.push(...r); return done(ph, r.at(-1).m.w, r.at(-1).m); }
  if (mode === 'wc' || mode === 'euro') {
    const ng = mode === 'wc' ? 12 : 6, nth = mode === 'wc' ? 8 : 4;
    const G = groupStage(T, ng, o);
    const W = G.st.map(s => s[0].t), R = G.st.map(s => s[1].t), Th = G.st.map(s => s[2]).sort(cmpRow).slice(0, nth).map(x => x.t);
    G.adv = new Set([...W, ...R, ...Th].map(t => t.id)); ph.push({ type: 'groups', name: 'Group stage', ...G });
    const r = knockout(pairUp(W, R, Th), o); ph.push(...r); return done(ph, r.at(-1).m.w, r.at(-1).m);
  }
  if (mode === 'ucl') {
    const mds = uclLeague(T, o), st = tableOf(T, mds.flat());
    ph.push({ type: 'table', name: 'League phase', teams: T, mds, st, zones: [8, 24], lg: 'ucl' });
    const top = st.slice(0, 8).map(x => x.t), po = st.slice(8, 24).map(x => x.t);
    const pms = []; for (let i = 0; i < 8; i++) pms.push(play(po[i], po[15 - i], { ...o, ko: true }));
    ph.push({ type: 'ko', name: 'Knockout play-offs', ms: pms });
    const order = []; top.forEach((t, i) => order.push(t, pms[7 - i].w));
    const r = knockout(order, o); ph.push(...r); return done(ph, r.at(-1).m.w, r.at(-1).m);
  }
  if (mode === 'league') {
    const mds = roundRobin(T, o), st = tableOf(T, mds.flat());
    ph.push({ type: 'table', name: 'The season', teams: T, mds, st, zones: [1, 0], lg: 'league' });
    return done(ph, st[0].t, null, st);
  }
  function done(phases, champ, final, st) { return { phases, champ, final, st }; }
}

/* ================= UI helpers ================= */
let SPEED = 1, SKIP = false, BASESPEED = 1, WATCHING = false;
// scaled "tournament clock": slowing SPEED mid-wait slows everything already in progress
let GT = 0, GTL = performance.now();
const gnow = () => { const n = performance.now(); GT += (n - GTL) * SPEED; GTL = n; return GT; };
function setSpeed() { gnow(); SPEED = WATCHING ? .04 : BASESPEED; }
let PACE = 1; // rounds get slower as the tournament goes on
const wait = ms => SKIP ? Promise.resolve() : new Promise(r => { const end = gnow() + ms * PACE; const tick = () => { if (SKIP) return r(); const left = end - gnow(); if (left <= 0) r(); else setTimeout(tick, Math.min(120, left / SPEED)); }; tick(); });
function toast(t) { const e = document.createElement('div'); e.className = 'toast'; e.textContent = t; document.body.appendChild(e); requestAnimationFrame(() => e.classList.add('on')); setTimeout(() => { e.classList.remove('on'); setTimeout(() => e.remove(), 400); }, 2200); }
function topbar(back) {
  return `<div class="top">${back ? `<button class="back" data-go="${back}">‹ Back</button>` : `<img src="${IMG.logo}" alt="Bambam Explains">`}
  <button class="pill" data-go="shop">${coin}<span class="cr">${S.credits}</span><span class="plus">+</span></button></div>`;
}
function footer() {
  return `<footer class="ft2"><a class="sub-btn" href="https://www.youtube.com/@bambamexplains?sub_confirmation=1" target="_blank" rel="noopener">▶ Subscribe</a></footer>`;
}
const MORE_V = ['rMPmBRF13v4', '8LPKx5SnDMM', 'pkrpRkPZQuQ', 'TtiUK9gZ10g', 'wqo_PasQi2Q', 'BvINHwFqI3I'];
const MODE_ART = {
  wc: 'radial-gradient(120% 120% at 100% 0,rgba(255,210,31,.35),transparent 55%),linear-gradient(135deg,#1d3470,#16295a)',
  ucl: 'radial-gradient(120% 120% at 100% 0,rgba(79,141,255,.45),transparent 60%),linear-gradient(135deg,#1d3470,#16295a)',
  euro: 'radial-gradient(120% 120% at 100% 0,rgba(53,208,127,.35),transparent 60%),linear-gradient(135deg,#1d3470,#16295a)',
  cup: 'radial-gradient(120% 120% at 100% 0,rgba(255,90,90,.35),transparent 60%),linear-gradient(135deg,#1d3470,#16295a)',
  league: 'radial-gradient(120% 120% at 100% 0,rgba(180,120,255,.35),transparent 60%),linear-gradient(135deg,#1d3470,#16295a)',
  quick: 'radial-gradient(120% 120% at 100% 0,rgba(255,255,255,.22),transparent 60%),linear-gradient(135deg,#1d3470,#16295a)'
};
const MODE_FLAGS = { wc: ['br', 'ar', 'fr', 'gb-eng', 'es'], euro: ['es', 'de', 'it', 'pt'] };
function modeDeco(k) {
  if (MODE_FLAGS[k]) return `<div style="position:absolute;top:12px;left:12px;display:flex;gap:4px">${MODE_FLAGS[k].map(f => `<img class="flag" src="${FLAG(f)}" style="width:22px;height:16px">`).join('')}</div>`;
  if (k === 'ucl' || k === 'cup' || k === 'league') { const ids = k === 'ucl' ? CLUB_IDS.slice(0, 4) : CLUB_IDS.slice(4, 7); return `<div style="position:absolute;top:10px;left:12px;display:flex;gap:4px">${ids.map(i => crestSVG(TEAMS[i], 18)).join('')}</div>`; }
  return `<div style="position:absolute;top:12px;left:12px;display:flex;gap:6px;align-items:center"><img class="flag" src="${FLAG('br')}" style="width:22px;height:16px"><b class="H" style="font-size:13px;color:var(--yel)">VS</b>${crestSVG(TEAMS[CLUB_IDS[0]], 18)}</div>`;
}

/* ================= SCREENS ================= */
function go(s) { hbStop(); document.querySelectorAll('.fol').forEach(e => e.remove()); clearTips(); SKIP = true; hideBam(); ambient(false); if (GATE) GATE('next'); window.scrollTo(0, 0); ({ home: () => build(), build, shop, request, dream, cert: certScreen })[s](); }
document.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) go(b.dataset.go); });


/* ================= DREAM XI (premium: build your own team of real players) ================= */
const POSN = { G: 'Goalkeeper', D: 'Defender', M: 'Midfielder', A: 'Attacker' };
const FORMS = { '4-3-3': [4, 3, 3], '4-4-2': [4, 4, 2], '4-2-3-1': [4, 2, 3, 1], '3-5-2': [3, 5, 2], '3-4-3': [3, 4, 3], '5-3-2': [5, 3, 2], '4-1-4-1': [4, 1, 4, 1], '4-5-1': [4, 5, 1] };
function formRows(f) { const r = FORMS[f] || FORMS['4-3-3']; return [1, ...r]; }
function formPos(f) { const rows = formRows(f), out = []; rows.forEach((n, ri) => { const p = ri === 0 ? 'G' : ri === 1 ? 'D' : ri === rows.length - 1 ? 'A' : 'M'; for (let k = 0; k < n; k++) out.push(p); }); return out; }
const PL = PLAYERS.map(([n, pos, sub, club, cz, r, price], i) => ({ i, n, pos, sub, club, cz, r, price: Math.max(1, Math.round(price / 2)), key: NORM(n + ' ' + club + ' ' + cz) }));
const PKEY = p => p.n + '|' + p.cz + '|' + p.pos;
const PIDX = {}; PL.forEach(p => { PIDX[PKEY(p)] = p.i; });
const D = (() => { const s = store.get('dream2', null) || { name: '', form: '4-3-3', slots: Array(11).fill(null), owned: [] }; const k2i = k => k == null ? null : (PIDX[k] ?? null); return { name: s.name, form: s.form || '4-3-3', slots: s.slots.map(k2i), owned: s.owned.map(k2i).filter(x => x != null), star: !!s.star }; })();
function saveD() { pushSquad(); store.set('dream2', { star: D.star, name: D.name, form: D.form, slots: D.slots.map(i => i == null ? null : PKEY(PL[i])), owned: D.owned.map(i => PKEY(PL[i])) }); }
let dSlot = 0, dq = '';
const dreamAvg = () => { const s = D.slots.filter(x => x != null); return s.length ? s.reduce((a, i) => a + PL[i].r, 0) / s.length : 0; };
function dreamReg() {
  const full = D.slots.every(x => x != null);
  if (!full) { delete TEAMS['d:dream']; return null; }
  const t = { id: 'd:dream', name: (D.name || 'My Dream XI').trim(), flag: '', elo: Math.round(1100 + (dreamAvg() - 60) * 35), kind: 'club', league: 'Dream XI · your team', dream: true };
  t.key = NORM(t.name + ' dream'); TEAMS['d:dream'] = t; return t;
}
dreamReg();
const surname = n => { const p = n.split(' '); return p.length > 1 ? p.slice(1).join(' ') : n; };
function dreamScorer() { const ids = D.slots.filter(x => x != null); const w = ids.map(i => ({ i, w: PL[i].pos === 'A' ? 5 : PL[i].pos === 'M' ? 2.5 : PL[i].pos === 'D' ? .7 : .02 })); let r = Math.random() * w.reduce((a, x) => a + x.w, 0); for (const x of w) { r -= x.w; if (r <= 0) return surname(PL[x.i].n); } return ''; }
function starPick() {
  const picks = ['A', 'M', 'D', 'G'].flatMap(p => PL.filter(x => x.pos === p).slice(0, 3));
  app.innerHTML = `<div class="top"><button class="back" data-go="home">‹ Back</button><button class="pill" data-go="shop">${coin}<span class="cr">${S.credits}</span><span class="plus">+</span></button></div>
  <div class="scr"><div class="sh2"><small>Build your club</small><h1 class="H">Pick your <span>star</span></h1><p>Every club starts with one superstar, <b>free</b>. Choose wisely: he's yours for good.</p></div>
  <div class="stars">${picks.map(p => `<button class="stc" data-star="${p.i}"><span class="r H">${p.r}</span><b>${esc(p.n)}</b><small>${POSN[p.pos]} · ${esc(p.club)}</small><em>FREE</em></button>`).join('')}</div></div>`;
  app.querySelectorAll('[data-star]').forEach(b => b.onclick = () => {
    const p = PL[+b.dataset.star], FORM = formPos(D.form);
    D.owned.push(p.i); D.star = true; const s = FORM.findIndex((x, k) => x === p.pos && D.slots[k] == null); if (s >= 0) D.slots[s] = p.i;
    saveD(); dreamReg(); dSlot = Math.max(0, D.slots.findIndex(x => x == null)); toast(`${surname(p.n)} signed for free!`); window.scrollTo(0, 0); dream();
  });
}
// players you already own but aren't in the XI: your subs bench
// visible substitution: the board goes up, players swap places
function subFX(k, pin, pout, from) {
  const slot = app.querySelector(`[data-slot="${k}"]`); if (!slot) return; const sr = slot.getBoundingClientRect();
  const ghost = (p, cls, a, z) => { const g = document.createElement('div'); g.className = 'sghost ' + cls; g.innerHTML = `<b>${p.r}</b><span>${esc(surname(p.n))}</span>`; g.style.left = (a.left + a.width / 2) + 'px'; g.style.top = (a.top + a.height / 2) + 'px'; document.body.appendChild(g);
    requestAnimationFrame(() => requestAnimationFrame(() => { g.style.left = (z.left + z.width / 2) + 'px'; g.style.top = (z.top + z.height / 2) + 'px'; })); setTimeout(() => g.remove(), 1150); };
  slot.classList.add('subhide'); ghost(pin, 'in', from, sr);
  if (pout != null) { const be = app.querySelector(`[data-bench="${pout}"]`), br = be ? be.getBoundingClientRect() : { left: sr.left, top: innerHeight + 40, width: 0, height: 0 }; ghost(PL[pout], 'out', sr, br); if (be) { be.style.visibility = 'hidden'; setTimeout(() => { be.style.visibility = ''; be.classList.add('subnew'); }, 900); } }
  setTimeout(() => { slot.classList.remove('subhide'); slot.classList.add('subin'); }, 880);
  const pitch = app.querySelector('.pitch'), pr = pitch ? pitch.getBoundingClientRect() : sr, bd = document.createElement('div'); bd.className = 'subboard';
  bd.innerHTML = `<div class="sbt">SUBSTITUTION</div><div class="sbi">▲ ${esc(surname(pin.n))} <em>${pin.r}</em></div>${pout != null ? `<div class="sbo">▼ ${esc(surname(PL[pout].n))} <em>${PL[pout].r}</em></div>` : ''}`;
  bd.style.left = (pr.left + pr.width / 2) + 'px'; bd.style.top = Math.max(70, pr.top + 10) + 'px'; document.body.appendChild(bd); thud(.04);
  setTimeout(() => bd.classList.add('off'), 1700); setTimeout(() => bd.remove(), 2100);
}
function benchHTML() {
  const b = D.owned.filter(i => !D.slots.includes(i)).map(i => PL[i]).sort((a, c) => 'GDMA'.indexOf(a.pos) - 'GDMA'.indexOf(c.pos) || c.r - a.r);
  if (!b.length) return '';
  return `<div class="bench"><div class="lbl2">Your subs bench · ${b.length} owned · tap to bring on</div><div class="bscroll">${b.map(p => `<button class="bp" data-bench="${p.i}"><b>${p.r}</b><span>${esc(surname(p.n))}</span><em>${p.pos}</em></button>`).join('')}</div></div>`;
}
function dream(live) {
  D.star = true;
  const FORM = formPos(D.form), rowsN = formRows(D.form);
  let k = 0; const rows = rowsN.map(n => { const r = []; for (let x = 0; x < n; x++) r.push(k++); return r; }).reverse();
  const pos = FORM[dSlot], q = NORM(dq.trim());
  const avail = p => p.pos === pos && !D.slots.includes(p.i);
  let listHTML;
  const prow = p => { const own = D.owned.includes(p.i), inT = D.slots.includes(p.i); return `<button class="row ${inT ? 'on' : ''}" data-pl="${p.i}"><span class="rt">${p.r}</span><span class="n">${esc(p.n)}<small>${esc(p.club)} · ${esc(p.cz)}</small></span><span class="pz2 ${own ? 'own' : ''}">${inT ? 'In team' : own ? 'In squad' : '+ Add'}</span></button>`; };
  if (q) { const res = PL.filter(p => p.pos === pos && p.key.includes(q)).slice(0, 40); listHTML = `<div class="list">${res.map(prow).join('') || '<div class="ms" style="padding:14px">No players found. Try a surname or club.</div>'}</div>`; }
  else {
    const owned = PL.filter(p => avail(p) && D.owned.includes(p.i));
    const stars = PL.filter(p => avail(p) && !D.owned.includes(p.i)).slice(0, 3);
    const bargains = PL.filter(p => avail(p) && !D.owned.includes(p.i)).slice(3, 6);
    listHTML = `${owned.length ? `<div class="lbl2">Your players</div><div class="list">${owned.map(prow).join('')}</div>` : ''}<div class="lbl2">Suggested</div><div class="list">${stars.map(prow).join('')}</div><div class="lbl2">More stars</div><div class="list">${bargains.map(prow).join('')}</div>`;
  }
  const full = D.slots.every(x => x != null), avg = dreamAvg(), n = D.slots.filter(x => x != null).length;
  const html = `<div class="top"><button class="back" data-go="home">‹ Back</button><button class="pill" data-go="shop">${coin}<span class="cr">${S.credits}</span><span class="plus">+</span></button></div>
  <div class="scr"><div class="sh2"><small>Build your club</small><h1 class="H">Your <span>XI</span></h1><p>Search any of ${PL.length.toLocaleString()} real players. Pick anyone, free. Playing as your club costs 50 tokens a sim, any tournament.</p></div>
  <input class="inp" id="dn" maxlength="28" placeholder="Name your club, e.g. Bambam FC" value="${esc(D.name)}">
  <div class="forms">${Object.keys(FORMS).map(f => `<button data-form="${f}" class="${D.form === f ? 'on' : ''}">${f}</button>`).join('')}</div>
  <div class="pitch">${rows.map(r => `<div class="prow">${r.map(s => { const p = D.slots[s] != null ? PL[D.slots[s]] : null; return `<button class="pslot ${s === dSlot ? 'sel' : ''} ${p ? 'f' : ''}" data-slot="${s}">${p ? `<b>${p.r}</b><span>${esc(surname(p.n))}</span>` : `<b>+</b><span>${FORM[s]}</span>`}</button>`; }).join('')}</div>`).join('')}</div>
  ${benchHTML()}${full ? '' : `<button class="btn alt sm" id="autof" style="margin-top:10px">⚡ Auto-fill the other ${11 - n} with top players</button>`}<div class="dstat"><span>Rating <b>${avg ? avg.toFixed(1) : '–'}</b></span><span>${n}/11</span><span>Squad <b>${D.owned.length}</b></span></div>
  <div class="card2" style="margin-top:14px"><div class="wh" style="margin-bottom:10px"><span class="num">${pos}</span><b class="H">Pick ${pos === 'A' ? 'an' : 'a'} ${POSN[pos].toLowerCase()}</b></div>
  <input class="search big" id="dq" placeholder="Search a player, club or country" value="${esc(dq)}" autocomplete="off">
  ${listHTML}</div></div>
  <div class="go"><button class="btn" id="usedream" ${full ? '' : 'disabled'}>${full ? `Play as ${esc((D.name || 'My Dream XI').trim())}` : `Pick ${11 - n} more player${11 - n === 1 ? '' : 's'}`}</button></div><div style="height:90px"></div>`;
  paint(html, 'dream');
  const re = (keep = true) => { const y = window.scrollY; dream(); window.scrollTo(0, y); };
  const dn = app.querySelector('#dn'); dn.oninput = () => { D.name = dn.value; saveD(); const u = app.querySelector('#usedream'); if (u && !u.disabled) u.textContent = `Play as ${(D.name || 'My Dream XI').trim()}`; };
  app.querySelectorAll('[data-slot]').forEach(b => b.onclick = () => { dSlot = +b.dataset.slot; dq = ''; re(false); setTimeout(() => app.querySelector('#dq').scrollIntoView({ behavior: 'smooth', block: 'center' }), 30); });
  app.querySelectorAll('[data-form]').forEach(b => b.onclick = () => {
    const nf = b.dataset.form; if (nf === D.form) return;
    const pool = D.slots.filter(x => x != null), np = formPos(nf), ns = np.map(p => { const k = pool.findIndex(i => PL[i].pos === p); return k >= 0 ? pool.splice(k, 1)[0] : null; });
    D.form = nf; D.slots = ns; saveD(); dreamReg(); const nx = ns.findIndex(x => x == null); dSlot = nx >= 0 ? nx : 0; re(false);
    if (pool.length) toast(`${pool.length} player${pool.length > 1 ? 's' : ''} moved to your bench`);
  });
  const qi = app.querySelector('#dq'); qi.oninput = () => { dq = qi.value; dream(true); };
  const place = i => { const k = D.slots.indexOf(i); if (k >= 0) D.slots[k] = null; D.slots[dSlot] = i; saveD(); const nx = D.slots.findIndex(x => x == null); if (nx >= 0) dSlot = nx; dq = ''; dreamReg(); re(false); };
  app.querySelectorAll('[data-bench]').forEach(b => b.onclick = () => {
    const p = PL[+b.dataset.bench];
    let k = FORM[dSlot] === p.pos ? dSlot : FORM.findIndex((ps, j) => ps === p.pos && D.slots[j] == null);
    if (k < 0) k = FORM.findIndex(ps => ps === p.pos);
    if (k < 0) return toast(`No ${POSN[p.pos].toLowerCase()} spot in ${D.form}. Try another formation.`);
    const from = b.getBoundingClientRect(), out = D.slots[k]; D.slots[k] = p.i; saveD(); dreamReg(); dSlot = k;
    re(false); subFX(k, p, out, from);
  });
  app.querySelectorAll('[data-pl]').forEach(b => b.onclick = () => {
    const p = PL[+b.dataset.pl];
    if (D.slots.includes(p.i) && D.slots[dSlot] === p.i) return;
    place(p.i);
  });
  const af = app.querySelector('#autof'); if (af) af.onclick = () => {
    D.slots.forEach((x, k) => { if (x != null) return; const ps = FORM[k];
      const c = PL.find(p => p.pos === ps && !D.slots.includes(p.i) && D.owned.includes(p.i)) || PL.find(p => p.pos === ps && !D.slots.includes(p.i));
      if (c) D.slots[k] = c.i; });
    saveD(); dreamReg(); dq = ''; dSlot = 0; window.scrollTo(0, 0); dream(); toast('Squad filled. Tap any shirt to swap.'); };
  const ub = app.querySelector('#usedream'); ub.onclick = () => { if (!dreamReg()) return; S.follow = 'd:dream'; S.mode = null; S.picked = []; S.q = ''; S.hist = ['start']; S.step = 'mode'; go('build'); };
}

/* ---------- step-by-step builder: team -> tournament -> field -> simulate ---------- */
const KIND = id => id && id !== 'none' ? TEAMS[id].kind : null;
function modesFor(f) {
  const k = KIND(f);
  if (f && TEAMS[f] && TEAMS[f].dream) return Object.keys(MODES);
  return Object.keys(MODES).filter(m => {
    if (!k) return true;
    if (MODES[m].pool === 'nations' && k !== 'nation') return false;
    if (MODES[m].pool === 'clubs' && k !== 'club') return false;
    if (m === 'euro' && !UEFA.includes(TEAMS[f].name)) return false;
    return true;
  });
}
function defaultField(mode, size, f) {
  const m = MODES[mode], me = f && f !== 'none' ? f : null;
  if (mode === 'quick') return me ? [me] : [];
  let ids = m.preset ? m.preset() : (KIND(me) === 'club' ? CLUB_IDS : NAT_IDS).slice(0, size);
  ids = ids.slice(0, size);
  if (me && !ids.includes(me)) { const weakest = [...ids].sort((a, b) => TEAMS[a].elo - TEAMS[b].elo)[0]; ids[ids.indexOf(weakest)] = me; }
  return ids;
}
/* ---------- add to home screen ---------- */
let A2HS = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); A2HS = e; });
const IS_IOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const STANDALONE = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
const showA2 = () => !STANDALONE && !store.get('a2hs_x', false);
function tokenInfo() {
  const d = document.createElement('div'); d.className = 'modal'; springClose(d);
  d.innerHTML = `<div class="sh"><h3 class="H">${coin} How Bambam Tokens work</h3><ol class="a2">
  <li>Your <b>first sim is free</b>, and you get <b>20 free tokens</b> on top for another one.</li>
  <li><b>Pick a team:</b> any tournament is <b>20 tokens</b>. <b>Build your club:</b> any tournament is <b>50 tokens</b>. Chaos mode and the odds are included; <b>boosting a team costs 100</b>.</li>
  <li>Every paid sim comes with <b>2 free re-sims</b> of the exact same setup.</li>
  <li>Tokens only come off when you press <b>Simulate</b>.</li>
  <li>Picking players for your club is <b>free</b>, and your squad is saved for next time.</li>
  <li>If your team wins a tournament, you get that sim's tokens back.</li>
  <li>Need more? <b>1,000 tokens are A$5</b>, that's 50 sims. Tokens never expire.</li></ol>
  <button class="btn" id="gt">Get Bambam Tokens</button><div style="height:10px"></div><button class="btn dk sm" id="cl">Got it</button></div>`;
  document.body.appendChild(d); d.querySelector('#cl').onclick = () => d.remove(); d.onclick = e => { if (e.target === d) d.remove(); };
  d.querySelector('#gt').onclick = () => { d.remove(); go('shop'); };
}
function a2hsSheet() {
  const d = document.createElement('div'); d.className = 'modal'; springClose(d);
  const steps = IS_IOS ? `<ol class="a2"><li>Tap the <b>Share</b> button <span class="ico">⬆︎</span> at the bottom of Safari</li><li>Scroll down and tap <b>Add to Home Screen</b></li><li>Tap <b>Add</b>. Bambam Sim is now on your phone like an app</li></ol>`
    : `<ol class="a2"><li>Tap the <b>⋮</b> menu at the top right of Chrome</li><li>Tap <b>Add to Home screen</b> (or <b>Install app</b>)</li><li>Tap <b>Add</b>. Bambam Sim is now on your phone like an app</li></ol>`;
  d.innerHTML = `<div class="sh"><h3 class="H">📲 Make it an app</h3><p>Put Bambam Sim on your home screen. One tap to open, full screen, no browser bars.</p>${A2HS ? '<button class="btn" id="ins">Add to home screen</button><div style="height:12px"></div><p style="margin:0 0 6px">Or do it yourself:</p>' : ''}${steps}<button class="btn dk sm" id="cl">Got it</button></div>`;
  document.body.appendChild(d);
  const close = () => { d.remove(); };
  d.querySelector('#cl').onclick = close; d.onclick = e => { if (e.target === d) close(); };
  const ins = d.querySelector('#ins'); if (ins) ins.onclick = async () => { A2HS.prompt(); const r = await A2HS.userChoice.catch(() => null); A2HS = null; if (r && r.outcome === 'accepted') { store.set('a2hs_x', true); toast('Added to your home screen'); } close(); build(); };
}

/* ================= STEP-BY-STEP FLOW: one screen per step ================= */
const POPULAR = ['n:England', 'n:Brazil', 'n:Argentina', 'n:Spain', 'n:France', 'n:Germany', 'c:Real Madrid', 'c:Barcelona', 'c:Manchester City', 'c:Arsenal', 'c:Liverpool', 'c:Bayern Munich'];
const MODE_ORDER = ['wc', 'ucl', 'euro', 'cup', 'league', 'quick', 'custom'];
S.step = 'start'; S.hist = [];
function nav(step) { S.hist.push(S.step); S.step = step; S.q = ''; window.scrollTo(0, 0); build(); }
function back() { S.step = S.hist.pop() || 'start'; S.q = ''; window.scrollTo(0, 0); build(); }
function home() { S.step = 'start'; S.hist = []; build(); }
const STEPN = { start: 1, team: 1, mode: 2, opp: 3, setup: 3, src: 3, srckey: 3, style: 3, csize: 3, field: 3, ready: 4 };
function shell(title, sub, body, opts = {}) {
  const n = STEPN[S.step] || 1;
  return `<div class="top">${S.step === 'start' ? `<img src="${IMG.logo}" alt="Bambam Explains">` : `<button class="back" id="bk">‹ Back</button>`}
  <button class="pill" data-go="shop">${coin}<span class="cr">${S.credits}</span><span class="plus">+</span></button></div>
  <div class="prog2"><i style="width:${n * 25}%"></i></div>
  <div class="scr ${opts.fill ? 'fill' : ''}"><div class="sh2">${S.step === 'start' ? '' : `<small>Step ${n} of 4</small>`}<h1 class="H">${title}</h1>${sub ? `<p>${sub}</p>` : ''}</div>${body}${opts.fill ? opts.foot || '' : ''}</div>${opts.fill ? '' : opts.foot || ''}`;
}
const teamRow = (i, on, extra = '') => { const t = TEAMS[i]; return `<button class="row ${on ? 'on' : ''}" data-pick="${esc(i)}">${badge(t, 26)}<span class="n">${esc(t.name)}${t.league ? `<small>${esc(t.league)}</small>` : ''}</span>${extra || `<span class="st">${stars(t.elo)}</span>`}</button>`; };
const searchList = (pool, exclude, mark, limit = 60) => { const q = NORM(S.q.trim()); return pool.filter(i => !exclude.includes(i) && (!q || TEAMS[i].key.includes(q))).slice(0, limit); };
/* ---------- first-run hints (each shows once, one at a time) ---------- */
const TSEEN = new Set(store.get('tips', [])); let TQ = [], TON = null;
function tip(key, sel, html, first, info) { if (TSEEN.has(key) || TQ.some(q => q.key === key) || (TON && TON.key === key)) return; TQ[first ? 'unshift' : 'push']({ key, sel, html, info, force: GUIDE }); if (!TON) setTimeout(nextTip, 600); }
// first run = guided tour: every hint must be followed (the rest of the screen is blocked)
let GUIDE = FREE1() && !store.get('guided', false);
let GB = null;
function guideOff() { GUIDE = false; store.set('guided', true); }
function nextTip() {
  if (TON) return; const q = TQ.shift(); if (!q) return; const els = [...document.querySelectorAll(q.sel)].filter(e => e.getClientRects().length);
  if (!els.length) return nextTip();
  TSEEN.add(q.key); store.set('tips', [...TSEEN]);
  const force = q.force, act = force && !q.info;
  const t = document.createElement('div'); t.className = 'tip' + (force ? ' gtip' : ''); t.innerHTML = `${force ? '<small>QUICK TOUR</small>' : ''}<span>${q.html}</span>${act ? '<em>👆 Tap the highlighted bit to carry on</em>' : '<button>Got it</button>'}`; document.body.appendChild(t);
  let blk = [];
  if (force) { blk = [0, 1, 2, 3, 4].map(i => { const b = document.createElement('div'); b.className = i === 4 ? 'gspot' + (act ? '' : ' gsolid') : 'gblk'; if (i < 4 || !act) b.onclick = e => { e.stopPropagation(); t.classList.remove('nudge'); void t.offsetWidth; t.classList.add('nudge'); }; document.body.appendChild(b); return b; }); }
  els.forEach(e => e.classList.add('tipon'));
  const place = () => {
    const live = [...document.querySelectorAll(q.sel)].filter(e => e.getClientRects().length);
    if (!live.length) return close();
    if (!live.length) return;
    let L = 1e9, T = 1e9, R = -1e9, B = -1e9; live.forEach(e => { const r = e.getBoundingClientRect(); L = Math.min(L, r.left); T = Math.min(T, r.top); R = Math.max(R, r.right); B = Math.max(B, r.bottom); });
    const pd = 6; L -= pd; T -= pd; R += pd; B += pd;
    if (force) { const W = innerWidth, H = innerHeight, st = (b, x, y, w, h) => Object.assign(b.style, { left: x + 'px', top: y + 'px', width: Math.max(0, w) + 'px', height: Math.max(0, h) + 'px' });
      st(blk[0], 0, 0, W, T); st(blk[1], 0, B, W, H - B); st(blk[2], 0, T, L, B - T); st(blk[3], R, T, W - R, B - T); st(blk[4], L, T, R - L, B - T); }
    const w = Math.min(320, innerWidth - 24), cx = Math.max(12 + w / 2, Math.min(innerWidth - 12 - w / 2, (L + R) / 2)), below = (T + B) / 2 < innerHeight * .45;
    t.style.width = w + 'px'; t.style.left = (cx - w / 2) + 'px'; t.style.setProperty('--ax', Math.max(18, Math.min(w - 18, (L + R) / 2 - (cx - w / 2))) + 'px');
    t.style.top = t.style.bottom = '';
    if (below) { t.style.top = Math.min(innerHeight - 150, B + 12) + 'px'; t.classList.add('dn'); } else { t.style.bottom = Math.min(innerHeight - 150, innerHeight - T + 12) + 'px'; t.classList.remove('dn'); }
    // tall targets: keep the hint on screen
    if (B - T > innerHeight * .6) { t.style.top = ''; t.style.bottom = '14px'; t.classList.remove('dn'); t.classList.add('noar'); }
  };
  const iv = setInterval(place, 120);
  const close = () => { if (!TON || TON.el !== t) return; clearInterval(iv); t.remove(); blk.forEach(b => b.remove()); document.querySelectorAll('.tipon').forEach(e => e.classList.remove('tipon')); TON = null; setTimeout(nextTip, 400); };
  TON = { key: q.key, el: t, tgt: els[0], close };
  place();
  const bt = t.querySelector('button'); if (bt) bt.onclick = close;
  if (!force) setTimeout(close, 7000);
}
function clearTips() { TQ = []; if (TON) TON.close(); TQ = []; }
function stepTips() {
  const st = S.step;
  if (GUIDE) {
    if (st === 'start') tip('g1', '.big2.mos', '👋 Welcome! Let\'s run your <b>free sim</b>. Tap <b>Pick a team</b>.');
    if (st === 'team') tip('g2', '#q, .tiles, .list', 'Search for <b>any country or club</b>, or tap one below. We\'ll follow them all the way.');
    if (st === 'mode') tip('g3', '.mlist', 'Now pick a <b>tournament</b>. This one\'s <b>free</b>.');
    if (st === 'setup') tip('g3b', '.bigopts', 'How many teams should play? Tap one.');
    if (st === 'opp') tip('g3c', '#q, .tabs, .list', 'Pick who they play.');
    if (st === 'src' || st === 'srckey' || st === 'style') tip('g3d' + st, '.olist, #q', 'Tap an option to carry on.');
    if (st === 'csize') tip('g3e', '#nx', 'Happy with that? Tap <b>Next</b>.');
    if (st === 'field') tip('g3f', '.tools, #done', 'Tap <b>Shuffle in random teams</b>, then <b>Done</b>.');
    if (st === 'ready') { tip('g4', '.pill', 'These are your <b>Bambam Tokens</b>. Your first sim costs nothing. After that, sims cost tokens. Tap here any time to get more.', false, true); tip('g5', '#sim', 'All set. Tap <b>Simulate</b> to start your free sim! 🎁'); }
    return;
  }
  if (st === 'team') tip('team', '#q', 'Search any country or club, or tap one below. We\'ll follow them through the whole tournament.');
  if (st === 'ready') { tip('extras', '[data-opts]', 'Optional extras: Chaos mode, the real odds, or boost a team.'); }
}
// redraw by patching the page in place, so nothing flickers or re-animates
function morphNode(a, b) {
  if (a.nodeType !== b.nodeType || a.nodeName !== b.nodeName) { a.replaceWith(b); return; }
  if (a.nodeType === 3 || a.nodeType === 8) { if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue; return; }
  if (a.nodeType !== 1) return;
  const sig = e => e.id + '|' + [...e.attributes].filter(x => x.name.startsWith('data-')).map(x => x.name + '=' + x.value).join(',');
  if (sig(a) !== sig(b)) { a.replaceWith(b); return; } // different control: swap it so no old click handler survives
  for (const at of [...a.attributes]) if (!b.hasAttribute(at.name)) a.removeAttribute(at.name);
  for (const at of [...b.attributes]) if (a.getAttribute(at.name) !== at.value) a.setAttribute(at.name, at.value);
  if ((a.tagName === 'INPUT' || a.tagName === 'TEXTAREA') && a !== document.activeElement && a.value !== (b.getAttribute('value') || '')) a.value = b.getAttribute('value') || '';
  if (a.tagName === 'SELECT') { morphKids(a, b); const sel = b.querySelector('option[selected]'); a.value = sel ? sel.value : ''; return; }
  if (a.tagName === 'CANVAS' || a.tagName === 'SVG' || a.namespaceURI === 'http://www.w3.org/2000/svg') { if (a.outerHTML !== b.outerHTML) a.replaceWith(b); return; }
  morphKids(a, b);
}
function morphKids(a, b) {
  const an = [...a.childNodes], bn = [...b.childNodes];
  bn.forEach((n, i) => { if (i < an.length) morphNode(an[i], n); else a.appendChild(n); });
  for (let i = bn.length; i < an.length; i++) an[i].remove();
}
function paint(html, key) {
  const cur = app.firstElementChild;
  if (!cur || cur.__pk !== key) app.innerHTML = html; // new screen: draw fresh
  else { const t = document.createElement('div'); t.innerHTML = html; morphKids(app, t); } // same screen: patch in place
  if (app.firstElementChild) app.firstElementChild.__pk = key;
}
// typing in a search box only swaps the results under it (no full-page redraw)
function swapAfter(sel, html) {
  const tmp = document.createElement('div'); tmp.innerHTML = html; const nq = tmp.querySelector(sel), oq = app.querySelector(sel);
  if (!nq || !oq || nq.parentNode.className !== oq.parentNode.className) { app.innerHTML = html; return; }
  let n = oq.nextSibling; while (n) { const x = n.nextSibling; n.remove(); n = x; }
  const add = []; let m = nq.nextSibling; while (m) { add.push(m); m = m.nextSibling; } add.forEach(e => oq.parentNode.appendChild(e));
}
function build(live) {
  const f = S.follow, ft = f && f !== 'none' ? TEAMS[f] : null, m = S.mode ? MODES[S.mode] : null;
  let h = '';
  const step = S.step;
  if (step === 'start') {
    const dt = TEAMS['d:dream'];
    h = shell('Who wins? <span>You decide.</span>', '',
      `<div class="two">
        <button class="big2 gold" data-go="dream">${pitchBg()}<img class="dbig" src="${dreamBadge()}" alt=""><span class="art2"><span class="star">★</span></span><b class="H">${dt ? esc(dt.name) : 'Build your club'}</b><small>${dt ? `Your club · rated ${dreamAvg().toFixed(1)}` : 'Sign real players into your own XI'}</small><i>›</i></button>
        <button class="big2 mos" data-start="team">${mosaic()}<b class="H">Pick a team</b><small>Any country or club</small><i>›</i></button>
      </div>`,
      { foot: footer(), fill: true });
  } else if (step === 'team') {
    const q = S.q.trim(), dt = TEAMS['d:dream'];
    const res = q ? searchList([...NAT_IDS, ...CLUB_IDS], [], null, 60) : [];
    h = shell('Pick your <span>team</span>', 'We\'ll follow them all the way. Every country and 13,000+ clubs.',
      `<input class="search big" id="q" placeholder="Search any country or club" value="${esc(S.q)}" autocomplete="off">
      ${q ? `<div class="list tall">${res.map(i => teamRow(i, false)).join('') || '<div class="ms" style="padding:14px">No teams found.</div>'}</div>` :
      `<div class="lbl2">Popular</div><div class="tiles">${POPULAR.filter(i => TEAMS[i]).map(i => `<button class="tile" data-pick="${esc(i)}">${badge(TEAMS[i], 40)}<span>${esc(short(TEAMS[i].name))}</span></button>`).join('')}</div>
`}`,
      {});
  } else if (step === 'mode') {
    h = shell('Pick a <span>tournament</span>', ft ? `${badge(ft, 18)} Following <b>${esc(ft.name)}</b>` : 'No team, just watching',
      `<div class="mlist">${MODE_ORDER.filter(k => modesFor(f).includes(k)).map(k => { const mm = MODES[k]; return `<button class="mrow" data-mode="${k}" style="background:${MODE_ART[k]}"><span class="ic">${modeDeco(k).replace(/position:absolute;top:\d+px;left:\d+px;/, '')}</span><span class="tx"><b class="H">${mm.t}</b><small>${mm.s}</small></span><span class="c">${FREE1() ? '<b class="fr1">FREE</b>' : `${coin}${f === 'd:dream' ? PRICE_CLUB : PRICE_TEAM}`}</span></button>`; }).join('')}</div>`);
  } else if (step === 'opp') {
    const res = searchList(S.tab === 'clubs' ? CLUB_IDS : NAT_IDS, ft ? [f] : [], null, 80);
    h = shell(ft ? `${esc(short(ft.name))} vs <span>who?</span>` : 'Pick <span>two teams</span>', ft ? 'Pick the opponent.' : `${S.picked.length}/2 picked`,
      `<input class="search big" id="q" placeholder="Search a country or club" value="${esc(S.q)}" autocomplete="off">
      <div class="tabs"><button data-tab="nations" class="${S.tab === 'nations' ? 'on' : ''}">Countries</button><button data-tab="clubs" class="${S.tab === 'clubs' ? 'on' : ''}">Clubs</button></div>
      <div class="list tall">${res.map(i => teamRow(i, S.picked.includes(i))).join('')}</div>`);
  } else if (step === 'setup') {
    h = shell('How many <span>teams?</span>', m.t, `<div class="bigopts">${m.sizes.map(n => `<button data-size="${n}"><b class="H">${n}</b><span>teams</span><em>${coin}${f === "d:dream" ? PRICE_CLUB : PRICE_TEAM}</em></button>`).join('')}</div>`);
  } else if (step === 'src') {
    h = shell('Who\'s <span>playing?</span>', 'Custom tournament · step A', `<div class="olist">${Object.entries(SRC).map(([k, v]) => `<button data-src="${k}"><b>${v.t}</b><small>${v.s}</small><i>›</i></button>`).join('')}</div>`);
  } else if (step === 'srckey') {
    const src = S.cfg.src, q = NORM(S.q.trim());
    let body;
    if (src === 'conf') body = `<div class="olist">${Object.keys(CONF).map(k => `<button data-srckey="${esc(k)}"><b>${esc(k)}</b><small>${CONF[k].length} nations</small><i>›</i></button>`).join('')}</div>`;
    else { const M = src === 'league' ? LEAGUES : CCLUBS; const keys = Object.keys(M).filter(k => !q || NORM(k).includes(q)).sort((x, y) => TEAMS[M[y][0]].elo - TEAMS[M[x][0]].elo).slice(0, 80);
      body = `<input class="search big" id="q" placeholder="${src === 'league' ? 'Search a league, e.g. Premier League' : 'Search a country'}" value="${esc(S.q)}" autocomplete="off"><div class="olist" style="margin-top:10px">${keys.map(k => `<button data-srckey="${esc(k)}"><b>${esc(k.split(' · ')[0])}</b><small>${src === 'league' ? esc(k.split(' · ')[1] || '') + ' · ' : ''}${M[k].length} clubs</small><i>›</i></button>`).join('') || '<div class="ms">Nothing found</div>'}</div>`; }
    h = shell(src === 'league' ? 'Pick a <span>league</span>' : src === 'country' ? 'Pick a <span>country</span>' : 'Pick a <span>continent</span>', '', body);
  } else if (step === 'style') {
    h = shell('How is it <span>played?</span>', `${esc(srcName(S.cfg) || 'Your teams')} · step B`, `<div class="olist">${Object.entries(CFMT).map(([k, v]) => `<button data-fmt="${k}"><b>${v.t}</b><small>${v.s}</small><i>›</i></button>`).join('')}</div>`);
  } else if (step === 'csize') {
    const fm = CFMT[S.cfg.fmt], ns = fm.ns, i = ns.indexOf(S.size);
    h = shell('Final <span>touches</span>', `${esc(autoName(S.cfg) || fm.t)} · step C`,
      `<div class="card2"><div class="lbl2" style="margin-top:0">Number of teams</div><div class="stp"><button data-step="-1" ${i <= 0 ? 'disabled' : ''}>−</button><b class="H">${S.size}</b><button data-step="1" ${i >= ns.length - 1 ? 'disabled' : ''}>+</button><span>${S.cfg.fmt === 'groups' ? `${S.size / 4} groups of 4` : S.cfg.fmt === 'arg' ? `2 zones of ${S.size / 2}` : ''}</span></div>
      ${fm.rr ? `<button class="ex ${S.cfg.single ? '' : 'on'}" data-hw style="margin-top:12px"><span class="tg"></span><span class="tx"><b>Home and away</b><span>Everyone plays each other twice</span></span></button>` : ''}
      <div class="lbl2">Name it (optional)</div><input class="inp" id="cname" maxlength="40" placeholder="${esc(autoName(S.cfg) || 'e.g. The Sausage Roll Cup')}" value="${esc(S.cfg.name || '')}"></div>`,
      { foot: `<div class="go"><button class="btn" id="nx">Next</button></div><div style="height:90px"></div>` });
  } else if (step === 'field') {
    const need = S.size, res = searchList(S.tab === 'clubs' ? CLUB_IDS : NAT_IDS, [], null, 80);
    h = shell('The <span>teams</span>', `${S.picked.length} of ${need} picked${ft ? ` · ${esc(ft.name)} stays in` : ''}`,
      `<div class="tools"><button data-rand>Shuffle in random teams</button><button data-clear>Clear</button></div>
      <div class="chips" style="margin-bottom:10px">${S.picked.map(i => `<span class="chip ${i === f ? 'boost' : ''}" data-rm="${esc(i)}">${badge(TEAMS[i], 16)}${esc(short(TEAMS[i].name))}${i === f ? '' : '<i>✕</i>'}</span>`).join('')}</div>
      <input class="search" id="q" placeholder="Add a team: search a country or club" value="${esc(S.q)}" autocomplete="off">
      ${m.pool === 'any' ? `<div class="tabs"><button data-tab="nations" class="${S.tab === 'nations' ? 'on' : ''}">Countries</button><button data-tab="clubs" class="${S.tab === 'clubs' ? 'on' : ''}">Clubs</button></div>` : '<div style="height:8px"></div>'}
      <div class="list">${res.map(i => teamRow(i, S.picked.includes(i))).join('')}</div>`,
      { foot: `<div class="go"><button class="btn" id="done" ${S.picked.length === need ? '' : 'disabled'}>${S.picked.length === need ? 'Done' : `Pick ${Math.abs(need - S.picked.length)} ${need > S.picked.length ? 'more' : 'fewer'}`}</button></div><div style="height:90px"></div>` });
  } else if (step === 'ready') {
    const need = S.size, ready = S.picked.length === need && (!S.opts.boost || S.boost), tc = totalCost(), ex = EXTRAS.filter(x => S.opts[x.k]);
    const title = S.mode === 'custom' ? (S.cfg.name.trim() || autoName(S.cfg) || 'Custom Cup') : m.t;
    h = shell('Ready to <span>simulate?</span>', '',
      `<div class="sum2">
        <button data-edit="team"><small>Your team</small><span>${ft ? `${badge(ft, 22)} ${esc(ft.name)}` : 'No team, just watching'}</span><i>Change</i></button>
        <button data-edit="mode"><small>Tournament</small><span>${esc(title)}</span><i>Change</i></button>
        ${S.mode === 'quick' ? '' : `<button data-edit="field"><small>Teams</small><span class="bdg">${S.picked.slice(0, 8).map(i => badge(TEAMS[i], 18)).join('')} <b>${need}</b></span><i>Change</i></button>`}
        ${S.mode === 'quick' ? `<button data-edit="field"><small>Match</small><span>${S.picked.map(i => `${badge(TEAMS[i], 20)} ${esc(short(TEAMS[i].name))}`).join(' <b style="color:var(--yel)">vs</b> ')}</span><i>Change</i></button>` : ''}
      </div>
      <button class="optbar" data-opts style="margin-top:12px">Extras <span>${ex.length ? ex.map(x => x.t).join(', ') : 'optional'}</span><b>${S.optsOpen ? '▴' : '▾'}</b></button>
      ${S.optsOpen ? `<div style="margin-top:10px">${EXTRAS.map(x => `<button class="ex ${S.opts[x.k] ? 'on' : ''}" data-ex="${x.k}"><span class="tg"></span><span class="tx"><b>${x.t}${x.c ? ` <span class="yl">+${x.c} ${coin}</span>` : ''}</b><span>${x.s}</span></span></button>${x.k === 'boost' && S.opts.boost ? `<select class="boostsel" id="bs"><option value="">Choose the team to boost…</option>${S.picked.map(i => `<option value="${esc(i)}" ${S.boost === i ? 'selected' : ''}>${esc(TEAMS[i].name)}</option>`).join('')}</select>` : ''}`).join('')}</div>` : ''}`,
      { foot: `<div class="go"><button class="btn" id="sim" ${ready ? '' : 'disabled'}>${tc === 0 ? 'Simulate · FREE 🎁' : `Simulate · ${tc} ${coin}`}</button><div class="hint">${!ready ? 'Choose a team to boost, or turn Boost off' : FREE1() ? 'Your first sim is free · tokens come off from the next one' : `Tokens come off when you press Simulate · you have ${S.credits}`}</div></div><div style="height:100px"></div>` });
  }
  if (live) { paint(h, 'b:' + step); bind(); return; }
  paint(h, 'b:' + step);
  firstVisit = false;
  bind(); clearTips(); stepTips();
}
function bind() {
  const $ = s => app.querySelector(s), $$ = s => app.querySelectorAll(s);
  const re = (keep = true) => { const y = window.scrollY, l = $('.list'), ls = l ? l.scrollTop : 0; build(); window.scrollTo(0, y); const n = app.querySelector('.list'); if (n && keep) n.scrollTop = ls; };
  const bk = $('#bk'); if (bk) bk.onclick = back;
  const qi = $('#q'); if (qi) qi.oninput = () => { S.q = qi.value; build(true); };
  $$('[data-tab]').forEach(b => b.onclick = () => { S.tab = b.dataset.tab; re(false); });
  const fitField = n => { const keep = S.picked.slice(0, n); const pool = S.picked.length ? (TEAMS[S.picked[0]].kind === 'club' ? CLUB_IDS : NAT_IDS) : KIND(S.follow) === 'club' ? CLUB_IDS : NAT_IDS; for (const i of pool) { if (keep.length >= n) break; if (!keep.includes(i)) keep.push(i); } if (S.follow && S.follow !== 'none' && !keep.includes(S.follow)) keep[n - 1] = S.follow; S.picked = keep; };
  const snap = n => { const ns = CFMT[S.cfg.fmt].ns; const ok = ns.filter(x => x <= n); return ok.length ? ok[ok.length - 1] : ns[0]; };
  const fillFromSrc = () => { const pool = srcPool(S.cfg.src, S.cfg.key); if (pool && pool.length) S.picked = [...pool].sort(byElo).slice(0, S.size); else S.picked = defaultField('custom', S.size, S.follow); fitField(S.size); };
  // step: team
  $$('[data-team]').forEach(b => b.onclick = () => { S.follow = 'none'; S.mode = null; nav('mode'); });
  $$('[data-start]').forEach(b => b.onclick = () => nav('team'));
  const a2 = $('[data-a2]'); if (a2) a2.onclick = a2hsSheet;
  const a2x = $('[data-a2x]'); if (a2x) a2x.onclick = () => { store.set('a2hs_x', true); re(); };
  const ti = $('[data-tokinfo]'); if (ti) ti.onclick = tokenInfo;
  const acb = $('[data-acct]'); if (acb) acb.onclick = accountSheet;
  $$('[data-pick]').forEach(b => b.onclick = () => {
    const i = b.dataset.pick;
    if (S.step === 'team' || S.step === 'start') { S.follow = i; S.mode = null; return nav('mode'); }
    if (S.step === 'opp') {
      if (S.follow && S.follow !== 'none') { S.picked = [S.follow, i]; return nav('ready'); }
      const k = S.picked.indexOf(i); if (k >= 0) S.picked.splice(k, 1); else S.picked.push(i);
      if (S.picked.length === 2) return nav('ready'); return re();
    }
    if (S.step === 'field') {
      const k = S.picked.indexOf(i);
      if (k >= 0) { if (i === S.follow) return toast("That's your team, it stays in"); S.picked.splice(k, 1); if (S.boost === i) S.boost = null; }
      else if (S.picked.length < S.size) S.picked.push(i);
      else return toast(`That's ${S.size} already. Remove one first.`);
      return re();
    }
  });
  // step: mode
  $$('[data-mode]').forEach(b => b.onclick = () => {
    const k = b.dataset.mode, mm = MODES[k]; S.mode = k; S.opts = {}; S.boost = null; S.optsOpen = false;
    S.tab = KIND(S.follow) === 'club' || mm.pool === 'clubs' ? 'clubs' : 'nations';
    if (k === 'quick') { S.size = 2; S.picked = S.follow && S.follow !== 'none' ? [S.follow] : []; return nav('opp'); }
    if (k === 'custom') { S.cfg = { name: '', fmt: 'league', single: false, src: 'pick', key: null }; S.size = 20; return nav('src'); }
    S.size = mm.sizes[Math.min(1, mm.sizes.length - 1)]; S.picked = defaultField(k, S.size, S.follow);
    nav(mm.sizes.length > 1 ? 'setup' : 'ready');
  });
  $$('[data-size]').forEach(b => b.onclick = () => { S.size = +b.dataset.size; S.picked = defaultField(S.mode, S.size, S.follow); nav('ready'); });
  // custom
  $$('[data-src]').forEach(b => b.onclick = () => { S.cfg.src = b.dataset.src; S.cfg.key = null; if (['league', 'country', 'conf'].includes(S.cfg.src)) return nav('srckey'); nav('style'); });
  $$('[data-srckey]').forEach(b => b.onclick = () => { S.cfg.key = b.dataset.srckey; nav('style'); });
  $$('[data-fmt]').forEach(b => b.onclick = () => {
    S.cfg.fmt = b.dataset.fmt; const pool = srcPool(S.cfg.src, S.cfg.key);
    S.size = pool && pool.length ? snap(pool.length) : (CFMT[S.cfg.fmt].ns.includes(16) ? 16 : CFMT[S.cfg.fmt].ns[0]);
    fillFromSrc(); nav('csize');
  });
  $$('[data-step]').forEach(b => b.onclick = () => { const ns = CFMT[S.cfg.fmt].ns, i = ns.indexOf(S.size) + +b.dataset.step; if (i < 0 || i >= ns.length) return; S.size = ns[i]; fillFromSrc(); re(); });
  const hw = $('[data-hw]'); if (hw) hw.onclick = () => { S.cfg.single = !S.cfg.single; re(); };
  const cn = $('#cname'); if (cn) cn.oninput = () => { S.cfg.name = cn.value; };
  const nx = $('#nx'); if (nx) nx.onclick = () => nav('ready');
  // field editor
  $$('[data-rm]').forEach(b => b.onclick = () => { if (b.dataset.rm === S.follow) return; S.picked = S.picked.filter(x => x !== b.dataset.rm); if (S.boost === b.dataset.rm) S.boost = null; re(); });
  const rnd = $('[data-rand]'); if (rnd) rnd.onclick = () => { const src = S.tab === 'clubs' ? CLUB_IDS.slice(0, 150) : NAT_IDS; const keep = S.follow && S.follow !== 'none' ? [S.follow] : []; S.picked = [...keep, ...shuffle(src.filter(i => !keep.includes(i)))].slice(0, S.size); re(); };
  const clr = $('[data-clear]'); if (clr) clr.onclick = () => { S.picked = S.follow && S.follow !== 'none' ? [S.follow] : []; S.boost = null; re(); };
  const dn = $('#done'); if (dn) dn.onclick = back;
  // ready
  $$('[data-edit]').forEach(b => b.onclick = () => { const k = b.dataset.edit; if (k === 'team') { S.hist = []; S.follow = null; S.mode = null; S.step = 'start'; window.scrollTo(0, 0); return build(); } if (k === 'mode') { S.hist = ['start']; S.step = 'mode'; window.scrollTo(0, 0); return build(); } nav(S.mode === 'quick' ? 'opp' : 'field'); });
  const ob = $('[data-opts]'); if (ob) ob.onclick = () => { S.optsOpen = !S.optsOpen; re(); };
  $$('[data-ex]').forEach(b => b.onclick = () => { S.opts[b.dataset.ex] = !S.opts[b.dataset.ex]; re(); });
  const bs = $('#bs'); if (bs) bs.onchange = () => { S.boost = bs.value || null; re(); };
  const sim = $('#sim'); if (sim) sim.onclick = () => startSim(totalCost());
}

// after buying tokens from the 'not enough' prompt, jump straight back and run the sim
function resumeSim() { if (!S.resume) return; S.resume = false; S.step = 'ready'; go('build'); setTimeout(() => { const b = document.querySelector('#sim'); if (b && !b.disabled && S.credits >= totalCost()) b.click(); }, 350); }
function needCredits(n) {
  const d = document.createElement('div'); d.className = 'modal'; springClose(d);
  d.innerHTML = `<div class="sh"><h3 class="H">Not enough Bambam Tokens</h3><p>This sim costs ${n} tokens and you have ${S.credits}. 1,000 tokens are just A$5 (50 sims).</p><button class="btn" id="tp">Get Bambam Tokens</button><div style="height:10px"></div><button class="btn dk sm" id="cl">Not now</button></div>`;
  document.body.appendChild(d);
  d.querySelector('#tp').onclick = () => { d.remove(); S.resume = true; go('shop'); };
  d.querySelector('#cl').onclick = () => d.remove(); d.onclick = e => { if (e.target === d) d.remove(); };
}

let simBusy = false;
function track(ev) { try { const k = 'ev:' + ev; if (ev !== 'purchase' && ev !== 'sim-paid' && sessionStorage.getItem(k)) return; sessionStorage.setItem(k, '1'); const go = () => window.goatcounter && window.goatcounter.count ? window.goatcounter.count({ path: 'sim/' + ev, title: ev, event: true }) : setTimeout(go, 1500); go(); } catch (e) {} }
async function startSim(cost, freeLeft = null) {
  const resim = freeLeft != null, first = FREE1() && !resim, free = resim || cost === 0;
  if (first) track('free-sim-start');
  if (!free && S.credits < cost) return needCredits(cost);
  let spendId = null;
  if (free) { /* free re-sim: nothing charged */ }
  else if (ONLINE()) {
    if (simBusy) return; simBusy = true;
    const btn = app.querySelector('#sim'); if (btn) btn.textContent = 'Starting…';
    await ensureAcct(); const d = await API.call('/spend', { cost, simCost: simPrice(), squad: S.picked.includes('d:dream') ? (() => { const s = squadOut(); s.owned = [...new Set([...s.owned, ...s.slots.filter(Boolean)])]; return s; })() : undefined }).catch(() => ({ _status: 0 }));
    simBusy = false;
    if (d._status === 402) { setCredits(d.tokens); return needCredits(cost); }
    if (d._status !== 200) { toast('Couldn\'t reach the server. Check your connection.'); return build(); }
    setCredits(d.tokens); spendId = d.spendId; track('sim-paid');
  } else setCredits(S.credits - cost);
  if (resim) toast(`Free re-sim${freeLeft ? ` · ${freeLeft} left` : ''}`);
  if (first) { store.set('free1', true); toast('🎁 Your first sim is on us'); }
  const o = { chaos: !!S.opts.chaos, boost: S.opts.boost ? S.boost : null, cfg: S.mode === 'custom' ? { ...S.cfg } : null };
  const res = runSim(S.mode, S.picked, o);
  res.mode = S.mode; res.cfg = S.mode === 'custom' ? { ...S.cfg } : null; res.title = S.mode === 'custom' ? (S.cfg.name.trim() || autoName(S.cfg) || 'Custom Cup') : TNAME[S.mode]; res.opts = { ...S.opts }; res.boost = o.boost; res.follow = S.follow && S.follow !== 'none' && S.picked.includes(S.follow) ? S.follow : null; ac(); res.ids = [...S.picked]; res.cost = MODES[S.mode].cost(S.size); if (S.picked.includes('d:dream')) { D.slots.forEach(x => { if (x != null && !D.owned.includes(x)) D.owned.push(x); }); saveD(); }
  res.spendId = spendId; res.freeLeft = resim ? freeLeft : first ? 0 : 2; if (resim || first) res.cost = 0; res.first = first;
  res.no = 'BX-' + (Math.random() * 1e6 | 0).toString().padStart(6, '0');
  res.date = new Date().toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric' });
  S.last = res;
  reveal(res);
}


/* ================= SOUND (synthesised: whistles + crowd) ================= */
const SND = { on: store.get('snd', true), ctx: null, nb: null, amb: null, last: 0 };
function ac() { if (!SND.ctx) { try { SND.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } } if (SND.ctx.state === 'suspended') SND.ctx.resume(); return SND.ctx; }
function nbuf(c) {
  if (SND.nb) return SND.nb; const n = c.sampleRate * 3, b = c.createBuffer(2, n, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let b0 = 0, b1 = 0, b2 = 0; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; b0 = .99765 * b0 + w * .099; b1 = .963 * b1 + w * .2965; b2 = .57 * b2 + w * 1.0526; d[i] = (b0 + b1 + b2 + w * .1848) * .22; } }
  return SND.nb = b;
}
function noiseVoice(c, t, dur, f, g, dest, wob = .35) {
  const s = c.createBufferSource(); s.buffer = nbuf(c); s.loop = true; s.playbackRate.value = .85 + Math.random() * .3;
  const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = 1.1;
  const gg = c.createGain(); gg.gain.value = g;
  const lfo = c.createOscillator(); lfo.frequency.value = 2 + Math.random() * 5; const lg = c.createGain(); lg.gain.value = g * wob; lfo.connect(lg); lg.connect(gg.gain);
  s.connect(bp); bp.connect(gg); gg.connect(dest); s.start(t, Math.random() * 2); s.stop(t + dur + .2); lfo.start(t); lfo.stop(t + dur + .2);
  return bp;
}
// crowd roar: vol 0-1, dur seconds
function crowd(vol = .5, dur = 2.4) {
  const a = SND.amb; if (!a || !a.g) return; const c = SND.ctx, t = c.currentTime, pk = AMB_LVL * (1 + vol * 1.4);
  a.g.gain.cancelScheduledValues(t); a.g.gain.setTargetAtTime(pk, t, .3); a.g.gain.setTargetAtTime(AMB_LVL, t + dur * .6, .9);
}
function cheer(big) { const now = performance.now(); if (!big && now - SND.last < 450) return; SND.last = now; big ? crowd(.75, 3.2, 1.2) : crowd(.22, 1.6, .9); }
function groan(vol = .4) { crowd(vol * .5, 1.6); }
function whistle(n = 1) {
  if (!SND.on || SKIP) return; const c = ac(); if (!c) return;
  const pat = n === 1 ? [.6] : n === 2 ? [.28, .6] : [.24, .24, .9]; let t = c.currentTime + .02;
  for (const d of pat) {
    const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = 2950;
    const fm = c.createOscillator(); fm.frequency.value = 38; const fg = c.createGain(); fg.gain.value = 140; fm.connect(fg); fg.connect(o.frequency);
    const g = c.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.16, t + .015); g.gain.setValueAtTime(.16, t + d - .05); g.gain.exponentialRampToValueAtTime(.0001, t + d);
    o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + d + .02); fm.start(t); fm.stop(t + d + .02);
    const bo = c.createGain(); bo.gain.setValueAtTime(.0001, t); bo.gain.exponentialRampToValueAtTime(.05, t + .02); bo.gain.exponentialRampToValueAtTime(.0001, t + d); bo.connect(c.destination); noiseVoice(c, t, d, 3000, 1, bo, 0);
    t += d + .13;
  }
}
// real crowd roar for goals (same CC0 recording)
const CHB = [];
async function cheerRec(vol = .5) {
  if (!SND.on) return; const c = ac(); if (!c) return;
  try { const i = Math.random() * CHEER_URIS.length | 0; if (!CHB[i]) CHB[i] = await c.decodeAudioData(u2ab(CHEER_URIS[i]));
    const s = c.createBufferSource(), g = c.createGain(); s.buffer = CHB[i]; s.playbackRate.value = .95 + Math.random() * .1; g.gain.value = vol; s.connect(g); g.connect(c.destination); s.start(); } catch (e) {}
}
// data: URI -> ArrayBuffer without fetch (fetch of data: is blocked on some hosts)
function u2ab(u) { const b = atob(u.slice(u.indexOf(',') + 1)), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a.buffer; }
// crowd sigh for bad news (generated once, stored with the app)
let SIGHB = null;
async function sighRec(vol = .5) {
  if (!SND.on || typeof SIGH_URI === 'undefined') return; const c = ac(); if (!c) return;
  try { if (!SIGHB) SIGHB = await c.decodeAudioData(u2ab(SIGH_URI)); const s = c.createBufferSource(), g = c.createGain(); s.buffer = SIGHB; g.gain.value = vol; s.connect(g); g.connect(c.destination); s.start(); } catch (e) {}
}
// faint heartbeat while your team plays: faster and louder as the match goes on
const HB = { on: false, x: 0, t: null };
function hbBeat() {
  if (!HB.on) return; const c = ac();
  if (c && SND.on && !SKIP) { const now = c.currentTime, v = .22 + .4 * HB.x;
    [0, .17].forEach((o, k) => { const t = now + o, vv = v * (k ? .75 : 1);
      // body: a pitched thump with harmonics so phone/laptop speakers can play it
      [[95, 1], [190, .45], [285, .2]].forEach(([fq, gm]) => { const os = c.createOscillator(), g = c.createGain(); os.type = 'sine'; os.frequency.setValueAtTime(fq * (k ? .9 : 1), t); os.frequency.exponentialRampToValueAtTime(fq * .55, t + .14);
        g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vv * gm, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + .18); os.connect(g); g.connect(c.destination); os.start(t); os.stop(t + .2); });
      // soft knock on the attack
      const ns = c.createBufferSource(), f = c.createBiquadFilter(), g2 = c.createGain(); ns.buffer = nbuf(c); f.type = 'bandpass'; f.frequency.value = 320; f.Q.value = 1.2;
      g2.gain.setValueAtTime(vv * .5, t); g2.gain.exponentialRampToValueAtTime(.0001, t + .05); ns.connect(f); f.connect(g2); g2.connect(c.destination); ns.start(t, Math.random()); ns.stop(t + .06); }); }
  // phone buzz in time with the beat (Android; iPhones ignore it). Longer pulses = stronger as tension rises
  if (SND.on && !SKIP && !document.hidden && navigator.vibrate) { const a = Math.round(14 + 40 * HB.x); try { navigator.vibrate([a, Math.max(60, 170 - a), Math.round(a * .7)]); } catch (e) {} }
  HB.t = setTimeout(hbBeat, 60000 / (62 + 60 * HB.x));
}
function hbStart(x = 0) { HB.x = x; if (HB.on) return; HB.on = true; hbBeat(); }
function hbSet(x) { HB.x = Math.max(0, Math.min(1, x)); }
function hbStop() { HB.on = false; clearTimeout(HB.t); try { navigator.vibrate && navigator.vibrate(0); } catch (e) {} }
// faint real stadium crowd bed (CC0 recording, FlatHill on freesound) under the whole reveal
const AMB_LVL = .07;
async function ambBuf(c) { if (SND.ab) return SND.ab; SND.ab = await c.decodeAudioData(u2ab(AMB_URI)); return SND.ab; }
async function ambient(on) {
  if (!on || !SND.on) {
    const a = SND.amb; SND.amb = null;
    if (a && a.g) { const c = SND.ctx; a.g.gain.cancelScheduledValues(c.currentTime); a.g.gain.setTargetAtTime(.0001, c.currentTime, .6); setTimeout(() => { try { a.s.stop(); } catch (e) {} }, 3500); }
    return;
  }
  if (SND.amb) return; const c = ac(); if (!c) return; const tok = SND.amb = { pending: true };
  let b; try { b = await ambBuf(c); } catch (e) { if (SND.amb === tok) SND.amb = null; return; }
  if (SND.amb !== tok) return;
  const s = c.createBufferSource(); s.buffer = b; s.loop = true; s.loopStart = .06; s.loopEnd = b.duration - .06;
  const g = c.createGain(); g.gain.value = .0001; g.gain.setTargetAtTime(AMB_LVL, c.currentTime, 1); s.connect(g); g.connect(c.destination);
  s.start(0, Math.random() * (b.duration - 5)); SND.amb = { s, g };
}
/* follow-your-team helpers */
let FOL = null;
const isF = t => FOL && t && t.id === FOL;
let MQ = Promise.resolve();
const NEXTR = { 'Round of 64': 'the Round of 32', 'Round of 32': 'the Round of 16', 'Round of 16': 'the quarter-finals', 'Quarter-finals': 'the semi-finals', 'Semi-finals': 'the final', 'Knockout play-offs': 'the Round of 16', 'Elimination finals': 'the semi-finals', 'Play-off semi-finals': 'the final', 'Preliminary round': 'the next round' };
function milestone(t, title, sub, good) { if (SKIP) return Promise.resolve(); MQ = MQ.then(() => showMile(t, title, sub, good)); return MQ; }
async function showMile(t, title, sub, good) {
  if (SKIP) return;
  hbStop(); good ? cheerRec(.9) : sighRec(1);
  const e = document.createElement('div'); e.className = 'mile ' + (good ? 'gd' : 'bd');
  e.innerHTML = `<div class="mc2">${good ? '<canvas></canvas>' : ''}<div class="mb">${badge(t, 84)}</div><div class="mt H">${esc(title)}</div><div class="ms2">${esc(sub || '')}</div></div>`;
  document.body.appendChild(e); requestAnimationFrame(() => e.classList.add('on'));
  good ? cheer(true) : groan(.55);
  if (good) burst(e.querySelector('canvas'));
  await wait(2600); e.classList.remove('on'); await new Promise(r => setTimeout(r, 350)); e.remove();
}
function burst(cv) {
  const x = cv.getContext('2d'), W = cv.width = 340, H = cv.height = 340, C = ['#ffd21f', '#fff', '#35d07f', '#4f8dff', '#ff5a5a'];
  const P = Array.from({ length: 90 }, () => { const a = Math.random() * Math.PI * 2, v = 3 + Math.random() * 6; return { x: W / 2, y: H / 2, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 2, s: 4 + Math.random() * 5, c: C[Math.random() * 5 | 0], r: Math.random() * 6 }; });
  const t0 = performance.now();
  (function f(n) { if (!cv.isConnected) return; x.clearRect(0, 0, W, H); P.forEach(p => { p.x += p.vx; p.y += p.vy; p.vy += .18; p.r += .2; x.save(); x.translate(p.x, p.y); x.rotate(p.r); x.fillStyle = p.c; x.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); x.restore(); }); if (n - t0 < 2200) requestAnimationFrame(f); })(t0);
}
function folFX(t, txt, good) {
  if (SKIP) return;
  const e = document.createElement('div'); e.className = 'fol ' + (good ? 'gd' : 'bd'); e.innerHTML = `${badge(t, 30)}<span>${esc(txt)}</span>`; document.body.appendChild(e);
  requestAnimationFrame(() => e.classList.add('on')); setTimeout(() => { e.classList.remove('on'); setTimeout(() => e.remove(), 400); }, 2600 / Math.max(1, SPEED));
}
function goalSound(side, m) { const sc = side === 'a' ? m.a : m.b, cn = side === 'a' ? m.b : m.a; if (isF(sc)) cheer(true); else if (isF(cn)) groan(.45); else cheer(false); }

/* ================= REVEAL ================= */
const BAM_LINES = {
  upset: [w => `${w.w} just ended ${w.l}'s whole career. Someone check on their fans.`, w => `${w.l} lost to ${w.w}. I'd delete the replay too.`, w => `${w.w}?! I didn't even know they owned a ball.`, w => `${w.l} out. Book the flights home, economy.`],
  big: [w => `${w.l} are out. The pundits are already blaming the manager.`, w => `Bye ${w.l}. That squad cost more than the stadium.`],
  final: [w => `Here we go. ${w.a} vs ${w.b}. Somebody's crying tonight.`],
  pens: [w => `Penalties. My least favourite form of cardio.`]
};
let lastPick = ''; const pick = a => { let x, n = 0; do { x = a[Math.random() * a.length | 0]; } while (a.length > 1 && typeof x === 'string' && x === lastPick && ++n < 6); if (typeof x === 'string') lastPick = x; return x; };
let bamEl, bamT;
function bam() { return; }
function bamOld(pose, text, ms = 2400) {
  if (SKIP) return;
  if (!bamEl) { bamEl = document.createElement('div'); bamEl.className = 'bam'; bamEl.innerHTML = '<img alt=""><div class="bub"></div>'; document.body.appendChild(bamEl); }
  bamEl.querySelector('img').src = IMG[pose]; bamEl.querySelector('.bub').textContent = text;
  bamEl.classList.add('on'); clearTimeout(bamT); bamT = setTimeout(() => bamEl.classList.remove('on'), ms / Math.max(1, SPEED));
}
function hideBam() { clearTimeout(bamT); if (bamEl) bamEl.classList.remove('on'); }
const short = n => n.replace('Bosnia and Herzegovina', 'Bosnia & Herz.').replace('Republic of Ireland', 'Rep. of Ireland').replace('United Arab Emirates', 'UAE').replace('Paris Saint-Germain', 'PSG').replace('Brighton & Hove Albion', 'Brighton').replace('Bayer 04 Leverkusen', 'Leverkusen').replace('Borussia Dortmund', 'Dortmund').replace('Atlético de Madrid', 'Atlético');

// Desktop: scale the reveal to fill the screen (pick the best column count, then zoom)
function fitStage(stage) {
  const box = stage && stage.firstElementChild; if (!box) return;
  box.style.zoom = ''; box.style.width = ''; box.style.gridTemplateColumns = '';
  if (innerWidth < 900) return;
  const top = stage.getBoundingClientRect().top + scrollY;
  const aw = stage.clientWidth - 48, ah = innerHeight - top - 100;
  const grid = box.matches('.gg,.kg'), n = box.children.length;
  const cw = box.matches('.gg') ? 250 : box.matches('.kg.one') ? 360 : 230;
  const opts = grid ? Array.from({ length: Math.min(8, n) }, (_, i) => i + 1).filter(c => c >= Math.min(2, n)) : [0];
  let best = null;
  for (const c of opts) {
    let w;
    if (grid) { w = c * cw + (c - 1) * 12; box.style.width = w + 'px'; box.style.gridTemplateColumns = `repeat(${c},minmax(0,1fr))`; }
    else { box.style.width = ''; w = Math.min(box.offsetWidth, 760); box.style.width = w + 'px'; }
    const h = box.offsetHeight, z = Math.min(aw / w, ah / h, grid ? 2.6 : 1.7);
    if (!best || z > best.z + .01) best = { c, w, z };
  }
  if (grid) { box.style.width = best.w + 'px'; box.style.gridTemplateColumns = `repeat(${best.c},minmax(0,1fr))`; }
  else box.style.width = best.w + 'px';
  box.style.margin = '0 auto';
  box.style.zoom = Math.max(best.z, Math.min(1, aw / best.w));
}
addEventListener('resize', () => fitStage(document.getElementById('stage')));

/* ================= WATCH MY TEAM: live mini-match on a pitch ================= */
let FM = null;
function setFM(m) { FM = m || null; const b = document.getElementById('wch'); if (b) { b.hidden = !FM || !!document.querySelector('.wv'); if (!b.hidden) tip('watch', '#wch', '👀 Tap to <b>watch your team live</b> on a pitch. Everything else slows down while you watch.', true, true); } }
// team kit colours for the watch view: [main, trim]
const KITS = {"England": ["#ffffff", "#1c2c5b"], "France": ["#1f3a93", "#ffffff"], "Germany": ["#ffffff", "#111111"], "Spain": ["#c60b1e", "#ffc400"], "Italy": ["#1f5fbf", "#ffffff"], "Portugal": ["#b5121b", "#0b6e3a"], "Netherlands": ["#ff6c00", "#ffffff"], "Belgium": ["#d0021b", "#111111"], "Brazil": ["#ffdc02", "#1a8f3c"], "Argentina": ["#75aadb", "#ffffff"], "Uruguay": ["#5cbfeb", "#111111"], "Croatia": ["#e8e8e8", "#d0021b"], "Denmark": ["#c8102e", "#ffffff"], "Sweden": ["#ffcd00", "#005baa"], "Norway": ["#ba0c2f", "#00205b"], "Switzerland": ["#d52b1e", "#ffffff"], "Austria": ["#ed2939", "#ffffff"], "Poland": ["#ffffff", "#dc143c"], "Scotland": ["#0b1f4f", "#ffffff"], "Wales": ["#c8102e", "#ffffff"], "Northern Ireland": ["#0b8f3a", "#ffffff"], "Rep. of Ireland": ["#169b62", "#ffffff"], "Ukraine": ["#ffd500", "#005bbb"], "Serbia": ["#c6363c", "#ffffff"], "Turkey": ["#e30a17", "#ffffff"], "Greece": ["#0d5eaf", "#ffffff"], "Czechia": ["#d7141a", "#ffffff"], "Hungary": ["#cd2a3e", "#ffffff"], "Slovenia": ["#ffffff", "#0055a4"], "Slovakia": ["#ffffff", "#0b4ea2"], "Romania": ["#fcd116", "#002b7f"], "Albania": ["#e41e20", "#111111"], "Georgia": ["#ffffff", "#e8112d"], "Finland": ["#ffffff", "#003580"], "Iceland": ["#02529c", "#ffffff"], "Bosnia & Herz.": ["#002395", "#fecb00"], "Kosovo": ["#244aa5", "#d0a650"], "USA": ["#ffffff", "#0a3161"], "United States": ["#ffffff", "#0a3161"], "Mexico": ["#006847", "#ffffff"], "Canada": ["#d80621", "#ffffff"], "Colombia": ["#fcd116", "#003893"], "Ecuador": ["#ffdd00", "#034ea2"], "Chile": ["#d52b1e", "#0039a6"], "Peru": ["#ffffff", "#d91023"], "Paraguay": ["#d52b1e", "#ffffff"], "Japan": ["#0a2a6b", "#ffffff"], "South Korea": ["#cd2e3a", "#111111"], "Australia": ["#ffcd00", "#00843d"], "Saudi Arabia": ["#ffffff", "#006c35"], "Iran": ["#ffffff", "#da0000"], "Qatar": ["#8a1538", "#ffffff"], "Morocco": ["#c1272d", "#006233"], "Senegal": ["#ffffff", "#00853f"], "Egypt": ["#ce1126", "#ffffff"], "Nigeria": ["#008751", "#ffffff"], "Ghana": ["#ffffff", "#111111"], "Cameroon": ["#007a5e", "#ce1126"], "Tunisia": ["#ffffff", "#e70013"], "Algeria": ["#ffffff", "#006233"], "Ivory Coast": ["#f77f00", "#ffffff"], "South Africa": ["#ffb612", "#007749"], "New Zealand": ["#ffffff", "#111111"], "Cape Verde": ["#003893", "#ffffff"], "Real Madrid": ["#ffffff", "#febe10"], "Barcelona": ["#a50044", "#004d98"], "Atlético Madrid": ["#cb3524", "#ffffff"], "Bayern München": ["#dc052d", "#ffffff"], "Borussia Dortmund": ["#fde100", "#111111"], "Bayer Leverkusen": ["#e32221", "#111111"], "Manchester City": ["#6cabdd", "#ffffff"], "Manchester United": ["#da291c", "#ffffff"], "Liverpool": ["#c8102e", "#ffffff"], "Arsenal": ["#ef0107", "#ffffff"], "Chelsea": ["#034694", "#ffffff"], "Tottenham Hotspur": ["#ffffff", "#132257"], "Newcastle United": ["#111111", "#ffffff"], "Aston Villa": ["#670e36", "#95bfe5"], "Paris Saint-Germain": ["#004170", "#da291c"], "Internazionale": ["#0068a8", "#111111"], "AC Milan": ["#fb090b", "#111111"], "Juventus": ["#ffffff", "#111111"], "Napoli": ["#12a0d7", "#ffffff"], "AS Roma": ["#8e1f2f", "#f0bc42"], "Benfica": ["#e83030", "#ffffff"], "FC Porto": ["#003c7e", "#ffffff"], "Sporting CP": ["#008057", "#ffffff"], "Ajax": ["#d2122e", "#ffffff"], "PSV Eindhoven": ["#ed1c24", "#ffffff"], "Celtic": ["#018749", "#ffffff"], "Rangers": ["#1b458f", "#ffffff"], "Galatasaray": ["#a90432", "#fdb912"], "Fenerbahçe": ["#163962", "#ffed00"], "Boca Juniors": ["#103f79", "#f3b229"], "River Plate": ["#ffffff", "#e2231a"], "Flamengo": ["#c52613", "#111111"]};
const kitCache = {};
async function kitOf(t) {
  if (t.dream) return ['#ffd21f', '#0d1b3d'];
  const KX = { 'Bayern Munich': 'Bayern München', 'Inter Milan': 'Internazionale', 'Bayer 04 Leverkusen': 'Bayer Leverkusen', 'Atlético de Madrid': 'Atlético Madrid', 'Porto': 'FC Porto', 'Bosnia and Herzegovina': 'Bosnia & Herz.', 'Türkiye': 'Turkey', 'Korea, South': 'South Korea', 'Czech Republic': 'Czechia', 'Ireland': 'Rep. of Ireland' };
  const kk = KITS[t.name] || KITS[KX[t.name]]; if (kk) return kk;
  if (kitCache[t.id]) return kitCache[t.id];
  let k = [`hsl(${hue(t.name)},65%,42%)`, '#ffffff'];
  if (t.kind === 'nation') { try { // most common strong colour in the flag
    const img = new Image(); img.src = FLAG(t.flag); await img.decode(); const c = document.createElement('canvas'); c.width = 24; c.height = 18; const g = c.getContext('2d'); g.drawImage(img, 0, 0, 24, 18);
    const px = g.getImageData(0, 0, 24, 18).data, cnt = {}; for (let i = 0; i < px.length; i += 4) { const r = px[i] >> 5, gg = px[i + 1] >> 5, b = px[i + 2] >> 5; if (px[i + 3] < 200) continue; const key = r + ',' + gg + ',' + b; cnt[key] = (cnt[key] || 0) + 1; }
    const top = Object.entries(cnt).sort((a, b) => b[1] - a[1]).map(e => e[0].split(',').map(v => v * 32 + 16));
    if (top.length) { k = [`rgb(${top[0].join(',')})`, top[1] ? `rgb(${top[1].join(',')})` : '#ffffff']; }
  } catch (e) {} }
  return kitCache[t.id] = k;
}
function rgbOf(c) { const e = document.createElement('canvas').getContext('2d'); e.fillStyle = c; const h = e.fillStyle; if (h[0] === '#') return [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)); return h.match(/\d+/g).slice(0, 3).map(Number); }
const kitClash = (a, b) => { const p = rgbOf(a), q = rgbOf(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 110; };
// real players for scorers / cards in the watch view
const PALIAS = { 'Bayern München': 'Bayern Munich', 'Internazionale': 'Inter Milan', 'Atlético Madrid': 'Atlético de Madrid', 'Bayer Leverkusen': 'Bayer 04 Leverkusen', 'FC Porto': 'Porto', 'South Korea': 'Korea, South', 'Ivory Coast': "Cote d'Ivoire", 'Bosnia & Herz.': 'Bosnia-Herzegovina', 'Bosnia and Herzegovina': 'Bosnia-Herzegovina', 'Rep. of Ireland': 'Ireland', 'Turkey': 'Türkiye', 'Czechia': 'Czech Republic', 'Curaçao': 'Curacao', 'USA': 'United States' };
let PBY = null; const SQC = {};
function squadOf(t) {
  if (t.dream) return D.slots.filter(x => x != null).map(i => PL[i]);
  if (SQC[t.id]) return SQC[t.id];
  if (!PBY) { PBY = { c: {}, n: {} }; PL.forEach(p => { (PBY.c[p.club] = PBY.c[p.club] || []).push(p); (PBY.n[p.cz] = PBY.n[p.cz] || []).push(p); }); }
  const map = t.kind === 'nation' ? PBY.n : PBY.c, nm = PALIAS[t.name] || t.name; let L = map[nm];
  if (!L) { const k = NORM(nm); const c = Object.keys(map).filter(x => { const y = NORM(x); return y === k || y.startsWith(k + ' ') || k.startsWith(y + ' ') || (k.length > 5 && y.includes(k)); }).sort((a, b) => map[b].length - map[a].length); if (c.length) L = map[c[0]]; }
  return SQC[t.id] = (L || []).slice(0, 26);
}
function pickPlayer(t, kind) {
  const pool = squadOf(t).slice(0, 18); if (!pool.length) return null;
  const W = kind === 'goal' ? { A: 5, M: 2, D: .4, G: 0 } : { A: 1, M: 3, D: 3, G: .1 };
  let r = Math.random() * pool.reduce((a, p) => a + W[p.pos], 0); for (const p of pool) if ((r -= W[p.pos]) <= 0) return surname(p.n); return surname(pool[0].n);
}
function thud(v = .06) {
  if (!SND.on || SKIP) return; const c = ac(); if (!c) return; const t = c.currentTime, s = c.createBufferSource(); s.buffer = nbuf(c);
  const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 260; const g = c.createGain(); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + .09);
  s.connect(f); f.connect(g); g.connect(c.destination); s.start(t, Math.random()); s.stop(t + .1);
}
let WVB = false;
async function watchView(m) {
  if (document.querySelector('.wv') || SKIP || WVB) return;
  WVB = true; const ka = await kitOf(m.a); let kb = await kitOf(m.b); WVB = false; if (document.querySelector('.wv')) return;
  const end = m.et ? 120 : 90, secs = m.et ? 80 : 60, swap = isF(m.b);
  const d = document.createElement('div'); d.className = 'wv';
  d.innerHTML = `<div class="wvb"><div class="wvh"><span class="wt"><span class="wtn"><i class="kit" id="ka"></i>${badge(m.a, 24)}<b>${esc(short(m.a.name))}</b></span><ul class="wev" id="ea"></ul></span><span class="wsc H"><span id="wa">0</span><i>-</i><span id="wb">0</span></span><span class="wt r"><span class="wtn"><b>${esc(short(m.b.name))}</b>${badge(m.b, 24)}<i class="kit" id="kb"></i></span><ul class="wev" id="eb"></ul></span></div>
  <div class="wclk"><span id="wclk">0'</span></div><canvas id="wcv"></canvas><div class="wfd" id="wfd">Kick-off</div>
  <button class="btn" id="wx">Back to the tournament ⏩</button><p class="wnote">Everything else is slowed down while you watch</p></div>`;
  document.body.appendChild(d); WATCHING = true; setSpeed(); setFM(FM); ambient(true); const mineW = isF(m.a) || isF(m.b); if (mineW) hbStart(0);
  let open = true, raf, doneR; const closedP = new Promise(r => doneR = r);
  const close = () => { if (!open) return; open = false; setTimeout(doneR, 50); cancelAnimationFrame(raf); if (m.live) m.live.jump(done ? end : clock); else if (mineW) hbStop(); WATCHING = false; setSpeed(); d.remove(); setFM(FM); };
  d.querySelector('#wx').onclick = close;
  const port = innerWidth < innerHeight && innerWidth < 700, cv = d.querySelector('#wcv'), x = cv.getContext('2d');
  const W = port ? 620 : 1000, H = port ? 960 : 620; cv.width = W; cv.height = H; if (port) cv.classList.add('port');
  const M = 30, LW = port ? H - 2 * M : W - 2 * M, SW = port ? W - 2 * M : H - 2 * M;
  const P = (fx, fy) => port ? [M + fy * SW, M + (1 - fx) * LW] : [M + fx * LW, M + fy * SW];
  const R = (fx, fy, fw, fh) => { const [a, b] = P(fx, fy), [c, e] = P(fx + fw, fy + fh); return [Math.min(a, c), Math.min(b, e), Math.abs(c - a), Math.abs(e - b)]; };
  if (kitClash(ka[0], kb[0])) kb = [kb[1], kb[0]]; if (kitClash(ka[0], kb[0])) kb = ['#111111', '#ffffff'];
  const col = [ka[0], kb[0]], trim = [ka[1], kb[1]], gkc = ['#3ddc84', '#ff8c1a'], NM = [short(m.a.name), short(m.b.name)];
  d.querySelector('#ka').style.cssText = `background:${col[0]};border-color:${trim[0]}`; d.querySelector('#kb').style.cssText = `background:${col[1]};border-color:${trim[1]}`;
  const rnd = () => Math.random(), cl = (v, a, b) => Math.max(a, Math.min(b, v));
  const A = (t, v) => t ? 1 - v : v; // own "attack" coordinate (0 = own goal, 1 = opponent goal)
  const ROLES = [[0, .5, 'G'], [0, .14, 'D'], [0, .38, 'D'], [0, .62, 'D'], [0, .86, 'D'], [.5, .12, 'M'], [.5, .38, 'M'], [.5, .62, 'M'], [.5, .88, 'M'], [1, .38, 'F'], [1, .62, 'F']];
  const pl = []; for (let t = 0; t < 2; t++) ROLES.forEach((r, i) => pl.push({ t, i, d: r[0], sy: r[1], role: r[2], x: A(t, r[2] === 'G' ? .03 : .12 + r[0] * .33), y: r[1], ov: null, ph: rnd() * 6, bx: rnd(), by: rnd() }));
  const team = t => pl.filter(p => p.t === t), gk = t => pl.find(p => p.t === t && p.role === 'G');
  const near = (t, px, py, ex) => team(t).filter(p => p.role !== 'G' && p !== ex).sort((a, b) => Math.hypot(a.x - px, a.y - py) - Math.hypot(b.x - px, b.y - py))[0];
  const ball = { x: .5, y: .5, own: null, fl: null };
  const goals = m.goals.map(g => ({ t: g.s === 'a' ? 0 : 1, m: g.m, done: false }));
  const nextGoal = () => goals.find(g => !g.done);
  let poss = 0, clock = 0, sc = [0, 0], mode = 'play', seq = null, setp = null, half = false, done = false, feedT = '', tm = [];
  const later = (s, f) => tm.push({ s, f });
  const logEv = (t, ic, who, mn) => { const li = document.createElement('li'); li.innerHTML = `${ic} <b>${esc(who)}</b> ${Math.max(1, Math.floor(mn != null ? mn : clock))}'`; d.querySelector(t ? '#eb' : '#ea').appendChild(li); };
  const reds = (m.ev || []).filter(e => e.t === 'red').map(e => ({ t: e.s === 'a' ? 0 : 1, m: e.m, done: false }));
  const feed = t => { if (t !== feedT) { feedT = t; d.querySelector('#wfd').textContent = t; } };
  const give = p => { ball.own = p; ball.fl = null; poss = p.t; };
  const kick = (tx, ty, kind, onEnd) => { thud(kind === 'shot' ? .22 : kind === 'pass' ? .05 : .1); const dist = Math.hypot(tx - ball.x, ty - ball.y), sp = kind === 'shot' ? 1.5 : kind === 'cross' || kind === 'long' ? .62 : .85; ball.own = null; ball.fl = { fx: ball.x, fy: ball.y, tx, ty, t: 0, dur: cl(dist / sp, .22, 1.1), kind, onEnd }; };
  // ---- the match script ----
  function kickoff(t) { seq = null; setp = null; pl.forEach(p => p.ov = null); ball.x = .5; ball.y = .5; const f = team(t).find(p => p.role === 'F'); f.x = .5; f.y = .5; give(f); later(.9, act); }
  function newSeq(t, scripted) {
    const a0 = A(t, ball.x), n = (scripted ? 2 : 2) + (rnd() * 3 | 0), fin = .82 + rnd() * .08, w = [];
    for (let k = 1; k <= n; k++) w.push({ a: a0 + (fin - a0) * k / n, y: .18 + rnd() * .64 });
    if (rnd() < .38) { w[n - 1] = { a: .8 + rnd() * .06, y: rnd() < .5 ? .06 : .94, wide: true }; w.push({ a: .88 + rnd() * .04, y: .42 + rnd() * .16, cross: true }); }
    seq = { t, scripted, k: 0, w };
  }
  function act() {
    if (done || mode !== 'play') return; const o = ball.own; if (!o) return; const t = o.t, g = nextGoal();
    if (g && g.m - clock < 5 && (!seq || !seq.scripted || seq.t !== g.t)) { if (g.t !== t) return turnover(o, true); newSeq(t, true); }
    if (!seq || seq.t !== t) newSeq(t, false);
    if (seq.k >= seq.w.length) return finish(o);
    if (!seq.scripted && seq.k > 0 && rnd() < .17) return turnover(o);
    if (!seq.scripted && seq.k > 0 && rnd() < .08) { const ft = 1 - t; if (rnd() < .45) { const w = pickPlayer(ft ? m.b : m.a, 'card') || NM[ft] + ' player'; logEv(ft, '🟨', w); feed(`Yellow card! ${w} (${NM[ft]}) · free kick ${NM[t]}`); } else feed(`Foul! Free kick to ${NM[t]}`); crowd(.25, 1.2); setp = 'fk'; return later(1, () => { setp = null; act(); }); }
    const w = seq.w[seq.k++], tx = A(t, w.a), ty = w.y;
    if (rnd() < .35 && !w.cross) { o.ov = { x: o.x + (tx - o.x) * .45, y: o.y + (ty - o.y) * .45 }; feed(A(t, o.x) > .6 ? `${NM[t]} driving at the defence` : `${NM[t]} carry it forward`); return later(.55, () => { o.ov = null; pass(o, w); }); }
    pass(o, w);
  }
  function pass(o, w) {
    const t = o.t, tx = A(t, w.a), ty = w.y, r = near(t, tx, ty, o); if (!r) return;
    r.ov = { x: tx, y: ty };
    if (w.cross) feed(`Cross into the box!`);
    else if (w.wide) feed(`${NM[t]} go down the wing`);
    else if (w.a > .7) { feed(`${NM[t]} in the final third`); crowd(.2, 1.3); }
    else if (A(t, o.x) < .3) feed(`${NM[t]} build from the back`);
    kick(tx, ty, w.cross ? 'cross' : 'pass', () => { give(r); if (w.cross) return finish(r, true); later(.3 + rnd() * .35, () => { r.ov = null; act(); }); });
  }
  function finish(o, header) {
    const t = o.t, g = nextGoal();
    if (seq && seq.scripted && g && g.t === t) {
      if (clock < g.m - .4) { if (!header) { o.ov = { x: A(t, Math.min(.9, A(t, o.x) + .02)), y: o.y + (rnd() - .5) * .08 }; feed(`${NM[t]} looking for an opening…`); } return later(.35, () => finish(o, header)); }
      return shoot(o, 'goal', header);
    }
    const r = rnd(); shoot(o, r < .36 ? 'save' : r < .62 ? 'wide' : r < .8 ? 'block' : 'over', header);
  }
  function shoot(o, res, header) {
    const t = o.t, gx = A(t, 1); crowd(.45, 1.4); feed(header ? `${NM[t]} header!` : `${NM[t]} shoot!`); pl.forEach(p => p.ov = p === o ? p.ov : null);
    if (res === 'goal') return kick(gx + (t ? -.012 : .012), .45 + rnd() * .1, 'shot', () => scored(t));
    if (res === 'save') return kick(A(t, .975), .47 + rnd() * .06, 'shot', () => { const k = gk(1 - t); give(k); feed(`Saved! Great stop by the ${NM[1 - t]} keeper`); seq = null; if (rnd() < .5) return later(.7, () => corner(t)); later(.9, () => keeperBall(k)); });
    if (res === 'block') return kick(A(t, .9), o.y + (rnd() - .5) * .1, 'shot', () => { feed('Blocked! Out for a corner'); later(.6, () => corner(t)); });
    kick(gx + (t ? -.02 : .02), rnd() < .5 ? .3 : .7, 'shot', () => { groan(.6); feed(res === 'over' ? 'Over the bar!' : 'Just wide!'); later(.7, () => goalKick(1 - t)); });
  }
  function corner(t) {
    seq = null; setp = { k: 'corner', t }; const cy = ball.y < .5 ? 0 : 1, tk = team(t).find(p => p.role === 'M'); ball.x = A(t, 1); ball.y = cy; tk.ov = { x: A(t, .995), y: cy }; give(tk); feed(`Corner to ${NM[t]}`); crowd(.3, 1.6);
    later(1.4, () => { const g = nextGoal(); kick(A(t, .9), .43 + rnd() * .14, 'cross', () => {
      const hdr = near(t, ball.x, ball.y); hdr.x = ball.x; hdr.y = ball.y; setp = null; tk.ov = null;
      if (g && g.t === t && g.m - clock < 6) { give(hdr); seq = { t, scripted: true, k: 9, w: [] }; return shoot(hdr, 'goal', true); }
      if (rnd() < .3) { give(hdr); seq = null; return shoot(hdr, rnd() < .5 ? 'over' : 'save', true); }
      const c = near(1 - t, ball.x, ball.y); give(c); seq = null; feed(`Headed clear by ${NM[1 - t]}`); later(.5, act); }); });
  }
  function goalKick(t) { seq = null; const k = gk(t); ball.x = A(t, .06); ball.y = .5; give(k); setp = { k: 'gk', t }; feed(`Goal kick ${NM[t]}`); later(1, () => { setp = null; const tx = A(t, .48 + rnd() * .12), ty = .25 + rnd() * .5; kick(tx, ty, 'long', () => { const w = rnd() < .6 ? t : 1 - t, r = near(w, tx, ty); r.x += (tx - r.x) * .6; r.y += (ty - r.y) * .6; give(r); feed(w === t ? `${NM[t]} win the header` : `${NM[w]} win it in midfield`); later(.4, act); }); }); }
  function keeperBall(k) { const dd = near(k.t, A(k.t, .2), rnd() < .5 ? .2 : .8); feed(`${NM[k.t]} keeper plays it out`); kick(dd.x, dd.y, 'pass', () => { give(dd); later(.4, act); }); }
  function throwIn(t, a, side) { seq = null; ball.x = A(t, a); ball.y = side; const th = near(t, ball.x, side); th.ov = { x: ball.x, y: side }; setp = { k: 'throw', t }; feed(`Throw-in ${NM[t]}`); later(.9, () => { setp = null; const r = near(t, ball.x, .5, th); th.ov = null; kick(r.x, r.y, 'pass', () => { give(r); later(.4, act); }); }); }
  function turnover(o, forced) {
    const t = o.t, df = near(1 - t, ball.x, ball.y); seq = null;
    if (!forced && rnd() < .3) { feed(`Out of play off ${NM[t]}`); const side = ball.y < .5 ? -.005 : 1.005; return kick(ball.x, side, 'pass', () => later(.3, () => throwIn(1 - t, A(1 - t, ball.x), side))); }
    feed(rnd() < .5 ? `${NM[1 - t]} win it back` : `Intercepted by ${NM[1 - t]}`); df.x += (ball.x - df.x) * .7; df.y += (ball.y - df.y) * .7; give(df); later(.45, act);
  }
  function scored(t) {
    const g = goals.find(q => !q.done && q.t === t); if (g) g.done = true; sc[t]++;
    d.querySelector('#wa').textContent = sc[0]; d.querySelector('#wb').textContent = sc[1];
    const s = t ? m.b : m.a, f = d.querySelector('#wfd'), who = s.dream ? dreamScorer() : pickPlayer(s, 'goal'); logEv(t, '⚽', who || short(s.name)); feed(who ? `GOAL! ${who} scores for ${short(s.name)}  ${sc[0]}-${sc[1]}` : `GOAL! ${short(s.name)}  ${sc[0]}-${sc[1]}`); f.classList.remove('gl'); void f.offsetWidth; f.classList.add('gl');
    goalSound(t ? 'b' : 'a', m); cheerRec(isF(s) ? .6 : .42); mode = 'goal'; later(1.9, () => { mode = 'play'; kickoff(1 - t); });
  }
  function fullTime() {
    done = true; whistle(3); if (mineW) { hbStop(); m.w && isF(m.w) ? cheerRec(.6) : m.w ? sighRec(.6) : 0; } d.querySelector('#wa').textContent = m.ga; d.querySelector('#wb').textContent = m.gb; const f = d.querySelector('#wfd'); f.classList.add('ft');
    const w = m.w, me = FOL ? TEAMS[FOL] : null;
    feed(m.pens ? `${short(w.name)} win ${Math.max(m.pens.sa, m.pens.sb)}-${Math.min(m.pens.sa, m.pens.sb)} on penalties` : !w ? 'Full time: honours even' : me && (m.a === me || m.b === me) ? `Full time: ${w === me ? 'WIN' : 'LOSS'} for ${short(me.name)}` : `Full time: ${short(w.name)} win`);
    if (m.pens) d.querySelector('#wclk').textContent = 'PENS'; crowd(.6, 3);
  }
  kickoff(0);
  // jump in at the minute the tournament has reached for this match
  if (m.live && m.live.min > 1) {
    clock = Math.min(end - .5, m.live.min); half = clock >= 45;
    goals.forEach(g => { if (g.m <= clock) { g.done = true; sc[g.t]++; const s2 = g.t ? m.b : m.a; logEv(g.t, '⚽', (s2.dream ? dreamScorer() : pickPlayer(s2, 'goal')) || short(s2.name), g.m); } });
    reds.forEach(r => { if (r.m <= clock) { r.done = true; logEv(r.t, '🟥', pickPlayer(r.t ? m.b : m.a, 'card') || NM[r.t] + ' player', r.m); } });
    d.querySelector('#wa').textContent = sc[0]; d.querySelector('#wb').textContent = sc[1]; feed(`Joining at ${Math.floor(clock)}'`);
  }
  // ---- positions ----
  function targets(now) {
    const presser = ball.own ? near(1 - poss, ball.x, ball.y) : null;
    pl.forEach(p => {
      let a, y;
      const ba = A(p.t, ball.x), at = poss === p.t;
      if (p.role === 'G') { a = at ? .07 : .03; y = .5 + (ball.y - .5) * .3; }
      else {
        let back, front; if (at) { back = cl(ba - .32, .1, .6); front = cl(ba + .2, .42, .93); } else { back = cl(ba - .2, .07, .48); front = cl(back + .38, .3, .72); }
        a = back + p.d * (front - back); y = .1 + p.sy * .8 + (ball.y - .5) * .25;
        if (at && p.role === 'F' && ba > .55) { a = Math.max(a, .85 + p.bx * .05); y = p.sy < .5 ? .4 : .6; }
        if (setp && setp.k === 'corner' && p.role !== 'G' && !(p.role === 'D' && p.sy > .7)) { const atk = p.t === setp.t; a = atk ? .83 + p.bx * .12 : .03 + p.bx * .12; if (!atk) a = Math.max(a, .02); y = .28 + p.by * .44; }
      }
      let tx = A(p.t, a), ty = y;
      if (p.ov) { tx = p.ov.x; ty = p.ov.y; }
      else if (p === presser && !setp) { tx = ball.x - (p.t ? -1 : 1) * .025; ty = ball.y; }
      if (!p.ov) { tx += Math.sin(now / 900 + p.ph) * .01; ty += Math.cos(now / 1100 + p.ph) * .014; }
      p.tx = cl(tx, -.01, 1.01); p.ty = cl(ty, -.01, 1.01);
    });
  }
  function draw() {
    x.fillStyle = '#1e7d3f'; x.fillRect(0, 0, W, H);
    for (let i = 1; i < 10; i += 2) { x.fillStyle = '#23894a'; x.fillRect(...R(i / 10, 0, .1, 1)); }
    x.strokeStyle = 'rgba(255,255,255,.8)'; x.lineWidth = 3; x.strokeRect(...R(0, 0, 1, 1)); x.strokeRect(...R(.5, 0, 0, 1));
    const c = P(.5, .5); x.beginPath(); x.arc(c[0], c[1], SW * .13, 0, 7); x.stroke();
    [0, 1].forEach(s2 => { x.strokeRect(...R(s2 ? .84 : 0, .2, .16, .6)); x.strokeRect(...R(s2 ? .94 : 0, .36, .06, .28)); x.fillStyle = 'rgba(255,255,255,.3)'; x.fillRect(...R(s2 ? 1 : -.015, .42, .015, .16)); });
    pl.forEach(p => { const [px, py] = P(p.x, p.y); x.beginPath(); x.arc(px, py, 11, 0, 7); x.fillStyle = p.role === 'G' ? gkc[p.t] : col[p.t]; x.fill(); x.lineWidth = 3.5; x.strokeStyle = p.role === 'G' ? 'rgba(0,0,0,.6)' : trim[p.t]; x.stroke(); x.beginPath(); x.arc(px, py, 12.8, 0, 7); x.lineWidth = 1; x.strokeStyle = 'rgba(0,0,0,.6)'; x.stroke();
      if (p === ball.own) { x.beginPath(); x.arc(px, py, 16, 0, 7); x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = 2; x.stroke(); } });
    const h = ball.fl && (ball.fl.kind === 'cross' || ball.fl.kind === 'long') ? Math.sin(Math.PI * Math.min(1, ball.fl.t / ball.fl.dur)) * 26 : 0;
    const [bx, by] = P(ball.x, ball.y); x.beginPath(); x.arc(bx + h * .3, by + 3 + h * .2, 6.5, 0, 7); x.fillStyle = 'rgba(0,0,0,.35)'; x.fill();
    x.beginPath(); x.arc(bx, by - h, 6.5 + h * .08, 0, 7); x.fillStyle = '#fff'; x.fill(); x.strokeStyle = '#111'; x.lineWidth = 1.5; x.stroke();
  }
  let last = performance.now();
  function frame(now) {
    if (!open) return; const rdt = Math.min(.25, (now - last) / 1000), dt = Math.min(.05, rdt); last = now;
    if (!done && mode === 'play') {
      clock = Math.min(half ? end : 45, clock + rdt * end / secs); if (mineW) hbSet(clock / end + (Math.abs(sc[0] - sc[1]) <= 1 ? .15 : 0));
      d.querySelector('#wclk').textContent = Math.floor(clock) + "'" + (clock > 90 ? ' ET' : '');
      reds.forEach(r => { if (!r.done && clock >= r.m) { r.done = true; const w = pickPlayer(r.t ? m.b : m.a, 'card') || NM[r.t] + ' player'; logEv(r.t, '🟥', w); feed(`RED CARD! ${w} is sent off`); groan(.5); } });
      if (!half && clock >= 45 && ball.own && !setp) { half = true; mode = 'ht'; tm = []; feed('Half-time'); whistle(2); later(1.6, () => { mode = 'play'; kickoff(1); }); }
      if (clock >= end && ball.own && !setp && !nextGoal()) fullTime();
      if (clock >= end && nextGoal() && !(seq && seq.scripted)) { const g = nextGoal(); if (ball.own && ball.own.t === g.t) { newSeq(g.t, true); seq.k = seq.w.length; } }
    }
    const due = tm.filter(q => (q.s -= rdt) <= 0); tm = tm.filter(q => q.s > 0); due.forEach(q => q.f());
    targets(now);
    pl.forEach(p => { const sp = p.ov ? 3.2 : 2; p.x += (p.tx - p.x) * Math.min(1, dt * sp); p.y += (p.ty - p.y) * Math.min(1, dt * sp); });
    if (ball.own) { const o = ball.own; ball.x = o.x + (o.t ? -.01 : .01); ball.y = o.y; }
    else if (ball.fl) { const f = ball.fl; f.t += rdt; const k = Math.min(1, f.t / f.dur), e = f.kind === 'shot' ? k : 1 - Math.pow(1 - k, 2); ball.x = f.fx + (f.tx - f.fx) * e; ball.y = f.fy + (f.ty - f.fy) * e; if (k >= 1) { ball.fl = null; f.onEnd && f.onEnd(); } }
    draw(); raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);
  return closedP;
}
// pick any match in a group / league to watch (no scores shown, so no spoilers)
function matchPicker(title, list) {
  const d = document.createElement('div'); d.className = 'modal'; springClose(d);
  d.innerHTML = `<div class="sh"><h3 class="H">👀 ${esc(title)}</h3><p>Pick a match to watch on the pitch.</p><div class="mpick">${list.map(([lbl, m], i) => `<button data-wm="${i}"><small>${esc(lbl)}</small>${badge(m.a, 18)}<b>${esc(short(m.a.name))}</b><i>v</i><b>${esc(short(m.b.name))}</b>${badge(m.b, 18)}</button>`).join('')}</div><button class="btn dk sm" id="cl">Close</button></div>`;
  document.body.appendChild(d); WATCHING = true; setSpeed(); // tournament slows while you choose
  const shut = () => { d.remove(); if (!document.querySelector('.wv')) { WATCHING = false; setSpeed(); } };
  d.querySelector('#cl').onclick = shut; d.onclick = e => { if (e.target === d) shut(); };
  d.querySelectorAll('[data-wm]').forEach(b => b.onclick = () => { d.remove(); watchView(list[+b.dataset.wm][1]); });
}

// pause between rounds so people can take in the results
let GATE = null;
const vs = m => `${short(m.a.name)} v ${short(m.b.name)}`;
// one clear choice between every step: watch your team's next match, or play the step
function stepGate(o) {
  if (SKIP) return Promise.resolve('play');
  setFM(null);
  return new Promise(res => {
    const g = document.createElement('div'); g.className = 'ngate';
    g.innerHTML = `<div class="gtx"><b>${o.title}</b>${o.sub ? `<small>${o.sub}</small>` : ''}</div><div class="gbt">${o.watch ? `<button class="btn alt" id="gwt">👀 Watch ${esc(vs(o.watch))}</button>` : ''}<button class="btn" id="gnx">${o.play}</button></div>${o.fin ? `<button class="gfn" id="gfn">or skip straight to ${esc(o.fin)} ⏭</button>` : ''}`;
    document.body.appendChild(g); requestAnimationFrame(() => g.classList.add('on'));
    setTimeout(() => { if (o.watch) tip('gatew', '#gwt', GUIDE ? '👀 Your team is up next. Tap <b>Watch</b> to see the match live on the pitch.' : '👀 Watch your team\'s match live on the pitch first, or just play it.'); else tip('gate', '#gnx', GUIDE ? 'Nothing moves on until you tap. Tap here to play the next round.' : 'Take your time. Nothing moves on until you tap.'); }, 500);
    const done = v => { GATE = null; g.classList.remove('on'); setTimeout(() => g.remove(), 250); res(v); };
    GATE = done; g.querySelector('#gnx').onclick = () => done('play'); const w = g.querySelector('#gwt'); if (w) w.onclick = () => done('watch'); const f = g.querySelector('#gfn'); if (f) f.onclick = () => done('final');
  });
}
async function gateStep(o) { const c = await stepGate(o); if (c === 'watch' && o.watch) { await watchView(o.watch); return 'play'; } return c; }
const roundGate = () => Promise.resolve('next'); // (old between-round gate, replaced by stepGate)
// "where am I" helpers: a stage trail under the header + a short intro card before each stage
const SHORTN = { 'Group stage': 'Groups', 'League phase': 'League', 'Knockout play-offs': 'Play-offs', 'Round of 64': 'R64', 'Round of 32': 'R32', 'Round of 16': 'R16', 'Quarter-finals': 'QF', 'Semi-finals': 'SF', 'Third-place play-off': '3rd', 'The Final': 'Final', 'The season': 'Season', 'The match': 'Match' };
const shortPh = n => SHORTN[n] || n.split(' ')[0];
function drawTrail(res, cur) {
  const el = document.getElementById('trail'); if (!el) return; const PH = res.phases; if (PH.length < 2) { el.innerHTML = ''; return; }
  el.innerHTML = PH.map((q, i) => `<span class="${i < cur ? 'dn' : i === cur ? 'now' : ''}">${i < cur ? '✓ ' : ''}${esc(shortPh(q.name))}</span>`).join('<i>›</i>');
}
function stageIntro(big, sub, small) {
  if (SKIP) return Promise.resolve();
  return new Promise(res => {
    const d = document.createElement('div'); d.className = 'sti';
    d.innerHTML = `<div class="stb">${small ? `<small>${small}</small>` : ''}<b class="H">${big}</b>${sub ? `<span>${sub}</span>` : ''}</div>`;
    document.body.appendChild(d); whistle(1);
    let gone = false; const end = () => { if (gone) return; gone = true; d.classList.add('off'); setTimeout(() => { d.remove(); res(); }, 300); };
    d.onclick = end; setTimeout(end, 1900);
  });
}
async function reveal(res) {
  SKIP = false; BASESPEED = 1; WATCHING = false; setSpeed(); FM = null; clearTips(); hideBam(); window.scrollTo(0, 0); FOL = res.follow;
  const ft = FOL ? TEAMS[FOL] : null;
  app.innerHTML = `<div class="rv"><div class="rvt"><span class="nm H">${ft ? `<span class="fp">${badge(ft, 16)} ${esc(short(ft.name))}</span>` : esc(res.title)}</span><div class="ctl"><button id="wch" class="wch" hidden>👀 <span class="l">Watch my team</span><span class="s">Watch</span></button><button id="snd">${SND.on ? '🔊' : '🔇'}</button><button id="spd">2x</button><button id="skp">Skip ⏭</button></div></div>
  <div class="trail" id="trail"></div><div class="ph H out" id="ph"></div><div class="phs" id="phs"></div><div id="stage"></div></div>`;
  const ph = app.querySelector('#ph'), phs = app.querySelector('#phs'), stage = app.querySelector('#stage');
  new MutationObserver(() => requestAnimationFrame(() => fitStage(stage))).observe(stage, { childList: true });
  app.querySelector('#spd').onclick = e => { BASESPEED = BASESPEED === 1 ? 2.5 : 1; setSpeed(); e.target.textContent = BASESPEED === 1 ? '2x' : '1x'; };
  app.querySelector('#wch').onclick = () => FM && watchView(FM);
  app.querySelector('#skp').onclick = () => { hbStop(); SKIP = true; if (GATE) GATE('next'); };
  app.querySelector('#snd').onclick = e => { SND.on = !SND.on; store.set('snd', SND.on); e.target.textContent = SND.on ? '🔊' : '🔇'; ambient(SND.on); };
  const token = res.no; ambient(true);
  const kos = res.phases.filter(q => (q.type === 'ko' && !q.third) || q.type === 'final');
  const PH = res.phases, lastI = PH.length - 1; let fastTo = -1;
  for (const [pi, p] of PH.entries()) {
    if (pi === fastTo) SKIP = false;
    { const left = kos.length - 1 - kos.indexOf(p); PACE = p.third ? 1.8 : kos.includes(p) ? ([2.2, 1.9, 1.6, 1.35, 1.2, 1.1][left] || 1) : 1; }
    if (S.last !== res || !document.body.contains(stage)) return;
    if ((p.type === 'ko' || p.type === 'final') && !SKIP && S.last === res) {
      const ms = p.ms || [p.m], fm = FOL ? ms.find(m => isF(m.a) || isF(m.b)) : null, single = ms.length === 1;
      const c = await gateStep({ title: pi === 0 ? esc(single ? vs(ms[0]) : p.name) : `Next up: ${esc(p.name)}`, sub: fm ? (single ? 'Your team is in it' : `Your team: ${esc(vs(fm))}`) : single ? esc(vs(ms[0])) : `${ms.length} matches`, play: `▶ Play ${single ? (p.third ? 'the third-place play-off' : 'it') : 'the ' + esc(p.name.toLowerCase())}`, watch: fm || (single ? ms[0] : null), fin: pi < lastI - 1 && PH[lastI] !== p ? PH[lastI].name : null });
      if (c === 'final') { fastTo = lastI; SKIP = true; }
    }
    drawTrail(res, pi);
    if (!SKIP && p.type !== 'groups' && p.type !== 'table') {
      const ms = p.ms || [p.m], fm = FOL ? ms.find(m => isF(m.a) || isF(m.b)) : null, single = ms.length === 1;
      await stageIntro(esc(p.name), fm ? `${badge(isF(fm.a) ? fm.a : fm.b, 22)} ${esc(vs(fm))}` : single ? esc(vs(ms[0])) : `${ms.length * 2} teams left`, PH.length > 1 ? `Stage ${pi + 1} of ${PH.length}` : '');
    }
    ph.textContent = p.name; ph.classList.remove('slam'); void ph.offsetWidth; ph.classList.add('slam'); phs.textContent = '';
    window.scrollTo({ top: 0, behavior: SKIP ? 'auto' : 'smooth' });
    if (pi === fastTo) SKIP = false;
    if (p.type === 'groups') await showGroups(p, stage, phs, res);
    else if (p.type === 'table') await showTable(p, stage, phs, res);
    else if (p.type === 'ko') await showKO(p, stage, res);
    else if (p.type === 'final') await showFinal(p, stage, res);
    if (res._skipFinal) { res._skipFinal = false; fastTo = lastI; }
    await wait(700);
  }
  drawTrail(res, PH.length);
  if (S.last === res && !SKIP) await gateStep({ title: '🏆 That\'s the tournament', sub: 'Ready to see who won?', play: '🏆 See the champion' });
  if (S.last !== res || res.no !== token) return;
  PACE = 1; setFM(null); hideBam(); crowd(.9, 3.5); { const am = SND.amb; setTimeout(() => { if (SND.amb === am) ambient(false); }, 6000); } champion(res);
}

function rowsHTML(st, h, cls = () => '') {
  return st.map((r, i) => `<div class="tr ${cls(r, i)}${isF(r.t) ? ' me' : ''}" data-id="${esc(r.t.id)}" style="transform:translateY(${i * h}px)"><span class="ps">${i + 1}</span>${badge(r.t, 15)}<span class="nn">${esc(short(r.t.name))}</span><span class="gd">${r.GF - r.GA > 0 ? '+' : ''}${r.GF - r.GA}</span><span class="pt">${r.Pts}</span></div>`).join('');
}
function updRows(box, st, h, cls = () => '') {
  st.forEach((r, i) => {
    const el = box.querySelector(`[data-id="${CSS.escape(r.t.id)}"]`); if (!el) return;
    el.style.transform = `translateY(${i * h}px)`; el.className = 'tr ' + cls(r, i) + (isF(r.t) ? ' me' : '');
    el.querySelector('.ps').textContent = i + 1; el.querySelector('.gd').textContent = (r.GF - r.GA > 0 ? '+' : '') + (r.GF - r.GA); el.querySelector('.pt').textContent = r.Pts;
  });
}
const upset = m => m.w && (m.w === m.a ? m.b : m.a).elo - m.w.elo > 140;


async function showGroups(p, stage, phs, res) {
  const L = 'ABCDEFGHIJKL', H = 21;
  stage.innerHTML = `<div class="gg">${p.groups.map((g, gi) => `<div class="gc ${g.some(isF) ? 'me' : ''}" style="animation-delay:${gi * 40}ms"><h4>Group ${L[gi]}<span id="gm${gi}"></span></h4><div class="tb" id="g${gi}" style="height:${4 * H}px">${rowsHTML(tableOf(g, []), H)}</div></div>`).join('')}</div>`;
  setTimeout(() => tip('anymatch', '.gc', 'Tip: tap any group to watch any of its matches.', false, true), 3000);
  stage.querySelectorAll('.gc').forEach((el, gi) => { el.classList.add('wable'); el.onclick = () => matchPicker(`Group ${L[gi]}`, p.mds.flatMap((md, dd) => (md[gi] || []).map(mm => [`Matchday ${dd + 1}`, mm]))); });
  await wait(900);
  const played = p.groups.map(() => []);
  const gfm = d => d < 3 ? p.mds[d].flat().find(m => isF(m.a) || isF(m.b)) : null;
  setFM(gfm(0));
  for (let d = 0; d < 3; d++) {
    phs.textContent = `MATCHDAY ${d + 1} OF 3`;
    { const fm = FOL ? gfm(d) : null; const c = await gateStep({ title: `Group stage · Matchday ${d + 1} of 3`, sub: fm ? `Your team: ${esc(vs(fm))}` : 'Every group plays', play: `▶ Play matchday ${d + 1}`, watch: fm, fin: res.phases.length > 2 ? res.phases[res.phases.length - 1].name : null });
      if (c === 'final') { res._skipFinal = true; SKIP = true; }
      await stageIntro(`Matchday ${d + 1}`, fm ? `${badge(isF(fm.a) ? fm.a : fm.b, 22)} ${esc(vs(fm))}` : `${p.groups.length} groups · ${p.groups[0].length} teams each`, d === 0 ? `Group stage · top ${p.groups[0].length > 3 ? 2 : 1} go through` : 'Group stage'); }
    let shown = false;
    await wait(500); crowd(.3, 1.8, .9);
    for (const [gi, ms] of p.mds[d].entries()) {
      if (!SKIP) { const gc = stage.querySelectorAll('.gc')[gi]; if (gc) { gc.classList.add('live'); setTimeout(() => gc.classList.remove('live'), 900); } }
      played[gi].push(...ms);
      const fm = ms.find(m => isF(m.a) || isF(m.b));
      if (fm) { const me = isF(fm.a) ? fm.a : fm.b, op = me === fm.a ? fm.b : fm.a, gs = me === fm.a ? fm.ga : fm.gb, gc = me === fm.a ? fm.gb : fm.ga; setTimeout(() => { folFX(me, `${gs > gc ? 'WIN' : gs < gc ? 'LOSS' : 'DRAW'} ${gs}-${gc} vs ${short(op.name)}`, gs >= gc); gs > gc ? cheer(true) : gs < gc ? groan(.45) : 0; }, 400); }
      updRows(stage.querySelector('#g' + gi), tableOf(p.groups[gi], played[gi]), H); setFM(gfm(d + 1));
      stage.querySelector('#gm' + gi).textContent = ms.map(m => `${m.ga}-${m.gb}`).join(' · ');
      const u = ms.find(m => m.ga !== m.gb && upset({ ...m, w: m.ga > m.gb ? m.a : m.b }));
      if (u && !shown && Math.random() < .6) { shown = true; const w = u.ga > u.gb ? u.a : u.b; bam('deep', pick(BAM_LINES.upset)({ w: w.name, l: (w === u.a ? u.b : u.a).name })); }
      await wait(p.mds[d].length > 8 ? 450 : 650);
    }
    await wait(1200);
  }
  phs.textContent = 'WHO GOES THROUGH'; whistle(3);
  p.st.forEach((st, gi) => updRows(stage.querySelector('#g' + gi), st, H, (r, i) => p.adv.has(r.t.id) ? (i < 2 ? 'q' : 'q3') : 'x'));
  if (FOL) { const gi = p.groups.findIndex(g => g.some(isF)), pos = p.st[gi].findIndex(r => isF(r.t)), thr = p.adv.has(FOL); await wait(600); await milestone(TEAMS[FOL], thr ? 'Through to the knockouts!' : 'Out in the group stage', thr ? `${ord(pos + 1)} in Group ${'ABCDEFGHIJKL'[gi]} with ${p.st[gi][pos].Pts} points` : `${ord(pos + 1)} in Group ${'ABCDEFGHIJKL'[gi]}. Brutal.`, thr); }
  const fav = p.st.flatMap(s => s.slice(2)).filter(r => !p.adv.has(r.t.id)).sort((a, b) => b.t.elo - a.t.elo)[0];
  if (fav && fav.t.elo > 1880) bam('early', `${fav.t.name} out in the GROUPS. I'm embarrassed for them.`, 2800);
  await wait(3000);
}

async function showTable(p, stage, phs, res) {
  const H = 22, n = p.teams.length, [z1, z2] = p.zones;
  const cls = (r, i) => (i < z1 ? 'q' : i < z2 ? 'po' : (p.lg === 'ucl' || p.lg === 'po' || p.lg === 'zone' || p.lg === 'po6' ? 'x' : '')) + (i === 0 ? ' hot' : '');
  stage.innerHTML = `<div class="gc big" style="padding:8px"><div class="tb" id="lt" style="height:${n * H}px">${rowsHTML(tableOf(p.teams, []), H, cls)}</div></div>
  ${p.lg === 'ucl' ? '<div class="phs" style="margin-top:8px">Green: straight to last 16 · Blue: play-offs · Grey: out</div>' : p.lg === 'po' ? '<div class="phs" style="margin-top:8px">Top 4 go into the play-offs</div>' : p.lg === 'po6' ? '<div class="phs" style="margin-top:8px">Top 6 make the finals series</div>' : p.lg === 'zone' ? `<div class="phs" style="margin-top:8px">Top ${z1} go through to the knockouts</div>` : ''}`;
  await wait(700);
  stage.querySelector('#lt').onclick = e => { const r = e.target.closest('.tr'); if (!r) return; const id = r.dataset.id, t = TEAMS[id]; matchPicker(short(t.name) + "'s matches", p.mds.flatMap((md, dd) => md.filter(mm => mm.a.id === id || mm.b.id === id).map(mm => [`Matchday ${dd + 1}`, mm]))); };
  const box = stage.querySelector('#lt'), played = [], per = p.lg === 'ucl' ? 1100 : (n > 10 ? 380 : 700);
  setFM(p.mds[0] && p.mds[0].find(m => isF(m.a) || isF(m.b)));
  { const fm = FOL && p.mds[0] ? p.mds[0].find(m => isF(m.a) || isF(m.b)) : null; const c = await gateStep({ title: `${esc(p.name)} · ${p.mds.length} matchdays`, sub: fm ? `Your opener: ${esc(vs(fm))}` : `${n} teams`, play: '▶ Kick off', watch: fm, fin: res.phases.length > 2 ? res.phases[res.phases.length - 1].name : null }); if (c === 'final') { res._skipFinal = true; SKIP = true; } await stageIntro(esc(p.name), `${n} teams · ${p.mds.length} matchdays`, 'Kick-off'); }
  for (let d = 0; d < p.mds.length; d++) {
    played.push(...p.mds[d]); phs.textContent = `MATCHDAY ${d + 1} OF ${p.mds.length}`; setFM(d + 1 < p.mds.length ? p.mds[d + 1].find(m => isF(m.a) || isF(m.b)) : null);
    updRows(box, tableOf(p.teams, played), H, cls);
    if (d % 4 === 0) crowd(.16, 1.4, .8);
    if (d === Math.floor(p.mds.length * .6)) { const lead = tableOf(p.teams, played)[0].t; bam('mid', `${lead.name} top of the table. Don't get comfortable.`); }
    await wait(per);
  }
  updRows(box, p.st, H, cls); whistle(3); setTimeout(() => crowd(.5, 2.6), 900);
  if (FOL && p.st.some(r => isF(r.t))) { const pos = p.st.findIndex(r => isF(r.t)), good = p.lg === 'league' ? pos === 0 : pos < (p.lg === 'ucl' ? 24 : z1); await wait(900); await milestone(TEAMS[FOL], p.lg === 'league' ? (pos === 0 ? 'Champions!' : `Finished ${ord(pos + 1)}`) : good ? (p.lg === 'ucl' && pos < 8 ? 'Straight into the last 16!' : 'Through to the knockouts!') : 'Knocked out', `${ord(pos + 1)} in ${p.name.toLowerCase()} with ${p.st[pos].Pts} points`, good); }
  if (p.lg === 'league') {
    const s = p.st; phs.textContent = s[0].Pts - s[1].Pts <= 2 ? `WON BY ${s[0].Pts - s[1].Pts || 'GOAL DIFFERENCE'}${s[0].Pts - s[1].Pts ? ' POINT' + (s[0].Pts - s[1].Pts > 1 ? 'S' : '') : ''}` : 'FULL TIME ON THE SEASON';
  }
  await wait(2200);
}

function mcHTML(m, i) {
  return `<div class="mc ${isF(m.a) || isF(m.b) ? 'me' : ''}" id="m${i}" style="animation-delay:${i * 50}ms">
  <div class="ln" data-s="a">${badge(m.a, 18)}<span class="nn">${esc(short(m.a.name))}</span><span class="sc">0</span></div>
  <div class="ln" data-s="b">${badge(m.b, 18)}<span class="nn">${esc(short(m.b.name))}</span><span class="sc">0</span></div>
  <div class="bar"><i></i></div><div class="ft"></div></div>`;
}
async function animMatch(el, m, dur, hold) {
  const bar = el.querySelector('.bar i'), ft = el.querySelector('.ft'), sa = el.querySelector('[data-s=a] .sc'), sb = el.querySelector('[data-s=b] .sc');
  const end = m.et ? 120 : 90; let a = 0, b = 0, t0 = gnow();
  bar.style.transition = 'none';
  m.live = { get min() { return Math.min(end, (gnow() - t0) / (dur * PACE) * end); }, jump(x) { t0 = gnow() - Math.min(end, x) / end * dur * PACE; } };
  const mine = isF(m.a) || isF(m.b); if (mine) hbStart(0);
  await new Promise(done => {
    const step = now => {
      if (SKIP) return done();
      const min = Math.min(end, (gnow() - t0) / (dur * PACE) * end); if (mine) hbSet(min / end + (Math.abs(a - b) <= 1 ? .15 : 0));
      bar.style.width = (min / end * 100) + '%';
      for (const g of m.goals) if (g.m <= min && !g.d) { g.d = 1; goalSound(g.s, m); if (g.s === 'a') { a++; sa.textContent = a; sa.classList.remove('bump'); void sa.offsetWidth; sa.classList.add('bump'); } else { b++; sb.textContent = b; sb.classList.remove('bump'); void sb.offsetWidth; sb.classList.add('bump'); } }
      ft.textContent = min >= end ? '' : min > 90 ? 'EXTRA TIME' : '';
      if (min >= end) done(); else requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
  m.goals.forEach(g => g.d = 0); m.live = null; if (mine && !(hold && m.pens)) hbStop(); else if (mine) hbSet(1);
  sa.textContent = m.ga; sb.textContent = m.gb; bar.style.width = '100%';
  if (hold && m.pens) { ft.textContent = 'PENALTIES…'; const sh = document.createElement('div'); el.appendChild(sh); await penScene(sh, m, true); }
  ft.textContent = m.pens ? `${m.pens.sa}-${m.pens.sb} ON PENS` : m.et ? 'AFTER EXTRA TIME' : 'FULL TIME';
  el.querySelector(`[data-s=${m.w === m.a ? 'a' : 'b'}]`).classList.add('w');
  el.querySelector(`[data-s=${m.w === m.a ? 'b' : 'a'}]`).classList.add('l');
  if (upset(m)) el.classList.add('up');
}
async function koMile(m, p) {
  if (!(isF(m.a) || isF(m.b)) || p.type === 'final') return;
  const won = isF(m.w), gs = m.w === m.a ? m.ga : m.gb, gc = m.w === m.a ? m.gb : m.ga, sc = `${gs}-${gc}${m.pens ? ` (${Math.max(m.pens.sa, m.pens.sb)}-${Math.min(m.pens.sa, m.pens.sb)} pens)` : m.et ? ' aet' : ''}`;
  if (p.third) return milestone(TEAMS[FOL], won ? 'Third place!' : 'Fourth place', won ? `Beat ${loser(m).name} ${sc}` : `Lost ${sc} to ${m.w.name}`, won);
  return milestone(TEAMS[FOL], won ? `Into ${NEXTR[p.name] || 'the next round'}!` : 'Knocked out', won ? `Beat ${loser(m).name} ${sc}` : `Lost ${sc} to ${m.w.name}`, won);
}
async function showKO(p, stage, res) {
  const n = p.ms.length, one = n <= 4; setFM(p.ms.find(m => isF(m.a) || isF(m.b)));
  stage.innerHTML = `<div class="kg ${one ? 'one' : ''}">${p.ms.map(mcHTML).join('')}</div>`;
  tip('anymatch2', '.mc', 'Tap any match to watch it on the pitch.', false, true);
  stage.querySelectorAll('.mc').forEach((el, i) => { el.classList.add('wable'); el.onclick = () => watchView(p.ms[i]); });
  await wait(500);
  if (one) {
    for (let i = 0; i < n; i++) { const m = p.ms[i]; const el = stage.querySelector('#m' + i); el.scrollIntoView({ block: 'center', behavior: SKIP ? 'auto' : 'smooth' }); await animMatch(el, m, isF(m.a) || isF(m.b) ? 4200 : 2600, true); await koMile(m, p); await wait(700); }
    whistle(3);
  } else {
    let said = false;
    const per = n >= 16 ? 1500 : n >= 8 ? 2100 : 2600;
    for (const [i, m] of p.ms.entries()) {
      if (SKIP) break; const el = stage.querySelector('#m' + i), me = isF(m.a) || isF(m.b);
      el.classList.add('live'); el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      await animMatch(el, m, me ? 4000 : per, me); el.classList.remove('live'); await koMile(m, p); await wait(250);
    }
    if (SKIP) p.ms.forEach((m, i) => { const el = stage.querySelector('#m' + i); if (el && !el.querySelector('.ln.w')) animMatch(el, m, 1, false); });
    whistle(3);
  }
  await wait(1400);
}

const COMM = {
  ko: (a, b) => [`Kick-off. ${a} vs ${b}. Phones down, everyone.`, `We're underway. ${b} fans already look nervous.`],
  ht: s => [`Half-time, ${s}. Somebody's manager is about to throw a water bottle.`, `Half-time: ${s}. Time for an overpriced pie.`],
  goal: (t, s) => [`GOAL! ${t}! ${s}. The stadium has lost its mind.`, `${t} score! ${s}. The keeper is reconsidering his career.`, `GOAL ${t}! ${s}. Absolute scenes.`, `${t} again! ${s}. That defender is getting sold in January.`, `GOAL! ${s} to ${t}. Somebody tell the defence the game started.`, `${t} SCORE! ${s}. I'd ask for a refund if I was the other lot.`],
  late: [`Into the last ten. Nails? Gone.`, `Final minutes. The fourth official is holding up a board nobody can read.`],
  red: t => `Red card! ${t} are down to ten. Someone's not getting a Christmas card.`,
  inj: t => `${t} have a player down. He'll be fine. He's been rolling for 40 yards.`,
  et: `Extra time. 30 more minutes nobody's legs agreed to.`,
  pens: `Penalties. This is where heroes are made and careers go to die.`
};
async function showFinal(p, stage, res) {
  const m = p.m, comm = !!res.opts.comm; setFM(isF(m.a) || isF(m.b) ? m : null);
  stage.innerHTML = `<div class="fn"><div class="tm">
  <div class="side">${badge(m.a, 92)}<div class="nm">${esc(m.a.name)}</div></div>
  <div class="score"><span id="fa">0</span><span style="color:var(--mut)">-</span><span id="fb">0</span></div>
  <div class="side">${badge(m.b, 92)}<div class="nm">${esc(m.b.name)}</div></div></div>
  <div class="clk" id="clk">0'</div><div class="tl" id="tl"><i></i></div><div class="feed" id="feed"></div><div class="pens" id="pens"></div></div>`;
  { const wb = document.createElement('button'); wb.className = 'btn alt sm fnw'; wb.textContent = '👀 Watch it on the pitch'; wb.onclick = () => watchView(m); stage.querySelector('.fn').appendChild(wb); }
  const fa = stage.querySelector('#fa'), fb = stage.querySelector('#fb'), clk = stage.querySelector('#clk'), tl = stage.querySelector('#tl'), feed = stage.querySelector('#feed'), bar = tl.querySelector('i');
  const say = (t, c = '', mm) => { const d = document.createElement('div'); d.className = c; d.innerHTML = (mm != null ? `<em>${mm}'</em>` : '') + esc(t); feed.prepend(d); while (feed.children.length > 5) feed.lastChild.remove(); };
  if (res.mode !== 'quick') bam('mid', pick(BAM_LINES.final)({ a: m.a.name, b: m.b.name }), 2600);
  if (comm) say(pick(COMM.ko(m.a.name, m.b.name)), '', 0);
  await wait(1200); say('Kick-off', '', 0);
  const end = m.et ? 120 : 90, msPer = 150;
  let a = 0, b = 0, sayHT = comm, sayLate = comm;
  const evs = [...m.goals.map(g => ({ ...g, k: 'g' })), ...(m.ev || []).map(e => ({ ...e, k: e.t }))].sort((x, y) => x.m - y.m);
  let ei = 0, curMin = 0, fastTo = 0; const mineF = isF(m.a) || isF(m.b); if (mineF) hbStart(0);
  m.live = { get min() { return curMin; }, jump(x) { fastTo = Math.max(fastTo, Math.floor(x)); } };
  const W2 = ms => curMin < fastTo ? null : wait(ms);
  for (let min = 1; min <= end; min++) {
    curMin = min; if (mineF) hbSet(min / end + (Math.abs(a - b) <= 1 ? .15 : 0));
    if (SKIP) break;
    clk.textContent = min + "'"; bar.style.width = (min / end * 100) + '%';
    if (min === 91) { clk.classList.add('et'); if (comm) say(COMM.et, 'r'); else say('Extra time', 'r'); await W2(900); }
    if (min === 45) { whistle(2); say(`Half-time: ${a}-${b}`, '', 45); await W2(1200); }
    if (min === 82 && sayLate) say(pick(COMM.late), '', 82);
    while (ei < evs.length && evs[ei].m === min) {
      const e = evs[ei++]; const t = e.s === 'a' ? m.a : m.b;
      if (e.k === 'g') {
        if (e.s === 'a') a++; else b++;
        const el = e.s === 'a' ? fa : fb; el.textContent = e.s === 'a' ? a : b; el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump');
        const dot = document.createElement('b'); dot.style.left = (min / end * 100) + '%'; if (e.s === 'b') dot.className = 'bb'; dot.textContent = '⚽'; tl.appendChild(dot);
        goalFX(); goalSound(e.s, m); cheerRec(isF(t) ? .6 : .42); say(t.dream ? `GOAL! ${dreamScorer()} for ${t.name}  ${a}-${b}` : `GOAL! ${t.name}  ${a}-${b}`, 'g', min);
        await W2(1300);
      } else if (e.k === 'red') { say(comm ? COMM.red(t.name) : `Red card: ${t.name}`, 'r', min); await W2(700); }
      else if (e.k === 'inj') { say(comm ? COMM.inj(t.name) : `Injury: ${t.name}`, 'r', min); await W2(500); }
    }
    await W2(msPer);
  }
  m.live = null;
  fa.textContent = m.ga; fb.textContent = m.gb; clk.textContent = m.et ? "120'" : "90'"; bar.style.width = '100%';
  if (m.et || !m.pens) {} 
  if (!m.pens) whistle(3); else whistle(2);
  if (mineF && !m.pens) { hbStop(); isF(m.w) ? cheerRec(.7) : sighRec(.7); } else if (mineF) hbSet(1);
  if (m.pens) {
    clk.textContent = 'PENS'; if (res.mode !== 'quick') bam('deep', pick(BAM_LINES.pens)(), 2200); say(comm ? COMM.pens : 'Penalty shootout', 'r');
    await wait(900); await penScene(stage.querySelector('#pens'), m, false); if (mineF) isF(m.w) ? cheerRec(.7) : sighRec(.7);
    say(`${m.w.name} win ${Math.max(m.pens.sa, m.pens.sb)}-${Math.min(m.pens.sa, m.pens.sb)} on penalties`, 'g');
  } else { clk.textContent = 'FULL TIME'; }
  crowd(.8, 3.6);
  if ((isF(m.a) || isF(m.b)) && res.mode !== 'quick') { await wait(800); await milestone(TEAMS[FOL], isF(m.w) ? 'Champions!' : 'Runners-up', isF(m.w) ? `${res.title} winners` : `So close. Beaten by ${m.w.name}`, isF(m.w)); }
  await wait(1600);
}
function goalFX() {
  if (SKIP) return;
  const f = document.createElement('div'); f.className = 'flash go'; document.body.appendChild(f); setTimeout(() => f.remove(), 600);
  const g = document.createElement('div'); g.className = 'goal go H out'; g.textContent = 'GOAL!'; document.body.appendChild(g); setTimeout(() => g.remove(), 1100);
  app.classList.remove('shake'); void app.offsetWidth; app.classList.add('shake');
}


/* ---------- penalty shootout scene: kick by kick ---------- */
async function penScene(host, m, compact) { const r = await penScene0(host, m, compact); if (isF(m.a) || isF(m.b)) hbStop(); return r; }
async function penScene0(host, m, compact) {
  const taker = (t, i) => t.dream ? (() => { const ids = D.slots.filter(x => x != null).sort((x, y) => PL[y].r - PL[x].r); return surname(PL[ids[i % ids.length]].n); })() : short(t.name);
  host.className = 'so' + (compact ? ' cp' : '');
  host.innerHTML = `<div class="so-h H">Penalty shootout</div>
  <div class="so-sb"><div>${badge(m.a, 18)}<span class="nn">${esc(short(m.a.name))}</span><span class="dots" id="da"></span><b id="sa">0</b></div><div>${badge(m.b, 18)}<span class="nn">${esc(short(m.b.name))}</span><span class="dots" id="db"></span><b id="sb">0</b></div></div>
  <svg viewBox="0 0 300 160" class="so-g"><defs><pattern id="nt" width="10" height="10" patternUnits="userSpaceOnUse"><path d="M10 0H0V10" fill="none" stroke="rgba(255,255,255,.25)" stroke-width="1"/></pattern></defs>
  <rect x="0" y="118" width="300" height="42" fill="#16803f"/><rect x="55" y="22" width="190" height="96" fill="url(#nt)"/><path d="M55 118V22H245V118" fill="none" stroke="#fff" stroke-width="5"/>
  <g class="kp"><circle cx="150" cy="62" r="9" fill="#ffd21f"/><rect x="138" y="71" width="24" height="32" rx="6" fill="#ffd21f"/><rect x="122" y="73" width="16" height="7" rx="3" fill="#ffd21f"/><rect x="162" y="73" width="16" height="7" rx="3" fill="#ffd21f"/><rect x="141" y="101" width="7" height="16" fill="#111"/><rect x="152" y="101" width="7" height="16" fill="#111"/></g>
  <circle class="ball" cx="150" cy="146" r="7" fill="#fff" stroke="#111" stroke-width="1.5"/></svg>
  <div class="so-t" id="st">&nbsp;</div><div class="so-r" id="sr">&nbsp;</div>`;
  const kp = host.querySelector('.kp'), ball = host.querySelector('.ball'), st = host.querySelector('#st'), sr = host.querySelector('#sr');
  let A = 0, B = 0; const n = Math.max(m.pens.a.length, m.pens.b.length), slow = compact ? .7 : 1;
  host.scrollIntoView({ block: 'center', behavior: SKIP ? 'auto' : 'smooth' });
  const kick = async (side, i, ok) => {
    const t = side === 'a' ? m.a : m.b;
    kp.style.transition = ball.style.transition = 'none'; kp.style.transform = ball.style.transform = ''; sr.textContent = ' '; sr.className = 'so-r';
    st.innerHTML = `${i >= 5 ? '<em>SUDDEN DEATH</em> ' : ''}${esc(taker(t, i))} steps up…`;
    await wait(900 * slow);
    const tx = [-70, 0, 70][Math.random() * 3 | 0], ty = Math.random() < .5 ? -95 : -60;
    const save = !ok && Math.random() < .65, dive = save ? tx : [-70, 0, 70].filter(x => x !== tx)[Math.random() * 2 | 0];
    const bx = ok || save ? tx : (Math.random() < .5 ? (tx <= 0 ? -115 : 115) : tx), by = ok || save ? ty : (bx === tx ? -140 : ty);
    void ball.getBoundingClientRect();
    ball.style.transition = `transform ${.45 / SPEED}s cubic-bezier(.2,.7,.3,1)`; kp.style.transition = `transform ${.42 / SPEED}s ease-out`;
    ball.style.transform = `translate(${bx * (save ? .85 : 1)}px,${by * (save ? .8 : 1)}px) scale(.75)`;
    kp.style.transform = dive ? `translate(${dive * .8}px,${ty < -80 ? -14 : 6}px) rotate(${dive > 0 ? 70 : -70}deg)` : 'translateY(-10px)';
    await wait(520);
    if (ok) { if (side === 'a') A++; else B++; sr.textContent = 'GOAL!'; sr.classList.add('ok'); isF(t) ? cheer(true) : isF(side === 'a' ? m.b : m.a) ? groan(.35) : crowd(.35, 1.4); }
    else { sr.textContent = save ? 'SAVED!' : (by < -120 ? 'OVER THE BAR!' : 'WIDE!'); sr.classList.add('no'); isF(t) ? groan(.5) : crowd(.4, 1.6); }
    host.querySelector(side === 'a' ? '#da' : '#db').insertAdjacentHTML('beforeend', `<i class="${ok ? 's' : 'm'}"></i>`);
    host.querySelector('#sa').textContent = A; host.querySelector('#sb').textContent = B;
    await wait(1000 * slow);
  };
  for (let i = 0; i < n; i++) {
    if (SKIP) break;
    if (i < m.pens.a.length) await kick('a', i, m.pens.a[i]);
    if (i < m.pens.b.length) await kick('b', i, m.pens.b[i]);
  }
  host.querySelector('#sa').textContent = m.pens.sa; host.querySelector('#sb').textContent = m.pens.sb;
  st.innerHTML = `<b>${esc(m.w.name)} win ${Math.max(m.pens.sa, m.pens.sb)}-${Math.min(m.pens.sa, m.pens.sb)} on penalties</b>`;
  sr.textContent = ' ';
  if (!SKIP) { isF(m.w) ? cheer(true) : crowd(.6, 2.4); await wait(1200); }
  if (compact) { await wait(400); host.remove(); }
}

/* ================= CHAMPION ================= */
function videoFor(t) {
  const p = t.kind === 'club' ? VCLUBS[t.name] : COUNTRIES[t.name];
  if (p) return { id: p[0], line: p[1] };
  return t.kind === 'club' ? { id: 'rMPmBRF13v4', line: `See how ${t.name} did when every club on Earth played the Champions League` } : { id: '8LPKx5SnDMM', line: `See how ${t.name} did when every country entered the World Cup` };
}
function pathOf(res) {
  const c = res.champ, rows = [];
  for (const p of res.phases) {
    if (p.type === 'groups') { const gi = p.groups.findIndex(g => g.includes(c)); const pos = p.st[gi].findIndex(r => r.t === c); rows.push([`Group ${'ABCDEFGHIJKL'[gi]}`, `${['1st', '2nd', '3rd'][pos]} · ${p.st[gi][pos].Pts} pts`]); }
    else if (p.type === 'table') { const pos = p.st.findIndex(r => r.t === c); if (pos < 0) continue; rows.push([p.name, `${pos + 1}${['st', 'nd', 'rd'][pos] || 'th'} · ${p.st[pos].Pts} pts`]); }
    else { const m = (p.ms || [p.m]).find(m => m.a === c || m.b === c); if (!m) continue; const o = m.a === c ? m.b : m.a, gs = m.a === c ? m.ga : m.gb, gc = m.a === c ? m.gb : m.ga; rows.push([p.name.replace('The ', ''), `${gs}-${gc} vs ${short(o.name)}${m.pens ? ' (pens)' : m.et ? ' (aet)' : ''}`]); }
  }
  return rows;
}
function scoreLine(res) {
  const m = res.final; if (!m) { const s = res.st; return `${s[0].Pts} points · ${s[0].W} wins · ${s[0].Pts - s[1].Pts ? (s[0].Pts - s[1].Pts) + ' clear of ' + s[1].t.name : 'pipped ' + s[1].t.name + ' on goal difference'}`; }
  const w = m.w, l = loser(m), gw = w === m.a ? m.ga : m.gb, gl = w === m.a ? m.gb : m.ga;
  return `${res.mode === 'quick' ? '' : 'Final: '}${w.name} ${gw}-${gl} ${l.name}${m.pens ? ` (${Math.max(m.pens.sa, m.pens.sb)}-${Math.min(m.pens.sa, m.pens.sb)} pens)` : m.et ? ' (aet)' : ''}`;
}
const ord = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14) ? 0 : n % 10] || 'th');
function fateOf(res, id) {
  if (res.champ.id === id) return { txt: res.mode === 'quick' ? 'Won it!' : 'CHAMPIONS!', good: true };
  for (const p of res.phases) {
    if (p.type === 'groups') { const gi = p.groups.findIndex(g => g.some(t => t.id === id)), pos = p.st[gi].findIndex(r => r.t.id === id); if (!p.adv.has(id)) return { txt: `Out in the group stage: ${ord(pos + 1)} in Group ${'ABCDEFGHIJKL'[gi]} with ${p.st[gi][pos].Pts} pts`, stage: 'group stage' }; }
    else if (p.type === 'table') { const pos = p.st.findIndex(r => r.t.id === id); if (pos < 0) continue; if (p.lg === 'league') return { txt: `Finished ${ord(pos + 1)} with ${p.st[pos].Pts} points`, place: pos + 1 }; if ((p.lg === 'po' || p.lg === 'po6' || p.lg === 'zone') && pos >= p.zones[0]) return { txt: `Finished ${ord(pos + 1)}${p.lg === 'zone' ? ' in ' + p.name : ''}, missed the knockouts`, stage: p.lg === 'zone' ? 'group stage' : 'league stage' }; if (p.lg === 'ucl' && pos >= 24) return { txt: `Out in the league phase: finished ${ord(pos + 1)}`, stage: 'league phase' }; }
    else if (p.third) { const m = p.ms[0]; if (m.a.id === id || m.b.id === id) return m.w.id === id ? { txt: `Third place! Won the third-place play-off against ${loser(m).name}`, good: true, place: 3 } : { txt: `Fourth place: lost the third-place play-off to ${m.w.name}`, place: 4 }; }
    else { const m = (p.ms || [p.m]).find(m => m.a.id === id || m.b.id === id); if (m && m.w.id !== id && p.name === 'Semi-finals' && res.phases.some(q => q.third)) continue; if (m && m.w.id !== id) { const me = m.a.id === id, gs = me ? m.ga : m.gb, gc = me ? m.gb : m.ga, sc = `${gs}-${gc}${m.pens ? ', lost on pens' : m.et ? ' aet' : ''}`; return { txt: p.type === 'final' ? (res.mode === 'quick' ? `Lost ${sc}` : `Lost the final to ${m.w.name} (${sc})`) : `Knocked out in the ${p.name.replace('The ', '').toLowerCase()} by ${m.w.name} (${sc})`, place: p.type === 'final' ? 2 : null, stage: p.type === 'final' ? null : p.name.replace('The ', '').toLowerCase(), quickLoss: p.type === 'final' && res.mode === 'quick' }; } }
  }
  return { txt: '' };
}
function champion(res) {
  document.querySelectorAll('.fol,.ngate').forEach(e => e.remove()); clearTips();
  const c = res.champ, v = videoFor(c), rs = res.cost;
  window.scrollTo(0, 0);
  app.innerHTML = `${topbar('home')}<div class="ch"><div class="rays"></div>
  <div class="k">${res.mode === 'quick' ? 'AND THE WINNER IS' : (!res.final ? esc(res.title).toUpperCase() + ' CHAMPIONS' : esc(res.title).toUpperCase() + ' CHAMPIONS')}</div>
  <div class="bigf">${badge(c, 170)}</div>
  <h1 class="H out">${esc(c.name)}</h1>
  <div class="fs">${esc(scoreLine(res))}</div>
  ${res.final && res.mode !== 'quick' ? (() => { const tp = res.phases.find(p => p.third); return `<div class="podium"><span>🥈 ${badge(loser(res.final), 18)} ${esc(short(loser(res.final).name))}</span>${tp ? `<span>🥉 ${badge(tp.ms[0].w, 18)} ${esc(short(tp.ms[0].w.name))}</span>` : ''}</div>`; })() : ''}
  ${res.follow ? (() => { const f = fateOf(res, res.follow), t = TEAMS[res.follow]; return `<div class="yt ${f.good ? 'gd' : ''}">${badge(t, 34)}<div><small>YOUR TEAM</small><b>${esc(t.name)}</b><span>${esc(f.txt)}</span></div></div>`; })() : ''}
  <img class="bmc" src="${IMG.champ}" alt="Bambam lifting the trophy">
  <div id="oddsBox"></div>
  ${res.first ? `<div class="fsim"><img src="${IMG.dface}" alt=""><div><b>That was your free sim 🎁</b><span>Liked it? 1,000 Bambam Tokens are A$5. That's 50 more sims, any team, any tournament.</span><button class="btn" data-go="shop">Get Bambam Tokens</button></div></div>` : ''}
  <div class="acts">
    <button class="btn" data-go="cert">🏅 Get my certificate</button>
    <button class="btn alt" id="rs">${res.freeLeft > 0 ? `🔁 Re-sim free (${res.freeLeft} left)` : `🔁 Re-simulate · ${priceFor(res.ids)} ${coin}`}</button>
    <button class="btn dk sm" id="nw">New simulation</button>
  </div>
  <div class="path"><h3 class="H">Road to glory</h3>${pathOf(res).map(([a, b]) => `<div class="p"><span>${esc(a)}</span><b>${esc(b)}</b></div>`).join('')}</div>
  </div>${footer()}<canvas id="conf"></canvas>`;
  confetti(); setTimeout(() => {
    if (res.first) { track('free-sim-done'); tip('gfree', '.fsim', '🎁 That was your <b>free sim</b>. Every new sim from here uses Bambam Tokens.', false, true); tip('cert', '[data-go=cert]', '🏅 Grab your certificate to share with your mates.', false, true); setTimeout(guideOff, 500); }
    else { if (res.freeLeft > 0) tip('resim', '#rs', '🔁 Run the exact same tournament again, <b>free</b>, twice.'); tip('cert', '[data-go=cert]', '🏅 Get a certificate to share with your mates.'); }
  }, 2500);
  if (res.follow && res.champ.id === res.follow && res.mode !== 'quick' && !res.rewarded && res.cost > 0) { res.rewarded = true; if (ONLINE() && res.spendId) API.call('/refund', { spendId: res.spendId }).then(d => { if (d._status === 200) setCredits(d.tokens); }).catch(() => {}); else setCredits(S.credits + res.cost); const w = document.createElement('div'); w.className = 'won'; w.innerHTML = `🏆 Your team won it! Your ${res.cost} Bambam Tokens are back.`; const k = app.querySelector('.yt'); if (k) k.after(w); }
  app.querySelector('#rs').onclick = () => {
    S.mode = res.mode; S.picked = [...res.ids]; S.size = res.ids.length; S.opts = { ...res.opts }; S.boost = res.boost; S.follow = res.follow || 'none'; if (res.cfg) S.cfg = { ...res.cfg };
    if (res.freeLeft > 0) return startSim(0, res.freeLeft - 1);
    const c = FREE1() ? 0 : priceFor(res.ids); if (S.credits < c) return needCredits(c); startSim(c);
  };
  app.querySelector('#nw').onclick = () => { S.mode = null; S.picked = []; S.opts = {}; S.boost = null; S.follow = res.follow || 'none'; S.hist = ['start']; S.step = 'mode'; S.size = res.ids.length; S.q = ''; go('build'); };
  if (res.opts.odds) runOdds(res);
}
function runOdds(res) {
  const box = app.querySelector('#oddsBox');
  if (res.odds) return drawOdds(res, box);
  box.innerHTML = `<div class="odds"><h3 class="H">Running 20,000 more sims…</h3><div class="prog"><i id="pg"></i></div></div>`;
  const N = 20000, cnt = {}; let i = 0; const o = { chaos: !!res.opts.chaos, boost: res.boost, fast: true, cfg: res.cfg };
  const chunk = () => {
    if (S.last !== res) return;
    const t0 = performance.now();
    while (i < N && performance.now() - t0 < 30) { const r = runSim(res.mode, res.ids, o); cnt[r.champ.id] = (cnt[r.champ.id] || 0) + 1; i++; }
    const pg = app.querySelector('#pg'); if (pg) pg.style.width = (i / N * 100) + '%';
    if (i < N) setTimeout(chunk, 0); else { res.odds = { N, cnt }; drawOdds(res, app.querySelector('#oddsBox')); }
  };
  chunk();
}
function rarity(res) {
  const { N, cnt } = res.odds, p = (cnt[res.champ.id] || 0) / N;
  return { p, txt: p === 0 ? 'Fewer than 1 in 20,000' : p > .5 ? `Happens ${Math.round(p * 100)}% of the time` : `A 1-in-${Math.round(1 / p).toLocaleString()} result`, pct: p === 0 ? '<0.01%' : (p * 100 < 1 ? (p * 100).toFixed(2) : (p * 100).toFixed(1)) + '%' };
}
function drawOdds(res, box) {
  if (!box) return;
  const { N, cnt } = res.odds, r = rarity(res);
  const top = Object.entries(cnt).sort((a, b) => b[1] - a[1]).slice(0, 8); const mx = top[0][1];
  if (!top.find(([id]) => id === res.champ.id)) top.push([res.champ.id, cnt[res.champ.id] || 0]);
  box.innerHTML = `<div class="odds"><div class="rare">${r.txt}<small>${esc(res.champ.name)} won ${r.pct} of ${N.toLocaleString()} simulations</small></div>
  <h3 class="H">Who usually wins</h3>${top.map(([id, c]) => `<div class="rr ${id === res.champ.id ? 'me' : ''}">${badge(TEAMS[id], 16)}<span class="nn">${esc(short(TEAMS[id].name))}</span><span class="br"><i style="width:0" data-w="${c / mx * 100}"></i></span><span class="pc">${(c / N * 100).toFixed(1)}%</span></div>`).join('')}</div>`;
  requestAnimationFrame(() => requestAnimationFrame(() => box.querySelectorAll('[data-w]').forEach(i => i.style.width = i.dataset.w + '%')));
  if (r.p < .05) bam('deep', `${(r.pct)}?! You broke the simulator. Screenshot this.`, 3000);
}
function confetti() {
  const cv = document.getElementById('conf'); if (!cv) return; const x = cv.getContext('2d');
  cv.width = innerWidth; cv.height = innerHeight;
  const C = ['#ffd21f', '#fff', '#35d07f', '#4f8dff', '#ff5a5a'];
  const P = Array.from({ length: 160 }, () => ({ x: Math.random() * cv.width, y: -20 - Math.random() * cv.height * .6, vx: (Math.random() - .5) * 2, vy: 2 + Math.random() * 3, r: Math.random() * 6, s: 4 + Math.random() * 6, c: C[Math.random() * 5 | 0], vr: (Math.random() - .5) * .3 }));
  const t0 = performance.now();
  (function f(now) {
    if (!document.body.contains(cv)) return;
    x.clearRect(0, 0, cv.width, cv.height);
    P.forEach(p => { p.x += p.vx; p.y += p.vy; p.r += p.vr; x.save(); x.translate(p.x, p.y); x.rotate(p.r); x.fillStyle = p.c; x.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); x.restore(); });
    if (now - t0 < 5000) requestAnimationFrame(f); else x.clearRect(0, 0, cv.width, cv.height);
  })(t0);
}

/* ================= CERTIFICATE ================= */
const loadImg = src => new Promise(r => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });
function svgImg(svg) { return loadImg('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" '))); }
function certTeam(res) { return res.follow && TEAMS[res.follow] ? (res.champ.id === res.follow ? res.champ : TEAMS[res.follow]) : res.champ; }
function certLine(res, f, tt) {
  if (f.quickLoss) return 'gave it everything in the match';
  if (f.place === 2) return `finished runners-up in the ${tt}`;
  if (f.place) return `finished ${ord(f.place)} in the ${tt}`;
  if (f.stage === 'group stage' || f.stage === 'league stage' || f.stage === 'league phase') return `played in the ${f.stage} of the ${tt}`;
  if (f.stage) return `reached the ${f.stage} of the ${tt}`;
  return `took part in the ${tt}`;
}
async function drawCert(res, cv) {
  const W = 1080, H = 1350, x = cv.getContext('2d'); cv.width = W; cv.height = H;
  const gold = !!res.opts.gold, c = certTeam(res), won = c.id === res.champ.id, f = won ? null : fateOf(res, c.id);
  try { await document.fonts.load('80px Anton'); } catch (e) {}
  // background
  const bg = x.createLinearGradient(0, 0, 0, H);
  if (gold) { bg.addColorStop(0, '#15130d'); bg.addColorStop(1, '#050505'); } else { bg.addColorStop(0, '#12306b'); bg.addColorStop(.5, '#0d1b3d'); bg.addColorStop(1, '#081330'); }
  x.fillStyle = bg; x.fillRect(0, 0, W, H);
  const map = await loadImg(MAPURI); if (map) { x.globalAlpha = .13; x.drawImage(map, -120, 150, W + 240, (W + 240) * map.height / map.width); x.globalAlpha = 1; }
  const medal = !won && !gold && f.place === 2 ? '#dfe5ef' : !won && !gold && f.place === 3 ? '#e3a35c' : null;
  const acc = medal ? medal : gold ? (() => { const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#b8860b'); g.addColorStop(.3, '#ffe9a0'); g.addColorStop(.6, '#c9971c'); g.addColorStop(1, '#fff3c4'); return g; })() : '#ffd21f';
  x.strokeStyle = acc; x.lineWidth = 10; x.strokeRect(36, 36, W - 72, H - 72); x.lineWidth = 3; x.strokeRect(58, 58, W - 116, H - 116);
  // corner ornaments
  x.fillStyle = acc; [[58, 58], [W - 58, 58], [58, H - 58], [W - 58, H - 58]].forEach(([a, b]) => { x.save(); x.translate(a, b); x.rotate(Math.PI / 4); x.fillRect(-14, -14, 28, 28); x.restore(); });
  const logo = await loadImg(IMG.logo); if (logo) x.drawImage(logo, W / 2 - 210, 92, 420, 160);
  x.textAlign = 'center'; x.fillStyle = gold ? '#ffe9a0' : '#9fb0d9'; x.font = '900 30px Inter, sans-serif';
  x.fillText('OFFICIAL SIMULATION CERTIFICATE', W / 2, 300);
  x.fillStyle = '#fff'; x.font = 'italic 34px Georgia, serif'; x.fillText('This certifies that', W / 2, 360);
  // badge
  let bi = c.kind === 'nation' ? await loadImg(FLAG(c.flag)) : c.dream ? await loadImg(dreamBadge()) : await svgImg(crestSVG(c, 200));
  if (bi) {
    if (c.kind === 'nation') { const bw = 300, bh = 225; x.save(); x.shadowColor = 'rgba(0,0,0,.5)'; x.shadowBlur = 30; x.fillStyle = '#000'; x.fillRect(W / 2 - bw / 2, 400, bw, bh); x.restore(); x.drawImage(bi, W / 2 - bw / 2, 400, bw, bh); x.strokeStyle = acc; x.lineWidth = 6; x.strokeRect(W / 2 - bw / 2, 400, bw, bh); }
    else x.drawImage(bi, W / 2 - 110, 390, 220, 253);
  }
  // team name
  let fs = 120; x.font = `${fs}px Anton, Impact, sans-serif`; const nm = c.name.toUpperCase();
  while (x.measureText(nm).width > W - 200 && fs > 50) { fs -= 4; x.font = `${fs}px Anton, Impact, sans-serif`; }
  x.lineWidth = 14; x.strokeStyle = '#000'; x.lineJoin = 'round'; x.strokeText(nm, W / 2, 780); x.fillStyle = acc; x.fillText(nm, W / 2, 780);
  x.fillStyle = '#fff'; x.font = 'italic 36px Georgia, serif';
  const tt = !res.final && res.mode === 'league' ? `${res.ids.length}-team league season` : res.title;
  x.fillText(won ? (res.mode === 'quick' ? 'won the match' : `won the ${tt}`) : certLine(res, f, tt), W / 2, 845);
  x.font = '700 32px Inter, sans-serif'; x.fillStyle = gold ? '#ffe9a0' : (medal || '#ffd21f'); const wy = wrap(x, won ? scoreLine(res) : f.txt, W / 2, 905, W - 220, 40);
  let y = Math.max(990, wy + 85);
  const pl = !won && f.place && res.mode !== 'quick' ? (f.place === 2 ? 'RUNNERS-UP' : ord(f.place).toUpperCase() + ' PLACE') : null;
  if (pl) { x.fillStyle = acc; rr(x, W / 2 - 230, y - 48, 460, 74, 37); x.fill(); x.fillStyle = '#111'; x.font = '900 36px Inter, sans-serif'; x.fillText((f.place <= 3 ? ['🥇','🥈','🥉'][f.place - 1] + ' ' : '') + pl, W / 2, y + 2); y += 70; }
  if (won && res.odds) { const r = rarity(res); x.fillStyle = acc; rr(x, W / 2 - 330, y - 48, 660, 74, 37); x.fill(); x.fillStyle = '#111'; x.font = '900 34px Inter, sans-serif'; x.fillText(`${r.txt.toUpperCase()} (${r.pct})`, W / 2, y + 2); y += 70; }
  // bottom: signature + seal
  x.textAlign = 'left'; x.fillStyle = '#fff'; x.font = 'italic 40px Georgia, serif'; x.fillText(S.name || 'A Bambam fan', 120, 1140);
  x.strokeStyle = acc; x.lineWidth = 3; x.beginPath(); x.moveTo(120, 1160); x.lineTo(560, 1160); x.stroke();
  x.fillStyle = '#9fb0d9'; x.font = '700 22px Inter, sans-serif'; x.fillText('SIMULATED BY', 120, 1194);
  x.fillText(`SIM ${res.no} · ${res.date.toUpperCase()}`, 120, 1228);
  // seal
  const sx = W - 215, sy = 1125;
  x.save(); x.beginPath(); for (let i = 0; i < 48; i++) { const a = i / 48 * Math.PI * 2, rad = i % 2 ? 108 : 120; x.lineTo(sx + Math.cos(a) * rad, sy + Math.sin(a) * rad); } x.closePath(); x.fillStyle = acc; x.fill(); x.restore();
  x.beginPath(); x.arc(sx, sy, 92, 0, Math.PI * 2); x.fillStyle = gold ? '#15130d' : '#0d1b3d'; x.fill();
  const bm = await loadImg(IMG.champ); if (bm) { x.save(); x.beginPath(); x.arc(sx, sy, 88, 0, Math.PI * 2); x.clip(); x.fillStyle = '#fff'; x.fill(); x.drawImage(bm, sx - 74, sy - 86, 148, 160 * bm.height / bm.width); x.restore(); }
  x.textAlign = 'center'; x.fillStyle = '#111'; x.font = '26px Anton, Impact, sans-serif'; rr(x, sx - 105, sy + 56, 210, 40, 8); x.fillStyle = acc; x.fill(); x.fillStyle = '#111'; x.fillText('BAMBAM APPROVED', sx, sy + 86);
  x.fillStyle = '#9fb0d9'; x.font = '700 22px Inter, sans-serif'; x.fillText('Run your own sim at bambamexplains.github.io/simulator', W / 2, H - 84);
}
function rr(x, a, b, w, h, r) { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); }
function wrap(x, t, cx, y, mw, lh) { const w = t.split(' '); let l = ''; for (const s of w) { if (x.measureText(l + s).width > mw && l) { x.fillText(l.trim(), cx, y); y += lh; l = ''; } l += s + ' '; } x.fillText(l.trim(), cx, y); return y; }

async function certScreen() {
  const res = S.last; if (!res) return go('home');
  app.innerHTML = `${topbar('home')}<div class="cert"><h2 class="H" style="font-size:30px;margin:8px 0 2px;text-align:center">Your <span class="yl">certificate</span></h2>
  <div class="nm-in"><input class="inp" id="nm" maxlength="28" placeholder="✏️ Type your name on it" value="${esc(S.name)}" enterkeyhint="done" autocomplete="name"></div>
  <canvas id="cv"></canvas><div style="height:14px"></div>
  <div class="acts"><button class="btn" id="sh">Share it</button><button class="btn alt sm" id="dl">Save image</button>
  <button class="btn dk sm" id="bk">Back to results</button></div>
  <p class="note">Challenge your mates: they pick the same teams and see if they get a rarer result.</p></div>`;
  const cv = app.querySelector('#cv'); await drawCert(res, cv);
  const nm = app.querySelector('#nm');
  let nmT; nm.oninput = () => { clearTimeout(nmT); nmT = setTimeout(async () => { S.name = nm.value.trim(); store.set('name', S.name); await drawCert(res, cv); }, 150); };
  nm.onkeydown = e => { if (e.key === 'Enter') nm.blur(); };
  const blob = () => new Promise(r => cv.toBlob(r, 'image/png'));
  const ct = certTeam(res), cf = ct.id === res.champ.id ? null : fateOf(res, ct.id);
  const fname = `Bambam-certificate-${ct.name.replace(/[^A-Za-z0-9]+/g, '-')}.png`;
  const text = cf ? `${ct.name} ${certLine(res, cf, res.title)} in my simulation. Can you do better? bambamexplains.github.io/simulator` : `${res.champ.name} just won my ${res.title} simulation${res.odds ? ' (' + rarity(res).txt.toLowerCase() + ')' : ''}. Can you beat it? bambamexplains.github.io/simulator`;
  app.querySelector('#dl').onclick = async () => { const b = await blob(); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = fname; a.click(); };
  app.querySelector('#sh').onclick = async () => {
    try { const f = new File([await blob()], fname, { type: 'image/png' }); if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], text }); return; } } catch (e) { if (e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(text); toast('Challenge text copied. Image saving…'); } catch (e) {}
    app.querySelector('#dl').click();
  };
  app.querySelector('#bk').onclick = () => { champion(res); };
}

/* ================= SHOP ================= */
// pop-ups close with a quick springy drop instead of vanishing
function springClose(d) {
  d.remove = () => { if (d._c) return; d._c = 1; d.classList.add('out'); setTimeout(() => Element.prototype.remove.call(d), 230); };
  d.addEventListener('click', e => { if (e.target === d && !d.dataset.lock) d.remove(); });
}
function shop() {
  track('shop-open');
  app.innerHTML = `${topbar('home')}<div class="shop">
  <h2 class="H" style="font-size:32px;margin:0 0 4px;text-align:center">Get <span class="yl">Bambam Tokens</span></h2><button class="howtok" data-tokinfo2 style="margin:0 auto 4px">How do Bambam Tokens work?</button>${ONLINE() ? '<button class="howtok" data-acct style="margin:0 auto 14px">Your save code (use on another phone)</button>' : ''}
  ${PAY.packs.map((p, i) => `<button style="--i:${i}" class="pk ${p.mid ? 'mid' : ''}" data-pk="${p.id}">${p.tag ? `<span class="tag">${p.tag}</span>` : ''}<span class="cn H">${coin}${p.credits.toLocaleString()}</span><span class="d">About ${Math.floor(p.credits / PRICE_TEAM)} sims</span><span class="pz">${p.price}</span></button>`).join('')}
  <div class="sup"><img src="${IMG.dface}" alt=""><p><b>A lot of time goes into this.</b> Your support keeps it interactive for everyone. Thank you ❤️</p></div>
  ${ONLINE() ? '' : '<p class="note" style="color:var(--yel)">Test mode: payments aren\'t switched on yet, so packs are added free.</p>'}
  <h3 class="h3" style="margin-top:20px">What Bambam Tokens buy</h3>
  <table class="tbl"><tr><td>Any tournament, with any team</td><td>${PRICE_TEAM} ${coin}</td></tr><tr><td>Any tournament, playing as your own club</td><td>${PRICE_CLUB} ${coin}</td></tr><tr><td>Boost a team (+150 rating)</td><td>100 ${coin}</td></tr><tr><td>2 re-sims after every sim</td><td>Free</td></tr><tr><td>Picking players for your club</td><td>Free</td></tr>
</table><p class="note">Following your team is free. Every paid sim includes 2 free re-sims. Tokens never expire.</p>
  <p class="note">Tokens are saved on this device. Secure payment by PayPal or card.</p></div>${footer()}`;
  const t2 = app.querySelector('[data-tokinfo2]'); if (t2) t2.onclick = tokenInfo;
  const ac2 = app.querySelector('[data-acct]'); if (ac2) ac2.onclick = accountSheet;
  app.querySelectorAll('[data-pk]').forEach(b => b.onclick = () => {
    const p = PAY.packs.find(x => x.id === b.dataset.pk);
    if (PAY.paypal && ONLINE()) return paypalCheckout(p);
    if (ONLINE()) return toast('Payments are coming soon');
    if (PAY.live && p.link) { location.href = p.link; return; }
    setCredits(S.credits + p.credits); toast(`+${p.credits.toLocaleString()} Bambam Tokens added`); resumeSim();
  });
}

/* ---------- PayPal checkout (card or PayPal, on the page) ---------- */
let ppLoad;
function loadPayPal() {
  if (window.paypal) return Promise.resolve();
  return ppLoad || (ppLoad = new Promise((ok, no) => { const s = document.createElement('script'); s.src = `https://www.paypal.com/sdk/js?client-id=${encodeURIComponent(PAY.paypal)}&currency=AUD&intent=capture&components=buttons&enable-funding=card`; s.onload = ok; s.onerror = () => { ppLoad = null; no(); }; document.head.appendChild(s); }));
}
function paypalCheckout(p) {
  track('checkout-open');
  ensureAcct().catch(() => {});
  const d = document.createElement('div'); d.className = 'modal'; springClose(d); d.dataset.lock = '1';
  d.innerHTML = `<div class="sh"><h3 class="H">${coin} ${p.credits.toLocaleString()} Bambam Tokens</h3><p>${p.price}. Pay by card or PayPal. Tokens are added straight away.</p><div id="ppb" style="background:#fff;border-radius:12px;padding:12px;min-height:60px"><p style="color:#111;margin:0">Loading secure checkout…</p></div><div style="height:10px"></div><button class="btn dk sm" id="cl">Cancel</button></div>`;
  document.body.appendChild(d);
  d.querySelector('#cl').onclick = () => d.remove();
  loadPayPal().then(() => {
    const box = d.querySelector('#ppb'); if (!box) return; box.innerHTML = '';
    window.paypal.Buttons({
      style: { layout: 'vertical', shape: 'rect', label: 'pay' },
      createOrder: (data, actions) => actions.order.create({ purchase_units: [{ description: `${p.credits} Bambam Tokens (Bambam Simulator)`, custom_id: p.id, amount: { currency_code: 'AUD', value: p.price.replace('A$', '') + '.00' } }], application_context: { shipping_preference: 'NO_SHIPPING', brand_name: 'Bambam Explains' } }),
      onApprove: async data => {
        const box = d.querySelector('#ppb'); if (box) box.innerHTML = '<p style="color:#111;margin:0">Confirming your payment…</p>';
        const r = ONLINE() ? await ensureAcct().then(() => API.call('/paypal', { orderID: data.orderID })).catch(() => ({})) : {};
        if (r._status === 200) { track('purchase'); setCredits(r.tokens); toast(`Payment received: +${r.added.toLocaleString()} Bambam Tokens`); setTimeout(() => { if (!store.get('codeSeen', false)) { store.set('codeSeen', true); accountSheet(); } else resumeSim(); }, 900); }
        else toast('We couldn\'t confirm that payment. Email unhookedapps@gmail.com with your PayPal receipt.');
        d.remove();
      },
      onError: () => toast('Payment didn\'t go through. You haven\'t been charged.')
    }).render(box);
  }).catch(() => { const box = d.querySelector('#ppb'); if (box) box.innerHTML = '<p style="color:#111;margin:0">Couldn\'t load the checkout. Check your connection and try again.</p>'; });
}

/* ================= REQUEST ================= */
function request() {
  let tier = 'sim';
  const T = { sim: { t: 'Custom sim', c: 600, s: 'Any format, any teams, any rules. We run it and email you the full results and certificate.' }, video: { t: 'Make it a video', c: 2000, s: 'Your idea becomes a Bambam Explains video, with your name in the credits.' } };
  const draw = () => {
    app.innerHTML = `${topbar('home')}<div class="shop">
    <h2 class="H" style="font-size:32px;margin:0 0 12px;text-align:center">Request a <span class="yl">sim</span></h2>
    ${Object.entries(T).map(([k, v]) => `<button class="tier ${tier === k ? 'on' : ''}" data-t="${k}"><b>${v.t} · ${v.c} ${coin}</b><span>${v.s}</span></button>`).join('')}
    <div style="height:8px"></div><textarea id="idea" placeholder="e.g. Every Premier League club, but only players born in their city. Who wins?"></textarea>
    <div style="height:8px"></div><input class="inp" id="em" type="email" placeholder="Your email (for the results)">
    <div style="height:14px"></div><button class="btn" id="snd">Send request · ${T[tier].c} ${coin}</button>
    <p class="note">Most requests are done within 3 days.</p></div>${footer()}`;
    app.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { const i = app.querySelector('#idea').value, e = app.querySelector('#em').value; tier = b.dataset.t; draw(); app.querySelector('#idea').value = i; app.querySelector('#em').value = e; });
    app.querySelector('#snd').onclick = () => {
      const idea = app.querySelector('#idea').value.trim(), em = app.querySelector('#em').value.trim(), c = T[tier].c;
      if (idea.length < 10) return toast('Tell Bambam a bit more about your idea');
      if (!/^\S+@\S+\.\S+$/.test(em)) return toast('Add your email so we can send the results');
      if (S.credits < c) return needCredits(c);
      setCredits(S.credits - c);
      const body = `Tier: ${T[tier].t} (${c} tokens)\nEmail: ${em}\n\nIdea:\n${idea}`;
      const a = document.createElement('a'); a.href = `mailto:unhookedapps@gmail.com?subject=${encodeURIComponent('Bambam sim request: ' + T[tier].t)}&body=${encodeURIComponent(body)}`; a.target = '_blank'; a.click();
      app.querySelector('.shop').innerHTML = `<h2 class="H" style="text-align:center;font-size:30px">Request <span class="yl">sent</span></h2><p class="note" style="font-size:15px">We'll email ${esc(em)} when it's ready.</p><div style="height:14px"></div><button class="btn" data-go="home">Back home</button>`;
    };
  };
  draw();
}

/* ---------- returning from Stripe: redeem the payment for credits ---------- */
async function redeem() {
  const id = new URLSearchParams(location.search).get('session_id');
  if (!id || !PAY.api) return;
  try { history.replaceState(null, '', location.pathname); } catch (e) {}
  const done = store.get('redeemed', []); if (done.includes(id)) return;
  try {
    const r = await fetch(PAY.api + '/redeem?session_id=' + encodeURIComponent(id)), d = await r.json();
    if (d.credits) { done.push(id); store.set('redeemed', done); setCredits(S.credits + d.credits); toast(`Payment received: +${d.credits.toLocaleString()} Bambam Tokens`); }
    else if (r.status !== 409) toast('Payment not found. Email unhookedapps@gmail.com and we\'ll sort it.');
  } catch (e) { toast('Couldn\'t confirm the payment. Refresh to try again.'); }
}
home(); syncAccount();
if (firstVisit || firstVisitAtLoad) setTimeout(() => toast('🎁 Your first sim is free'), 600);
function a2Banner() {
  if (GUIDE || !showA2() || !matchMedia('(max-width: 899px)').matches || sessionStorage.getItem('a2b')) return; try { sessionStorage.setItem('a2b', '1'); } catch (e) {}
  const b = document.createElement('div'); b.className = 'a2b';
  b.innerHTML = `<span>📲</span><button class="t">Add Bambam Sim to your home screen</button><button class="x" aria-label="Dismiss">✕</button>`;
  document.body.appendChild(b); requestAnimationFrame(() => b.classList.add('on'));
  const close = () => { b.classList.remove('on'); setTimeout(() => b.remove(), 400); };
  b.querySelector('.t').onclick = () => { close(); a2hsSheet(); };
  b.querySelector('.x').onclick = () => { store.set('a2hs_x', true); close(); };
  setTimeout(close, 9000);
}
setTimeout(a2Banner, 2500);
