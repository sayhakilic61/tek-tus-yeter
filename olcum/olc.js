'use strict';
const T = require('../src/engine.js'), D = require('../src/corpus.js'), C = require('./deneme-cumleleri.js');
const names = { abc: 'Alfabetik pano', sabit: 'Sık harf önde + kelime', tahmin: 'Tahminli pano' }, chars = C.reduce((n, s) => n + s.length, 0);
function run() {
  const m = T.Model(D);
  return Object.keys(names).map((mode) => { const t = C.map((s) => T.cost(m, s, mode)); return { mode, name: names[mode], steps: t.reduce((a, x) => a + x.steps, 0), presses: t.reduce((a, x) => a + x.presses, 0) }; });
}
module.exports = { run, chars };
if (require.main === module) {
  console.log(`${C.length} cümle, ${chars} karakter, başlangıç derlemi ${D.length} cümle\n`);
  console.log('| Pano | Cümle başına adım | Cümle başına basış |\n|---|---|---|');
  run().forEach((x) => console.log(`| ${x.name} | ${(x.steps / C.length).toFixed(1)} | ${(x.presses / C.length).toFixed(1)} |`));
}
