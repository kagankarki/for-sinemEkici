// =====================================================
//  Sohbette "yazıyor…" baloncuğu ve mobil klavye uyumu
//  (İbre ve Ok mu Nok mu ortak kullanır)
//  Yazan taraf 2 saniyede bir küçük bir belgeye işaret bırakır; diğer taraf
//  işaret değiştikçe göstergeyi açar, yenisi gelmezse kendiliğinden kapatır.
//  Süre, işaretin geldiği andan sayılır: cihaz saatleri farklı olsa da çalışır.
// =====================================================
const PING = 2000, HIDE = 4500;

export function createTyping({ input, list, el, toggle, names, me, other }) {
  let F = null, ref = null, unsub = null, last = null, sentAt = 0, active = false, hideT = 0;

  function show(on) {
    clearTimeout(hideT);
    const atBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 80;
    if (on) {
      el.setAttribute('aria-label', `${names[other(me())]} yazıyor`);
      hideT = setTimeout(() => show(false), HIDE);
    }
    el.classList.toggle('show', on);
    if (on && atBottom) list.scrollTop = list.scrollHeight;   // eski mesajlara bakıyorsa yerinden oynatma
    toggle.classList.toggle('typing', on);
  }
  function send(v) {
    if (ref && me()) F.setDoc(ref, { [me()]: v }, { merge: true }).catch(() => {});
  }
  function clear() {                     // gönderdi, sildi ya da çıktı
    if (active) send(0);
    active = false; sentAt = 0;
  }
  input.addEventListener('input', () => {
    if (!input.value.trim()) { clear(); return; }
    const now = Date.now();
    if (now - sentAt < PING) return;
    active = true; sentAt = now;
    send(now);
  });
  input.form.addEventListener('submit', clear);

  return {
    attach() { list.append(el); },       // liste yeniden çizilince baloncuk hep en altta kalır
    start(fs, docRef) {
      F = fs; ref = docRef; last = null;
      unsub?.();
      unsub = F.onSnapshot(ref, s => {
        const d = s.data() || {}, o = me() && other(me());
        // ilk gelen kayıt eski olabilir, onu gösterme
        if (last && o && d[o] !== last[o]) show(!!d[o]);
        last = d;
      }, () => {});
    },
    stop() { clear(); unsub?.(); unsub = null; show(false); },
  };
}

/* Telefonda klavye açılınca alttan açılan sohbet klavyenin üstüne oturur. */
export function fitKeyboard({ chat, list, form }) {
  // "Gönder"e basınca klavye kapanmasın
  form.querySelector('button[type="submit"]').addEventListener('mousedown', e => e.preventDefault());
  const vv = window.visualViewport;
  if (!vv) return;
  let was = false;
  const fit = () => {
    const full = chat.closest('section').clientHeight;
    const kb = Math.round(full - vv.height - vv.offsetTop);
    const on = chat.classList.contains('show') && vv.scale < 1.05 && kb > 80 && matchMedia('(max-width: 900px)').matches;
    if (!on && !was) return;
    chat.classList.toggle('kb', on);
    chat.style.bottom = on ? kb + 'px' : '';
    chat.style.height = on ? Math.round(Math.min(full * 0.72, vv.height - 10)) + 'px' : '';
    if (on && !was) list.scrollTop = list.scrollHeight;
    was = on;
  };
  vv.addEventListener('resize', fit);
  vv.addEventListener('scroll', fit);
}
