// =====================================================
//  III · İBRE — iki kişilik çevrimiçi fikir oyunu
//  İki kişi "Hazırım" der → tur başlar. Her tur sıradaki konudan rastgele
//  hazır bir soru gelir (6 konu, sonra başa döner). İkisi de aynı anda kendi
//  ibresini ayarlayıp kilitler; ikisi kilitleyince iki ibre birlikte açılır
//  ve aradaki fark "uyum" olarak yazılır.
//  Sorular: ibre-sorular.csv · Oyun durumu: Firestore → game/room (+ chat)
// =====================================================

import { createTyping, fitKeyboard } from './typing.js?v=16';
import { createReactions } from './reactions.js?v=16';

const SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
const QURL = 'ibre-sorular.csv';
const $ = (s, c = document) => c.querySelector(s);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const rand = (a, b) => a + Math.random() * (b - a);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sfx = () => window.SITE_SFX || {};
const TAU = Math.PI * 2;

const NAMES = { kagan: 'Kağan', sinem: 'Sinem' };
const COL = { kagan: '#2f6690', sinem: '#c0304f' };
const other = k => (k === 'kagan' ? 'sinem' : 'kagan');
const fresh = () => ({
  phase: 'lobby', round: 0, card: null, used: [], sum: 0, played: 0, last: null,
  picks: { kagan: { v: 50, locked: false }, sinem: { v: 50, locked: false } },
  players: { kagan: { ready: false }, sinem: { ready: false } },
});
const verdict = u => (u >= 90 ? ['Aynı kafa!', 'Bu konuda tıpatıp aynı düşünüyorsunuz 💘']
  : u >= 70 ? ['Çok yakınsınız', 'Ufak bir fark var, o kadar.']
  : u >= 45 ? ['Ortası bulunur', 'Biraz konuşursanız anlaşırsınız.']
  : u >= 20 ? ['Bu konu tartışılır', 'Burada fikirleriniz epey ayrılıyor 😅']
  : ['Zıt kutuplar!', 'Bunu bir kahve eşliğinde konuşmanız lazım 😄']);

/* ---------------- sorular (CSV) ---------------- */
let TOPICS = null, QSET = 0;   // QSET: soru listesinin özeti; liste değişince sorulmuşlar sıfırlanır
function parseCSV(text) {
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') { row.push(f); f = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(f); f = '';
      if (row.some(x => x !== '')) rows.push(row);
      row = [];
    } else f += ch;
  }
  row.push(f);
  if (row.some(x => x !== '')) rows.push(row);
  return rows;
}
async function loadQuestions() {
  if (TOPICS) return TOPICS;
  const res = await fetch(QURL, { cache: 'no-cache' });
  if (!res.ok) throw new Error('csv');
  const rows = parseCSV((await res.text()).replace(/^\uFEFF/, ''));
  const head = rows.shift().map(h => h.trim());
  const col = k => head.indexOf(k);
  const map = new Map();
  for (const r of rows) {
    const name = (r[col('konu')] || '').trim(), soru = (r[col('soru')] || '').trim();
    if (!name || !soru) continue;
    if (!map.has(name)) map.set(name, { name, icon: (r[col('ikon')] || '').trim(), sol: (r[col('sol')] || '').trim(), sag: (r[col('sag')] || '').trim(), qs: [] });
    map.get(name).qs.push(soru);
  }
  TOPICS = [...map.values()];
  QSET = 0;
  for (const ch of TOPICS.flatMap(T => T.qs).join('|')) QSET = (QSET * 31 + ch.codePointAt(0)) >>> 0;
  return TOPICS;
}

/* ---------------- Firebase ---------------- */
let F = null, db = null, ref = null, chatCol = null;
async function connect() {
  if (ref) return;
  const cfg = window.FIREBASE_CONFIG;
  if (!cfg) throw new Error('nocfg');
  const [A, FS] = await Promise.all([import(SDK + 'firebase-app.js'), import(SDK + 'firebase-firestore.js')]);
  F = FS;
  const app = A.getApps().length ? A.getApp() : A.initializeApp(cfg);
  db = F.getFirestore(app);
  ref = F.doc(db, 'game', 'room');
  chatCol = F.collection(db, 'game', 'room', 'chat');
}

