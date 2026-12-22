// =====================================================
//  IV · OK MU NOK MU — iki kişilik çevrimiçi oyun
//  İkisi de "Hazırım" der → tur başlar. 100 sorudan rastgele biri gelir
//  (hepsi bitince istatistik ekranı açılır). İkisi de aynı anda gizlice OK ya da NOK seçer;
//  ikisi de seçince cevaplar birlikte açılır.
//  Sorular: ok-sorular.csv · Oyun durumu: Firestore → game/okroom (+ chat)
// =====================================================

import { createTyping, fitKeyboard } from './typing.js?v=12';
import { createReactions } from './reactions.js?v=12';

const SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
const QURL = 'ok-sorular.csv';
const $ = (s, c = document) => c.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sfx = () => window.SITE_SFX || {};

const NAMES = { kagan: 'Kağan', sinem: 'Sinem' };
const COL = { kagan: '#2f6690', sinem: '#c0304f' };
const other = k => (k === 'kagan' ? 'sinem' : 'kagan');
const LABEL = { ok: 'OK', nok: 'NOK' };
const fresh = () => ({
  phase: 'lobby', round: 0, card: null, used: [], same: 0, played: 0,
  picks: { kagan: '', sinem: '' },
  oks: { kagan: 0, sinem: 0 },
  players: { kagan: { ready: false }, sinem: { ready: false } },
});

/* ---------------- sorular (CSV) ---------------- */
let QS = null, QSET = 0;   // QSET: soru listesinin özeti; liste değişince sorulmuşlar sıfırlanır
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
  if (QS) return QS;
  const res = await fetch(QURL, { cache: 'no-cache' });
  if (!res.ok) throw new Error('csv');
  const rows = parseCSV((await res.text()).replace(/^\uFEFF/, ''));
  const head = rows.shift().map(h => h.trim());
  const ck = head.indexOf('konu'), cs = head.indexOf('soru');
  QS = rows.map(r => ({ konu: (r[ck] || '').trim(), text: (r[cs] || '').trim() })).filter(x => x.text);
  if (!QS.length) throw new Error('csv');
  QSET = 0;
  for (const ch of QS.map(x => x.text).join('|')) QSET = (QSET * 31 + ch.codePointAt(0)) >>> 0;
  return QS;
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
  ref = F.doc(db, 'game', 'okroom');
  chatCol = F.collection(db, 'game', 'okroom', 'chat');
}

/* ---------------- durum ---------------- */
const root = $('#okgame'), panel = $('#oPanel');
let me = localStorage.getItem('g_me');           // İbre ile aynı kimlik
if (!NAMES[me]) me = null;
let G = null, prevPhase = null, lastKey = '', busy = { start: false, reveal: false }, isOpen = false, unsub = null, unsubChat = null;
const chatEl = $('#oChat'), msgsEl = $('#oMsgs'), input = $('#oInput');

const bothReady = d => d?.players?.kagan?.ready && d?.players?.sinem?.ready;
const bothPicked = d => !!(d?.picks?.kagan && d?.picks?.sinem);
const myPick = () => G?.picks?.[me] || '';
const ptPick = () => G?.picks?.[other(me)] || '';

async function act(fn) {
  try { await fn(); } catch (e) { flash('Bağlantı sorunu, tekrar dene.'); }
}

