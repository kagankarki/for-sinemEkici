// =====================================================
//  III · İBRE — iki kişilik çevrimiçi tahmin oyunu
//  İki kişi "Hazırım" der → tur başlar. Sırası gelen gizli bir sayı görür
//  (iki uç arasındaki bir nokta) ve ona göre bir senaryo yazar. Diğeri bordo
//  ibreyi o noktaya getirip kilitler. Kapak açılır, puan yazılır, sıra değişir.
//  Kayıt: Firestore → game/room ve game/room/chat
// =====================================================

const SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
const $ = (s, c = document) => c.querySelector(s);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const rand = (a, b) => a + Math.random() * (b - a);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sfx = () => window.SITE_SFX || {};
const TAU = Math.PI * 2;

const NAMES = { kagan: 'Kağan', sinem: 'Sinem' };
const other = k => (k === 'kagan' ? 'sinem' : 'kagan');

const CARDS = [
  ['aldatmak', 'aldatmak değil'], ['kırmızı bayrak', 'yeşil bayrak'], ['affedilmez', 'affedilir'],
  ['hiç romantik değil', 'çok romantik'], ['kıskançlık yapılmaz', 'kıskanmak hakkı'], ['sıkıcı randevu', 'efsane randevu'],
  ['kötü hediye', 'mükemmel hediye'], ['abartı', 'gayet normal'], ['utanç verici', 'çok havalı'],
  ['buz gibi', 'alev alev'], ['masum yalan', 'büyük yalan'], ['sinir bozucu', 'çok tatlı'],
  ['Lila onaylamaz', 'Lila onaylar'], ['hemen unutulur', 'asla unutulmaz'], ['şaka', 'çok ciddi'],
  ['güvenilmez', 'güvenilir'], ['ucuz', 'pahalı'], ['gereksiz', 'hayati'], ['kaba', 'çok kibar'],
  ['dizi sahnesi', 'gerçek hayat'], ['sabah insanı', 'gece insanı'], ['erken', 'çok geç'],
  ['ürkütücü', 'sevimli'], ['ilk buluşmada olmaz', 'ilk buluşmada olur'], ['kolay', 'imkânsız'],
];
// isabet bantları: hedefe uzaklık → puan
const BANDS = [[3, 4], [9, 3], [15, 2]];
const BAND_COL = { 2: '#efd6ad', 3: '#e3a385', 4: '#c9706a' };
const points = (n, t) => { const d = Math.abs(n - t); for (const [w, p] of BANDS) if (d <= w) return p; return 0; };
const randTarget = () => Math.round(rand(12, 88));
function randCard(prev) {
  let c;
  do c = CARDS[(Math.random() * CARDS.length) | 0]; while (prev && c[0] === prev.l);
  return { l: c[0], r: c[1] };
}
const RESULT = {
  4: ['Tam isabet!', 'Aynı kafadasınız 💘'],
  3: ['Çok yakın!', 'Neredeyse aynı yeri düşündünüz.'],
  2: ['Fena değil', 'Bir parça farklı düşünmüşsünüz.'],
  0: ['Iska…', 'Bu konuda hiç anlaşamıyorsunuz 😄'],
};
const fresh = () => ({
  phase: 'lobby', round: 0, giver: null, card: null, target: 50, clue: '', needle: 50, total: 0, last: null,
  players: { kagan: { ready: false }, sinem: { ready: false } },
});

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
let G = null, prevPhase = null, lastKey = '', starting = false, isOpen = false;
let unsubRoom = null, unsubChat = null;

const isGiver = () => G && me && G.giver === me;
const isGuesser = () => G && me && G.giver && G.giver !== me;
const bothReady = d => d && d.players && d.players.kagan?.ready && d.players.sinem?.ready;

async function act(fn) {
  try { await fn(); } catch (e) { flash('Bağlantı sorunu, tekrar dene.'); }
}

