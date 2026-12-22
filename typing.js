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

  // iki baloncuk: solda karşı taraf, sağda ben (aynı anda görünebilir)
  const dots = '<i></i><i></i><i></i>';
  el.innerHTML = `<div class="g-msg them g-typing"><b></b>${dots}</div><div class="g-msg me g-typing"><b></b>${dots}</div>`;
  const [theirs, mine] = el.children;
  let mineT = 0;

  function bubble(node, who, on) {
    const atBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 80;
    if (on) node.firstChild.textContent = names[who];
    node.classList.toggle('show', on);
    if (on && atBottom) list.scrollTop = list.scrollHeight;   // eski mesajlara bakıyorsa yerinden oynatma
  }
  function show(on) {                    // karşı taraf
    clearTimeout(hideT);
    if (on) hideT = setTimeout(() => show(false), HIDE);
    bubble(theirs, other(me()), on);
    toggle.classList.toggle('typing', on);
  }
  function showMine(on) {                // ben
    clearTimeout(mineT);
    if (on) mineT = setTimeout(() => showMine(false), HIDE);
    bubble(mine, me(), on);
  }
  function send(v) {
    if (ref && me()) F.setDoc(ref, { [me()]: v }, { merge: true }).catch(() => {});
  }
  function clear() {                     // gönderdi, sildi ya da çıktı
    if (active) send(0);
    active = false; sentAt = 0;
    showMine(false);
  }
  input.addEventListener('input', () => {
    if (!input.value.trim()) { clear(); return; }
    if (me()) showMine(true);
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

/* Oyun açıkken siteye yeni sürüm gelirse sayfa kendini yeniler (aynı bölüm açılır).
   Yalnızca oyunlarda ve yazı kutusu boşken: yarım kalan yazı kaybolmasın. */
const VERSION = new URL(import.meta.url).searchParams.get('v');
async function checkVersion() {
  const inGame = document.body.classList.contains('in-game');
  const writing = [...document.querySelectorAll('.g-compose input')].some(i => i.value.trim());
  if (!inGame || writing || document.hidden) return;
  try {
    const res = await fetch(location.pathname, { cache: 'no-store' });
    const v = (await res.text()).match(/okgame\.js\?v=(\d+)/)?.[1];
    if (!res.ok || !v || !(+v > +VERSION) || sessionStorage.getItem('g_ver') === v) return;
    sessionStorage.setItem('g_ver', v);  // aynı sürüm için en fazla bir kez
    location.reload();
  } catch (e) { /* bağlantı yok: sonra tekrar bakılır */ }
}
if (typeof document !== 'undefined' && VERSION) {
  setInterval(checkVersion, 60000);
  document.addEventListener('visibilitychange', checkVersion);
}
