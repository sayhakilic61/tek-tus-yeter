'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const T = require('../src/engine.js'), D = require('../src/corpus.js'), C = require('../olcum/deneme-cumleleri.js'), O = require('../olcum/olc.js');

let seed = 7; const r = (n) => (seed = (seed * 48271) % 2147483647) % n;
/** Işığı hedefe kadar gezdirip iki kez basar: gerçek kullanıcının yaptığı */
function hit(s, pred) {
  let ri = -1, ci = -1; s.state.rows.forEach((row, i) => { const c = row.findIndex(pred); if (c >= 0 && ri < 0) { ri = i; ci = c; } });
  assert.ok(ri >= 0, 'hedef panoda yok'); while (s.state.r !== ri) s.tick(); s.press(); while (s.state.c !== ci) s.tick(); return s.press();
}
/** Cümleyi kelime önerisi varsa onunla, yoksa harf harf yazar */
function type(s, text) {
  while (s.state.text.trimEnd() !== text) {
    const w = text.slice(s.state.text.lastIndexOf(' ') + 1).split(' ')[0], c = text[s.state.text.length], word = (x) => x.type === 'kelime' && x.value === w;
    hit(s, s.state.rows.flat().some(word) ? word : (x) => x.type === 'harf' && x.value === c);
  }
}