/* ---------------- durum ---------------- */
const root = $('#game'), panel = $('#gPanel'), cv = $('#gDial'), cx2 = cv.getContext('2d');
const chatEl = $('#gChat'), msgsEl = $('#gMsgs'), input = $('#gInput');
let me = localStorage.getItem('g_me');
if (!NAMES[me]) me = null;
let G = null, prevPhase = null, lastRound = -1, lastKey = '', busy = { start: false, reveal: false }, isOpen = false;
let unsubRoom = null, unsubChat = null;

const bothReady = d => d?.players?.kagan?.ready && d?.players?.sinem?.ready;
const bothLocked = d => d?.picks?.kagan?.locked && d?.picks?.sinem?.locked;
const myPick = () => G?.picks?.[me] || {};
const ptPick = () => G?.picks?.[other(me)] || {};

async function act(fn) {
  try { await fn(); } catch (e) { flash('Bağlantı sorunu, tekrar dene.'); }
}

function onRoom() {
  if (G.phase === 'lobby' && bothReady(G)) tryStart();
  if (G.phase === 'play' && bothLocked(G)) tryReveal();
  if (G.round !== lastRound) {                 // yeni tur: ibrem ortadan başlar
    lastRound = G.round;
    myT = myPick().v ?? 50;
    ptD = 50;
  }
  if (G.phase === 'reveal') {
    myT = myPick().v ?? myT;
    ptT = ptPick().v ?? 50;
    if (prevPhase === 'play') {
      ptD = 50;                                // karşı ibre ortadan savrularak açılır
      const u = G.last?.uyum ?? 0;
      if (u >= 90) { sfx().sunrise?.(); setTimeout(burst, 800); } else sfx().crackle?.();
    }
  }
  const ended = G.phase === 'done';
  if (ended && prevPhase === 'reveal') sfx().sunrise?.();
  if (root.classList.contains('ended') !== ended) { root.classList.toggle('ended', ended); if (!ended) sizeDial(); }
  prevPhase = G.phase;
  $('#gScore').textContent = ended ? 'Bitti 🎉' : G.played ? `Tur ${G.round}/${total()} · ortalama uyum %${Math.round(G.sum / G.played)}` : (G.round ? `Tur ${G.round}` : '');
  $('#gLabL').textContent = G.card?.sol || '';
  $('#gLabR').textContent = G.card?.sag || '';
  cv.classList.toggle('drag', canDrag());
  renderPanel();
}

async function tryStart() {
  if (busy.start) return;
  busy.start = true;
  try {
    await loadQuestions();
    await F.runTransaction(db, async tx => {
      const d = (await tx.get(ref)).data();
      if (!d || d.phase !== 'lobby' || !bothReady(d)) return;
      tx.update(ref, newRound(d));
    });
  } catch (e) { if (e && e.message === 'csv') flash('Sorular yüklenemedi.'); }
  busy.start = false;
}
// Yeni soru seti gelince sayaçlar sıfırdan başlar, eski set "past" içinde özet olarak kalır.
const total = () => TOPICS.reduce((a, T) => a + T.qs.length, 0);
const archive = d => [...(d.past || []), ...(d.played ? [{ played: d.played, sum: d.sum || 0 }] : [])];
const finished = d => d.qset === QSET && ((d.used || []).length >= total() || (d.played || 0) >= total());
function newRound(d) {
  if (finished(d)) return { phase: 'done' };                    // sorular bitti: başa sarma, istatistiği göster
  const same = d.qset === QSET, used = same ? d.used || [] : [], round = (same ? d.round || 0 : 0) + 1;
  const left = t => TOPICS[t].qs.map((_, i) => i).filter(i => !used.includes(`${t}-${i}`));
  let t = (round - 1) % TOPICS.length;
  while (!left(t).length) t = (t + 1) % TOPICS.length;          // sorusu biten konuyu atla
  const T = TOPICS[t], pool = left(t), q = pool[(Math.random() * pool.length) | 0];
  return {
    ...(same ? {} : { sum: 0, played: 0, log: {}, past: archive(d) }),
    phase: 'play', round, last: null, used: [...used, `${t}-${q}`], qset: QSET,
    card: { t, q, name: T.name, icon: T.icon, sol: T.sol, sag: T.sag, text: T.qs[q] },
    picks: { kagan: { v: 50, locked: false }, sinem: { v: 50, locked: false } },
  };
}
async function tryReveal() {
  if (busy.reveal) return;
  busy.reveal = true;
  try {
    await F.runTransaction(db, async tx => {
      const d = (await tx.get(ref)).data();
      if (!d || d.phase !== 'play' || !bothLocked(d)) return;
      const u = Math.round(100 - Math.abs(d.picks.kagan.v - d.picks.sinem.v));
      const log = d.qset === QSET ? { log: { ...(d.log || {}), [`${d.card.t}-${d.card.q}`]: [Math.round(d.picks.kagan.v), Math.round(d.picks.sinem.v)] } } : {};   // istatistik için cevaplar
      tx.update(ref, { ...log, phase: 'reveal', last: { uyum: u }, sum: (d.sum || 0) + u, played: (d.played || 0) + 1 });
    });
  } catch (e) { /* diğer taraf açmış olabilir */ }
  busy.reveal = false;
}

