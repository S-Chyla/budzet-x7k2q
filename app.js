'use strict';
/* Mój budżet — aplikacja PWA. Dane tylko w localStorage tego urządzenia. */

/* ================= stałe ================= */
const CATS = [
  { id: 'food', n: 'Dodatkowe jedzenie', b: 750, c: '#e07a3f' },
  { id: 'save', n: 'Odkładane', b: 325, c: '#3f8f6b' },
  { id: 'lunch', n: 'Obiady w szkole', b: 180, c: '#4a7fc1' },
  { id: 'misc', n: 'Drobne i wyjścia', b: 200, c: '#9b6bc2' },
  { id: 'cosm', n: 'Kosmetyki, fryzjer', b: 60, c: '#c2569a' },
  { id: 'cloth', n: 'Ubrania', b: 50, c: '#c9a227' },
  { id: 'health', n: 'Zdrowie', b: 15, c: '#d1564f' },
  { id: 'res', n: 'Rezerwa', b: 20, c: '#7a8794' }
];
const CAT = {};
CATS.forEach((c) => (CAT[c.id] = c));
const KEY = 'budzet:v1';
const DAYS = ['Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'So', 'Nd'];
const DAYS_FULL = ['poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek', 'sobota', 'niedziela'];

/* ================= pomocnicze ================= */
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const round2 = (x) => Math.round(x * 100) / 100;
const nf = new Intl.NumberFormat('pl-PL', { maximumFractionDigits: 2 });
const fmt = (n) => nf.format(round2(n)) + ' zł';
const p2 = (n) => ('0' + n).slice(-2);
const nowD = () => new Date();
const dim = (y, m) => new Date(y, m + 1, 0).getDate();
const iso = (y, m, d) => y + '-' + p2(m + 1) + '-' + p2(d);
const ts = (v) => {
  const p = String(v).split('-');
  return new Date(+p[0], +p[1] - 1, +p[2], 12).getTime();
};
const mkey = (y, m) => y + '-' + p2(m + 1);
const wdIdx = (date) => (date.getDay() + 6) % 7;
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const parseAmount = (v) => {
  const s = String(v == null ? '' : v).replace(/\s/g, '').replace(',', '.');
  if (s === '') return NaN;
  const n = Number(s);
  return isFinite(n) ? n : NaN;
};
function niceStep(x) {
  const p = Math.pow(10, Math.floor(Math.log10(x)));
  const n = x / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
}
function monthLabel(y, m, withYear) {
  return new Date(y, m, 1).toLocaleDateString('pl-PL', withYear ? { month: 'long', year: 'numeric' } : { month: 'long' });
}

/* ================= stan i zapis ================= */
function fresh() {
  const limits = {};
  CATS.forEach((c) => (limits[c.id] = c.b));
  return {
    v: 1, limits, goals: [], entries: [], rules: [], inbox: [], log: [], seen: [],
    settings: { carry: false, auto: true, daily: 25 }, lastBackup: 0, created: Date.now()
  };
}
function cleanEntry(e) {
  if (!e || typeof e !== 'object') return null;
  const amt = Number(e.amt), d = Number(e.d);
  if (!(amt > 0) || !isFinite(d)) return null;
  const o = { id: String(e.id || uid()), cat: CAT[e.cat] ? e.cat : 'misc', amt: round2(amt), note: String(e.note || '').slice(0, 200), d };
  if (e.src) o.src = String(e.src);
  if (e.mk) o.mk = String(e.mk);
  return o;
}
function normalize(r) {
  const f = fresh();
  const s = Object.assign({}, f, r);
  s.limits = Object.assign({}, f.limits);
  if (r.limits && typeof r.limits === 'object') CATS.forEach((c) => { const v = Number(r.limits[c.id]); if (isFinite(v) && v >= 0) s.limits[c.id] = v; });
  s.settings = Object.assign({}, f.settings, r.settings && typeof r.settings === 'object' ? r.settings : {});
  if (!(Number(s.settings.daily) >= 0)) s.settings.daily = 25;
  ['goals', 'entries', 'rules', 'inbox', 'log', 'seen'].forEach((k) => { if (!Array.isArray(s[k])) s[k] = []; });
  s.entries = s.entries.map(cleanEntry).filter(Boolean);
  s.rules = s.rules.filter((x) => x && typeof x.k === 'string' && CAT[x.c]);
  s.goals = s.goals.filter((g) => g && g.n && Number(g.t) > 0).map((g) => ({ id: String(g.id || uid()), n: String(g.n).slice(0, 60), t: Number(g.t), s: Math.max(0, Number(g.s) || 0) }));
  s.inbox = s.inbox.filter((x) => x && Number(x.amt) > 0 && isFinite(Number(x.d)));
  s.lastBackup = Number(s.lastBackup) || 0;
  s.v = 1;
  return s;
}
function loadState() {
  let raw = null;
  try { raw = localStorage.getItem(KEY); } catch (e) { /* brak dostępu */ }
  if (raw) {
    try {
      const r = JSON.parse(raw);
      if (r && typeof r === 'object') return normalize(r);
    } catch (e) {
      try { localStorage.setItem(KEY + ':corrupt', raw); } catch (_) { /* ignore */ }
    }
  }
  return fresh();
}
let S = loadState();
let storeOk = true;
function persist() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); storeOk = true; } catch (e) { storeOk = false; }
  renderBanners();
}

/* ================= widok ================= */
const t0 = nowD();
const V = { y: t0.getFullYear(), m: t0.getMonth(), tab: 'home', edit: null, all: false, cmode: 'day', ccats: null, prev: false, undo: null, toastT: null, dip: null };

function isCur() { const n = nowD(); return V.y === n.getFullYear() && V.m === n.getMonth(); }
function lastDay(y, m) {
  const n = nowD(), cy = n.getFullYear(), cm = n.getMonth();
  if (y === cy && m === cm) return n.getDate();
  if (y < cy || (y === cy && m < cm)) return dim(y, m);
  return 0;
}
function mEntries(y, m) {
  return S.entries.filter((e) => { const d = new Date(e.d); return d.getFullYear() === y && d.getMonth() === m; });
}
const sumList = (list, cat) => round2(list.reduce((s, e) => s + (cat && e.cat !== cat ? 0 : e.amt), 0));
const totalLimit = () => round2(CATS.reduce((s, c) => s + S.limits[c.id], 0));

function toast(msg, action) {
  const el = $('toast');
  el.innerHTML = '<span>' + esc(msg) + '</span>' + (action ? '<button data-a="' + action.a + '">' + esc(action.label) + '</button>' : '');
  el.hidden = false;
  clearTimeout(V.toastT);
  V.toastT = setTimeout(() => { el.hidden = true; }, 6000);
}

