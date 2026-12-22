// =====================================================
//  V · KAĞAN'DA SEVMEDİĞİN TAM LİSTE — boş bir A4 kağıt
//  Yazdıkça kendiliğinden kaydolur; Enter yeni madde açar.
//  Her madde ayrı bir belge: iki kişi aynı anda yazsa da biri diğerini ezmez.
//  Kayıt: Firestore → game/liste/maddeler/{id} = {text, order, at}
// =====================================================

const SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
const SAVE_DELAY = 600, RETRY = 5000;
const $ = (s, c = document) => c.querySelector(s);

const root = $('#liste'), paper = $('#lPaper'), listEl = $('#lItems'), statusEl = $('#lStatus'), toast = $('#lToast');

/* ---------------- Firebase ---------------- */
let F = null, col = null;
async function connect() {
  if (col) return;
  const cfg = window.FIREBASE_CONFIG;
  if (!cfg) throw new Error('nocfg');
  const [A, FS] = await Promise.all([import(SDK + 'firebase-app.js'), import(SDK + 'firebase-firestore.js')]);
  F = FS;
  const app = A.getApps().length ? A.getApp() : A.initializeApp(cfg);
  col = F.collection(F.getFirestore(app), 'game', 'liste', 'maddeler');
}

/* ---------------- maddeler ---------------- */
let items = [];                     // sıralı: {id, text, order, saved, dirty, timer, li, ta}
let unsub = null, isOpen = false, loaded = false, writing = 0, failed = false;

function status() {
  const n = items.filter(i => i.text.trim()).length;
  const s = failed ? 'kaydedilemedi, tekrar deneniyor…'
    : writing || items.some(i => i.dirty) ? 'kaydediliyor…'
    : n ? `${n} madde · kaydedildi ✓` : '';
  if (statusEl.textContent !== s) statusEl.textContent = s;
}
function grow(it) {
  it.ta.style.height = 'auto';
  it.ta.style.height = it.ta.scrollHeight + 'px';
}
function build(it) {
  const li = document.createElement('li');
  li.className = 'l-item';
  li.innerHTML = '<textarea rows="1" maxlength="2000" enterkeyhint="next" autocomplete="off" aria-label="Madde"></textarea><button type="button" class="l-del" aria-label="Maddeyi sil">×</button>';
  it.li = li; it.ta = li.firstChild;
  it.ta.value = it.text;
  it.ta.addEventListener('input', () => onInput(it));
  it.ta.addEventListener('keydown', e => onKey(it, e));
  it.ta.addEventListener('blur', () => { if (it.dirty) save(it); setTimeout(() => dropEmpty(it), 150); });
  li.lastChild.addEventListener('click', () => remove(it, true));
}
function place(it) {                // sırasına göre listeye ve kağıda yerleştir
  items = items.filter(x => x !== it);
  let i = items.findIndex(x => x.order > it.order);
  if (i < 0) i = items.length;
  items.splice(i, 0, it);
  const next = items[i + 1];
  if (it.li.nextSibling !== (next ? next.li : null) || it.li.parentNode !== listEl) listEl.insertBefore(it.li, next ? next.li : null);
}
function add(after, text = '') {
  const i = after ? items.indexOf(after) : items.length - 1;
  const a = items[i]?.order ?? 0, b = items[i + 1]?.order;
  const it = { id: F.doc(col).id, text, order: b === undefined ? a + 1 : (a + b) / 2, saved: false, dirty: false, timer: 0 };
  build(it); place(it); grow(it); hint();
  if (text.trim()) queue(it);
  return it;
}
function focus(it, pos) {
  it.ta.focus();
  it.ta.setSelectionRange(pos, pos);
}
function hint() {                   // kağıt boşken tek satırda ipucu
  const empty = items.length <= 1;
  items.forEach(i => { i.ta.placeholder = empty ? 'yazmaya başla…' : ''; });
}
function ensureOne() { if (!items.length) add(null); }

