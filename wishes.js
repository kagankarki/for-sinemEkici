// =====================================================
//  II · 12 DİLEK
//  21 Aralık'ta 12 dilek yazılır → mühürlenip karışır, bir daha okunamaz.
//  Ertesi günden itibaren her gün istemediği bir dileği yakar (alev → kül).
//  11 dilek yanınca kalan son dilek açılır (21 Aralık'ta yazılırsa: 1 Ocak).
//  Kayıt: Firestore → wishes/sinem
//  Deneme: adresin sonuna ?test ekle (kayıt bu tarayıcıda, günler atlatılabilir).
// =====================================================

const SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
const COUNT = 12, BURNS = COUNT - 1;
const DAY = 86400000, TR = 3 * 3600000;      // Türkiye saati: UTC+3
const OPEN_DAY = 20808;                       // 21 Aralık 2026
const TEST = new URLSearchParams(location.search).has('test');

let shift = TEST ? Number(localStorage.getItem('w_shift') || 0) : 0;
const nowMs = () => Date.now() + shift * DAY;
const today = () => Math.floor((nowMs() + TR) / DAY);
const dayStart = d => d * DAY - TR;           // o günün Türkiye gece yarısı
const fmtDay = d => new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', timeZone: 'Europe/Istanbul' })
  .format(new Date(dayStart(d) + 12 * 3600000));

const $ = (s, c = document) => c.querySelector(s);
const $$ = (s, c = document) => [...c.querySelectorAll(s)];
const wait = ms => new Promise(r => setTimeout(r, ms));
const rand = (a, b) => a + Math.random() * (b - a);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sfx = () => window.SITE_SFX || {};
const lite = matchMedia('(max-width: 800px), (pointer: coarse)').matches;