function onRoom() {
  if (G.phase === 'lobby' && bothReady(G)) tryStart();
  if (G.phase === 'play' && bothPicked(G)) tryReveal();
  if (G.phase === 'reveal' && prevPhase === 'play') {
    if (G.picks.kagan === G.picks.sinem) sfx().sunrise?.(); else sfx().crackle?.();
  }
  if (G.phase === 'done' && prevPhase === 'reveal') sfx().sunrise?.();
  prevPhase = G.phase;
  $('#oScore').textContent = G.phase === 'done' ? 'Bitti 🎉' : G.played ? `Tur ${G.round}/${QS.length} · aynı cevap ${G.same}/${G.played}` : (G.round ? `Tur ${G.round}` : '');
  render();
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
const archive = d => [...(d.past || []), ...(d.played ? [{ played: d.played, same: d.same || 0 }] : [])];
const finished = d => d.qset === QSET && ((d.used || []).length >= QS.length || (d.played || 0) >= QS.length);
function newRound(d) {
  if (finished(d)) return { phase: 'done' };                    // sorular bitti: başa sarma, istatistiği göster
  const same = d.qset === QSET, used = same ? d.used || [] : [];
  const pool = QS.map((_, i) => i).filter(i => !used.includes(i));
  const i = pool[(Math.random() * pool.length) | 0];
  return {
    ...(same ? {} : { same: 0, played: 0, oks: { kagan: 0, sinem: 0 }, log: {}, past: archive(d) }),
    phase: 'play', round: (same ? d.round || 0 : 0) + 1, used: [...used, i], qset: QSET,
    card: { i, konu: QS[i].konu, text: QS[i].text },
    picks: { kagan: '', sinem: '' },
  };
}
async function tryReveal() {
  if (busy.reveal) return;
  busy.reveal = true;
  try {
    await F.runTransaction(db, async tx => {
      const d = (await tx.get(ref)).data();
      if (!d || d.phase !== 'play' || !bothPicked(d)) return;
      const k = d.picks.kagan, s = d.picks.sinem, oks = d.oks || {};
      tx.update(ref, {
        ...(d.qset === QSET ? { log: { ...(d.log || {}), [d.card.i]: [k, s] } } : {}),   // istatistik için cevaplar
        phase: 'reveal', played: (d.played || 0) + 1, same: (d.same || 0) + (k === s ? 1 : 0),
        oks: { kagan: (oks.kagan || 0) + (k === 'ok' ? 1 : 0), sinem: (oks.sinem || 0) + (s === 'ok' ? 1 : 0) },
      });
    });
  } catch (e) { /* diğer taraf açmış olabilir */ }
  busy.reveal = false;
}

/* ---------------- görünüm ---------------- */
function viewKey() {
  if (!me) return 'who';
  if (!G) return 'load';
  return [me, G.phase, G.round, myPick(), !!ptPick(), !!G.players?.kagan?.ready, !!G.players?.sinem?.ready, G.played].join('|');
}
function render(force) {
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
function card() {
  const c = G.card || {};
  return `<div class="o-card"><span class="g-tag">${esc(c.konu)}</span><p class="o-q">${esc(c.text)}</p><p class="o-ask">OK mu, NOK mu?</p></div>`;
}
function whoView() {
  return `<h3>Sen kimsin?</h3><p class="g-lead">Bu cihazda hatırlanacak.</p>
    <div class="g-row"><button class="g-btn" data-act="me-kagan">${dot('kagan')} Kağan</button><button class="g-btn" data-act="me-sinem">${dot('sinem')} Sinem</button></div>`;
}
function lobbyView() {
  const p = G.players || {};
  const chip = k => `<span class="g-chip ${p[k]?.ready ? 'on' : ''}">${dot(k)}<b>${NAMES[k]}${k === me ? ' <em>(sen)</em>' : ''}</b><i>${p[k]?.ready ? 'hazır ✓' : 'bekleniyor…'}</i></span>`;
  const pct = k => Math.round(((G.oks?.[k] || 0) / G.played) * 100);
  const stats = G.played
    ? `şimdiye kadar ${G.played} soru · ${G.same} kez aynı cevap<br>Kağan %${pct('kagan')} · Sinem %${pct('sinem')} oranında OK dedi`
    : '';
  return `<h3>Hazır mısınız?</h3>
    <p class="g-lead">Her turda zor bir soru gelir. İkiniz de gizlice <b>OK</b> ya da <b>NOK</b> seçersiniz. İkiniz de seçince cevaplar birlikte açılır.</p>
    <div class="g-chips">${chip('kagan')}${chip('sinem')}</div>
    <button class="g-btn big" data-act="ready">${p[me]?.ready ? 'Vazgeç' : 'Hazırım'}</button>
    <p class="g-small">${stats}${stats ? '<br>' : ''}<button class="g-link" data-act="swap">ben ${NAMES[other(me)]}’ım</button></p>`;
}
function playView() {
  const mine = myPick(), o = other(me);
  const ptLine = ptPick() ? `${NAMES[o]} seçti ✓` : `${NAMES[o]} düşünüyor<span class="g-dots"><i></i><i></i><i></i></span>`;
  return `${card()}
    <div class="o-choices">
      <button class="o-pick ok ${mine === 'ok' ? 'on' : ''} ${mine === 'nok' ? 'off' : ''}" data-act="pick-ok"><b>OK</b><span>olur, sorun yok</span></button>
      <button class="o-pick nok ${mine === 'nok' ? 'on' : ''} ${mine === 'ok' ? 'off' : ''}" data-act="pick-nok"><b>NOK</b><span>olmaz, kabul etmem</span></button>
    </div>
    <p class="g-status"><span>${dot(me)} ${mine ? 'seçtin ✓' : 'seçimini yap'}</span><span>${dot(o)} ${ptLine}</span></p>
    <p class="g-small">${mine ? `${NAMES[o]} seçene kadar fikrini değiştirebilirsin.` : `${NAMES[o]}’ın cevabı ikiniz de seçince görünecek.`}</p>`;
}
function revealView() {
  const k = G.picks?.kagan, s = G.picks?.sinem, same = k === s;
  const col = (who, v, d) => `<div class="o-res" style="--d:${d}s">${dot(who)}<span>${NAMES[who]}${who === me ? ' <em>(sen)</em>' : ''}</span><b class="o-stamp ${v}">${LABEL[v] || '?'}</b></div>`;
  return `${card()}
    <div class="o-reveal">${col('kagan', k, 0.15)}${col('sinem', s, 0.45)}</div>
    <p class="g-verdict"><strong>${same ? 'Aynı cevap! 💘' : 'Burada ayrıldınız 😅'}</strong> ${same
      ? (k === 'ok' ? 'İkiniz de “olur” dediniz.' : 'İkiniz de “olmaz” dediniz.')
      : 'Bunu bir kahve eşliğinde konuşmanız lazım.'}</p>
    <button class="g-btn big" data-act="next">${finished(G) ? 'İstatistiğinizi görün' : 'Sonraki soru'}</button>`;
}
const pc = (a, b) => (b ? Math.round((a / b) * 100) : 0);
const bar = (label, v, color, i) => `<div class="s-bar"><span>${label}</span><b>%${v}</b><i style="--w:${v}%;--c:${color};--i:${i}"></i></div>`;
function doneView() {
  const n = G.played || 0, u = pc(G.same || 0, n), isNew = G.qset !== QSET;
  const ok = { kagan: pc(G.oks?.kagan || 0, n), sinem: pc(G.oks?.sinem || 0, n) };
  const log = isNew ? [] : Object.entries(G.log || {}).filter(([i]) => QS[i]).map(([i, [k, s]]) => ({ ...QS[i], k, s }));
  const both = v => log.filter(x => x.k === v && x.s === v).length, split = log.filter(x => x.k !== x.s);
  const topics = [...new Set(log.map(x => x.konu))].map(t => { const q = log.filter(x => x.konu === t); return [t, pc(q.filter(x => x.k === x.s).length, q.length)]; }).sort((a, b) => b[1] - a[1]);
  const [t1, t2] = u >= 85 ? ['Aynı kafasınız!', 'Neredeyse her şeye aynı cevabı verdiniz 💘'] : u >= 65 ? ['Çok uyumlusunuz', 'Ayrıldığınız yerler de işin tuzu biberi.']
    : u >= 45 ? ['Yarı yarıya', 'Konuşacak çok şeyiniz var, ne güzel.'] : ['Zıt kutuplar', 'Birbirini çeken cinsten 😄'];
  const past = G.past || [], pn = past.reduce((a, p) => a + p.played, 0), ps = past.reduce((a, p) => a + p.same, 0);
  return `<h3>Bütün sorular bitti 🎉</h3><p class="g-lead">Birlikte ${n} soru cevapladınız.</p>
    <div class="g-result"><b>%${u}</b><span>aynı cevap (${G.same || 0}/${n})</span></div>
    <p class="g-verdict"><strong>${t1}</strong> ${t2}</p>
    <div class="s-box"><h4>Kim daha çok OK dedi?</h4>${bar(dot('kagan') + ' Kağan', ok.kagan, COL.kagan, 0)}${bar(dot('sinem') + ' Sinem', ok.sinem, COL.sinem, 1)}
      <p class="s-note">${ok.kagan === ok.sinem ? 'İkiniz de aynı derecede rahatsınız.' : `Daha rahat olan: ${NAMES[ok.kagan > ok.sinem ? 'kagan' : 'sinem']}.`}</p></div>
    ${log.length ? `<div class="s-tiles"><span><b>${both('ok')}</b>ikiniz de OK</span><span><b>${both('nok')}</b>ikiniz de NOK</span><span><b>${split.length}</b>ayrıldınız</span></div>
    <div class="s-box"><h4>Konu konu aynı cevap</h4>${topics.map(([t, v], i) => bar(esc(t), v, '#8e1b36', i)).join('')}</div>` : ''}
    ${split.length ? `<details class="s-box"><summary>Ayrıldığınız sorular (${split.length})</summary><ul>${split.map(x => `<li>${esc(x.text)}<small>${dot('kagan')} ${LABEL[x.k]} &nbsp; ${dot('sinem')} ${LABEL[x.s]}</small></li>`).join('')}</ul></details>` : ''}
    ${!isNew && log.length < n ? `<p class="g-small">${log.length ? `Konu dökümü son ${log.length} cevaptan; daha` : 'Konu dökümü yok: daha'} önceki cevaplarınız tek tek kaydedilmemişti.</p>` : ''}
    ${pn ? `<p class="g-small">Önceki sorularda: ${pn} soru, %${pc(ps, pn)} aynı cevap.</p>` : ''}
    <button class="g-btn big" data-act="${isNew ? 'next' : 'again'}">${isNew ? 'Yeni sorular geldi, başla' : 'Baştan oyna'}</button>`;
}

panel.addEventListener('click', e => {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const a = b.dataset.act;
  if (a === 'me-kagan' || a === 'me-sinem' || a === 'swap') {
    me = a === 'swap' ? other(me) : a.slice(3);
    localStorage.setItem('g_me', me);
    lastKey = '';
    if (G) onRoom(); else render(true);
    return;
  }
  if (!G) return;
  if (a === 'ready') act(() => F.updateDoc(ref, { [`players.${me}.ready`]: !G.players?.[me]?.ready }));
  if (a === 'pick-ok' || a === 'pick-nok') {
    if (G.phase !== 'play' || bothPicked(G)) return;
    const v = a.slice(5);
    act(() => F.updateDoc(ref, { [`picks.${me}`]: myPick() === v ? '' : v }));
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
    <div class="g-msg ${m.from === me ? 'me' : 'them'}" id="om-${esc(m.id)}" data-mid="${esc(m.id)}">
      ${m.reply ? `<button type="button" class="g-quote" data-jump="${esc(m.reply.id)}"><b>${esc(NAMES[m.reply.from] || '')}</b>${esc(m.reply.text)}</button>` : ''}
      <p>${esc(m.text)}</p>
      <span class="g-meta">${esc(NAMES[m.from] || '?')} · ${hhmm(m.at)}<button type="button" class="g-rep" data-rep="${esc(m.id)}">↩ yanıtla</button></span>${reactions.html(m)}
    </div>`).join('') : '<p class="g-empty">Henüz mesaj yok. İlk sen yaz 💬</p>';
  typing.attach();
  reactions.rendered(msgs);
  if (nearBottom || mineNew) msgsEl.scrollTop = msgsEl.scrollHeight;
}
function showUnread() { const b = $('#oUnread'); b.textContent = unread; b.hidden = !unread; }
msgsEl.addEventListener('click', e => {
  const rep = e.target.closest('[data-rep]');
  if (rep) {
    const m = msgs.find(x => x.id === rep.dataset.rep);
    if (!m) return;
    replyTo = { id: m.id, from: m.from, text: String(m.text).slice(0, 90) };
    $('#oReplyText').innerHTML = `<b>${esc(NAMES[m.from])}</b> ${esc(replyTo.text)}`;
    $('#oReplyBar').hidden = false;
    input.focus();
    return;
  }
  const j = e.target.closest('[data-jump]');
  if (j) {
    const el = document.getElementById('om-' + j.dataset.jump);
    if (el) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); el.classList.remove('hl'); void el.offsetWidth; el.classList.add('hl'); }
  }
});
function clearReply() { replyTo = null; $('#oReplyBar').hidden = true; }
$('#oReplyCancel').addEventListener('click', clearReply);
$('#oCompose').addEventListener('submit', e => {
  e.preventDefault();
  const text = input.value.trim();
  if (!text || !me || !chatCol) return;
  const reply = replyTo;
  input.value = ''; clearReply();
  F.addDoc(chatCol, { from: me, text: text.slice(0, 300), at: F.serverTimestamp(), reply })
    .catch(() => { input.value = text; flash('Mesaj gönderilemedi.'); });
});
const typing = createTyping({ input, list: msgsEl, el: $('#oTyping'), toggle: $('#oChatToggle'), names: NAMES, me: () => me, other });
const reactions = createReactions({
  list: msgsEl, names: NAMES, me: () => me,
  save: (id, emoji) => F.updateDoc(F.doc(chatCol, id), { [`reactions.${me}`]: emoji || F.deleteField() }).catch(() => flash('Emoji gönderilemedi.')),
});
fitKeyboard({ chat: chatEl, list: msgsEl, form: $('#oCompose') });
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
$('#oChatToggle').addEventListener('click', () => setChat(!chatShown));
$('#oChatClose').addEventListener('click', () => setChat(false));

/* ---------------- bildirim ---------------- */
let flashT = 0;
function flash(text) {
  const t = $('#oToast');
  t.textContent = text; t.classList.add('show');
  clearTimeout(flashT); flashT = setTimeout(() => t.classList.remove('show'), 3000);
}

/* ---------------- aç / kapat ---------------- */
addEventListener('part4:open', async () => {
  isOpen = true;
  me = NAMES[localStorage.getItem('g_me')] ? localStorage.getItem('g_me') : me;
  root.classList.add('open');
  root.setAttribute('aria-hidden', 'false');
  document.body.classList.add('in-game');
  lastKey = '';
  panel.innerHTML = '<p class="g-wait">oyun odası açılıyor…</p>';
  updateCompose();
  try { await Promise.all([connect(), loadQuestions()]); }
  catch (e) {
    panel.innerHTML = `<h3>Bağlanılamadı</h3><p class="g-lead">${e && e.message === 'csv' ? 'Sorular yüklenemedi.' : 'İnternetini kontrol edip tekrar aç.'}</p>`;
    return;
  }
  if (!isOpen) return;
  unsub = F.onSnapshot(ref, s => {
    if (!s.exists() || !s.data().picks) { F.setDoc(ref, fresh()).catch(() => {}); return; }
    G = s.data();
    onRoom();
  }, () => flash('Oyun odasına bağlanılamadı.'));
  typing.start(F, F.doc(db, 'game', 'okroom', 'meta', 'typing'));
  seen = null;
  unsubChat = F.onSnapshot(F.query(chatCol, F.orderBy('at'), F.limitToLast(150)), renderChat, () => {});
  if (!me) render(true);
});
$('#oBack').addEventListener('click', () => {
  isOpen = false;
  if (G && me && G.phase === 'lobby' && G.players?.[me]?.ready) F.updateDoc(ref, { [`players.${me}.ready`]: false }).catch(() => {});
  unsub?.(); unsubChat?.(); unsub = unsubChat = null;
  typing.stop(); reactions.close();
  G = null; prevPhase = null; setChat(false); clearReply();
  root.classList.remove('open');
  root.setAttribute('aria-hidden', 'true');
  document.body.classList.remove('in-game');
  dispatchEvent(new CustomEvent('part4:close'));
});
