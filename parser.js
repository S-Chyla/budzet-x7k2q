/* Parser powiadomień o płatnościach + dopasowanie kategorii.
   Działa w przeglądarce (window.Parser) i w Node (module.exports) — dzięki temu da się go testować. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Parser = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ---------- normalizacja ---------- */
  function strip(s) {
    return String(s).toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }
  function normKey(s) {
    return strip(s).replace(/['’`&]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  }
  function tokens(s) {
    const k = normKey(s);
    return k ? k.split(' ') : [];
  }
  function hash(s) {
    const t = normKey(s);
    let h = 5381;
    for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0;
    return String(h);
  }

  /* ---------- kwoty ---------- */
  const NUM = '(?<![\\d.,])(\\d{1,3}(?:[ \\u00a0\\u202f.]\\d{3})+|\\d+)(?:[,.](\\d{1,2}))?(?!\\d)';
  const CUR = '(PLN|złotych|zlotych|zł|zl|EUR|USD|GBP|CHF|CZK|€|\\$|£)(?![\\p{L}])';
  const RE_A = () => new RegExp(NUM + '\\s*' + CUR, 'giu');
  const RE_B = () => new RegExp('(?<![\\p{L}])' + CUR.replace('(?![\\p{L}])', '') + '\\s*' + NUM, 'giu');

  function curCode(c) {
    c = c.toLowerCase();
    if (c === 'pln' || c === 'zł' || c === 'zl' || c === 'złotych' || c === 'zlotych') return 'PLN';
    if (c === '€') return 'EUR';
    if (c === '$') return 'USD';
    if (c === '£') return 'GBP';
    return c.toUpperCase();
  }
  function toNumber(intPart, frac) {
    const i = intPart.replace(/[ \u00a0\u202f.]/g, '');
    let f = frac || '0';
    if (f.length === 1) f += '0';
    return Math.round(parseFloat(i + '.' + f) * 100) / 100;
  }

  function findAmounts(raw) {
    const out = [];
    let m;
    const a = RE_A();
    while ((m = a.exec(raw))) {
      out.push({ amt: toNumber(m[1], m[2]), cur: curCode(m[3]), start: m.index, end: m.index + m[0].length });
    }
    const b = RE_B();
    while ((m = b.exec(raw))) {
      const s = m.index, e = m.index + m[0].length;
      if (out.some((o) => s < o.end && e > o.start)) continue;
      out.push({ amt: toNumber(m[2], m[3]), cur: curCode(m[1]), start: s, end: e });
    }
    return out.sort((x, y) => x.start - y.start);
  }

  const BALANCE = /(dostepn|saldo|stan\b|limit|balance|available|po operacji|po transakcji|pozostal|zostalo)/;
  function isBalance(raw, start) {
    return BALANCE.test(strip(raw.slice(Math.max(0, start - 30), start)));
  }

  /* ---------- miejsce transakcji ---------- */
  const W = (words, flags) =>
    new RegExp('(?<![\\p{L}\\d])(?:' + words + ')(?![\\p{L}\\d])', flags || 'giu');
  const NOISE = W(
    'płatność|platnosc|zakup|zakupy|transakcj[a-z]*|obciążeni[a-z]*|obciazeni[a-z]*|autoryzacj[a-z]*|operacj[a-z]*|wypłata|' +
      'payment|paid|purchase|purchased|spent|you|kwot[a-zęó]*|karta|kartą|karty|card|debetow[\\p{L}]*|kredytow[\\p{L}]*|' +
      'zbliżeniow[\\p{L}]*|mobiln[\\p{L}]*|internetow[\\p{L}]*|blik|visa|mastercard|powiadomienie|dokonano|dokonana'
  );
  const BANKS =
    /^\s*(?:mbank|pko\s?bp|pko|ing\s?bank|ing|santander|millennium|revolut|bnp\s?paribas|alior|credit\s?agricole|velobank|nest\s?bank|pekao|citi\s?handlowy)(?![\p{L}\d])[\s:,\-–.]*/iu;
  const BAL_CLAUSE = /(?<![\p{L}])(?:dostępn[\p{L}]*|saldo|stan|limit|balance|available)[^;|\n]*?(?=\.\s|[;|\n]|$)/giu;
  const LABEL = /(?<![\p{L}])(?:sklep|miejsce|lokalizacja|odbiorca|punkt|merchant|place|location|opis)\s*[:\-]\s*([^;|\n]+)/iu;
  const CITIES = new Set([
    'krakow', 'warszawa', 'wroclaw', 'poznan', 'gdansk', 'gdynia', 'lodz', 'katowice', 'szczecin', 'lublin',
    'bialystok', 'rzeszow', 'kielce', 'opole', 'torun', 'bydgoszcz', 'olsztyn', 'sopot', 'pl', 'pol', 'poland'
  ]);

  const KEEP_UPPER = new Set(['KFC', 'H&M', 'CCC', 'RTV', 'AGD', 'BP', 'MPK', 'SKM', 'PKP', 'OLX', 'DOZ', 'TK', '4F', 'LPP', 'CCC.EU']);

  function titleCase(s) {
    if (/\p{Ll}/u.test(s)) return s;
    return s
      .split(' ')
      .map((w) => {
        if (KEEP_UPPER.has(w)) return w;
        const l = w.toLowerCase();
        return l.charAt(0).toLocaleUpperCase('pl') + l.slice(1);
      })
      .join(' ');
  }

  function cleanSegment(seg) {
    let t = seg.replace(/\*+\s*\d{2,4}/g, ' ').replace(/\b\d{1,2}[.\-/]\d{1,2}(?:[.\-/]\d{2,4})?\b/g, ' ').replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g, ' ');
    let prev;
    do {
      prev = t;
      t = t.replace(BANKS, ' ');
    } while (t !== prev);
    t = t.replace(NOISE, ' ');
    t = t.replace(/[()[\]{}]/g, ' ').replace(/\s+/g, ' ').trim();
    t = t.replace(/^[\s:,.;\-–|&]+|[\s:,.;\-–|&]+$/g, '');
    t = t.replace(/^(?:w|u|at|to|do|dla|na|z|od|from)\s+/iu, '');
    return t.trim();
  }

  function tidyMerchant(m) {
    let parts = m.split(/\s+/).filter(Boolean);
    const code = /^(?:[\p{L}]{1,2}[.\-]?)?\d+[\p{L}\d.*#-]*$/u;
    const kept = parts.filter((p) => !code.test(p) && p !== '*' && p !== '#');
    if (kept.length) parts = kept;
    while (parts.length > 1 && CITIES.has(normKey(parts[parts.length - 1]))) parts.pop();
    let out = parts.join(' ').replace(/^[\s:,.;\-–|&]+|[\s:,.;\-–|&]+$/g, '');
    out = titleCase(out);
    if (out.length > 40) out = out.slice(0, 40).trim();
    return out;
  }

  function extractMerchant(raw, amounts) {
    let t = raw;
    for (const a of amounts.slice().reverse()) t = t.slice(0, a.start) + ' ; ' + t.slice(a.end);
    t = t.replace(BAL_CLAUSE, ' ; ');
    const lab = LABEL.exec(t);
    if (lab) {
      const c = cleanSegment(lab[1]);
      if (/\p{L}{2}/u.test(c)) return tidyMerchant(c);
    }
    const segs = t.split(/\.(?:\s|$)|[;|\n]/);
    for (const s of segs) {
      const c = cleanSegment(s);
      if (/\p{L}{2}/u.test(c)) return tidyMerchant(c);
    }
    return '';
  }

  function deriveKey(merchant) {
    const tk = tokens(merchant).filter((t) => !/^[a-z]{0,2}\d+[a-z0-9]*$/.test(t));
    if (!tk.length) return '';
    if (tk[0].length >= 4 || tk.length === 1) return tk[0].length >= 2 ? tk[0] : '';
    return tk[0] + ' ' + tk[1];
  }

  /* ---------- główna funkcja ---------- */
  const INCOME = /(wplyw|wplynelo|przelew przychodzacy|przelew przychodzący|otrzymal|otrzymano|uznanie|zasilenie|wplata|zwrot|received|refund|you got)/;
  const EXPENSE_WORDS = /(platnosc|zakup|transakcj|obciazen|paid|payment|purchase|wyplata|karta|blik|spent)/;

  function parse(text) {
    const raw = String(text == null ? '' : text).replace(/\s+/g, ' ').trim();
    if (!raw) return { ok: false, reason: 'Pusty tekst' };
    const s = strip(raw);
    const amounts = findAmounts(raw);
    if (!amounts.length) return { ok: false, reason: 'Nie znaleziono kwoty w tekście', raw };

    if (INCOME.test(s) && !/(platnosc kart|zakup|obciazen|wyplata|paid)/.test(s)) {
      return { ok: true, type: 'income', amt: amounts[0].amt, cur: amounts[0].cur, raw };
    }

    let cand = amounts.filter((a) => !isBalance(raw, a.start));
    let uncertain = false;
    if (!cand.length) {
      if (!EXPENSE_WORDS.test(s)) return { ok: false, reason: 'To wygląda na informację o saldzie, a nie o płatności', raw };
      cand = [amounts[0]];
      uncertain = true;
    }
    let pick = cand.find((a) => a.cur === 'PLN');
    let foreign = false;
    if (!pick) {
      pick = cand[0];
      foreign = true;
    }
    if (!(pick.amt > 0)) return { ok: false, reason: 'Kwota wynosi 0', raw };

    const merchant = extractMerchant(raw, amounts) || '';
    return {
      ok: true,
      type: 'expense',
      amt: pick.amt,
      cur: pick.cur,
      foreign,
      uncertain: uncertain || foreign,
      merchant: merchant || 'Płatność',
      key: deriveKey(merchant),
      raw
    };
  }

  /* ---------- kategorie ---------- */
  const DEFAULT_RULES = [
    // jedzenie (sklepy spożywcze, suplementy)
    ['zabka', 'food'], ['biedronka', 'food'], ['lidl', 'food'], ['kaufland', 'food'], ['carrefour', 'food'],
    ['auchan', 'food'], ['dino', 'food'], ['stokrotka', 'food'], ['netto', 'food'], ['aldi', 'food'],
    ['intermarche', 'food'], ['polo market', 'food'], ['spar', 'food'], ['delikatesy', 'food'], ['lewiatan', 'food'],
    ['spozywczy', 'food'], ['piekarnia', 'food'], ['cukiernia', 'food'], ['myprotein', 'food'], ['gymbeam', 'food'],
    ['olimp', 'food'], ['activlab', 'food'], ['trec', 'food'], ['protein', 'food'], ['odzywki', 'food'],
    // szkoła
    ['stolowka', 'lunch'], ['obiady', 'lunch'], ['bufet', 'lunch'], ['sklepik', 'lunch'], ['szkolna', 'lunch'], ['szkola', 'lunch'],
    // drobne, wyjścia, transport
    ['mcdonalds', 'misc'], ['mcdonald', 'misc'], ['kfc', 'misc'], ['burger king', 'misc'], ['starbucks', 'misc'],
    ['pizza', 'misc'], ['pizzeria', 'misc'], ['dominos', 'misc'], ['telepizza', 'misc'], ['pyszne', 'misc'],
    ['wolt', 'misc'], ['glovo', 'misc'], ['uber eats', 'misc'], ['kebab', 'misc'], ['sushi', 'misc'],
    ['kawiarnia', 'misc'], ['cafe', 'misc'], ['costa', 'misc'], ['mpk', 'misc'], ['jakdojade', 'misc'],
    ['uber', 'misc'], ['bolt', 'misc'], ['freenow', 'misc'], ['taxi', 'misc'], ['pkp', 'misc'], ['intercity', 'misc'],
    ['flixbus', 'misc'], ['skm', 'misc'], ['koleje', 'misc'], ['bilet', 'misc'], ['kino', 'misc'], ['cinema', 'misc'],
    ['multikino', 'misc'], ['helios', 'misc'], ['cinemacity', 'misc'], ['bowling', 'misc'], ['steam', 'misc'],
    ['spotify', 'misc'], ['allegro', 'misc'], ['olx', 'misc'], ['empik', 'misc'], ['inpost', 'misc'], ['paczkomat', 'misc'],
    // kosmetyki
    ['rossmann', 'cosm'], ['hebe', 'cosm'], ['douglas', 'cosm'], ['sephora', 'cosm'], ['fryzjer', 'cosm'],
    ['barber', 'cosm'], ['barbershop', 'cosm'], ['salon', 'cosm'], ['drogeria', 'cosm'],
    // ubrania
    ['zara', 'cloth'], ['hm', 'cloth'], ['reserved', 'cloth'], ['sinsay', 'cloth'], ['cropp', 'cloth'], ['house', 'cloth'],
    ['mohito', 'cloth'], ['bershka', 'cloth'], ['pullbear', 'cloth'], ['pull bear', 'cloth'], ['stradivarius', 'cloth'],
    ['nike', 'cloth'], ['adidas', 'cloth'], ['puma', 'cloth'], ['newbalance', 'cloth'], ['new balance', 'cloth'],
    ['decathlon', 'cloth'], ['sportisimo', 'cloth'], ['zalando', 'cloth'], ['ccc', 'cloth'], ['deichmann', 'cloth'],
    ['halfprice', 'cloth'], ['half price', 'cloth'], ['tkmaxx', 'cloth'], ['tk maxx', 'cloth'], ['martes', 'cloth'],
    ['4f', 'cloth'], ['outhorn', 'cloth'], ['bytom', 'cloth'], ['kraviec', 'cloth'], ['vistula', 'cloth'], ['recman', 'cloth'],
    // zdrowie
    ['apteka', 'health'], ['aptek', 'health'], ['gemini', 'health'], ['dr max', 'health'], ['drmax', 'health'], ['doz', 'health'],
    ['ziko', 'health'], ['medicover', 'health'], ['luxmed', 'health'], ['enelmed', 'health'], ['diagnostyka', 'health'],
    ['alab', 'health'], ['synevo', 'health'], ['fizjoterapia', 'health'], ['fizjo', 'health'], ['ortopeda', 'health'],
    ['dentysta', 'health'], ['stomatolog', 'health'], ['lekarz', 'health'], ['przychodnia', 'health']
  ];

  function hit(tk, key) {
    const kt = key.split(' ');
    if (kt.length === 1) {
      const k = kt[0];
      for (const t of tk) if (t === k || (k.length >= 4 && t.indexOf(k) === 0)) return true;
      return false;
    }
    for (let i = 0; i + kt.length <= tk.length; i++) {
      let ok = true;
      for (let j = 0; j < kt.length; j++) {
        const t = tk[i + j], k = kt[j];
        if (!(t === k || (j === kt.length - 1 && k.length >= 4 && t.indexOf(k) === 0))) {
          ok = false;
          break;
        }
      }
      if (ok) return true;
    }
    return false;
  }

  function categorize(merchant, raw, userRules) {
    const sets = [tokens(merchant), tokens(raw)];
    for (const tk of sets) {
      if (!tk.length) continue;
      for (const r of userRules || []) if (hit(tk, r.k)) return { cat: r.c, k: r.k, src: 'user' };
      for (const r of DEFAULT_RULES) if (hit(tk, r[0])) return { cat: r[1], k: r[0], src: 'default' };
    }
    return { cat: null, k: null, src: null };
  }

  return { parse, categorize, normKey, tokens, hash, deriveKey, strip, DEFAULT_RULES };
});