function shuffled(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const r = new Uint32Array(1); crypto.getRandomValues(r);
    const j = r[0] % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/* ---------------- kayıt: Firestore (gerçek) / tarayıcı (test) ---------------- */
const local = {
  async load() { const s = localStorage.getItem('w_test_state'); return s ? JSON.parse(s) : null; },
  async seal(st) { if (await local.load()) throw new Error('exists'); localStorage.setItem('w_test_state', JSON.stringify(st)); },
  async burn(st) { localStorage.setItem('w_test_state', JSON.stringify(st)); },
};

let F = null, ref = null;
async function connect() {
  if (ref) return;
  const cfg = window.FIREBASE_CONFIG;
  if (!cfg) throw new Error('nocfg');
  const [appMod, fsMod] = await Promise.all([import(SDK + 'firebase-app.js'), import(SDK + 'firebase-firestore.js')]);
  F = fsMod;
  const app = appMod.getApps().length ? appMod.getApp() : appMod.initializeApp(cfg);   // oyunla aynı uygulama
  ref = F.doc(F.getFirestore(app), 'wishes', 'sinem');
}
const cloud = {
  async load() { await connect(); const s = await F.getDoc(ref); return s.exists() ? s.data() : null; },
  async seal(st) {
    await connect();
    await F.runTransaction(F.getFirestore(), async tx => {
      const cur = await tx.get(ref);
      if (cur.exists()) throw new Error('exists');       // iki kez mühürlenmesin
      tx.set(ref, { ...st, createdAt: F.serverTimestamp() });
    });
  },
  async burn(st) { await connect(); await F.updateDoc(ref, { burned: st.burned, days: st.days }); },
};
const api = TEST ? local : cloud;

/* ---------------- durum ---------------- */
const root = $('#wishes'), body = $('#wBody'), modal = $('#wModal'), toastEl = $('#wToast'), sub2 = $('#ch-sub2');
let state = null, busy = false;

function phase(st) {
  const d = today();
  if (!st) return d < OPEN_DAY ? 'locked' : 'write';
  if (st.burned.length >= BURNS) return 'final';
  const last = st.days.length ? st.days[st.days.length - 1] : st.sealedDay;
  return d > last ? 'burn' : 'wait';
}

const SUBS = { locked: '21 Aralık’ta açılıyor', write: 'bu gece 12 dileğini yaz', burn: 'bugün yakılacak bir dilek var', final: 'son dilek açıldı' };
function updateSub(ph) {
  if (!sub2 || !ph) return;
  sub2.textContent = ph === 'wait' ? `bugünlük yandı · ${COUNT - state.burned.length} dilek kaldı` : SUBS[ph];
}

async function refresh() {
  body.innerHTML = '<p class="w-loading">dilek defteri açılıyor…</p>';
  try { state = await api.load(); }
  catch (e) { renderError(e); return; }
  render();
}

function render() {
  const ph = phase(state);
  updateSub(ph);
  if (ph === 'locked') renderLocked();
  else if (ph === 'write') renderWrite();
  else if (ph === 'final') renderFinal();
  else renderSlips(ph);
  tickCountdowns();
  if (TEST) $('#wTestDay').textContent = fmtDay(today());
}

/* ---------------- görünümler ---------------- */
function renderError(e) {
  body.innerHTML = `
    <div class="w-intro w-err">
      <p class="w-kicker">bir sorun var</p>
      <h2>${e && e.message === 'nocfg' ? 'Dilek defteri henüz bağlanmadı' : 'Bağlanılamadı'}</h2>
      <p class="w-lead">${e && e.message === 'nocfg' ? 'Firebase ayarı eksik.' : 'İnternet bağlantını kontrol edip tekrar dene.'}</p>
      <div class="w-actions center"><button class="w-btn" type="button" id="wRetry">Tekrar dene</button></div>
    </div>`;
  $('#wRetry').addEventListener('click', refresh);
}

function renderLocked() {
  body.innerHTML = `
    <div class="w-intro">
      <p class="w-kicker">kapılar henüz kapalı</p>
      <h2>21 Aralık’ta açılıyor</h2>
      <p class="w-lead">O gece 12 dilek yazacaksın. Sonra karışacaklar ve bir daha hiçbirini okuyamayacaksın…</p>
      <p class="w-count" data-countdown="${dayStart(OPEN_DAY)}"></p>
    </div>`;
}

function renderWrite() {
  let draft = [];
  try { draft = JSON.parse(localStorage.getItem('w_draft') || '[]'); } catch (e) { /* boş taslak */ }
  body.innerHTML = `
    <div class="w-intro">
      <p class="w-kicker">dilek gecesi</p>
      <h2>12 dileğini yaz</h2>
      <p class="w-lead">Mühürlediğin an karışacaklar ve bir daha hiçbirini okuyamayacaksın.
        Her gün istemediğin birini yakacaksın. Yanmadan kalan son dilek, en sonunda açılacak.</p>
    </div>
    <div class="w-grid write">${Array.from({ length: COUNT }, (_, i) => `
      <label class="paper" style="--i:${i}">
        <span class="paper-face">
          <span class="paper-no">${i + 1}</span>
          <textarea maxlength="280" rows="3" placeholder="dilek ${i + 1}…">${esc(draft[i] || '')}</textarea>
        </span>
        <span class="paper-back"><i class="seal"></i></span>
      </label>`).join('')}
    </div>
    <div class="w-actions center" id="wSealBar">
      <span class="w-progress"><b>0</b> / 12</span>
      <button class="w-btn big" type="button" id="wSeal" disabled>Mühürle ve karıştır</button>
    </div>`;
  const tas = $$('textarea', body);
  const grow = t => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; };
  const upd = () => {
    const vals = tas.map(t => t.value);
    localStorage.setItem('w_draft', JSON.stringify(vals));
    const n = vals.filter(v => v.trim()).length;
    $('.w-progress b', body).textContent = n;
    $('#wSeal').disabled = n < COUNT;
  };
  tas.forEach(t => { t.addEventListener('input', () => { grow(t); upd(); }); grow(t); });
  upd();
  $('#wSeal').addEventListener('click', () => seal(tas));
}