/* ================= koła ================= */
function ring(segs, r, w) {
  const C = 2 * Math.PI * r;
  let o = 0;
  let s = '<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="' + r + '" fill="none" style="stroke:var(--tr)" stroke-width="' + w + '"/>';
  segs.forEach((g) => {
    const l = Math.min(Math.max(g.f, 0), 1) * C;
    if (l > 0.01) {
      s += '<circle cx="50" cy="50" r="' + r + '" fill="none" style="stroke:' + g.c + '" stroke-width="' + w + '" stroke-dasharray="' + l + ' ' + (C - l) + '" stroke-dashoffset="' + -o + '"/>';
      o += l;
    }
  });
  return s + '</svg>';
}

/* ================= PRZEGLĄD ================= */
function syncDD() {
  const el = $('dd'), D = dim(V.y, V.m);
  el.min = iso(V.y, V.m, 1);
  el.max = iso(V.y, V.m, D);
  if (!el.value || el.value < el.min || el.value > el.max) el.value = iso(V.y, V.m, isCur() ? nowD().getDate() : D);
}

function renderHead() {
  $('mon').textContent = monthLabel(V.y, V.m, true);
  $('monsub').textContent = isCur() ? 'bieżący miesiąc' : '';
}

function renderHome() {
  const list = mEntries(V.y, V.m), TOT = totalLimit();
  const tot = sumList(list);
  const spentBy = {};
  CATS.forEach((c) => (spentBy[c.id] = sumList(list, c.id)));
  const raw = CATS.reduce((s, c) => s + spentBy[c.id] / (TOT || 1), 0);
  const k = raw > 1 ? 1 / raw : 1;
  $('bigsvg').innerHTML = ring(CATS.map((c) => ({ c: c.c, f: (spentBy[c.id] / (TOT || 1)) * k })), 38, 16);
  const left = round2(TOT - tot);
  $('left').textContent = fmt(left);
  $('left').className = left < 0 ? 'bad' : '';
  $('of').textContent = 'z ' + fmt(TOT);
  $('spent').innerHTML = 'wydane: <b>' + fmt(tot) + '</b>';

  const daily = Number(S.settings.daily) || 0;
  if (isCur()) {
    const td = nowD().getDate();
    const ft = sumList(list.filter((e) => new Date(e.d).getDate() === td), 'food');
    $('food').innerHTML = 'Jedzenie dziś: <b class="' + (ft > daily ? 'bad' : '') + '">' + fmt(ft) + '</b> / ' + fmt(daily);
    const tp = td / dim(V.y, V.m), nb = TOT - S.limits.save;
    const sp = nb > 0 ? (tot - spentBy.save) / nb : 0;
    const fast = sp > tp + 0.05;
    $('pace').innerHTML = 'Tempo: wydane ' + Math.round(sp * 100) + '% budżetu (bez odkładanych), minęło ' + Math.round(tp * 100) + '% miesiąca: <b class="' + (fast ? 'bad' : 'ok') + '">' + (fast ? 'wydajesz za szybko' : 'w normie') + '</b>';
  } else {
    $('food').textContent = '';
    $('pace').textContent = '';
  }

  $('grid').innerHTML = CATS.map((c) => {
    const s = spentBy[c.id], b = S.limits[c.id];
    const f = b > 0 ? s / b : s > 0 ? 2 : 0;
    const col = f > 1 ? 'var(--bad)' : c.c;
    return '<div class="cat"><div class="rg">' + ring([{ c: col, f }], 40, 14) + '<div class="ctr"><b>' + Math.round(f * 100) + '%</b></div></div><div class="n">' + esc(c.n) + '</div><div class="mu">' + fmt(s) + ' / ' + fmt(b) + '</div></div>';
  }).join('');

  const srt = list.slice().sort((a, b) => b.d - a.d || (a.id < b.id ? 1 : -1));
  const vis = V.all ? srt : srt.slice(0, 15);
  $('sab').textContent = V.all ? 'Pokaż mniej' : 'Pokaż wszystkie (' + srt.length + ')';
  $('sab').hidden = srt.length <= 15;
  $('list').innerHTML = vis.map((e) => {
    const c = CAT[e.cat], d = new Date(e.d);
    if (e.id === V.edit) {
      return '<div class="li edit"><input id="e-date" type="date" value="' + iso(d.getFullYear(), d.getMonth(), d.getDate()) + '" aria-label="Data">' +
        '<select id="e-cat" aria-label="Kategoria">' + CATS.map((x) => '<option value="' + x.id + '"' + (x.id === e.cat ? ' selected' : '') + '>' + esc(x.n) + '</option>').join('') + '</select>' +
        '<input id="e-amt" type="number" inputmode="decimal" step="0.01" value="' + e.amt + '" style="width:100px" aria-label="Kwota">' +
        '<input id="e-note" type="text" value="' + esc(e.note) + '" class="grow" aria-label="Opis">' +
        '<button class="sm p" data-a="saveedit" data-id="' + e.id + '">OK</button><button class="sm" data-a="canceledit">Anuluj</button></div>';
    }
    return '<div class="li"><span class="lt"><i class="dot" style="background:' + c.c + '"></i>' + esc(c.n) + (e.note ? ' · ' + esc(e.note) : '') +
      ' <span class="mu">' + d.getDate() + '.' + p2(d.getMonth() + 1) + '</span>' + (e.src === 'auto' ? '<span class="badge">auto</span>' : '') + '</span>' +
      '<span class="rt">' + fmt(e.amt) + ' <button class="icon sm" data-a="edit" data-id="' + e.id + '" aria-label="Edytuj wpis">✎</button><button class="icon sm" data-a="del" data-id="' + e.id + '" aria-label="Usuń wpis">×</button></span></div>';
  }).join('') || '<p class="mu">Brak wpisów w tym miesiącu.</p>';
  syncDD();
}

/* ================= WYKRESY ================= */
function seriesFor(y, m) {
  const D = dim(y, m), per = {}, tot = new Array(D).fill(0);
  CATS.forEach((c) => (per[c.id] = new Array(D).fill(0)));
  mEntries(y, m).forEach((e) => {
    if (e.cat === 'save') return;
    const i = new Date(e.d).getDate() - 1;
    per[e.cat][i] += e.amt;
    tot[i] += e.amt;
  });
  return { D, per, tot };
}

function pathOf(vals, X, Y) {
  let d = '', open = false;
  vals.forEach((v, i) => {
    if (v == null) { open = false; return; }
    d += (open ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1);
    open = true;
  });
  return d;
}

function dayLabel(y, m, i) {
  return DAYS[wdIdx(new Date(y, m, i + 1))] + ' ' + (i + 1) + '.' + p2(m + 1);
}