/* ---------------- panel ---------------- */
function viewKey() {
  if (!me) return 'who';
  if (!G) return 'load';
  return [me, G.phase, G.round, !!myPick().locked, !!ptPick().locked, !!G.players?.kagan?.ready, !!G.players?.sinem?.ready, G.last?.uyum, G.played].join('|');
}
function renderPanel(force) {
  const k = viewKey();
  if (k === lastKey && !force) return;
  lastKey = k;
  let h;
  if (!me) h = whoView();
  else if (!G) h = '<p class="g-wait">oda hazırlanıyor…</p>';
  else if (G.phase === 'lobby') h = lobbyView();
  else if (G.phase === 'play') h = playView();
  else if (G.phase === 'done') h = doneView();
  else h = revealView();
  panel.innerHTML = h + (me && G && G.phase !== 'done' ? '<p class="g-foot"><button class="g-link" data-act="reset">oyunu sıfırla</button></p>' : '');
  updateCompose();
}
const dot = k => `<i class="g-dot" style="background:${COL[k]}"></i>`;
function topicBar() {
  const n = TOPICS ? TOPICS.length : 6, cur = G.card?.t ?? 0;
  const items = (TOPICS || []).map((T, i) => `<span class="${i === cur ? 'on' : ''}" title="${esc(T.name)}">${esc(T.icon || '•')}</span>`).join('');
  return `<div class="g-topics" aria-label="Konular">${items || '•'.repeat(n)}</div>`;
}
function card() {
  const c = G.card || {};
  return `<div class="g-card"><span class="g-tag">${esc(c.icon)} ${esc(c.name)}</span><p class="g-q">${esc(c.text)}</p>
    <div class="g-ends"><span>← ${esc(c.sol)}</span><span>${esc(c.sag)} →</span></div></div>`;
}
function whoView() {
  return `<h3>Sen kimsin?</h3><p class="g-lead">Bu cihazda hatırlanacak.</p>
    <div class="g-row"><button class="g-btn" data-act="me-kagan">${dot('kagan')} Kağan</button><button class="g-btn" data-act="me-sinem">${dot('sinem')} Sinem</button></div>`;
}
function lobbyView() {
  const p = G.players || {};
  const chip = k => `<span class="g-chip ${p[k]?.ready ? 'on' : ''}">${dot(k)}<b>${NAMES[k]}${k === me ? ' <em>(sen)</em>' : ''}</b><i>${p[k]?.ready ? 'hazır ✓' : 'bekleniyor…'}</i></span>`;
  return `<h3>Hazır mısınız?</h3>
    <p class="g-lead">Her turda farklı bir konudan bir soru gelir. İkiniz de aynı anda kendi ibrenizi ayarlayıp kilitlersiniz. İkiniz de kilitleyince iki ibre birlikte açılır.</p>
    <div class="g-chips">${chip('kagan')}${chip('sinem')}</div>
    <button class="g-btn big" data-act="ready">${p[me]?.ready ? 'Vazgeç' : 'Hazırım'}</button>
    <p class="g-small">${G.played ? `şimdiye kadar ${G.played} tur · ortalama uyum %${Math.round(G.sum / G.played)} · ` : ''}<button class="g-link" data-act="swap">ben ${NAMES[other(me)]}’ım</button></p>`;
}
function playView() {
  const mine = myPick(), pt = ptPick(), o = other(me);
  const ptLine = pt.locked ? `${NAMES[o]} kilitledi ✓` : `${NAMES[o]} düşünüyor<span class="g-dots"><i></i><i></i><i></i></span>`;
  return `${topicBar()}${card()}
    <p class="g-status"><span>${dot(me)} ${mine.locked ? 'kilitledin ✓' : 'ibreni sürükle'}</span><span>${dot(o)} ${ptLine}</span></p>
    <button class="g-btn big ${mine.locked ? 'ghost' : ''}" data-act="lock">${mine.locked ? 'Kilidi aç' : 'Kilitle'}</button>
    <p class="g-small">${NAMES[o]}’ın ibresi ikiniz de kilitleyince görünecek.</p>`;
}
function revealView() {
  const u = G.last?.uyum ?? 0, [t1, t2] = verdict(u);
  return `${topicBar()}${card()}
    <div class="g-result"><b>%${u}</b><span>uyum</span></div>
    <p class="g-verdict"><strong>${t1}</strong> ${t2}</p>
    <p class="g-status"><span>${dot('kagan')} Kağan</span><span>${dot('sinem')} Sinem</span></p>
    <button class="g-btn big" data-act="next">${finished(G) ? 'İstatistiğinizi görün' : 'Sonraki soru'}</button>`;
}
function doneView() {
  const n = G.played || 0, avg = a => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0), u = n ? Math.round((G.sum || 0) / n) : 0, isNew = G.qset !== QSET;
  const log = isNew ? [] : Object.entries(G.log || {}).map(([key, [k, s]]) => { const [t, q] = key.split('-'); return { t: +t, text: TOPICS[t]?.qs[q], k, s, u: 100 - Math.abs(k - s) }; }).filter(x => x.text);
  const [t1, t2] = u >= 85 ? ['Aynı kafasınız!', 'İbreleriniz neredeyse hep üst üste 💘'] : u >= 70 ? ['Çok uyumlusunuz', 'Ufak farklar var, o kadar.']
    : u >= 55 ? ['Ortası bulunur', 'Konuşacak güzel konularınız var.'] : ['Zıt kutuplar', 'Birbirini çeken cinsten 😄'];
  const topics = TOPICS.map((T, t) => { const q = log.filter(x => x.t === t); return { T, n: q.length, k: avg(q.map(x => x.k)), s: avg(q.map(x => x.s)), u: Math.round(avg(q.map(x => x.u))) }; }).filter(x => x.n);
  const by = [...log].sort((a, b) => a.u - b.u), far = by.slice(0, 5).filter(x => x.u < 70), near = by.slice(-3).reverse().filter(x => x.u >= 85);
  const li = x => `<li>${esc(TOPICS[x.t].icon)} ${esc(x.text)}<small>%${x.u} uyum · ${dot('kagan')} ${x.k} &nbsp; ${dot('sinem')} ${x.s}</small></li>`;
  const past = G.past || [], pn = past.reduce((a, p) => a + p.played, 0), ps = past.reduce((a, p) => a + p.sum, 0);
  return `<h3>Bütün sorular bitti 🎉</h3><p class="g-lead">Birlikte ${n} soru cevapladınız.</p>
    <div class="g-result"><b>%${u}</b><span>ortalama uyum</span></div>
    <p class="g-verdict"><strong>${t1}</strong> ${t2}</p>
    ${topics.length ? `<div class="s-box"><h4>Konu konu ibreleriniz</h4>${topics.map((x, i) => `<div class="s-topic"><p><span>${esc(x.T.icon)} ${esc(x.T.name)}</span><b>%${x.u} uyum</b></p>
      <div class="s-track" style="--i:${i}"><i style="left:${x.k}%;background:${COL.kagan}" title="Kağan"></i><i style="left:${x.s}%;background:${COL.sinem}" title="Sinem"></i></div>
      <p class="s-ends"><span>${esc(x.T.sol)}</span><span>${esc(x.T.sag)}</span></p></div>`).join('')}
      <p class="s-note">${dot('kagan')} Kağan &nbsp; ${dot('sinem')} Sinem · noktalar ortalamanız</p></div>` : ''}
    ${far.length ? `<div class="s-box"><h4>En ayrı düştüğünüz sorular</h4><ul>${far.map(li).join('')}</ul></div>` : ''}
    ${near.length ? `<div class="s-box"><h4>En uyumlu olduğunuz sorular</h4><ul>${near.map(li).join('')}</ul></div>` : ''}
    ${!isNew && log.length < n ? `<p class="g-small">${log.length ? `Döküm son ${log.length} cevaptan; daha` : 'Konu dökümü yok: daha'} önceki cevaplarınız tek tek kaydedilmemişti.</p>` : ''}
    ${pn ? `<p class="g-small">Önceki sorularda: ${pn} tur, ortalama uyum %${Math.round(ps / pn)}.</p>` : ''}
    <button class="g-btn big" data-act="${isNew ? 'next' : 'again'}">${isNew ? 'Yeni sorular geldi, başla' : 'Baştan oyna'}</button>`;
}