function renderSlips(ph) {
  const left = COUNT - state.burned.length;
  const can = ph === 'burn';
  const lead = can
    ? 'İstemediğin dileği seç. Alev alacak, küle dönecek ve rüzgâr onu savuracak.'
    : (state.days.length ? 'Bugünün dileği küle döndü.' : 'Dileklerin mühürlendi ve karıştı.') + ' Yarın yeniden gel.';
  body.innerHTML = `
    <div class="w-intro">
      <p class="w-kicker">${left} dilek kaldı</p>
      <h2>${can ? 'Bugün birini yak' : 'Bugünlük bu kadar'}</h2>
      <p class="w-lead">${lead}</p>
      ${can ? '' : `<p class="w-count" data-countdown="${dayStart(today() + 1)}"></p>`}
    </div>
    <div class="w-grid slips ${can ? 'can' : ''}">${Array.from({ length: COUNT }, (_, i) => {
      const bi = state.burned.indexOf(i);
      if (bi >= 0) return `<div class="slip ashed" style="--i:${i}"><span class="ash-mark"></span><small>${fmtDay(state.days[bi])}</small></div>`;
      return `<button class="slip" type="button" style="--i:${i}" data-i="${i}" ${can ? '' : 'disabled'} aria-label="Mühürlü dilek">
        <span class="slip-paper"><i class="seal"></i><span class="char"></span></span></button>`;
    }).join('')}</div>`;
  if (can) $$('.slip[data-i]', body).forEach(b => b.addEventListener('click', () => burn(b)));
}

function renderFinal() {
  const last = [...Array(COUNT).keys()].find(i => !state.burned.includes(i));
  body.innerHTML = `
    <div class="w-final">
      <p class="w-kicker">${BURNS} dilek küle döndü</p>
      <div class="ash-row">${state.burned.map(() => '<i></i>').join('')}</div>
      <div class="scroll-open"><i class="seal"></i><p class="final-text">${esc((state.texts || [])[last] || '')}</p></div>
      <h2>Bu dilek yanmadı.</h2>
      <p class="w-lead">Çünkü gerçek olacak. Yeni yılın ilk dileği, senin dileğin.</p>
    </div>`;
  requestAnimationFrame(() => requestAnimationFrame(() => {
    $('.w-final', body).classList.add('open');
    const r = $('.scroll-open', body).getBoundingClientRect();
    setTimeout(() => { for (let k = 0; k < 90; k++) fx.spark(rand(r.left, r.right), rand(r.top, r.bottom)); }, 1400);
  }));
  sfx().sunrise?.();
}

/* ---------------- mühürle ---------------- */
async function seal(tas) {
  if (busy) return;
  const texts = tas.map(t => t.value.trim());
  if (texts.some(t => !t)) return;
  if (!(await confirmBox('Emin misin? Mühürlediğin an dilekler karışacak ve bir daha hiçbirini okuyamayacaksın.', 'Mühürle'))) return;
  busy = true;
  const st = { texts: shuffled(texts), burned: [], days: [], sealedDay: today() };
  try { await api.seal(st); }
  catch (e) {
    busy = false;
    if (e && e.message === 'exists') { toast('Dileklerin zaten mühürlenmiş.'); refresh(); }
    else toast('Kaydedilemedi. İnternetini kontrol edip tekrar dene.');
    return;
  }
  localStorage.removeItem('w_draft');
  tas.forEach(t => t.blur());
  $('#wSealBar').style.opacity = 0;
  sfx().freeze?.();
  const cards = $$('.paper', body);
  cards.forEach((c, i) => setTimeout(() => c.classList.add('flip'), i * 70));
  await wait(1000 + COUNT * 70);
  tas.forEach(t => { t.value = ''; });          // yazılar sayfadan da silinir
  await shuffleAnim(cards);
  state = st;
  busy = false;
  render();
  toast('Dileklerin mühürlendi. İlkini yarın yakacaksın.');
}

async function shuffleAnim(cards) {
  for (let round = 0; round < 3; round++) {
    cards.forEach(c => { c.style.transform = ''; });
    const rects = cards.map(c => c.getBoundingClientRect());
    const perm = shuffled([...rects.keys()]);
    cards.forEach((c, i) => {
      const a = rects[i], b = rects[perm[i]];
      c.style.transform = `translate(${b.left - a.left}px, ${b.top - a.top}px) rotateY(180deg) rotate(${rand(-7, 7)}deg)`;
    });
    sfx().crackle?.();
    await wait(700);
  }
}

/* ---------------- yak ---------------- */
async function burn(btn) {
  if (busy || phase(state) !== 'burn') return;
  const i = Number(btn.dataset.i);
  btn.classList.add('picked');
  if (!(await confirmBox('Bu dileği yakmak istediğine emin misin? Geri dönüşü yok.', 'Yak'))) {
    btn.classList.remove('picked');
    return;
  }
  busy = true;
  const next = { ...state, burned: [...state.burned, i], days: [...state.days, today()] };
  try { await api.burn(next); }
  catch (e) { busy = false; btn.classList.remove('picked'); toast('Kaydedilemedi. Tekrar dene.'); return; }
  await burnAnim(btn);
  state = next;
  busy = false;
  if (phase(state) === 'final') { await wait(500); }
  render();
}