function renderLine() {
  const { D, per, tot } = seriesFor(V.y, V.m);
  const last = lastDay(V.y, V.m), cum = V.cmode === 'cum';
  const TOT = totalLimit(), L = TOT - S.limits.save;

  if (!V.ccats) {
    const ranked = CATS.filter((c) => c.id !== 'save').map((c) => ({ id: c.id, s: per[c.id].reduce((a, b) => a + b, 0) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s).slice(0, 3).map((x) => x.id);
    V.ccats = new Set(ranked.length ? ranked : ['food', 'misc']);
  }
  $('mday').classList.toggle('on', !cum);
  $('mcum').classList.toggle('on', cum);
  $('chips').innerHTML = CATS.filter((c) => c.id !== 'save').map((c) =>
    '<button class="chip' + (V.ccats.has(c.id) ? '' : ' off') + '" data-a="chip" data-k="' + c.id + '" aria-pressed="' + V.ccats.has(c.id) + '"><i style="background:' + c.c + '"></i>' + esc(c.n) + '</button>').join('') +
    '<button class="chip' + (V.prev ? '' : ' off') + '" data-a="chipprev" aria-pressed="' + V.prev + '"><i style="background:var(--mu)"></i>Poprzedni miesiąc</button>';

  const conv = (a, lim) => {
    let c = 0;
    return a.map((v, i) => { c += v; return i < lim ? (cum ? round2(c) : round2(v)) : null; });
  };
  const lines = [{ c: 'var(--tx)', vals: conv(tot, last), w: 2.6, main: true }];
  CATS.filter((c) => c.id !== 'save' && V.ccats.has(c.id)).forEach((c) => lines.push({ c: c.c, vals: conv(per[c.id], last), w: 1.8 }));
  if (V.prev) {
    const py = V.m === 0 ? V.y - 1 : V.y, pm = V.m === 0 ? 11 : V.m - 1;
    const ps = seriesFor(py, pm);
    const pv = conv(ps.tot, ps.D).slice(0, D);
    while (pv.length < D) pv.push(null);
    lines.push({ c: 'var(--mu)', vals: pv, w: 1.6, dash: '4 3' });
  }

  const W = 340, H = 210, pl = 38, pr = 10, pt = 16, pb = 24, iw = W - pl - pr, ih = H - pt - pb;
  let yMax = 0;
  lines.forEach((l) => l.vals.forEach((v) => { if (v != null && v > yMax) yMax = v; }));
  if (cum && L > 0) yMax = Math.max(yMax, L);
  const step = niceStep(Math.max(yMax, 10) / 4);
  const top = Math.max(step * 2, Math.ceil(yMax / step) * step);
  const X = (i) => pl + (D > 1 ? (i * iw) / (D - 1) : 0);
  const Y = (v) => pt + ih - (v / top) * ih;

  let s = '<svg id="lsvg" class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Wykres liniowy wydatków dzień po dniu">';
  for (let v = 0; v <= top + 0.001; v += step) {
    s += '<line x1="' + pl + '" x2="' + (W - pr) + '" y1="' + Y(v) + '" y2="' + Y(v) + '" style="stroke:var(--ln)" stroke-width="1"/>' +
      '<text x="' + (pl - 5) + '" y="' + (Y(v) + 3) + '" text-anchor="end" font-size="9" style="fill:var(--mu)">' + Math.round(v) + '</text>';
  }
  for (let d = 1; d <= D; d++) {
    if (d === 1 || d === D || (d % 5 === 0 && d <= D - 2)) {
      s += '<text x="' + X(d - 1) + '" y="' + (H - 7) + '" text-anchor="middle" font-size="9" style="fill:var(--mu)">' + d + '</text>';
    }
  }
  if (cum && L > 0) {
    s += '<line x1="' + pl + '" x2="' + (W - pr) + '" y1="' + Y(L) + '" y2="' + Y(L) + '" style="stroke:var(--bad)" stroke-dasharray="5 3" stroke-width="1.2"/>' +
      '<text x="' + (W - pr) + '" y="' + (Y(L) - 3) + '" text-anchor="end" font-size="8.5" style="fill:var(--bad)">limit ' + Math.round(L) + '</text>';
  }
  for (let i = lines.length - 1; i >= 0; i--) {
    const l = lines[i];
    s += '<path d="' + pathOf(l.vals, X, Y) + '" fill="none" style="stroke:' + l.c + '" stroke-width="' + l.w + '" stroke-linejoin="round" stroke-linecap="round"' + (l.dash ? ' stroke-dasharray="' + l.dash + '"' : '') + '/>';
  }
  const mainV = lines[0].vals;
  if (!cum) {
    mainV.forEach((v, i) => { if (v) s += '<circle cx="' + X(i).toFixed(1) + '" cy="' + Y(v).toFixed(1) + '" r="2.4" style="fill:var(--tx)"/>'; });
    // znacznik najdroższego dnia
    let pk = -1, mx = 0;
    mainV.forEach((v, i) => { if (v != null && v > mx) { mx = v; pk = i; } });
    if (pk >= 0) {
      const px = X(pk), py = Y(mx), anc = px > W - 44 ? 'end' : px < pl + 24 ? 'start' : 'middle';
      s += '<circle cx="' + px.toFixed(1) + '" cy="' + py.toFixed(1) + '" r="5" fill="none" style="stroke:var(--bad)" stroke-width="2"/>' +
        '<text x="' + px.toFixed(1) + '" y="' + Math.max(pt + 6, py - 9).toFixed(1) + '" text-anchor="' + anc + '" font-size="9.5" font-weight="700" style="fill:var(--bad)">' + Math.round(mx) + '</text>';
    }
  } else if (last > 0) {
    s += '<circle cx="' + X(last - 1).toFixed(1) + '" cy="' + Y(mainV[last - 1]).toFixed(1) + '" r="3" style="fill:var(--tx)"/>';
  }
  s += '<line id="cl" x1="0" x2="0" y1="' + pt + '" y2="' + (pt + ih) + '" style="stroke:var(--mu)" stroke-width="1" stroke-dasharray="2 2" opacity="0"/></svg>';
  $('linebox').innerHTML = s;

  const cumArr = [];
  tot.reduce((a, v, i) => (cumArr[i] = round2(a + v)), 0);
  const show = (i) => {
    const cl = $('cl');
    cl.setAttribute('x1', X(i)); cl.setAttribute('x2', X(i)); cl.setAttribute('opacity', '1');
    const head = '<b>' + dayLabel(V.y, V.m, i) + '</b>';
    if (i >= last) { $('dayinfo').innerHTML = head + ' — brak danych (ten dzień jeszcze nie minął).'; return; }
    const parts = CATS.filter((c) => c.id !== 'save' && per[c.id][i] > 0).sort((a, b) => per[b.id][i] - per[a.id][i]).map((c) => esc(c.n) + ' ' + fmt(per[c.id][i]));
    $('dayinfo').innerHTML = head + ': <b>' + fmt(tot[i]) + '</b>' + (parts.length ? ' (' + parts.join(' · ') + ')' : '') + '<br><span class="mu">Narastająco w miesiącu: ' + fmt(cumArr[i]) + '</span>';
  };
  const svg = $('lsvg');
  const upd = (ev) => {
    const r = svg.getBoundingClientRect();
    const x = ((ev.clientX - r.left) / r.width) * W;
    let i = Math.round(((x - pl) / iw) * (D - 1));
    i = Math.max(0, Math.min(D - 1, i));
    show(i);
  };
  svg.addEventListener('pointerdown', upd);
  svg.addEventListener('pointermove', upd);
  let def = -1;
  if (last > 0) { def = isCur() ? last - 1 : tot.indexOf(Math.max.apply(null, tot)); }
  if (def >= 0) show(def); else $('dayinfo').textContent = 'Dotknij wykresu, żeby zobaczyć szczegóły dnia.';

  // wnioski
  const days = last;
  let ins = '';
  if (!days) ins = '<p class="mu">Ten miesiąc jeszcze się nie zaczął.</p>';
  else {
    let pk = -1, pvv = 0, sumT = 0, zero = 0;
    for (let i = 0; i < days; i++) { sumT += tot[i]; if (tot[i] > pvv) { pvv = tot[i]; pk = i; } if (tot[i] === 0) zero++; }
    if (!sumT) ins = '<p class="mu">Brak wydatków w tym miesiącu.</p>';
    else {
      const topOn = CATS.filter((c) => c.id !== 'save').sort((a, b) => per[b.id][pk] - per[a.id][pk])[0];
      const cs = CATS.filter((c) => c.id !== 'save').map((c) => ({ c, s: per[c.id].reduce((a, b) => a + b, 0) })).sort((a, b) => b.s - a.s)[0];
      ins = '<p>📍 Najdroższy dzień: <b>' + dayLabel(V.y, V.m, pk) + '</b> — ' + fmt(pvv) + ' (głównie ' + esc(topOn.n.toLowerCase()) + ')</p>' +
        '<p>📊 Średnio dziennie: <b>' + fmt(sumT / days) + '</b>, dni bez wydatków: ' + zero + ' z ' + days + '</p>' +
        '<p>🏷️ Najwięcej poszło na: <b>' + esc(cs.c.n.toLowerCase()) + '</b> — ' + fmt(cs.s) + ' (' + Math.round((cs.s / sumT) * 100) + '% wydatków)</p>';
    }
  }
  $('insights').innerHTML = ins;
  return { tot, last };
}

function renderWeek(tot, last) {
  const sums = new Array(7).fill(0), cnt = new Array(7).fill(0);
  for (let i = 0; i < last; i++) { const w = wdIdx(new Date(V.y, V.m, i + 1)); sums[w] += tot[i]; cnt[w]++; }
  const avg = sums.map((s, i) => (cnt[i] ? s / cnt[i] : 0));
  const mx = Math.max.apply(null, avg);
  if (!last || mx <= 0) { $('wk').innerHTML = '<p class="mu">Brak danych.</p>'; return; }
  const W = 340, H = 140, bw = 30, gap = (W - 7 * bw) / 8, base = 108;
  let s = '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Średnie wydatki wg dnia tygodnia">';
  avg.forEach((v, i) => {
    const h = (v / mx) * 80, x = gap + i * (bw + gap), best = v === mx;
    s += '<rect x="' + x + '" y="' + (base - h) + '" width="' + bw + '" height="' + Math.max(h, 1) + '" rx="4" style="fill:' + (best ? 'var(--acc)' : 'var(--tr)') + '"/>' +
      '<text x="' + (x + bw / 2) + '" y="' + (base - h - 5) + '" text-anchor="middle" font-size="10" font-weight="' + (best ? 700 : 400) + '" style="fill:var(--tx)">' + Math.round(v) + '</text>' +
      '<text x="' + (x + bw / 2) + '" y="' + (base + 16) + '" text-anchor="middle" font-size="10" style="fill:var(--mu)">' + DAYS[i] + '</text>';
  });
  const bi = avg.indexOf(mx);
  $('wk').innerHTML = s + '</svg><p style="margin:4px 0 0;font-size:.9rem">Najdroższy dzień tygodnia: <b>' + DAYS_FULL[bi] + '</b> (średnio ' + fmt(mx) + ')</p>';
}

function renderCal() {
  const D = dim(V.y, V.m), daily = Number(S.settings.daily) || 0, carry = !!S.settings.carry;
  const last = lastDay(V.y, V.m), off = wdIdx(new Date(V.y, V.m, 1));
  const by = {};
  mEntries(V.y, V.m).forEach((e) => { if (e.cat === 'food') { const d = new Date(e.d).getDate(); by[d] = (by[d] || 0) + e.amt; } });
  let cumSum = 0, cumLast = 0, g = 0, n = 0, h = DAYS.map((x) => '<div class="h">' + x + '</div>').join('');
  for (let k = 0; k < off; k++) h += '<div></div>';
  for (let d = 1; d <= D; d++) {
    const v = by[d] || 0;
    cumSum += v;
    if (d === last) cumLast = cumSum;
    let bg = '', fg = '';
    if (d <= last && (carry || v > 0)) {
      const ok = carry ? cumSum <= daily * d + 0.001 : v <= daily + 0.001;
      bg = ok ? 'background:#3f8f6b;color:#fff' : 'background:#d1564f;color:#fff';
      n++; if (ok) g++;
    }
    h += '<div class="d" style="' + bg + '">' + d + '<small>' + (v ? Math.round(v) : '·') + '</small></div>';
  }
  $('cal').innerHTML = h;
  $('cry').checked = carry;
  $('calhint').textContent = 'Limit: ' + fmt(daily) + ' dziennie. Zielony dzień mieści się w limicie, czerwony go przekracza.';
  if (isCur()) {
    const av = carry ? daily * last - cumLast : daily - (by[last] || 0);
    $('calsum').innerHTML = 'Dostępne dziś: <b class="' + (av < 0 ? 'bad' : '') + '">' + fmt(av) + '</b>';
  } else $('calsum').textContent = 'Dni w normie: ' + g + ' z ' + n;
}

function renderCmp() {
  const L = totalLimit() - S.limits.save, ks = [];
  for (let i = 5; i >= 0; i--) { const d = new Date(V.y, V.m - i, 1); ks.push({ y: d.getFullYear(), m: d.getMonth() }); }
  const data = ks.map((k) => {
    const list = mEntries(k.y, k.m).filter((e) => e.cat !== 'save');
    const by = {}; CATS.forEach((c) => (by[c.id] = sumList(list, c.id)));
    return { k, by, tot: sumList(list) };
  });
  if (!data.some((d) => d.tot > 0)) { $('cmp').innerHTML = '<p class="mu">Brak danych.</p>'; return; }
  const mx = Math.max(L, Math.max.apply(null, data.map((d) => d.tot))) * 1.1;
  const W = 340, H = 130, w = W / data.length;
  let s = '<svg class="chart" viewBox="0 0 ' + W + ' 160" role="img" aria-label="Porównanie miesięcy">';
  data.forEach((d, n) => {
    let y = H;
    const x = n * w + w * 0.2, bw = w * 0.6;
    CATS.forEach((c) => {
      if (c.id === 'save') return;
      const hh = (d.by[c.id] / mx) * H;
      if (hh > 0) { y -= hh; s += '<rect x="' + x + '" y="' + y + '" width="' + bw + '" height="' + hh + '" style="fill:' + c.c + '"/>'; }
    });
    const key = mkey(d.k.y, d.k.m), cur = d.k.y === V.y && d.k.m === V.m;
    s += '<text x="' + (x + bw / 2) + '" y="' + (y - 4) + '" text-anchor="middle" font-size="9" style="fill:var(--tx)">' + Math.round(d.tot) + '</text>' +
      '<text x="' + (x + bw / 2) + '" y="148" text-anchor="middle" font-size="9" font-weight="' + (cur ? 700 : 400) + '" style="fill:var(--mu)">' + p2(d.k.m + 1) + '.' + String(d.k.y).slice(2) + '</text>' +
      '<rect data-a="gotomonth" data-k="' + key + '" x="' + (n * w) + '" y="0" width="' + w + '" height="160" fill="transparent" style="cursor:pointer"><title>' + monthLabel(d.k.y, d.k.m, true) + '</title></rect>';
  });
  const ly = H - (L / mx) * H;
  s += '<line x1="0" x2="' + W + '" y1="' + ly + '" y2="' + ly + '" style="stroke:var(--bad)" stroke-dasharray="4 3"/><text x="2" y="' + (ly - 3) + '" text-anchor="start" font-size="8" style="fill:var(--bad)">limit ' + Math.round(L) + '</text></svg>';
  $('cmp').innerHTML = s;
}

function renderCharts() {
  const r = renderLine();
  renderWeek(r.tot, r.last);
  renderCal();
  renderCmp();
}

/* ================= AUTO: powiadomienia ================= */
function seenDup(h) {
  const n = Date.now();
  return S.seen.some((x) => x.h === h && n - x.t < 90000);
}
function learn(key, cat) {
  if (!key || key.length < 2 || !CAT[cat]) return;
  S.rules = S.rules.filter((r) => r.k !== key);
  S.rules.unshift({ k: key, c: cat });
  if (S.rules.length > 200) S.rules.length = 200;
}
function addEntry(o) {
  const e = { id: uid(), cat: o.cat, amt: round2(o.amt), note: String(o.note || '').slice(0, 200), d: o.d };
  if (o.src) e.src = o.src;
  if (o.mk) e.mk = o.mk;
  S.entries.push(e);
  return e;
}

/* przetwarza tekst powiadomienia; preview=true nic nie zapisuje */
function ingest(text, src, preview) {
  const res = { t: Date.now(), raw: String(text || '').slice(0, 300), src: src || 'paste' };
  const p = Parser.parse(text);
  if (!p.ok) { res.status = 'error'; res.msg = p.reason; }
  else if (p.type === 'income') { res.status = 'skipped'; res.msg = 'Wygląda na wpływ (' + fmt(p.amt) + '), więc pominięto'; res.amt = p.amt; }
  else {
    const h = Parser.hash(text);
    const c = Parser.categorize(p.merchant, text, S.rules);
    Object.assign(res, { amt: p.amt, merchant: p.merchant, key: p.key, cat: c.cat, how: c.src, cur: p.cur });
    if (seenDup(h)) { res.status = 'duplicate'; res.msg = 'To samo powiadomienie przyszło przed chwilą, więc pominięto'; }
    else if (c.cat && S.settings.auto && !p.uncertain) {
      res.status = 'added';
      if (!preview) {
        const e = addEntry({ cat: c.cat, amt: p.amt, note: p.merchant, d: Date.now(), src: 'auto', mk: p.key });
        res.entryId = e.id;
      }
    } else {
      res.status = 'pending';
      res.msg = p.foreign ? 'Waluta ' + p.cur + ': wpisz kwotę w zł' : p.uncertain ? 'Niepewny odczyt kwoty: sprawdź' : c.cat ? 'Automatyczne dodawanie jest wyłączone' : 'Nowe miejsce: wybierz kategorię';
      if (!preview) S.inbox.unshift({ id: uid(), raw: res.raw, amt: p.amt, cur: p.cur, merchant: p.merchant, key: p.key, d: Date.now(), cat: c.cat || 'misc' });
    }
    if (!preview) { S.seen.unshift({ h, t: Date.now() }); if (S.seen.length > 50) S.seen.length = 50; }
  }
  if (!preview) { S.log.unshift(res); if (S.log.length > 30) S.log.length = 30; persist(); }
  return res;
}

const ST = { added: ['✓', 'ok', 'dodano'], pending: ['⏳', '', 'do zatwierdzenia'], skipped: ['–', 'mu', 'pominięto'], duplicate: ['⧉', 'mu', 'duplikat'], error: ['✗', 'bad', 'błąd'] };

function resHTML(r) {
  const st = ST[r.status];
  let h = '<div class="res"><b class="' + st[1] + '">' + st[0] + ' ' + st[2] + '</b>';
  if (r.amt) h += '<br>Kwota: <b>' + fmt(r.amt) + '</b>' + (r.cur && r.cur !== 'PLN' ? ' (' + esc(r.cur) + ')' : '');
  if (r.merchant) h += '<br>Miejsce: <b>' + esc(r.merchant) + '</b>';
  if (r.status === 'added' || r.status === 'pending') h += '<br>Kategoria: <b>' + (r.cat ? esc(CAT[r.cat].n) : 'do wyboru') + '</b>' + (r.how === 'user' ? ' (z Twoich zapamiętanych)' : r.how === 'default' ? ' (z wbudowanej listy)' : '');
  if (r.msg) h += '<br><span class="mu">' + esc(r.msg) + '</span>';
  return h + '</div>';
}

function catOptions(sel) {
  return CATS.map((c) => '<option value="' + c.id + '"' + (c.id === sel ? ' selected' : '') + '>' + esc(c.n) + '</option>').join('');
}

function renderAuto() {
  $('autoadd').checked = !!S.settings.auto;
  $('icnt').textContent = S.inbox.length ? '(' + S.inbox.length + ')' : '';
  $('inbox').innerHTML = S.inbox.map((i) => {
    const d = new Date(i.d);
    return '<div class="li edit"><div class="lt"><b>' + esc(i.merchant) + '</b> · ' + d.getDate() + '.' + p2(d.getMonth() + 1) + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes()) +
      (i.cur && i.cur !== 'PLN' ? ' <span class="bad">(' + esc(i.cur) + ')</span>' : '') + '<br><span class="mu">' + esc(i.raw) + '</span></div>' +
      '<div class="row"><select id="ic-' + i.id + '" aria-label="Kategoria">' + catOptions(i.cat) + '</select>' +
      '<input id="ia-' + i.id + '" type="number" inputmode="decimal" step="0.01" value="' + i.amt + '" style="width:90px" aria-label="Kwota">' +
      '<button class="sm p" data-a="approve" data-id="' + i.id + '">Dodaj</button><button class="sm" data-a="reject" data-id="' + i.id + '">Odrzuć</button></div></div>';
  }).join('') || '<p class="mu">Nic nie czeka na zatwierdzenie.</p>';

  $('rc').innerHTML = catOptions('misc');
  $('rules').innerHTML = S.rules.map((r) =>
    '<div class="li"><span><i class="dot" style="background:' + CAT[r.c].c + '"></i>' + esc(r.k) + ' → ' + esc(CAT[r.c].n) + '</span><button class="icon sm" data-a="delrule" data-k="' + esc(r.k) + '" aria-label="Usuń regułę">×</button></div>').join('') ||
    '<p class="mu">Brak. Pojawią się, gdy zatwierdzisz płatność z nowego miejsca albo zmienisz kategorię wpisu „auto”.</p>';

  $('log').innerHTML = S.log.slice(0, 15).map((r) => {
    const st = ST[r.status], d = new Date(r.t);
    return '<div class="li"><span class="lt"><b class="' + st[1] + '">' + st[0]+ '</b> ' + (r.merchant ? '<b>' + esc(r.merchant) + '</b> ' : '') + (r.amt ? fmt(r.amt) + ' ' : '') + '<span class="mu">' + st[2] + (r.msg && r.status === 'error' ? ': ' + esc(r.msg) : '') + '</span></span><span class="mu">' + d.getDate() + '.' + p2(d.getMonth() + 1) + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes()) + '</span></div>';
  }).join('') || '<p class="mu">Jeszcze nic nie przetwarzano.</p>';

  const base = location.protocol.indexOf('http') === 0 ? location.origin + location.pathname : 'https://TWOJ-ADRES/';
  $('howto').innerHTML =
    '<p><b>1. Teraz działa:</b> wklejenie treści powiadomienia powyżej oraz udostępnienie tekstu do aplikacji (Udostępnij → Budżet), jeśli aplikacja banku na to pozwala.</p>' +
    '<p><b>2. Półautomat (bez kodowania):</b> w MacroDroid lub Tasker ustaw regułę „odebrano powiadomienie” z aplikacji banku, a jako akcję „otwórz adres URL”: adres poniżej, po którym doklejasz treść powiadomienia (zmienną z tekstem powiadomienia, którą oferuje ta aplikacja). Przy każdej płatności otworzy się wtedy strona i wpis doda się sam.</p>' +
    '<pre class="code">' + esc(base) + '?t=</pre>' +
    '<p class="mu">Strona nie może sama, w tle, czytać powiadomień innych aplikacji, bo Android daje taki dostęp tylko natywnym aplikacjom. Pełna automatyzacja bez otwierania czegokolwiek wymaga małej natywnej aplikacji na Androida.</p>';
}