function onRoom() {
  if (G.phase === 'lobby' && bothReady(G)) tryStart();
  // ibre: tahmin eden sürüklerken kendi değeri esas
  if (!(dragging || (isGuesser() && G.phase === 'guess'))) needleT = G.needle ?? 50;
  if (G.phase === 'guess' && prevPhase !== 'guess' && isGuesser()) needleT = G.needle ?? 50;
  shutT = (G.phase === 'reveal' || (isGiver() && G.phase !== 'lobby')) ? 0 : 1;
  if (G.phase === 'reveal' && prevPhase && prevPhase !== 'reveal') {
    const pts = G.last?.pts || 0;
    if (pts === 4) { sfx().sunrise?.(); setTimeout(burst, 900); }
    else sfx().crackle?.();
  }
  if (G.phase === 'guess' && prevPhase === 'clue' && isGuesser()) sfx().crackle?.();
  prevPhase = G.phase;
  $('#gScore').textContent = G.round ? `Tur ${G.round} · ${G.total || 0} puan` : '';
  $('#gLabL').textContent = G.card?.l || '';
  $('#gLabR').textContent = G.card?.r || '';
  cv.classList.toggle('drag', canDrag());
  renderPanel();
}

async function tryStart() {
  if (starting) return;
  starting = true;
  try {
    await F.runTransaction(db, async tx => {
      const d = (await tx.get(ref)).data();
      if (!d || d.phase !== 'lobby' || !bothReady(d)) return;
      tx.update(ref, newRound(d, true));
    });
  } catch (e) { /* diğer taraf başlatmış olabilir */ }
  starting = false;
}
function newRound(d, first) {
  return {
    phase: 'clue', round: (d.round || 0) + 1,
    giver: first || !d.giver ? (Math.random() < 0.5 ? 'kagan' : 'sinem') : other(d.giver),
    card: randCard(d.card), target: randTarget(), clue: '', needle: 50, last: null,
  };
}

/* ---------------- panel ---------------- */
function viewKey() {
  if (!me) return 'who';
  if (!G) return 'load';
  const p = G.players || {};
  return [me, G.phase, G.giver, G.round, G.clue, G.target, !!p.kagan?.ready, !!p.sinem?.ready, G.last?.pts, G.total].join('|');
}
function renderPanel(force) {
  const k = viewKey();
  if (k === lastKey && !force) return;
  lastKey = k;
  const draft = $('#gClue', panel)?.value;
  let h;
  if (!me) h = whoView();
  else if (!G) h = '<p class="g-wait">oda hazırlanıyor…</p>';
  else if (G.phase === 'lobby') h = lobbyView();
  else if (G.phase === 'clue') h = isGiver() ? clueGiverView() : clueWaitView();
  else if (G.phase === 'guess') h = guessView();
  else h = revealView();
  panel.innerHTML = h + (me && G ? '<p class="g-foot"><button class="g-link" data-act="reset">oyunu sıfırla</button></p>' : '');
  const ta = $('#gClue', panel);
  if (ta && draft != null) ta.value = draft;
  updateCompose();
}
const quote = () => `<blockquote class="g-clue"><small>${esc(NAMES[G.giver])}’ın senaryosu</small>${esc(G.clue)}</blockquote>`;

function whoView() {
  return `<p class="g-kicker">iki kişilik oyun</p><h3>Sen kimsin?</h3>
    <div class="g-row"><button class="w-btn" data-act="me-kagan">Kağan</button><button class="w-btn" data-act="me-sinem">Sinem</button></div>`;
}
function lobbyView() {
  const p = G.players || {};
  const chip = k => `<span class="g-chip ${p[k]?.ready ? 'on' : ''}">${NAMES[k]}${k === me ? ' <em>(sen)</em>' : ''}<i>${p[k]?.ready ? 'hazır ✓' : 'bekleniyor…'}</i></span>`;
  return `<p class="g-kicker">iki kişilik oyun</p><h3>Hazır mısınız?</h3>
    <p class="g-lead">Sırayla biriniz gizli bir sayı görür ve ona göre bir senaryo yazar. Diğeri bordo ibreyi tam o noktaya getirmeye çalışır.</p>
    <div class="g-chips">${chip('kagan')}${chip('sinem')}</div>
    <button class="w-btn big" data-act="ready">${p[me]?.ready ? 'Vazgeç' : 'Hazırım'}</button>
    <p class="g-small">${G.total ? `şimdiye kadar ${G.total} puan · ` : ''}<button class="g-link" data-act="swap">ben ${NAMES[other(me)]}’ım</button></p>`;
}
function clueGiverView() {
  return `<p class="g-kicker">sıra sende · tur ${G.round}</p>
    <h3>Gizli sayın: <em>%${Math.round(G.target)}</em></h3>
    <p class="g-lead">İbre <b>${esc(G.card.l)}</b> ile <b>${esc(G.card.r)}</b> arasında tam bu noktaya gelmeli. ${NAMES[other(me)]} burayı bulsun diye bir senaryo yaz.</p>
    <textarea id="gClue" maxlength="220" rows="3" placeholder="Mesela: Sevgilisinin telefonunu gizlice karıştırmak…"></textarea>
    <div class="g-row"><button class="w-btn ghost" data-act="card">Kartı değiştir</button><button class="w-btn" data-act="send">Gönder</button></div>`;
}
function clueWaitView() {
  return `<p class="g-kicker">tur ${G.round}</p>
    <h3>${NAMES[G.giver]} senaryosunu yazıyor<span class="g-dots"><i></i><i></i><i></i></span></h3>
    <p class="g-lead">Gizli sayı sadece onda. Uçlar: <b>${esc(G.card.l)}</b> ↔ <b>${esc(G.card.r)}</b></p>`;
}
function guessView() {
  return isGuesser()
    ? `<p class="g-kicker">tahmin sırası sende · tur ${G.round}</p>${quote()}
       <p class="g-lead">İbreyi sürükle. Emin olunca kilitle.</p>
       <button class="w-btn big" data-act="lock">Kilitle</button>`
    : `<p class="g-kicker">tur ${G.round}</p>${quote()}
       <p class="g-lead">${NAMES[other(me)]} düşünüyor<span class="g-dots"><i></i><i></i><i></i></span> İbreyi canlı izliyorsun.</p>`;
}
function revealView() {
  const pts = G.last?.pts || 0, [t1, t2] = RESULT[pts];
  return `<p class="g-kicker">tur ${G.round} sonucu</p>${quote()}
    <div class="g-result p${pts}"><b>+${pts}</b><span>${t1}</span></div>
    <p class="g-lead">${t2} <small>(hedef %${Math.round(G.target)}, ibre %${Math.round(G.needle)})</small></p>
    <button class="w-btn big" data-act="next">Sonraki tur</button>`;
}