panel.addEventListener('click', e => {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const a = b.dataset.act;
  if (a === 'me-kagan' || a === 'me-sinem' || a === 'swap') {
    me = a === 'swap' ? other(me) : a.slice(3);
    localStorage.setItem('g_me', me);
    lastKey = ''; lastRound = -1;
    if (G) onRoom(); else renderPanel(true);
    return;
  }
  if (!G) return;
  if (a === 'ready') act(() => F.updateDoc(ref, { [`players.${me}.ready`]: !G.players?.[me]?.ready }));
  if (a === 'lock') {
    const lock = !myPick().locked;
    if (!lock && bothLocked(G)) return;
    act(() => F.updateDoc(ref, { [`picks.${me}.v`]: Math.round(myT * 10) / 10, [`picks.${me}.locked`]: lock }));
  }
  if (a === 'next') act(async () => {
    await loadQuestions();
    await F.runTransaction(db, async tx => {
      const d = (await tx.get(ref)).data();
      if (d && (d.phase === 'reveal' || (d.phase === 'done' && d.qset !== QSET))) tx.update(ref, newRound(d));
    });
  });
  if (a === 'again' && confirm('Aynı soruları baştan oynayalım mı? Bu oyunun sonucu özet olarak saklanır.')) act(() => F.setDoc(ref, { ...fresh(), qset: QSET, log: {}, past: archive(G) }));
  if (a === 'reset' && confirm('Oyunu sıfırlayalım mı? Puanlar ve sorular baştan başlar.')) act(() => F.setDoc(ref, fresh()));
});

