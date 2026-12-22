// =====================================================
//  Mesaja basılı tutup emoji bırakma (İbre ve Ok mu Nok mu ortak kullanır)
//  Kişi başı bir emoji; aynısına tekrar basınca kalkar.
//  Kayıt: mesaj belgesinde reactions.{kagan|sinem} = '❤️'
// =====================================================
const EMOJIS = ['❤️', '😂', '😮', '😢', '😡', '👍', '🔥'];
const HOLD = 420, SLOP = 10;
const WHO = ['kagan', 'sinem'];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function createReactions({ list, names, me, save }) {
  let msgs = new Map(), seen = null, picker = null, timer = 0, start = null, swallow = false;

  function html(m) {                        // mesaj baloncuğunun altındaki emojiler
    const r = m.reactions || {}, by = new Map();
    for (const w of WHO) if (r[w]) by.set(r[w], [...(by.get(r[w]) || []), w]);
    if (!by.size) return '';
    const sig = WHO.map(w => r[w] || '').join('|'), fresh = seen && seen.has(m.id) && seen.get(m.id) !== sig;
    return `<span class="g-reacts${fresh ? ' pop' : ''}">${[...by].map(([e, ws]) =>
      `<button type="button" class="${ws.includes(me()) ? 'mine' : ''}" data-react="${esc(e)}" title="${ws.map(w => names[w]).join(', ')}">${esc(e)}${ws.length > 1 ? `<b>${ws.length}</b>` : ''}</button>`).join('')}</span>`;
  }
  function rendered(all) {                  // her çizimden sonra: sıradaki değişiklikleri ayırt etmek için
    msgs = new Map(all.map(m => [m.id, m]));
    seen = new Map(all.map(m => [m.id, WHO.map(w => m.reactions?.[w] || '').join('|')]));
  }
  function react(id, emoji) {
    if (!me()) return;
    const m = msgs.get(id);
    if (m) save(id, m.reactions?.[me()] === emoji ? null : emoji);
  }
  function close() {
    if (!picker) return;
    picker.remove(); picker = null;
    list.querySelector('.g-msg.held')?.classList.remove('held');
  }
  function open(bubble) {
    close();
    const id = bubble.dataset.mid, cur = msgs.get(id)?.reactions?.[me()];
    picker = document.createElement('div');
    picker.className = 'g-picker';
    picker.setAttribute('role', 'menu');
    picker.innerHTML = EMOJIS.map((e, i) => `<button type="button" role="menuitem" class="${e === cur ? 'on' : ''}" style="--i:${i}" data-e="${e}">${e}</button>`).join('');
    picker.addEventListener('mousedown', e => e.preventDefault());     // açık klavye kapanmasın
    picker.addEventListener('click', e => {
      const b = e.target.closest('[data-e]');
      if (b) { react(id, b.dataset.e); close(); }
    });
    list.closest('section').append(picker);
    const r = bubble.getBoundingClientRect(), L = list.getBoundingClientRect(), w = picker.offsetWidth, h = picker.offsetHeight;
    const x = bubble.classList.contains('me') ? r.right - w : r.left;
    const above = r.top - h - 8;
    picker.style.left = Math.max(8, Math.min(x, innerWidth - w - 8)) + 'px';
    picker.style.top = (above > L.top - h / 2 ? above : Math.min(r.bottom + 8, L.bottom - h - 8)) + 'px';
    bubble.classList.add('held');
    navigator.vibrate?.(12);
  }
  const cancel = () => { clearTimeout(timer); timer = 0; start = null; };

  list.addEventListener('pointerdown', e => {
    swallow = false; cancel();
    const bubble = e.target.closest('.g-msg[data-mid]');
    if (!bubble || !me() || e.button > 0) return;
    start = { x: e.clientX, y: e.clientY };
    timer = setTimeout(() => {
      timer = 0; swallow = true;
      const now = list.querySelector(`[data-mid="${CSS.escape(bubble.dataset.mid)}"]`);   // liste bu arada yeniden çizilmiş olabilir
      if (now) open(now);
    }, HOLD);
  });
  list.addEventListener('pointermove', e => { if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > SLOP) cancel(); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => list.addEventListener(ev, cancel));
  list.addEventListener('scroll', () => { cancel(); close(); }, { passive: true });
  list.addEventListener('contextmenu', e => { if (start || swallow) e.preventDefault(); });
  list.addEventListener('click', e => {     // basılı tutma "yanıtla"yı tetiklemesin
    if (swallow) { swallow = false; e.stopImmediatePropagation(); e.preventDefault(); return; }
    const b = e.target.closest('[data-react]');
    if (b) react(b.closest('[data-mid]').dataset.mid, b.dataset.react);
  }, true);
  addEventListener('pointerdown', e => { if (picker && !picker.contains(e.target)) close(); }, true);
  addEventListener('keydown', e => { if (e.key === 'Escape') close(); });

  return { html, rendered, close };
}