panel.addEventListener('click', e => {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const a = b.dataset.act;
  if (a === 'me-kagan' || a === 'me-sinem' || a === 'swap') {
    me = a === 'swap' ? other(me) : a.slice(3);
    localStorage.setItem('g_me', me);
    lastKey = '';
    if (G) onRoom(); else renderPanel(true);
    return;
  }
  if (!G) return;
  if (a === 'ready') act(() => F.updateDoc(ref, { [`players.${me}.ready`]: !G.players?.[me]?.ready }));
  if (a === 'card') act(() => F.updateDoc(ref, { card: randCard(G.card) }));
  if (a === 'send') {
    const t = $('#gClue', panel).value.trim();
    if (!t) { flash('Önce bir senaryo yaz.'); return; }
    act(() => F.updateDoc(ref, { clue: t.slice(0, 220), phase: 'guess', needle: 50 }));
  }
  if (a === 'lock') lockIn();
  if (a === 'next') act(() => F.runTransaction(db, async tx => {
    const d = (await tx.get(ref)).data();
    if (d && d.phase === 'reveal') tx.update(ref, newRound(d, false));
  }));
  if (a === 'reset' && confirm('Oyunu sıfırlayalım mı? Puanlar silinir.')) act(() => F.setDoc(ref, fresh()));
});

function lockIn() {
  const v = Math.round(needleT * 10) / 10;
  act(() => F.runTransaction(db, async tx => {
    const d = (await tx.get(ref)).data();
    if (!d || d.phase !== 'guess') return;
    const pts = points(v, d.target);
    tx.update(ref, { phase: 'reveal', needle: v, last: { pts, by: me }, total: (d.total || 0) + pts });
  }));
}