/* ---------------- kadran ---------------- */
let W = 0, H = 0, dpr = 1, CX = 0, CY = 0, R = 0;
let myT = 50, myD = 50, ptT = 50, ptD = 50, dragging = false, raf = 0, sparks = [];
function sizeDial() {
  const box = cv.parentElement;
  W = box.clientWidth; H = Math.round(W * 0.56);
  dpr = Math.min(devicePixelRatio || 1, 2);
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  cv.style.height = H + 'px';
  CX = W / 2; CY = H * 0.94; R = Math.min(W * 0.46, H * 0.88);
}
const angOf = v => Math.PI * (1 + v / 100);
const pt = (v, r) => [CX + Math.cos(angOf(v)) * r, CY + Math.sin(angOf(v)) * r];
function drawNeedle(c, v, color, label) {
  const L = R * 0.82, [x, y] = pt(v, L);
  c.lineCap = 'round';
  c.strokeStyle = color; c.lineWidth = Math.max(3, R * 0.016);
  c.beginPath(); c.moveTo(CX, CY); c.lineTo(x, y); c.stroke();
  const r = Math.max(11, R * 0.055);
  c.beginPath(); c.arc(x, y, r, 0, TAU);
  c.fillStyle = color; c.fill();
  c.lineWidth = 2.5; c.strokeStyle = '#fff'; c.stroke();
  c.fillStyle = '#fff'; c.font = `600 ${r * 1.05}px system-ui, -apple-system, "Segoe UI", sans-serif`;
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(label, x, y + 0.5);
}
function drawDial() {
  const c = cx2;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, W, H);
  // yüz: beyaz, iki uca doğru çok hafif renk
  c.save();
  c.beginPath(); c.arc(CX, CY, R, Math.PI, 0); c.closePath();
  const g = c.createLinearGradient(CX - R, 0, CX + R, 0);
  g.addColorStop(0, '#eef4f9'); g.addColorStop(0.5, '#ffffff'); g.addColorStop(1, '#fbeef1');
  c.shadowColor = 'rgba(80, 40, 50, .10)'; c.shadowBlur = 28; c.shadowOffsetY = 8;
  c.fillStyle = g; c.fill();
  c.restore();
  c.lineWidth = 1.5; c.strokeStyle = '#e6dde0';
  c.beginPath(); c.arc(CX, CY, R, Math.PI, 0); c.closePath(); c.stroke();
  // çentikler ve orta çizgi
  c.strokeStyle = '#d8ced1'; c.lineWidth = 1.2;
  for (let v = 0; v <= 100; v += 5) {
    const [x0, y0] = pt(v, v % 25 === 0 ? R * 0.9 : R * 0.94), [x1, y1] = pt(v, R * 0.985);
    c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
  }
  c.setLineDash([3, 5]); c.strokeStyle = '#e4dadd';
  c.beginPath(); c.moveTo(CX, CY); c.lineTo(CX, CY - R * 0.86); c.stroke();
  c.setLineDash([]);
  const reveal = G && G.phase === 'reveal';
  // sonuç: iki ibre arasındaki fark yumuşak bir dilimle gösterilir
  if (reveal && me) {
    const a0 = Math.min(myD, ptD), a1 = Math.max(myD, ptD);
    if (a1 - a0 > 0.3) {
      c.beginPath(); c.moveTo(CX, CY); c.arc(CX, CY, R * 0.98, angOf(a0), angOf(a1)); c.closePath();
      c.fillStyle = 'rgba(192, 48, 79, .08)'; c.fill();
      c.strokeStyle = 'rgba(192, 48, 79, .35)'; c.lineWidth = 3;
      c.beginPath(); c.arc(CX, CY, R * 0.98, angOf(a0), angOf(a1)); c.stroke();
    }
  }
  if (me && G && G.phase !== 'lobby') {
    const o = other(me);
    if (reveal) drawNeedle(c, ptD, COL[o], NAMES[o][0]);
    drawNeedle(c, myD, COL[me], NAMES[me][0]);
  }
  // göbek
  c.beginPath(); c.arc(CX, CY, R * 0.06, 0, TAU);
  c.fillStyle = '#fff'; c.fill(); c.lineWidth = 2; c.strokeStyle = '#d8ced1'; c.stroke();
  // tam uyumda konfeti
  for (let i = sparks.length - 1; i >= 0; i--) {
    const s = sparks[i];
    s.x += s.vx; s.y += s.vy; s.vy += 0.08; s.life -= 0.012;
    if (s.life <= 0) { sparks.splice(i, 1); continue; }
    c.globalAlpha = s.life; c.fillStyle = s.col;
    c.fillRect(s.x - s.r, s.y - s.r * 0.5, s.r * 2, s.r);
  }
  c.globalAlpha = 1;
}
function burst() {
  const [x, y] = pt((myD + ptD) / 2, R * 0.82), cols = ['#c0304f', '#2f6690', '#e8b878', '#f2a7b5'];
  for (let k = 0; k < 80; k++) {
    const an = rand(0, TAU), sp = rand(1.5, 5.5);
    sparks.push({ x, y, vx: Math.cos(an) * sp, vy: Math.sin(an) * sp - 2.5, r: rand(2, 4), life: 1, col: cols[k % 4] });
  }
}
function loop() {
  myD += (myT - myD) * (dragging ? 0.5 : 0.16);
  ptD += (ptT - ptD) * 0.06;
  drawDial();
  raf = isOpen ? requestAnimationFrame(loop) : 0;
}