function burnAnim(btn) {
  return new Promise(res => {
    const paper = $('.slip-paper', btn);
    btn.classList.add('burning');
    sfx().ignite?.();
    const dur = 2800, t0 = performance.now();
    const step = now => {
      const b = Math.min(1, (now - t0) / dur);
      const e = 1 - Math.pow(1 - b, 1.4);
      paper.style.setProperty('--b', e.toFixed(4));
      const r = paper.getBoundingClientRect();
      const fy = r.bottom - e * r.height;
      for (let k = 0; k < (lite ? 3 : 6); k++) fx.flame(rand(r.left + 4, r.right - 4), fy + rand(-4, 8));
      if (Math.random() < 0.6) fx.ember(rand(r.left, r.right), fy);
      for (let k = 0; k < (lite ? 2 : 3); k++) fx.ash(rand(r.left, r.right), fy + rand(0, 12));
      if (Math.random() < 0.12) sfx().crackle?.();
      if (b < 1) requestAnimationFrame(step);
      else {
        for (let k = 0; k < (lite ? 30 : 60); k++) fx.ash(rand(r.left, r.right), rand(r.top, r.bottom), true);
        btn.classList.add('gone');
        setTimeout(res, 1100);
      }
    };
    requestAnimationFrame(step);
  });
}

/* ---------------- alev, kıvılcım, kül ---------------- */
const fx = (() => {
  const cv = $('#wfx'), cx = cv.getContext('2d');
  let ps = [], running = false, dpr = 1;
  const size = () => {
    dpr = Math.min(devicePixelRatio || 1, lite ? 1.5 : 2);
    cv.width = Math.round(innerWidth * dpr); cv.height = Math.round(innerHeight * dpr);
  };
  addEventListener('resize', size); size();
  const add = p => { ps.push(p); if (!running) { running = true; requestAnimationFrame(loop); } };
  function loop() {
    cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cx.clearRect(0, 0, innerWidth, innerHeight);
    for (let i = ps.length - 1; i >= 0; i--) {
      const p = ps[i];
      p.life -= p.decay;
      if (p.life <= 0) { ps.splice(i, 1); continue; }
      p.vx += p.ax; p.vy += p.ay; p.x += p.vx; p.y += p.vy; p.rot += p.vr;
      draw(p);
    }
    cx.globalCompositeOperation = 'source-over';
    if (ps.length) requestAnimationFrame(loop);
    else { running = false; cx.clearRect(0, 0, innerWidth, innerHeight); }
  }
  function draw(p) {
    if (p.k === 'flame') {
      cx.globalCompositeOperation = 'lighter';
      const r = p.r * (0.5 + p.life * 0.7);
      const g = cx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
      g.addColorStop(0, `rgba(255,${(150 + 100 * p.life) | 0},${(60 + 80 * p.life) | 0},${p.life * 0.9})`);
      g.addColorStop(0.45, `rgba(255,90,20,${p.life * 0.5})`);
      g.addColorStop(1, 'rgba(180,20,0,0)');
      cx.fillStyle = g; cx.fillRect(p.x - r, p.y - r, r * 2, r * 2);
    } else if (p.k === 'ember' || p.k === 'spark') {
      cx.globalCompositeOperation = 'lighter';
      cx.fillStyle = p.k === 'spark' ? `rgba(255,220,150,${p.life})` : `rgba(255,${(140 + 90 * p.life) | 0},70,${p.life})`;
      cx.beginPath(); cx.arc(p.x, p.y, p.r, 0, Math.PI * 2); cx.fill();
    } else {
      cx.globalCompositeOperation = 'source-over';
      cx.save();
      cx.translate(p.x, p.y); cx.rotate(p.rot);
      cx.scale(1, Math.abs(Math.cos(p.rot * 1.7)) * 0.8 + 0.2);
      cx.fillStyle = `rgba(${p.c},${p.c - 6},${p.c - 10},${Math.min(1, p.life * 1.2) * 0.85})`;
      cx.fillRect(-p.r, -p.r * 0.6, p.r * 2, p.r * 1.2);
      if (p.glow > 0) { cx.fillStyle = `rgba(255,120,40,${p.glow * p.life})`; cx.fillRect(-p.r * 0.5, -p.r * 0.3, p.r, p.r * 0.6); p.glow -= 0.02; }
      cx.restore();
    }
  }
  return {
    flame: (x, y) => add({ k: 'flame', x, y, vx: rand(-0.3, 0.3), vy: rand(-1.8, -0.6), ax: 0, ay: -0.03, r: rand(8, 20), life: 1, decay: rand(0.03, 0.05), rot: 0, vr: 0 }),
    ember: (x, y) => add({ k: 'ember', x, y, vx: rand(-0.7, 0.7), vy: rand(-2.6, -1), ax: rand(-0.02, 0.02), ay: -0.01, r: rand(0.8, 2), life: 1, decay: rand(0.01, 0.02), rot: 0, vr: 0 }),
    // kül: rüzgârla sağa ve yukarı savrulur
    ash: (x, y, gust) => add({ k: 'ash', x, y, vx: rand(0.2, gust ? 3 : 1.6), vy: rand(gust ? -2.4 : -1.4, -0.2), ax: rand(0.01, 0.05), ay: rand(-0.015, 0.004),
      r: rand(1.5, gust ? 5 : 4), life: 1, decay: rand(0.005, 0.011), rot: rand(0, 6.28), vr: rand(-0.15, 0.15), c: rand(45, 115) | 0, glow: Math.random() < 0.4 ? 0.8 : 0 }),
    spark: (x, y) => add({ k: 'spark', x, y, vx: rand(-1.2, 1.2), vy: rand(-2.2, -0.2), ax: 0, ay: 0.02, r: rand(0.8, 2.2), life: 1, decay: rand(0.006, 0.014), rot: 0, vr: 0 }),
  };
})();