test('olasılıklar: her bağlamda toplam 1, görülmemiş harf bile sıfır değil', () => {
  const m = T.Model(D);
  for (const t of ['', 'su', 'su ', 'ağr', 'qqq', 'zzzz', 'çok teşekkür ']) { const p = [...m.next(t).values()]; assert.ok(Math.abs(p.reduce((a, b) => a + b, 0) - 1) < 1e-9); assert.ok(p.every((x) => x > 0)); }
});
test('Türkçe büyük-küçük harf: I ve İ karışmaz', () => { assert.equal(T.clean('IŞIK İLAÇ, Üşüdüm!'), 'ışık ilaç üşüdüm'); });
test('kelime tahmini: "su " sonrası istiyorum gelir, önek uymayan önerilmez', () => {
  const m = T.Model(D); assert.equal(m.words('su ')[0].w, 'istiyorum'); assert.ok(m.words('ağr').every((x) => x.w.startsWith('ağr')));
  for (const t of ['', 'b', 'su ', 'xx']) assert.ok(m.words(t).reduce((a, x) => a + x.p, 0) <= 1 + 1e-9);
});
test('yerleşim: 300 rastgele dağılımda satır+sütun bedeli mümkün olan en küçük değerde', () => {
  for (let k = 0; k < 300; k++) {
    const n = 1 + r(30), p = Array.from({ length: n }, () => 1 + r(1000)).sort((a, b) => b - a), rows = T.triangle(p);
    assert.equal(rows.flat().length, n); assert.ok(rows.every((x) => x && x.length));
    const got = rows.reduce((s, row, i) => s + row.reduce((t, x, j) => t + x * (i + j), 0), 0);
    const cells = []; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) cells.push(i + j); cells.sort((a, b) => a - b); // yeniden sıralama eşitsizliği: alt sınır
    assert.equal(got, p.reduce((s, x, i) => s + x * cells[i], 0));
  }
});
test('her panoda her harf vardır, hiçbiri iki kez görünmez', () => {
  const m = T.Model(D);
  for (const mode of ['tahmin', 'sabit', 'abc']) for (const t of ['', 's', 'su ', 'nefes al']) { const l = T.layout(m, t, mode).flat().filter((x) => x.type === 'harf' && x.value !== ' ').map((x) => x.value); assert.equal(l.length, 29); assert.equal(new Set(l).size, 29); }
});
test('sabit pano: harflerin yeri metinle de öğrenmeyle de oynamaz', () => {
  const m = T.Model(D), see = (t) => JSON.stringify(T.layout(m, t, 'sabit').filter((x) => x[0].type === 'harf')); const a = see(''); for (let i = 0; i < 50; i++) m.learn('jjjj', 5); assert.equal(see('su iç'), a);
});
test('uçtan uca: 40 cümlenin tamamı üç panoda da yalnızca tek tuşla yazılıp söylenir', () => {
  for (const mode of ['tahmin', 'sabit', 'abc']) C.forEach((text) => {
    const s = T.Scanner(T.Model(D), { mode }); type(s, text);
    assert.equal(hit(s, (x) => x.value === 'soyle').say, text); assert.equal(s.state.text, '');
  });
});
test('maliyet hesabı, gerçek durum makinesinin attığı adımla aynı', () => {
  const m = T.Model(D), s = T.Scanner(T.Model(D), {}); let ticks = 0; const tick = s.tick; s.tick = () => { ticks++; tick(); }; let presses = 0; const press = s.press; s.press = (x) => { presses++; return press(x); };
  type(s, 'su istiyorum'); hit(s, (x) => x.value === 'soyle');
  const c = T.cost(m, 'su istiyorum', 'tahmin'); assert.equal(c.presses, presses); assert.equal(c.steps, ticks + presses);
});
test('yanlış satır: iki tur beklenince kendiliğinden çıkar, hiçbir şey seçilmez', () => {
  const s = T.Scanner(T.Model(D), {}); s.tick(); s.tick(); s.press(); const n = s.state.rows[2].length; for (let i = 0; i < n * T.CELL_PASSES; i++) { assert.equal(s.state.level, 'hucre'); s.tick(); }
  assert.equal(s.state.level, 'satir'); assert.equal(s.state.r, 2); assert.equal(s.state.text, '');
});
test('kimse basmazsa ışık dinlenir; ilk dokunuş seçim yapmaz, yalnızca uyandırır', () => {
  const s = T.Scanner(T.Model(D), {}); for (let i = 0; i < 999; i++) s.tick(); assert.ok(s.state.paused); assert.equal(s.press(), null); assert.equal(s.state.paused, false); assert.equal(s.state.level, 'satir'); assert.equal(s.state.r, 0);
});
test('geç kalan parmak: ışık yeni geçtiyse bir önceki sayılır, ama ilk adımda geri gidilmez', () => {
  const s = T.Scanner(T.Model(D), { grace: 150 }); s.tick(); s.tick(); s.press(40); assert.equal(s.state.r, 1);
  const first = s.state.rows[1][0]; assert.deepEqual(s.press(10).item, first);
  const t = T.Scanner(T.Model(D), { grace: 150 }); t.tick(); t.tick(); t.press(400); assert.equal(t.state.r, 2);
});
test('silme: önce son kelime, yarım kelimede tek harf', () => {
  const s = T.Scanner(T.Model(D), {}); const del = (x) => x.value === 'sil';
  type(s, 'su istiyorum'); assert.equal(s.state.text, 'su istiyorum '); hit(s, del); assert.equal(s.state.text, 'su ');
  hit(s, (x) => x.type === 'harf' && x.value === 'v'); hit(s, del); assert.equal(s.state.text, 'su '); hit(s, del); assert.equal(s.state.text, '');
});
test('hazır cümle doğrudan söylenir, rakam sayfası açık kalır, uzun metin sınırda durur', () => {
  const s = T.Scanner(T.Model(D), { phrases: ['Evet', 'Ağrım var'] }); hit(s, (x) => x.value === 'cumle'); assert.equal(hit(s, (x) => x.value === 'Ağrım var').say, 'Ağrım var'); assert.equal(s.state.page, 'ana');
  hit(s, (x) => x.value === 'sayi'); hit(s, (x) => x.value === '1'); hit(s, (x) => x.value === '2'); assert.equal(s.state.text, '12'); assert.equal(s.state.page, 'sayi');
  for (let i = 0; i < 300; i++) hit(s, (x) => x.value === '3'); assert.equal(s.state.text.length, T.MAX_TEXT);
});
test('zil için geri alma: kaydedilen durum aynen döner', () => { const s = T.Scanner(T.Model(D), {}); s.tick(); const a = s.save(); s.press(); s.press(); assert.notEqual(s.save(), a); s.load(a); assert.equal(s.save(), a); });
test('öğrenme: söylenen yeni kelime sonra önerilir', () => { const m = T.Model(D); assert.ok(!m.words('şak').length); m.learn('şakir geldi', 2); assert.equal(m.words('şak')[0].w, 'şakir'); });
test('öğrenme kapalıyken söylenen cümle modele girmez', () => {
  for (const learn of [true, false]) { const m = T.Model(D), s = T.Scanner(m, { learn, mode: 'abc' }); type(s, 'şakir'); hit(s, (x) => x.value === 'soyle'); assert.equal(m.words('şak').length > 0, learn); }
});
test('tekrar söyle: ancak bir şey söylendikten sonra çıkar, son cümleyi aynen söyler', () => {
  const s = T.Scanner(T.Model(D), { phrases: ['Ağrım var'] }), is = (x) => x.value === 'tekrar'; assert.ok(!s.state.rows.flat().some(is)); hit(s, (x) => x.value === 'cumle'); hit(s, (x) => x.value === 'Ağrım var'); assert.equal(hit(s, is).say, 'Ağrım var'); assert.equal(s.state.text, '');
});
test('çevrimdışı kopya: listedeki her dosya depoda var, sayfanın kullandığı hiçbir dosya eksik değil', () => {
  const root = path.join(__dirname, '..'), sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8'), files = [...sw.match(/FILES = \[(.*?)\]/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  files.forEach((f) => assert.ok(fs.existsSync(path.join(root, f)), f)); [...fs.readFileSync(path.join(root, 'index.html'), 'utf8').matchAll(/(?:src|href)="(src\/[^"]+)"/g)].forEach((m) => assert.ok(files.includes(m[1]), m[1]));
});
test('hız: ortalama tepki / 0,65; refleks dışı ve eksik ölçüm atılır, sınırlar korunur', () => {
  assert.equal(T.speed([650, 650, 650, 650, 650]), 1000); assert.equal(T.speed([20, 650, 650, 650]), 1000); assert.equal(T.speed([650, NaN]), null); assert.equal(T.speed([120, 120, 120]), 400); assert.equal(T.speed([9000, 9000, 9000]), 4000);
});
test('ölçüm: deneme cümleleri derlemde yok; README tablosu bu koddan çıkan sayılarla aynı', () => {
  const set = new Set(D.map(T.clean)); C.forEach((s) => assert.ok(!set.has(T.clean(s)), s));
  const md = fs.readFileSync(path.join(__dirname, '..', 'README.md'), 'utf8').replaceAll(',', '.');
  O.run().forEach((x) => { assert.ok(md.includes((x.steps / C.length).toFixed(1)), x.name); assert.ok(md.includes((x.presses / C.length).toFixed(1)), x.name); });
});
test('güvenlik: ağ yok, dış kaynak yok, HTML enjeksiyon kapısı yok', () => {
  const at = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), html = at('index.html');
  assert.match(html, /default-src 'none'/); assert.match(html, /connect-src 'none'/); assert.doesNotMatch(html, /unsafe-inline|unsafe-eval|(src|href)="(https?:)?\/\/|\son\w+=/);
  const js = ['src/app.js', 'src/engine.js', 'src/corpus.js'].map(at).join('\n');
  assert.doesNotMatch(js, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function|fetch\(|XMLHttpRequest|WebSocket|sendBeacon/); assert.match(js, /localService/);
});