/* ---------------- çark ---------------- */
let W = 0, H = 0, dpr = 1, CX = 0, CY = 0, R = 0;
let needleT = 50, needleD = 50, shutT = 1, shutD = 1, dragging = false, raf = 0;
let sparks = [];
function sizeDial() {
  const box = cv.parentElement;
  W = box.clientWidth; H = Math.round(W * 0.6);
  dpr = Math.min(devicePixelRatio || 1, 2);
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  cv.style.height = H + 'px';
  CX = W / 2; CY = H * 0.93; R = Math.min(W * 0.45, H * 0.82);
}
const angOf = v => Math.PI * (1 + v / 100);
function wedge(c, a0, a1, r, col) {
  c.beginPath(); c.moveTo(CX, CY); c.arc(CX, CY, r, angOf(a0), angOf(a1)); c.closePath();
  c.fillStyle = col; c.fill();
}
function drawDial() {
  const c = cx2;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, W, H);
  // gövde
  c.beginPath(); c.arc(CX, CY, R + 18, Math.PI, 0); c.closePath();
  const body = c.createLinearGradient(0, CY - R, 0, CY);
  body.addColorStop(0, '#3a0b18'); body.addColorStop(1, '#16040a');
  c.fillStyle = body; c.fill();
  c.lineWidth = 2; c.strokeStyle = '#c9a26b'; c.stroke();
  // kadran
  c.save();
  c.beginPath(); c.arc(CX, CY, R, Math.PI, 0); c.closePath(); c.clip();
  c.fillStyle = '#f6ece3'; c.fillRect(CX - R, CY - R, R * 2, R);
  c.strokeStyle = 'rgba(43,10,18,.22)'; c.lineWidth = 1.5;
  for (let v = 0; v <= 100; v += 5) {
    const a = angOf(v), r0 = v % 25 === 0 ? R * 0.88 : R * 0.93;
    c.beginPath(); c.moveTo(CX + Math.cos(a) * r0, CY + Math.sin(a) * r0); c.lineTo(CX + Math.cos(a) * R, CY + Math.sin(a) * R); c.stroke();
  }
  if (G && G.phase !== 'lobby' && shutD < 0.995) {
    const t = G.target;
    for (const [w, p] of [...BANDS].reverse()) wedge(c, t - w, t + w, R, BAND_COL[p]);
    c.fillStyle = '#4a0e1d'; c.font = `600 ${Math.max(11, R * 0.075)}px Cinzel, serif`;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    [[-12, 2], [-6, 3], [0, 4], [6, 3], [12, 2]].forEach(([o, p]) => {
      const a = angOf(t + o);
      c.fillText(p, CX + Math.cos(a) * R * 0.8, CY + Math.sin(a) * R * 0.8);
    });
  }
  // kapak: tahmin eden için kapalı, sonuçta yana dönerek açılır
  if (shutD > 0.002) {
    c.save();
    c.translate(CX, CY); c.rotate((1 - shutD) * Math.PI);
    c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, R + 1, Math.PI, TAU); c.closePath();
    const g = c.createRadialGradient(0, 0, R * 0.1, 0, 0, R);
    g.addColorStop(0, '#8e1b36'); g.addColorStop(1, '#4a0e1d');
    c.fillStyle = g; c.fill();
    c.strokeStyle = 'rgba(201,162,107,.35)'; c.lineWidth = 1;
    for (let k = 1; k < 4; k++) { c.beginPath(); c.arc(0, 0, R * k / 4, Math.PI, TAU); c.stroke(); }
    c.fillStyle = 'rgba(246,236,227,.85)'; c.font = `400 ${R * 0.32}px "Pinyon Script", cursive`;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('?', 0, -R * 0.55);
    c.restore();
  }
  c.restore();
  // ibre
  const a = angOf(needleD), L = R * 0.9;
  c.save();
  c.lineCap = 'round';
  c.shadowColor = 'rgba(0,0,0,.45)'; c.shadowBlur = 8; c.shadowOffsetY = 3;
  c.strokeStyle = '#8e1b36'; c.lineWidth = Math.max(6, R * 0.035);
  c.beginPath(); c.moveTo(CX, CY); c.lineTo(CX + Math.cos(a) * L, CY + Math.sin(a) * L); c.stroke();
  c.shadowColor = 'transparent';
  c.strokeStyle = 'rgba(255,200,210,.35)'; c.lineWidth = 1.5;
  c.beginPath(); c.moveTo(CX, CY); c.lineTo(CX + Math.cos(a) * L, CY + Math.sin(a) * L); c.stroke();
  c.beginPath(); c.arc(CX, CY, R * 0.12, 0, TAU);
  const hub = c.createRadialGradient(CX - R * 0.03, CY - R * 0.04, 0, CX, CY, R * 0.12);
  hub.addColorStop(0, '#c0304f'); hub.addColorStop(1, '#5c1226');
  c.fillStyle = hub; c.fill(); c.lineWidth = 2; c.strokeStyle = '#c9a26b'; c.stroke();
  c.restore();
  // kıvılcımlar
  if (sparks.length) {
    c.globalCompositeOperation = 'lighter';
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.x += s.vx; s.y += s.vy; s.vy += 0.06; s.life -= 0.014;
      if (s.life <= 0) { sparks.splice(i, 1); continue; }
      c.fillStyle = `rgba(255,${(180 + 60 * s.life) | 0},140,${s.life})`;
      c.beginPath(); c.arc(s.x, s.y, s.r, 0, TAU); c.fill();
    }
    c.globalCompositeOperation = 'source-over';
  }
}
function burst() {
  const a = angOf(needleD);
  const x = CX + Math.cos(a) * R * 0.9, y = CY + Math.sin(a) * R * 0.9;
  for (let k = 0; k < 70; k++) {
    const an = rand(0, TAU), sp = rand(1, 5);
    sparks.push({ x, y, vx: Math.cos(an) * sp, vy: Math.sin(an) * sp - 2, r: rand(1, 2.6), life: 1 });
  }
}
function loop() {
  needleD += (needleT - needleD) * (dragging ? 0.5 : 0.14);
  shutD += (shutT - shutD) * 0.05;
  if (Math.abs(shutT - shutD) < 0.001) shutD = shutT;
  drawDial();
  raf = isOpen ? requestAnimationFrame(loop) : 0;
}

