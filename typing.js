// =====================================================
//  Sohbette "yazıyor…" göstergesi (İbre ve Ok mu Nok mu ortak kullanır)
//  Yazan taraf 2 saniyede bir küçük bir belgeye işaret bırakır; diğer taraf
//  işaret değiştikçe göstergeyi açar, yenisi gelmezse kendiliğinden kapatır.
//  Süre, işaretin geldiği andan sayılır: cihaz saatleri farklı olsa da çalışır.
// =====================================================
const PING = 2000, HIDE = 4500;

export function createTyping({ input, el, toggle, names, me, other }) {
  let F = null, ref = null, unsub = null, last = null, sentAt = 0, active = false, hideT = 0;

  function show(on) {
    clearTimeout(hideT);
    if (on) {
      el.innerHTML = `${names[other(me())]} yazıyor<span class="g-dots"><i></i><i></i><i></i></span>`;
      hideT = setTimeout(() => show(false), HIDE);
    }
    el.classList.toggle('show', on);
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