function onInput(it) {
  const lines = it.ta.value.split(/\r?\n/);
  if (lines.length > 1) {           // Enter ya da çok satırlı yapıştırma: her satır ayrı madde
    const caretLine = it.ta.value.slice(0, it.ta.selectionStart).split('\n').length - 1;
    const col0 = it.ta.selectionStart - (it.ta.value.lastIndexOf('\n', it.ta.selectionStart - 1) + 1);
    it.text = it.ta.value = lines[0];
    let prev = it; const made = [it];
    if (it.text.trim() || lines.length > 2 || it.saved) for (const l of lines.slice(1)) { prev = add(prev, l); made.push(prev); }
    grow(it);
    focus(made[Math.min(caretLine, made.length - 1)], made.length > 1 ? col0 : 0);
  } else { it.text = it.ta.value; grow(it); }
  queue(it);
}
function onKey(it, e) {
  const i = items.indexOf(it), at = it.ta.selectionStart, none = at === it.ta.selectionEnd;
  if (e.key === 'Backspace' && none && at === 0 && i > 0) {   // satır başında silme: üsttekiyle birleştir
    e.preventDefault();
    const up = items[i - 1], pos = up.text.length;
    if (it.text) { up.text += it.text; up.ta.value = up.text; grow(up); queue(up); }
    remove(it, false);
    focus(up, pos);
  } else if (e.key === 'ArrowUp' && none && at === 0 && i > 0) { e.preventDefault(); focus(items[i - 1], items[i - 1].text.length); }
  else if (e.key === 'ArrowDown' && none && at === it.text.length && i < items.length - 1) { e.preventDefault(); focus(items[i + 1], 0); }
}

/* ---------------- kayıt ---------------- */
function queue(it) {
  it.dirty = true;
  clearTimeout(it.timer);
  it.timer = setTimeout(() => save(it), SAVE_DELAY);
  status();
}
async function write(fn, retry) {
  writing++; status();
  try { await fn(); failed = false; }
  catch (e) { failed = true; retry(); }
  writing--; status();
}
function save(it) {
  clearTimeout(it.timer);
  if (!it.dirty) return;
  it.dirty = false;
  const ref = F.doc(col, it.id);
  const again = () => { it.dirty = true; it.timer = setTimeout(() => save(it), RETRY); };
  if (it.text.trim()) {
    it.saved = true;
    write(() => F.setDoc(ref, { text: it.text, order: it.order, at: F.serverTimestamp() }), again);
  } else if (it.saved) {
    it.saved = false;
    write(() => F.deleteDoc(ref), () => { it.saved = true; again(); });
  } else status();
}
const flush = () => items.forEach(save);

function detach(it) {               // kağıttan silinme animasyonu
  clearTimeout(it.timer);
  items = items.filter(x => x !== it);
  it.li.style.height = it.li.offsetHeight + 'px';
  void it.li.offsetHeight;
  it.li.classList.add('out');
  setTimeout(() => it.li.remove(), 420);
}
function remove(it, undo) {
  if (!items.includes(it)) return;
  it.dirty = false;
  detach(it);
  if (it.saved) {
    const ref = F.doc(col, it.id), del = () => write(() => F.deleteDoc(ref), () => setTimeout(del, RETRY));
    del();
  }
  ensureOne(); hint(); status();
  if (undo && it.text.trim()) offerUndo(it);
}
function dropEmpty(it) {            // boş bırakılan satır kağıtta kalmasın
  if (!isOpen || !items.includes(it) || it.text.trim() || document.activeElement === it.ta || items.length < 2) return;
  remove(it, false);
}
let toastT = 0;
function offerUndo(it) {
  toast.innerHTML = 'Madde silindi <button type="button">Geri al</button>';
  toast.classList.add('show');
  toast.lastChild.onclick = () => {
    toast.classList.remove('show');
    if (!isOpen) return;
    const back = { id: F.doc(col).id, text: it.text, order: it.order, saved: false, dirty: false, timer: 0 };
    build(back); place(back); grow(back); queue(back); save(back);
    items.filter(x => x !== back && !x.text.trim() && document.activeElement !== x.ta).forEach(x => remove(x, false));
    hint();
  };
  clearTimeout(toastT);
  toastT = setTimeout(() => toast.classList.remove('show'), 5000);
}

