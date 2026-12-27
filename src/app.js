/* Tek Tuş Yeter - arayüz. Metinler yalnızca textContent ile basılır; hiçbir şey cihazdan çıkmaz. */
(function () {
  'use strict';
  const T = window.Tarama, KEY = 'tek-tus-yeter', $ = (id) => document.getElementById(id);
  const PHRASES = ['Evet', 'Hayır', 'Yardım eder misin', 'Nefes almakta zorlanıyorum', 'Ağrım var', 'Su istiyorum', 'Tuvalete gitmem lazım', 'Pozisyonumu değiştir', 'Üşüdüm', 'Teşekkür ederim'];
  const DEFAULTS = { speed: 1000, mode: 'tahmin', hold: 0, sound: false, bell: true, learn: true, phrases: PHRASES, learned: [] };
  const GAP = 250, BELL_MS = 2000;
  const read = () => { // bozuk ya da elle değiştirilmiş kayıt sayfayı kırmasın
    const o = Object.assign({}, DEFAULTS); let x; try { x = JSON.parse(localStorage.getItem(KEY)); } catch { x = null; }
    if (!x || typeof x !== 'object') return o;
    const num = (v, a, b, d) => (Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d), list = (v, n, d) => (Array.isArray(v) ? v.filter((s) => typeof s === 'string').map((s) => s.slice(0, 200)).slice(-n) : d);
    o.speed = num(x.speed, 400, 4000, o.speed); o.hold = num(x.hold, 0, 800, 0); if (['tahmin', 'sabit', 'abc'].includes(x.mode)) o.mode = x.mode;
    ['sound', 'bell', 'learn'].forEach((k) => { if (typeof x[k] === 'boolean') o[k] = x[k]; });
    o.phrases = list(x.phrases, 16, PHRASES); if (!o.phrases.length) o.phrases = PHRASES; o.learned = list(x.learned, 300, []); return o;
  };
  const cfg = read(), save = () => { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch { /* depolama kapalı: ayarlar bu oturumluk */ } };
  let model, scan, running = false, timer = 0, stepAt = 0, downAt = 0, lastUp = 0, bellTimer = 0, holdTimer = 0, before = null, calib = null, voice = null, audio = null;

  function fresh() {
    model = T.Model(window.Derlem); if (cfg.learn) cfg.learned.forEach((s) => model.learn(s, 2));
    const text = scan ? scan.state.text : draft(), last = scan ? scan.state.last : ''; // ayar değişse de sayfa yenilense de yazılan durur
    scan = T.Scanner(model, { mode: cfg.mode, phrases: cfg.phrases, learn: cfg.learn, grace: Math.min(200, cfg.speed * 0.15) }); scan.state.text = text; scan.state.last = last; scan.build(); draw(true);
  }
  function draft() { try { return T.clean(sessionStorage.getItem(KEY) || '').slice(0, 190) + (/ $/.test(sessionStorage.getItem(KEY) || '') ? ' ' : ''); } catch { return ''; } }

  /* --- çizim --- */
  let drawn = null;
  function draw(rebuild) {
    const s = scan.state, board = $('board');
    if (rebuild || drawn !== s.rows) {
      board.replaceChildren(...s.rows.map((row) => { const d = document.createElement('div'); d.className = 'row'; row.forEach((x) => { const c = document.createElement('div'); c.className = 'cell' + (x.type === 'harf' ? (x.value === ' ' ? ' small' : '') : ' wide'); c.textContent = x.label; d.append(c); }); return d; }));
      drawn = s.rows;
    }
    [...board.children].forEach((d, r) => { d.classList.toggle('on', r === s.r && !s.paused); [...d.children].forEach((c, i) => c.classList.toggle('on', r === s.r && s.level === 'hucre' && i === s.c)); });
    $('text').textContent = s.text; try { sessionStorage.setItem(KEY, s.text); } catch { /* taslak bu sayfayla sınırlı kalır */ }
    $('hint').textContent = calib ? 'Pano beyaz yanınca dokun.' : !running ? 'Başlat’a bas, ışık gezmeye başlasın.' : s.paused ? 'Işık dinleniyor. Sürdürmek için dokun.' : s.level === 'satir' ? 'İstediğin satır yanınca dokun.' : 'İstediğin yanınca bir daha dokun.';
  }

  /* --- ses --- */
  function pickVoice() {
    if (!('speechSynthesis' in window)) { $('voice').textContent = 'Bu tarayıcı sesli okuyamıyor; cümle ekranda büyük yazılır.'; return; }
    // Yalnızca cihazdaki sesler: bazı tarayıcı sesleri metni sunucuya gönderir
    voice = speechSynthesis.getVoices().find((v) => v.localService && /^tr/i.test(v.lang)) || null;
    $('voice').textContent = voice ? 'Ses: ' + voice.name + ' (cihazın kendi sesi)' : 'Cihazda Türkçe ses bulunamadı. Cümle ekranda büyük yazılır; cihaz ayarlarından çevrimdışı Türkçe ses indirebilirsin.';
  }
  function speak(text, soft) {
    if (!voice) return; if (!soft || !speechSynthesis.speaking || speak.soft) speechSynthesis.cancel(); else return; // fısıltı, söylenen cümleyi kesmez
    const u = new SpeechSynthesisUtterance(text); u.voice = voice; u.lang = voice.lang; u.volume = soft ? 0.4 : 1; if (soft) u.rate = 1.4; speak.soft = !!soft; speechSynthesis.speak(u);
  }
  function ring() {
    if (!audio || audio.state !== 'running') return false;
    for (let i = 0; i < 6; i++) { const t = audio.currentTime + i * 0.35, o = audio.createOscillator(), g = audio.createGain(); o.type = 'square'; o.frequency.value = i % 2 ? 1500 : 2100; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32); o.connect(g).connect(audio.destination); o.start(t); o.stop(t + 0.34); }
    return true;
  }

  /* --- ışık --- */
  const whisper = () => { if (!cfg.sound || scan.state.paused) return; const s = scan.state, row = s.rows[s.r]; speak(s.level === 'hucre' ? row[s.c].label : row.slice(0, 3).map((x) => x.label).join(', '), true); };
  function arm() { clearTimeout(timer); stepAt = performance.now(); if (running) timer = setTimeout(() => { scan.tick(); draw(); whisper(); arm(); }, cfg.speed); }
  function start() {
    if (!audio) { try { audio = new (window.AudioContext || window.webkitAudioContext)(); } catch { audio = null; } } if (audio) audio.resume();
    running = true; document.body.classList.add('run'); $('go').textContent = 'Bitir'; scan.build(); draw(true); $('go').blur(); window.scrollTo(0, 0); arm(); whisper();
    if (navigator.wakeLock) navigator.wakeLock.request('screen').then((l) => { start.lock = l; if (!running) l.release(); }).catch(() => {});
  }
  function stop() { running = false; clearTimeout(timer); release(); document.body.classList.remove('run'); $('go').textContent = 'Başlat'; if (start.lock) { start.lock.release().catch(() => {}); start.lock = null; } if (calib) endCalib(); draw(); }

  function select(elapsed) {
    holdTimer = 0; const out = scan.press(elapsed);
    if (out && out.say) { speak(out.say); $('said').textContent = (voice ? 'Söylendi: ' : 'Diyor ki: ') + out.say; if (cfg.learn && out.item.value === 'soyle') { const s = T.clean(out.say); if (s) { cfg.learned = cfg.learned.concat(s).slice(-300); save(); } } }
    draw(); arm(); if (!(out && out.say)) whisper();
  }

  /* --- tek tuş --- */
  function press() {
    const now = performance.now(); if (downAt) return; downAt = now;
    if (calib) return calibPress(now);
    if (now - lastUp < GAP) return; // titremeden doğan ikinci dokunuş
    before = scan.save();
    const elapsed = now - stepAt; // süzgeç beklerken ışık yerinde durur, kişi gördüğünü seçer
    if (cfg.hold) { clearTimeout(timer); holdTimer = setTimeout(select, cfg.hold, elapsed); } else select(elapsed);
    if (cfg.bell) bellTimer = setTimeout(() => { scan.load(before); $('said').textContent = ring() ? 'Zil çaldı.' : 'Zil çalınamadı: bu tarayıcı ses vermiyor.'; draw(true); arm(); }, BELL_MS); // tutma başlarkenki seçimi geri alır
  }
  function release() { if (downAt) lastUp = performance.now(); downAt = 0; clearTimeout(bellTimer); if (holdTimer) { clearTimeout(holdTimer); holdTimer = 0; if (running) arm(); } }
  const control = (t) => t instanceof Element && t.closest('#go');
  document.addEventListener('keydown', (e) => {
    if (!running || e.ctrlKey || e.metaKey || e.altKey || e.key === 'Tab' || control(e.target)) return;
    if (e.key === 'Escape') { stop(); return; } e.preventDefault(); if (!e.repeat) press();
  });
  document.addEventListener('keyup', () => { if (running) release(); });
  document.addEventListener('pointerdown', (e) => { if (running && !control(e.target)) { e.preventDefault(); press(); } });
  ['pointerup', 'pointercancel'].forEach((n) => document.addEventListener(n, () => { if (running) release(); }));
  document.addEventListener('contextmenu', (e) => { if (running) e.preventDefault(); });
  window.addEventListener('blur', release);
  document.addEventListener('visibilitychange', () => { if (!running) return; if (document.hidden) { clearTimeout(timer); release(); } else arm(); });

  /* --- hız ölçümü --- */
  function beginCalib() { start(); clearTimeout(timer); calib = { times: [], at: 0, t: 0 }; draw(); nextFlash(); }
  function nextFlash() { calib.at = 0; $('stage').classList.remove('flash'); calib.t = setTimeout(() => { $('stage').classList.add('flash'); calib.at = performance.now(); }, 1000 + Math.random() * 1800); }
  function calibPress(now) {
    if (!calib.at) return; calib.times.push(now - calib.at); if (calib.times.length < 5) return nextFlash();
    const v = T.speed(calib.times); if (v) { cfg.speed = v; save(); }
    $('cal-o').textContent = v ? 'Önerilen adım: ' + (v / 1000).toLocaleString('tr') + ' saniye. Zor gelirse yavaşlat.' : 'Ölçüm yeterli olmadı, yeniden dene.'; endCalib(); stop(); sync(); fresh();
  }
  function endCalib() { clearTimeout(calib.t); calib = null; $('stage').classList.remove('flash'); }

  /* --- ayarlar --- */
  function sync() {
    $('speed').value = cfg.speed; $('speed-o').textContent = (cfg.speed / 1000).toLocaleString('tr') + ' sn'; $('hold').value = cfg.hold; $('hold-o').textContent = cfg.hold ? (cfg.hold / 1000).toLocaleString('tr') + ' sn' : 'kapalı';
    $('mode').value = cfg.mode; ['sound', 'bell', 'learn'].forEach((k) => { $(k).checked = cfg[k]; });
  }
  $('go').addEventListener('click', () => (running ? stop() : start())); $('cal').addEventListener('click', beginCalib);
  ['speed', 'hold'].forEach((k) => $(k).addEventListener('input', () => { cfg[k] = Number($(k).value); save(); sync(); fresh(); }));
  $('mode').addEventListener('change', () => { cfg.mode = $('mode').value; save(); fresh(); });
  ['sound', 'bell', 'learn'].forEach((k) => $(k).addEventListener('change', () => { cfg[k] = $(k).checked; save(); if (k === 'learn') fresh(); }));
  $('forget').addEventListener('click', () => { cfg.learned = []; save(); fresh(); $('msg').textContent = 'Öğrenilen cümleler silindi.'; });
  $('phrases').value = cfg.phrases.join('\n');
  $('phrases').addEventListener('input', () => { const p = $('phrases').value.split('\n').map((s) => s.trim()).filter(Boolean).slice(0, 16); cfg.phrases = p.length ? p : PHRASES; save(); fresh(); $('msg').textContent = p.length ? '' : 'Liste boş kaldı, başlangıç cümleleri kullanılacak.'; });
  pickVoice(); if ('speechSynthesis' in window) speechSynthesis.addEventListener('voiceschanged', pickVoice);
  sync(); fresh();
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').catch(() => {}); // çevrimdışı açılış
})();