const canDrag = () => G && G.phase === 'guess' && isGuesser();
let sendT = 0, lastSent = 0;
function sendNeedle() {
  const go = () => { lastSent = performance.now(); F.updateDoc(ref, { needle: Math.round(needleT * 10) / 10 }).catch(() => {}); };
  clearTimeout(sendT);
  if (performance.now() - lastSent > 130) go(); else sendT = setTimeout(go, 130);
}
function fromEvent(e) {
  const r = cv.getBoundingClientRect();
  const a = Math.atan2(e.clientY - r.top - CY, e.clientX - r.left - CX);
  needleT = a > Math.PI / 2 ? 0 : a >= 0 ? 100 : clamp((a + Math.PI) / Math.PI * 100, 0, 100);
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
  needleT = clamp(needleT + (e.key === 'ArrowLeft' ? -1 : 1), 0, 100);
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
    <div class="g-msg ${m.from === me ? 'me' : 'them'}" id="m-${esc(m.id)}">
      ${m.reply ? `<button type="button" class="g-quote" data-jump="${esc(m.reply.id)}"><b>${esc(NAMES[m.reply.from] || '')}</b>${esc(m.reply.text)}</button>` : ''}
      <p>${esc(m.text)}</p>
      <span class="g-meta">${esc(NAMES[m.from] || '?')} · ${hhmm(m.at)}<button type="button" class="g-rep" data-rep="${esc(m.id)}">↩ yanıtla</button></span>
    </div>`).join('') : '<p class="g-empty">Henüz mesaj yok. İlk sen yaz 💬</p>';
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
function updateCompose() {
  input.disabled = !me;
  input.placeholder = me ? 'Bir şey yaz…' : 'Önce kim olduğunu seç';
}
function setChat(show) {
  chatShown = show;
  chatEl.classList.toggle('show', show);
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
  root.classList.add('open');
  root.setAttribute('aria-hidden', 'false');
  document.body.classList.add('in-game');
  sizeDial();
  if (!raf) raf = requestAnimationFrame(loop);
  lastKey = '';
  panel.innerHTML = '<p class="g-wait">oyun odası açılıyor…</p>';
  updateCompose();
  try { await connect(); }
  catch (e) {
    panel.innerHTML = '<p class="g-kicker">bir sorun var</p><h3>Bağlanılamadı</h3><p class="g-lead">İnternetini kontrol edip tekrar aç.</p>';
    return;
  }
  if (!isOpen) return;
  unsubRoom = F.onSnapshot(ref, s => {
    if (!s.exists()) { F.setDoc(ref, fresh()).catch(() => {}); return; }
    G = s.data();
    onRoom();
  }, () => flash('Oyun odasına bağlanılamadı.'));
  seen = null;
  unsubChat = F.onSnapshot(F.query(chatCol, F.orderBy('at'), F.limitToLast(150)), renderChat, () => {});
  if (!me) renderPanel(true);
});
$('#gBack').addEventListener('click', () => {
  isOpen = false;
  if (G && me && G.phase === 'lobby' && G.players?.[me]?.ready) F.updateDoc(ref, { [`players.${me}.ready`]: false }).catch(() => {});
  unsubRoom?.(); unsubChat?.(); unsubRoom = unsubChat = null;
  G = null; prevPhase = null; setChat(false); clearReply();
  root.classList.remove('open');
  root.setAttribute('aria-hidden', 'true');
  document.body.classList.remove('in-game');
  dispatchEvent(new CustomEvent('part3:close'));
});