const canDrag = () => !!(me && G && G.phase === 'play' && !myPick().locked);
let sendT = 0, lastSent = 0;
function sendNeedle() {                          // kilitlemeden önce de kayıt: sayfa yenilenirse ibre yerinde kalsın
  const go = () => { lastSent = performance.now(); F.updateDoc(ref, { [`picks.${me}.v`]: Math.round(myT * 10) / 10 }).catch(() => {}); };
  clearTimeout(sendT);
  if (performance.now() - lastSent > 400) go(); else sendT = setTimeout(go, 400);
}
function fromEvent(e) {
  const r = cv.getBoundingClientRect();
  const a = Math.atan2(e.clientY - r.top - CY, e.clientX - r.left - CX);
  myT = a > Math.PI / 2 ? 0 : a >= 0 ? 100 : clamp((a + Math.PI) / Math.PI * 100, 0, 100);
  sendNeedle();
}
cv.addEventListener('pointerdown', e => {
  if (!canDrag()) return;
  dragging = true; cv.setPointerCapture(e.pointerId); fromEvent(e);
});
cv.addEventListener('pointermove', e => { if (dragging) fromEvent(e); });
['pointerup', 'pointercancel'].forEach(ev => cv.addEventListener(ev, () => { dragging = false; }));
cv.addEventListener('keydown', e => {
  if (!canDrag() || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
  e.preventDefault();
  myT = clamp(myT + (e.key === 'ArrowLeft' ? -1 : 1), 0, 100);
  sendNeedle();
});
addEventListener('resize', () => { if (isOpen) sizeDial(); });

/* ---------------- sohbet (yanıtlanabilir) ---------------- */
let msgs = [], seen = null, unread = 0, replyTo = null, chatShown = false;
const mobile = () => matchMedia('(max-width: 900px)').matches;
const chatVisible = () => !mobile() || chatShown;
const hhmm = ts => { const d = ts?.toDate ? ts.toDate() : null; return d ? d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }) : ''; };