/* ---------------- onay kutusu, bildirim, geri sayım ---------------- */
function confirmBox(text, yesLabel) {
  return new Promise(res => {
    $('#wModalText').textContent = text;
    const y = $('[data-yes]', modal), n = $('[data-no]', modal);
    y.textContent = yesLabel;
    modal.classList.add('show');
    const done = v => { modal.classList.remove('show'); y.onclick = n.onclick = null; res(v); };
    y.onclick = () => done(true);
    n.onclick = () => done(false);
  });
}

let toastT = 0;
function toast(text) {
  toastEl.textContent = text;
  toastEl.classList.add('show');
  clearTimeout(toastT);
  toastT = setTimeout(() => toastEl.classList.remove('show'), 3600);
}

function tickCountdowns() {
  let expired = false;
  $$('[data-countdown]', body).forEach(el => {
    const ms = Number(el.dataset.countdown) - nowMs();
    if (ms <= 0) { expired = true; return; }
    const h = (ms / 3600000) | 0, m = ((ms % 3600000) / 60000) | 0, s = ((ms % 60000) / 1000) | 0;
    const pad = v => String(v).padStart(2, '0');
    el.textContent = (h >= 24 ? `${(h / 24) | 0} gün ` : '') + `${pad(h % 24)}:${pad(m)}:${pad(s)}`;
  });
  if (expired && !busy) render();
}
setInterval(() => { if (root.classList.contains('open')) tickCountdowns(); }, 1000);

/* ---------------- aç / kapat ---------------- */
addEventListener('part2:open', () => {
  root.classList.add('open');
  root.setAttribute('aria-hidden', 'false');
  root.scrollTop = 0;
  refresh();
});
$('.w-back', root).addEventListener('click', () => {
  if (busy) return;
  root.classList.remove('open');
  root.setAttribute('aria-hidden', 'true');
  dispatchEvent(new CustomEvent('part2:close'));
});

/* ---------------- test modu ---------------- */
if (TEST) {
  const bar = $('.w-test', root);
  bar.hidden = false;
  $('#wTestDay').textContent = fmtDay(today());
  bar.addEventListener('click', e => {
    const t = e.target.dataset.t;
    if (!t || busy) return;
    if (t === 'next') shift++;
    if (t === 'reset') { shift = 0; localStorage.removeItem('w_test_state'); localStorage.removeItem('w_draft'); }
    localStorage.setItem('w_shift', shift);
    refresh();
  });
}

// seçim ekranındaki alt yazı için durumu önceden yükle
api.load().then(s => { state = s; updateSub(phase(s)); }).catch(() => {});