/* ================= WIĘCEJ ================= */
function renderGoals() {
  const n = nowD(), sv = sumList(mEntries(n.getFullYear(), n.getMonth()), 'save');
  $('gsave').textContent = 'Odłożone w tym miesiącu: ' + fmt(sv) + ' z ' + fmt(S.limits.save);
  $('glist').innerHTML = S.goals.map((g) => {
    const pc = Math.min(100, (g.s / g.t) * 100);
    return '<div style="margin:12px 0"><div class="li" style="border:0;padding:0"><b>' + esc(g.n) + '</b><span>' + fmt(g.s) + ' / ' + fmt(g.t) + ' <button class="icon sm" data-a="delgoal" data-id="' + g.id + '" aria-label="Usuń cel">×</button></span></div>' +
      '<div class="bar"><i style="width:' + pc + '%"></i></div><div class="row" style="margin-top:6px"><input id="gd-' + g.id + '" type="number" inputmode="decimal" placeholder="kwota (− = wypłata)" style="width:180px" aria-label="Kwota wpłaty"><button class="sm" data-a="dep" data-id="' + g.id + '">Wpłać</button></div></div>';
  }).join('');
}
function renderLimits() {
  $('lim').innerHTML = CATS.map((c) =>
    '<div class="li" style="border:0;padding:4px 0"><span><i class="dot" style="background:' + c.c + '"></i>' + esc(c.n) + '</span><input type="number" inputmode="decimal" min="0" step="1" value="' + S.limits[c.id] + '" style="width:90px" data-c="limit" data-id="' + c.id + '" aria-label="Limit: ' + esc(c.n) + '"></div>').join('');
  $('limsum').textContent = 'Suma limitów: ' + fmt(totalLimit());
  $('daily').value = S.settings.daily;
}
function renderBackupInfo() {
  $('bkinfo').textContent = (S.lastBackup ? 'Ostatnia kopia: ' + new Date(S.lastBackup).toLocaleDateString('pl-PL') : 'Nie robiłeś jeszcze kopii.') + ' Wpisów w aplikacji: ' + S.entries.length + '.';
}
function renderInstall() {
  const standalone = window.matchMedia && window.matchMedia('(display-mode: standalone)').matches;
  $('inst').innerHTML = standalone ? '<p class="mu" style="margin:0">Aplikacja jest zainstalowana. ✓</p>'
    : V.dip ? '<button class="sm p" data-a="install">Zainstaluj aplikację</button>'
    : '<p class="mu" style="margin:0">W Chrome na Androidzie: menu ⋮ → „Zainstaluj aplikację” (lub „Dodaj do ekranu głównego”). Po instalacji aplikacja pojawi się na liście aplikacji telefonu i będzie działać bez internetu.</p>';
}
function renderMore() { renderGoals(); renderLimits(); renderBackupInfo(); renderInstall(); }