function renderChat(snap) {
  const nearBottom = msgsEl.scrollHeight - msgsEl.scrollTop - msgsEl.clientHeight < 80;
  msgs = snap.docs.map(d => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) }));
  let mineNew = false, theirNew = 0;
  if (seen) for (const m of msgs) if (!seen.has(m.id)) { if (m.from === me) mineNew = true; else theirNew++; }
  seen = new Set(msgs.map(m => m.id));
  if (theirNew) { sfx().crackle?.(); if (!chatVisible()) { unread += theirNew; showUnread(); } }
  msgsEl.innerHTML = msgs.length ? msgs.map(m => `
    <div class="g-msg ${m.from === me ? 'me' : 'them'}" id="m-${esc(m.id)}" data-mid="${esc(m.id)}">
      ${m.reply ? `<button type="button" class="g-quote" data-jump="${esc(m.reply.id)}"><b>${esc(NAMES[m.reply.from] || '')}</b>${esc(m.reply.text)}</button>` : ''}
      <p>${esc(m.text)}</p>
      <span class="g-meta">${esc(NAMES[m.from] || '?')} · ${hhmm(m.at)}<button type="button" class="g-rep" data-rep="${esc(m.id)}">↩ yanıtla</button></span>${reactions.html(m)}
    </div>`).join('') : '<p class="g-empty">Henüz mesaj yok. İlk sen yaz 💬</p>';
  typing.attach();
  reactions.rendered(msgs);
  if (nearBottom || mineNew) msgsEl.scrollTop = msgsEl.scrollHeight;
}
function showUnread() { const b = $('#gUnread'); b.textContent = unread; b.hidden = !unread; }
msgsEl.addEventListener('click', e => {
  const rep = e.target.closest('[data-rep]');
  if (rep) {
    const m = msgs.find(x => x.id === rep.dataset.rep);
    if (!m) return;
    replyTo = { id: m.id, from: m.from, text: String(m.text).slice(0, 90) };
    $('#gReplyText').innerHTML = `<b>${esc(NAMES[m.from])}</b> ${esc(replyTo.text)}`;
    $('#gReplyBar').hidden = false;
    input.focus();
    return;
  }
  const j = e.target.closest('[data-jump]');
  if (j) {
    const el = document.getElementById('m-' + j.dataset.jump);
    if (el) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); el.classList.remove('hl'); void el.offsetWidth; el.classList.add('hl'); }
  }
});
function clearReply() { replyTo = null; $('#gReplyBar').hidden = true; }
$('#gReplyCancel').addEventListener('click', clearReply);
$('#gCompose').addEventListener('submit', e => {
  e.preventDefault();
  const text = input.value.trim();
  if (!text || !me || !chatCol) return;
  const reply = replyTo;
  input.value = ''; clearReply();
  F.addDoc(chatCol, { from: me, text: text.slice(0, 300), at: F.serverTimestamp(), reply })
    .catch(() => { input.value = text; flash('Mesaj gönderilemedi.'); });
});
const typing = createTyping({ input, list: msgsEl, el: $('#gTyping'), toggle: $('#gChatToggle'), names: NAMES, me: () => me, other });
const reactions = createReactions({
  list: msgsEl, names: NAMES, me: () => me,
  save: (id, emoji) => F.updateDoc(F.doc(chatCol, id), { [`reactions.${me}`]: emoji || F.deleteField() }).catch(() => flash('Emoji gönderilemedi.')),
});
fitKeyboard({ chat: chatEl, list: msgsEl, form: $('#gCompose') });
function updateCompose() {
  input.disabled = !me;
  input.placeholder = me ? 'Bir şey yaz…' : 'Önce kim olduğunu seç';
}
function setChat(show) {
  chatShown = show;
  chatEl.classList.toggle('show', show);
  if (!show) input.blur();                     // telefonda klavye de kapansın
  if (show) { unread = 0; showUnread(); msgsEl.scrollTop = msgsEl.scrollHeight; }
}
$('#gChatToggle').addEventListener('click', () => setChat(!chatShown));
$('#gChatClose').addEventListener('click', () => setChat(false));

