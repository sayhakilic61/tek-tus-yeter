/*
 * Tek Tuş Yeter - tarama ve tahmin motoru
 * Işık satırları, sonra seçilen satırın hücrelerini gezer; kullanıcı yalnızca "şimdi" der.
 * Bir hücrenin bedeli = satır sırası + sütun sırası (adım). Olası harfler en ucuz hücrelere yerleşir.
 * Saf fonksiyonlar: DOM yok, ağ yok, bağımlılık yok.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Tarama = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const LETTERS = [...'abcçdefgğhıijklmnoöprsştuüvyz'], END = '\n', SYMBOLS = [...LETTERS, ' ', END];
  const ORDER = 4, WORDS = 4, MAX_TEXT = 200, CELL_PASSES = 2, ROW_PASSES = 4;
  const clean = (s) => String(s).toLocaleLowerCase('tr').replace(/[^abcçdefgğhıijklmnoöprsştuüvyz ]/g, ' ').replace(/ +/g, ' ').trim();

  /** Harf (n-gram) ve kelime (ikili) sayıları; Witten-Bell ile kısa bağlama geri düşer */
  function Model(sentences) {
    const chars = new Map(), uni = new Map(), bi = new Map(); let total = 0;
    const bump = (map, key, item, w) => { let e = map.get(key); if (!e) map.set(key, e = { n: 0, of: new Map() }); e.n += w; e.of.set(item, (e.of.get(item) || 0) + w); };
    function learn(sentence, w = 1) {
      const s = clean(sentence); if (!s) return false;
      const t = ' ' + s + END;
      for (let i = 1; i < t.length; i++) for (let k = 0; k <= ORDER && k <= i; k++) bump(chars, t.slice(i - k, i), t[i], w);
      let prev = '<s>';
      s.split(' ').forEach((x) => { uni.set(x, (uni.get(x) || 0) + w); total += w; bump(bi, prev, x, w); prev = x; });
      return true;
    }
    /** Sıradaki simgenin olasılıkları; toplamı 1 */
    function next(text) {
      const t = ' ' + text; let p = new Map(SYMBOLS.map((c) => [c, 1 / SYMBOLS.length]));
      for (let k = 0; k <= ORDER && k <= t.length; k++) {
        const e = chars.get(t.slice(t.length - k)); if (!e) break;
        const T = e.of.size; p = new Map(SYMBOLS.map((c) => [c, ((e.of.get(c) || 0) + T * p.get(c)) / (e.n + T)]));
      }
      return p;
    }
    /** Yazılmakta olan kelimenin olası tamamlanışları */
    function words(text, max = WORDS) {
      const parts = text.split(' '), prefix = parts.pop(), prev = parts.length ? parts[parts.length - 1] : '<s>', e = bi.get(prev), T = uni.size || 1;
      let sum = (T / (total + T)) * 0.35 ** prefix.length; const all = [];
      uni.forEach((n, w) => {
        if (!w.startsWith(prefix) || w === prefix || w.length < 2) return;
        const base = n / (total + T), p = e ? ((e.of.get(w) || 0) + e.of.size * base) / (e.n + e.of.size) : base;
        sum += p; all.push({ w, p });
      });
      return all.sort((a, b) => b.p - a.p || (a.w < b.w ? -1 : 1)).slice(0, max).map((x) => ({ w: x.w, p: x.p / sum }));
    }
    (sentences || []).forEach((s) => learn(s));
    const fixed = next('\u0000'); // bağlamsız harf sıklığı: bir kez hesaplanır, öğrenme sabit panonun yerlerini oynatmaz
    return { learn, next, words, fixed };
  }

  /** Olasılığa göre sıralı öğeleri satır + sütun bedeli en ucuz hücrelerden başlayarak yerleştirir (köşegen dolgu) */
  function triangle(items) {
    const rows = [];
    for (let d = 0, i = 0; i < items.length; d++) for (let r = 0; r <= d && i < items.length; r++) (rows[r] = rows[r] || []).push(items[i++]);
    return rows;
  }
  const chunk = (a, n) => a.reduce((o, x, i) => { if (i % n) o[o.length - 1].push(x); else o.push([x]); return o; }, []);
  const act = (value, label) => ({ type: 'eylem', value, label });
  const letter = (c) => ({ type: 'harf', value: c, label: c === ' ' ? 'boşluk' : c.toLocaleUpperCase('tr') });

  /** mode: 'tahmin' (yerler değişir), 'sabit' (sık harf önde, yerler durur), 'abc' (alfabetik) */
  function layout(model, text, mode, last) {
    const spaced = !text || text.endsWith(' ');
    const guess = mode === 'abc' ? [] : model.words(text);
    const words = guess.map((g) => ({ type: 'kelime', value: g.w, label: g.w }));
    const actions = text ? [act('soyle', 'Söyle'), act('sil', 'Sil'), act('cumle', 'Hazır cümle'), act('sayi', '123')] : [act('cumle', 'Hazır cümle'), act('sayi', '123'), ...(last ? [act('tekrar', 'Tekrar söyle')] : [])];
    if (mode === 'abc') return [...chunk([...LETTERS, ' '].map(letter), 6), actions];
    if (mode === 'sabit') {
      const p = model.fixed, rows = triangle([...LETTERS, ' '].sort((a, b) => p.get(b) - p.get(a)).map(letter));
      return [words, ...rows, actions].filter((r) => r.length);
    }
    const end = text ? model.next(text.trimEnd()).get(END) : 0, p = model.next(text);
    const pool = [...LETTERS, ...(spaced ? [] : [' '])].sort((a, b) => p.get(b) - p.get(a));
    const hit = guess.reduce((s, g) => s + g.p, 0), sum = pool.reduce((s, c) => s + p.get(c), 0);
    const rows = triangle(pool).map((r) => ({ m: r.reduce((s, c) => s + p.get(c), 0) / sum * (1 - end) * (1 - hit), cells: r.map(letter) }));
    if (words.length) rows.push({ m: hit * (1 - end), cells: words });
    rows.push({ m: text ? end + 0.03 : 1, cells: actions }); // boşken hazır cümleler hep en önde
    return rows.sort((a, b) => b.m - a.m).map((r) => r.cells);
  }

  function pageRows(page, phrases) {
    if (page === 'sayi') return [...chunk([...'1234567890'].map((d) => ({ type: 'sayi', value: d, label: d })), 5), [act('geri', 'Geri'), act('sil', 'Sil'), act('soyle', 'Söyle')]];
    return [...chunk(phrases.map((s) => ({ type: 'cumle', value: s, label: s })), 2), [act('geri', 'Geri')]];
  }

  /** Durum makinesi: tick() ışığı ilerletir, press() seçer. Seçimin sonucu { say } ya da null döner. */
  function Scanner(model, opts) {
    const o = Object.assign({ mode: 'tahmin', phrases: [], grace: 0, learn: true }, opts);
    const s = { text: '', last: '', page: 'ana', rows: [], level: 'satir', r: 0, c: 0, passes: 0, fresh: true, paused: false };
    const restart = () => { s.level = 'satir'; s.r = 0; s.c = 0; s.passes = 0; s.fresh = true; s.paused = false; };
    const build = () => { s.rows = s.page === 'ana' ? layout(model, s.text, o.mode, s.last) : pageRows(s.page, o.phrases); restart(); };
    function tick() {
      if (s.paused) return;
      s.fresh = false;
      const n = s.level === 'satir' ? s.rows.length : s.rows[s.r].length, key = s.level === 'satir' ? 'r' : 'c';
      if (++s[key] < n) return;
      s[key] = 0; s.passes++;
      if (s.level === 'hucre' && s.passes >= CELL_PASSES) { const r = s.r; restart(); s.r = r; } // yanlış satır: kaldığı yerden sürer
      else if (s.level === 'satir' && s.passes >= ROW_PASSES) s.paused = true;
    }
    /** elapsed: ışığın bu adıma geçmesinden beri geçen ms. Çok erkense kişi aslında bir öncekini istemiştir. */
    function press(elapsed = Infinity) {
      if (s.paused) { restart(); return null; }
      const late = elapsed < o.grace && !s.fresh;
      if (s.level === 'satir') {
        if (late) s.r = (s.r - 1 + s.rows.length) % s.rows.length;
        s.level = 'hucre'; s.c = 0; s.passes = 0; s.fresh = true; return null;
      }
      const row = s.rows[s.r];
      if (late) s.c = (s.c - 1 + row.length) % row.length;
      return choose(row[s.c]);
    }
    function choose(item) {
      let say = null;
      const put = (x) => { if (s.text.length + x.length <= MAX_TEXT) s.text += x; };
      if (item.type === 'harf' || item.type === 'sayi') put(item.value);
      else if (item.type === 'kelime') { const cut = s.text.lastIndexOf(' ') + 1; if (cut + item.value.length < MAX_TEXT) s.text = s.text.slice(0, cut) + item.value + ' '; }
      else if (item.type === 'cumle') { say = item.value; s.page = 'ana'; }
      else if (item.value === 'soyle') { say = s.text.trim() || null; s.text = ''; s.page = 'ana'; if (say && o.learn) model.learn(say, 2); }
      else if (item.value === 'tekrar') say = s.last || null;
      else if (item.value === 'sil') s.text = s.text.endsWith(' ') && s.text.trim() ? s.text.slice(0, s.text.trimEnd().lastIndexOf(' ') + 1) : s.text.slice(0, -1);
      else if (item.value === 'geri') s.page = 'ana';
      else s.page = item.value;
      if (say) s.last = say;
      build(); return { item, say };
    }
    const save = () => JSON.stringify(s), load = (x) => Object.assign(s, JSON.parse(x));
    const set = (x) => { Object.assign(o, x); build(); };
    build(); return { state: s, tick, press, save, load, set, build };
  }

  /** Bir cümleyi yazmanın bedeli: tahmin satırında doğru kelime varsa seçilir, yoksa harf harf gidilir */
  function cost(model, sentence, mode) {
    const target = clean(sentence); let text = '', steps = 0, presses = 0;
    const pick = (test) => {
      const rows = layout(model, text, mode);
      for (let r = 0; r < rows.length; r++) { const c = rows[r].findIndex(test); if (c >= 0) { steps += r + c + 2; presses += 2; return rows[r][c]; } }
      return null;
    };
    while (text.trimEnd() !== target) {
      const start = text.lastIndexOf(' ') + 1, word = target.slice(start).split(' ')[0];
      const hit = pick((x) => x.type === 'kelime' && x.value === word);
      if (hit) { text = text.slice(0, start) + word + ' '; continue; }
      const c = target[text.length]; pick((x) => x.type === 'harf' && x.value === c); text += c;
    }
    pick((x) => x.value === 'soyle'); return { steps, presses };
  }

  /** Simpson ve Koester'in 0,65 kuralı: adım süresi = ortalama tepki süresi / 0,65 */
  function speed(times) {
    const ok = times.filter((t) => Number.isFinite(t) && t >= 100 && t <= 10000); if (ok.length < 3) return null;
    return Math.min(4000, Math.max(400, Math.round(ok.reduce((a, b) => a + b, 0) / ok.length / 0.65 / 50) * 50));
  }
  return { Model, Scanner, layout, triangle, cost, speed, clean, LETTERS, END, CELL_PASSES, ROW_PASSES, MAX_TEXT };
});