/* ================= kopia zapasowa ================= */
function buildJSON() {
  const o = Object.assign({}, S);
  delete o.log; delete o.seen;
  return JSON.stringify({ app: 'budzet', exported: Date.now(), data: o }, null, 1);
}
function buildCSV() {
  const rows = ['miesiąc;data;kategoria;kwota;opis'];
  S.entries.slice().sort((a, b) => a.d - b.d).forEach((e) => {
    const d = new Date(e.d);
    rows.push([mkey(d.getFullYear(), d.getMonth()), iso(d.getFullYear(), d.getMonth(), d.getDate()), CAT[e.cat].n, String(e.amt).replace('.', ','), '"' + e.note.replace(/[\r\n]+/g, ' ').replace(/"/g, '""') + '"'].join(';'));
  });
  return '﻿' + rows.join('\r\n');
}
function download(name, mime, text) {
  const b = new Blob([text], { type: mime });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(b);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
}
function parseCSV(text) {
  text = text.replace(/^﻿/, '');
  const first = text.split(/\r?\n/)[0] || '';
  const sep = first.indexOf(';') >= 0 ? ';' : ',';
  const rows = [];
  let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
    else if (ch === '"') q = true;
    else if (ch === sep) { row.push(cur); cur = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cur); cur = ''; rows.push(row); row = []; }
    else cur += ch;
  }
  if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}
function importCSV(text) {
  const rows = parseCSV(text);
  if (!rows.length) return { err: 'Plik jest pusty' };
  const head = rows[0].map((c) => Parser.strip(c).trim());
  const iD = head.indexOf('data'), iC = head.indexOf('kategoria'), iA = head.indexOf('kwota'), iN = head.indexOf('opis');
  if (iD < 0 || iA < 0) return { err: 'Nie rozpoznaję formatu CSV (oczekuję kolumn: data, kategoria, kwota, opis)' };
  const names = {};
  CATS.forEach((c) => { names[Parser.normKey(c.n)] = c.id; names[c.id] = c.id; });
  const have = new Map();
  S.entries.forEach((e) => { const d = new Date(e.d); const k = iso(d.getFullYear(), d.getMonth(), d.getDate()) + '|' + e.cat + '|' + e.amt + '|' + e.note; have.set(k, (have.get(k) || 0) + 1); });
  let added = 0, dup = 0, bad = 0;
  rows.slice(1).forEach((r) => {
    const ds = (r[iD] || '').trim(), a = round2(parseAmount(r[iA]));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(ds) || !(a > 0)) { bad++; return; }
    const cat = (iC >= 0 && names[Parser.normKey(r[iC] || '')]) || 'misc';
    const note = iN >= 0 ? String(r[iN] || '').trim().slice(0, 200) : '';
    const k = ds + '|' + cat + '|' + a + '|' + note;
    if (have.get(k) > 0) { have.set(k, have.get(k) - 1); dup++; return; }
    S.entries.push({ id: uid(), cat, amt: a, note, d: ts(ds) });
    added++;
  });
  return { added, dup, bad };
}
function importJSON(text) {
  let o;
  try { o = JSON.parse(text); } catch (e) { return { err: 'To nie jest poprawny plik JSON' }; }
  const data = o && o.data ? o.data : o;
  if (!data || !Array.isArray(data.entries)) return { err: 'Plik nie wygląda na kopię z tej aplikacji' };
  const imp = normalize(data);
  if (!S.entries.length) {
    const keepLog = S.log, keepSeen = S.seen;
    S = imp; S.log = keepLog; S.seen = keepSeen;
    return { added: imp.entries.length, dup: 0, bad: 0, full: true };
  }
  const ids = new Set(S.entries.map((e) => e.id));
  let added = 0, dup = 0;
  imp.entries.forEach((e) => { if (ids.has(e.id)) dup++; else { S.entries.push(e); added++; } });
  const gids = new Set(S.goals.map((g) => g.id));
  imp.goals.forEach((g) => { if (!gids.has(g.id)) S.goals.push(g); });
  const rk = new Set(S.rules.map((r) => r.k));
  imp.rules.forEach((r) => { if (!rk.has(r.k)) S.rules.push(r); });
  return { added, dup, bad: 0 };
}
async function importFile(file) {
  let text;
  try { text = await file.text(); } catch (e) { toast('Nie udało się odczytać pliku'); return; }
  const isJson = /^\s*[{[]/.test(text.replace(/^﻿/, ''));
  const r = isJson ? importJSON(text) : importCSV(text);
  if (r.err) { toast(r.err); return; }
  persist(); render();
  toast('Wczytano ' + r.added + ' wpisów' + (r.dup ? ', pominięto ' + r.dup + ' powtórzonych' : '') + (r.bad ? ', ' + r.bad + ' wierszy bez poprawnych danych' : ''));
}

/* ================= banery, nawigacja ================= */
function renderBanners() {
  let h = '';
  if (!storeOk) h += '<div class="banner warn">Nie mogę zapisać danych w tej przeglądarce (tryb prywatny lub brak miejsca). Zmiany znikną po zamknięciu aplikacji.</div>';
  else if (S.entries.length >= 15 && Date.now() - Math.max(S.lastBackup, S.created || 0) > 30 * 864e5) h += '<div class="banner">Od ponad miesiąca nie robiłeś kopii zapasowej. <button class="sm" data-a="tab" data-t="more">Zrób kopię</button></div>';
  $('banners').innerHTML = h;
}
const TABS = [['home', '🏠', 'Przegląd'], ['charts', '📈', 'Wykresy'], ['auto', '🔔', 'Auto'], ['more', '⚙️', 'Więcej']];
function renderNav() {
  $('nav').innerHTML = TABS.map((t) =>
    '<button data-a="tab" data-t="' + t[0] + '" class="' + (V.tab === t[0] ? 'on' : '') + '" aria-label="' + t[2] + '"' + (V.tab === t[0] ? ' aria-current="page"' : '') + '><span>' + t[1] + '</span>' + t[2] + (t[0] === 'auto' && S.inbox.length ? '<i class="cnt">' + S.inbox.length + '</i>' : '') + '</button>').join('');
}
function render() {
  document.querySelectorAll('main > section').forEach((s) => { s.hidden = s.id !== 't-' + V.tab; });
  $('mhead').classList.toggle('off', V.tab === 'auto' || V.tab === 'more');
  renderNav(); renderBanners(); renderHead();
  ({ home: renderHome, charts: renderCharts, auto: renderAuto, more: renderMore })[V.tab]();
}

/* ================= akcje ================= */
const ACT = {
  tab(t) { V.tab = t.dataset.t; V.edit = null; render(); window.scrollTo(0, 0); },
  mv(t) {
    V.edit = null;
    const d = new Date(V.y, V.m + Number(t.dataset.d), 1);
    V.y = d.getFullYear(); V.m = d.getMonth();
    render();
  },
  gotomonth(t) { const p = t.dataset.k.split('-'); V.y = +p[0]; V.m = +p[1] - 1; V.edit = null; render(); },
  showall() { V.all = !V.all; renderHome(); },
  edit(t) { V.edit = t.dataset.id; renderHome(); },
  canceledit() { V.edit = null; renderHome(); },
  saveedit(t) {
    const e = S.entries.find((x) => x.id === t.dataset.id);
    if (!e) { V.edit = null; renderHome(); return; }
    const a = parseAmount($('e-amt').value);
    if (!(a > 0)) { toast('Podaj poprawną kwotę'); return; }
    const dv = $('e-date').value, nc = $('e-cat').value;
    if (e.src === 'auto' && e.mk && CAT[nc] && nc !== e.cat) { learn(e.mk, nc); toast('Zapamiętano: ' + e.mk + ' → ' + CAT[nc].n); }
    e.amt = round2(a);
    if (CAT[nc]) e.cat = nc;
    e.note = $('e-note').value.trim().slice(0, 200);
    if (dv) e.d = ts(dv);
    V.edit = null; persist(); renderHome();
  },
  del(t) {
    const i = S.entries.findIndex((x) => x.id === t.dataset.id);
    if (i < 0) return;
    V.undo = S.entries.splice(i, 1)[0];
    persist(); renderHome();
    toast('Usunięto wpis', { a: 'undo', label: 'Cofnij' });
  },
  undo() {
    if (V.undo) { S.entries.push(V.undo); V.undo = null; persist(); render(); }
    $('toast').hidden = true;
  },
  cmode(t) { V.cmode = t.dataset.m; renderCharts(); },
  chip(t) { const k = t.dataset.k; if (V.ccats.has(k)) V.ccats.delete(k); else V.ccats.add(k); renderLine(); },
  chipprev() { V.prev = !V.prev; renderLine(); },
  npreview() {
    const txt = $('ntext').value;
    if (!txt.trim()) { toast('Wklej treść powiadomienia'); return; }
    $('nres').innerHTML = resHTML(ingest(txt, 'paste', true));
  },
  nadd() {
    const txt = $('ntext').value;
    if (!txt.trim()) { toast('Wklej treść powiadomienia'); return; }
    const r = ingest(txt, 'paste', false);
    $('nres').innerHTML = resHTML(r);
    if (r.status === 'added' || r.status === 'pending') $('ntext').value = '';
    renderAuto(); renderNav();
  },
  approve(t) {
    const id = t.dataset.id, i = S.inbox.find((x) => x.id === id);
    if (!i) return;
    const a = parseAmount($('ia-' + id).value), cat = $('ic-' + id).value;
    if (!(a > 0)) { toast('Podaj poprawną kwotę'); return; }
    addEntry({ cat, amt: a, note: i.merchant, d: i.d, src: 'auto', mk: i.key });
    learn(i.key, cat);
    S.inbox = S.inbox.filter((x) => x.id !== id);
    persist(); renderAuto(); renderNav();
    toast('Dodano: ' + fmt(a) + ' — ' + CAT[cat].n + (i.key ? '. Zapamiętano to miejsce.' : ''));
  },
  reject(t) { S.inbox = S.inbox.filter((x) => x.id !== t.dataset.id); persist(); renderAuto(); renderNav(); },
  addrule() {
    const k = Parser.normKey($('rk').value);
    if (k.length < 2) { toast('Wpisz nazwę sklepu (min. 2 znaki)'); return; }
    learn(k, $('rc').value); $('rk').value = ''; persist(); renderAuto();
  },
  delrule(t) { S.rules = S.rules.filter((r) => r.k !== t.dataset.k); persist(); renderAuto(); },
  addgoal() {
    const n = $('gn').value.trim(), v = parseAmount($('gt').value);
    if (!n || !(v > 0)) { toast('Podaj nazwę i kwotę celu'); return; }
    S.goals.push({ id: uid(), n: n.slice(0, 60), t: v, s: 0 });
    $('gn').value = ''; $('gt').value = ''; persist(); renderGoals();
  },
  dep(t) {
    const g = S.goals.find((x) => x.id === t.dataset.id), v = parseAmount($('gd-' + t.dataset.id).value);
    if (!g || !isFinite(v) || v === 0) return;
    g.s = Math.max(0, round2(g.s + v)); persist(); renderGoals();
  },
  delgoal(t) { S.goals = S.goals.filter((x) => x.id !== t.dataset.id); persist(); renderGoals(); },
  expjson() { download('budzet-' + iso(nowD().getFullYear(), nowD().getMonth(), nowD().getDate()) + '.json', 'application/json', buildJSON()); S.lastBackup = Date.now(); persist(); renderBackupInfo(); },
  expcsv() { download('budzet.csv', 'text/csv;charset=utf-8', buildCSV()); },
  impfile() { $('file').click(); },
  install() { if (V.dip) { V.dip.prompt(); V.dip = null; renderInstall(); } }
};
document.addEventListener('click', (ev) => {
  const t = ev.target.closest('[data-a]');
  if (t && ACT[t.dataset.a]) ACT[t.dataset.a](t, ev);
});
document.addEventListener('change', (ev) => {
  const t = ev.target, c = t.dataset && t.dataset.c;
  if (t.id === 'file') { if (t.files && t.files[0]) importFile(t.files[0]); t.value = ''; return; }
  if (!c) return;
  if (c === 'limit') {
    const v = parseAmount(t.value);
    if (!isFinite(v) || v < 0) { t.value = S.limits[t.dataset.id]; return; }
    S.limits[t.dataset.id] = round2(v); persist();
    $('limsum').textContent = 'Suma limitów: ' + fmt(totalLimit()); renderGoals();
  } else if (c === 'daily') {
    const v = parseAmount(t.value);
    if (!isFinite(v) || v < 0) { t.value = S.settings.daily; return; }
    S.settings.daily = round2(v); persist();
  } else if (c === 'carry') { S.settings.carry = t.checked; persist(); renderCal(); }
  else if (c === 'auto') { S.settings.auto = t.checked; persist(); }
});
$('addf').addEventListener('submit', (ev) => {
  ev.preventDefault();
  const a = parseAmount($('amt').value), dv = $('dd').value;
  if (!(a > 0)) { toast('Podaj kwotę większą od zera'); return; }
  const d = dv ? ts(dv) : Date.now();
  if (!isFinite(d)) { toast('Wybierz poprawną datę'); return; }
  const dt = new Date(d), other = dt.getFullYear() !== V.y || dt.getMonth() !== V.m;
  addEntry({ cat: $('cat').value, amt: a, note: $('note').value.trim(), d });
  $('amt').value = ''; $('note').value = '';
  persist(); renderHome();
  toast('Dodano: ' + fmt(a) + (other ? ' (' + monthLabel(dt.getFullYear(), dt.getMonth(), true) + ')' : ''));
  $('amt').focus();
});
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); V.dip = e; if (V.tab === 'more') renderInstall(); });
window.addEventListener('appinstalled', () => { V.dip = null; if (V.tab === 'more') renderInstall(); });