/* ---------------- bildirim ---------------- */
let flashT = 0;
function flash(text) {
  const t = $('#gToast');
  t.textContent = text; t.classList.add('show');
  clearTimeout(flashT); flashT = setTimeout(() => t.classList.remove('show'), 3000);
}

/* ---------------- aç / kapat ---------------- */
addEventListener('part3:open', async () => {
  isOpen = true;
  root.classList.add('open'); root.classList.remove('ended');
  root.setAttribute('aria-hidden', 'false');
  document.body.classList.add('in-game');
  sizeDial();
  if (!raf) raf = requestAnimationFrame(loop);
  lastKey = ''; lastRound = -1;
  panel.innerHTML = '<p class="g-wait">oyun odası açılıyor…</p>';
  updateCompose();
  try { await Promise.all([connect(), loadQuestions()]); }
  catch (e) {
    panel.innerHTML = `<h3>Bağlanılamadı</h3><p class="g-lead">${e && e.message === 'csv' ? 'Sorular yüklenemedi.' : 'İnternetini kontrol edip tekrar aç.'}</p>`;
    return;
  }
  if (!isOpen) return;
  unsubRoom = F.onSnapshot(ref, s => {
    if (!s.exists() || !s.data().picks) { F.setDoc(ref, fresh()).catch(() => {}); return; }   // eski sürümün odası da yenilenir
    G = s.data();
    onRoom();
  }, () => flash('Oyun odasına bağlanılamadı.'));
  typing.start(F, F.doc(db, 'game', 'room', 'meta', 'typing'));
  seen = null;
  unsubChat = F.onSnapshot(F.query(chatCol, F.orderBy('at'), F.limitToLast(150)), renderChat, () => {});
  if (!me) renderPanel(true);
});
$('#gBack').addEventListener('click', () => {
  isOpen = false;
  if (G && me && G.phase === 'lobby' && G.players?.[me]?.ready) F.updateDoc(ref, { [`players.${me}.ready`]: false }).catch(() => {});
  unsubRoom?.(); unsubChat?.(); unsubRoom = unsubChat = null;
  typing.stop(); reactions.close();
  G = null; prevPhase = null; setChat(false); clearReply();
  root.classList.remove('open');
  root.setAttribute('aria-hidden', 'true');
  document.body.classList.remove('in-game');
  dispatchEvent(new CustomEvent('part3:close'));
});