/* ---------------- canlı güncelleme ---------------- */
function onSnap(s) {
  if (!loaded && s.metadata.fromCache && s.empty) return;     // sunucudan gelmeden "boş" sayma
  const first = !loaded;
  loaded = true;
  if (first) { listEl.innerHTML = ''; paper.classList.add('ready'); }
  s.docChanges().forEach(c => {
    const d = c.doc.data(), it = items.find(x => x.id === c.doc.id);
    if (c.type === 'removed') {
      if (it && it.saved && !it.dirty) { it.saved = false; detach(it); }
    } else if (!it) {
      const x = { id: c.doc.id, text: String(d.text ?? ''), order: +d.order || 0, saved: true, dirty: false, timer: 0 };
      build(x);
      place(x); grow(x);
    } else if (!it.dirty && !c.doc.metadata.hasPendingWrites) {
      it.saved = true;
      if (it.order !== d.order) { it.order = +d.order || 0; place(it); }
      if (it.text !== d.text) {
        const p = it.ta.selectionStart, on = document.activeElement === it.ta;
        it.text = it.ta.value = String(d.text ?? ''); grow(it);
        if (on) it.ta.setSelectionRange(p, p);
      }
    }
  });
  if (first) items.forEach((x, i) => x.li.style.setProperty('--n', Math.min(i, 14)));   // satırlar sırayla belirir
  // karşı taraf ilk maddeyi yazdıysa, dokunulmamış boş satır kalksın
  if (items.length > 1) items.filter(x => !x.saved && !x.text && document.activeElement !== x.ta).forEach(detach);
  ensureOne(); hint(); status();
}

/* ---------------- kağıt ---------------- */
function writeAtEnd() {
  if (!loaded) return;
  const last = items[items.length - 1];
  const it = last && !last.text.trim() ? last : add(last);
  focus(it, it.text.length);
}
$('#lAdd').addEventListener('mousedown', e => e.preventDefault());
$('#lAdd').addEventListener('click', writeAtEnd);
paper.addEventListener('click', e => { if (!e.target.closest('.l-item, button')) writeAtEnd(); });
const regrow = () => { if (isOpen) items.forEach(grow); };
addEventListener('resize', regrow);
document.fonts?.ready.then(regrow);
addEventListener('pagehide', () => { if (isOpen) flush(); });
document.addEventListener('visibilitychange', () => { if (isOpen && document.hidden) flush(); });

/* ---------------- aç / kapat ---------------- */
addEventListener('part5:open', async () => {
  isOpen = true; loaded = false; items = []; failed = false;
  listEl.innerHTML = '<li class="l-wait">kağıt getiriliyor…</li>';
  statusEl.textContent = '';
  paper.classList.remove('ready');
  root.classList.add('open');
  root.setAttribute('aria-hidden', 'false');
  $('.l-desk', root).scrollTop = 0;
  try { await connect(); }
  catch (e) { listEl.innerHTML = '<li class="l-wait">Bağlanılamadı. İnternetini kontrol edip tekrar aç.</li>'; return; }
  if (!isOpen || unsub) return;
  unsub = F.onSnapshot(col, { includeMetadataChanges: true }, onSnap, () => {
    if (!loaded) listEl.innerHTML = '<li class="l-wait">Liste açılamadı, birazdan tekrar dene.</li>';
  });
});
$('#lBack').addEventListener('click', () => {
  document.activeElement?.blur?.();
  flush();
  isOpen = false;
  unsub?.(); unsub = null;
  toast.classList.remove('show');
  root.classList.remove('open');
  root.setAttribute('aria-hidden', 'true');
  dispatchEvent(new CustomEvent('part5:close'));
});