/* ================= start ================= */
function launchText() {
  const q = location.search;
  if (!q || q.length < 2) return null;
  const p = new URLSearchParams(q);
  if (p.has('text') || p.has('title') || p.has('url')) {
    return [p.get('title'), p.get('text'), p.get('url')].filter(Boolean).join(' ');
  }
  const m = /^\?(?:t|n)=([\s\S]*)$/.exec(q);
  if (m) {
    try { return decodeURIComponent(m[1].replace(/\+/g, ' ')); } catch (e) { return m[1]; }
  }
  return null;
}
function boot() {
  $('cat').innerHTML = catOptions('food');
  const lt = launchText();
  if (lt !== null) {
    try { history.replaceState(null, '', location.pathname); } catch (e) { /* ignore */ }
    if (lt.trim()) {
      const r = ingest(lt, 'url', false);
      V.tab = 'auto';
      render();
      $('nres').innerHTML = resHTML(r);
      toast(r.status === 'added' ? 'Dodano: ' + fmt(r.amt) + ' — ' + CAT[r.cat].n : r.status === 'pending' ? 'Płatność czeka na zatwierdzenie' : 'Powiadomienie: ' + ST[r.status][2]);
    }
  }
  if (lt === null || !lt.trim()) render();
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) navigator.serviceWorker.register('sw.js').catch(() => {});
}
boot();
