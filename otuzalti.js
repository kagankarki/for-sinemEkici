// =====================================================
//  VI · 36 SORU — iki kişilik yakınlaşma oyunu
//  Arthur Aron ve arkadaşlarının 1997'deki yakınlık deneyinden esinlenir;
//  sorular bu oyun için Türkçe olarak yeniden yazıldı.
//  İki soru seti: 1997 (36 soru, sonda 4 dakika göz göze) ve 1991 (40 görev, romantik;
//  Edward Dean Melinat'ın tezindeki görevlere dayanır, metin burada yeniden yazıldı).
//  Akış: giriş → 3 perde → final.
//  İkisi de cevabını mühürler, ikisi de mühürleyince zarflar birlikte açılır.
//  İki mod: "uzak" (yazılır, mühürlenir) ve "yan" (yan yana: yazmadan konuşulur,
//  tek cihaz yeter, tek dokunuş ilerletir).
//  Her soru bir yıldız yakar; yıldızlar bir kalp çizer.
//  Kayıt: Firestore → game/otuzalti ve game/kirk; canlı işaretler ve seçili set
//  game/otuzalti/meta/canli içinde. Setler ayrı durur, biri diğerini silmez.
// =====================================================

const SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
const $ = (s, c = document) => c.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sfx = () => window.SITE_SFX || {};
const NAMES = { kagan: 'Kağan', sinem: 'Sinem' };
const other = k => (k === 'kagan' ? 'sinem' : 'kagan');

/* ---------------- sorular ---------------- */
// tip: yaz | liste (n kutu) | sec (iki seçenek) | olcek (kaydırmalı) · dk: süre sayacı
// ipy: yan yana modda gösterilecek ipucu · rol: canlandırma görevi
const Q97 = [
  { s: 'Dünyadaki herkes arasından birini bu akşam sofranıza çağırabilsen kimi seçerdin?', ip: 'Neden o kişi?' },
  { s: 'Ünlü olmak ister miydin?', tip: 'sec', sec: ['İsterdim', 'İstemezdim'], ip: 'İstersen neyle tanınmak isterdin, istemezsen neden?' },
  { s: 'Birini aramadan önce ne diyeceğini kafanda prova ettiğin olur mu?', tip: 'sec', sec: ['Olur', 'Olmaz'], ip: 'En çok kimi ararken?' },
  { s: 'Sana göre kusursuz bir gün nasıl geçer?', ip: 'Uyandığın andan uyuduğun ana kadar anlat…' },
  { s: 'En son ne zaman kendi kendine şarkı söyledin? Peki ya başka birine?', ip: 'Hangi şarkıydı?' },
  { s: '90 yaşına kadar yaşayacaksın ve 30 yaşındaki hâlinden tek bir şeyi koruyabilirsin. Hangisi kalsın?', tip: 'sec', sec: ['Zihnim', 'Bedenim'], ip: 'Neden onu seçtin?' },
  { s: 'Hayata bir gün nasıl veda edeceğine dair içinde gizli bir his var mı?', ip: 'Hiç kimseye söylemediysen burası güvenli.' },
  { s: 'İkinizde ortak olduğunu düşündüğün üç şey ne?', tip: 'liste', n: 3 },
  { s: 'Hayatında en çok neye şükrediyorsun?', ip: 'Bir kişi, bir an, bir şey…' },
  { s: 'Büyütülme şeklinde tek bir şeyi değiştirebilsen bu ne olurdu?', ip: 'Neyi, neden değiştirirdin?' },
  { s: 'Hayat hikâyeni dört dakikada, olabildiğince ayrıntılı anlat.', dk: 4, ip: 'Süreyi başlatıp yaz ya da sesli anlat…', ipy: 'Biriniz bitirince süreyi diğeri için yeniden başlatın.' },
  { s: 'Yarın sabah yeni bir yetenekle uyanacaksın. Hangisi olsun?', ip: 'Onunla ilk ne yapardın?' },

  { s: 'Bir kristal küre sana tek bir gerçeği söyleyecek: kendin, geleceğin ya da başka bir şey. Ne sorardın?', ip: 'Cevabı duymaya hazır mısın?' },
  { s: 'Uzun zamandır hayalini kurup hâlâ yapmadığın şey ne?', ip: 'Seni ne durduruyor?' },
  { s: 'Bugüne kadar en gurur duyduğun şey ne?', ip: 'Başkalarına küçük gelse de olur.' },
  { s: 'Bir dostlukta senin için en değerli şey ne?', ip: 'Olmazsa olmazın…' },
  { s: 'Hafızandaki en kıymetli an hangisi?', ip: 'O ana geri dönsen ilk neyi fark ederdin?' },
  { s: 'Hatırlaması sana en ağır gelen an hangisi?', ip: 'Sadece istediğin kadarını anlat.' },
  { s: 'Bir yıl sonra bu dünyadan ayrılacağını bilsen, bugünkü yaşayışında neyi değiştirirdin?', ip: 'Neden şimdi değiştirmiyorsun?' },
  { s: 'Dostluk sana ne ifade ediyor?', ip: 'Bir cümle de olur, bir hikâye de.' },
  { s: 'Sevgi ve şefkat hayatında ne kadar yer kaplıyor?', tip: 'olcek', uc: ['Az', 'Her yeri'], ip: 'Göstermek mi zor, almak mı?' },
  { s: 'Karşındakinde sevdiğin beş güzel özelliği sırala.', tip: 'liste', n: 5 },
  { s: 'Çocukken evinizin içi ne kadar sıcaktı?', tip: 'olcek', uc: ['Soğuk', 'Sıcacık'], ip: 'Çocukluğun çevrendekilerden daha mı mutluydu?' },
  { s: 'Annenle aranızdaki ilişki sana ne hissettiriyor?', ip: 'İlk aklına gelen kelimeyle başla.' },

  { s: '“Biz” ile başlayan, şu an ikiniz için de doğru olan üç cümle kur.', tip: 'liste', n: 3, on: 'Biz ' },
  { s: 'Cümleyi tamamla: “Keşke biriyle paylaşabilsem dediğim şey…”', ip: '…', ipy: '' },
  { s: 'Sana daha da yakın olabilmesi için, seninle ilgili bilmesi gereken önemli şey ne?', ip: 'Henüz tam anlatamadığın bir şey…' },
  { s: 'Ona, onda sevdiğin şeyi söyle. Yeni tanıştığın birine asla söyleyemeyeceğin kadar dürüst ol.', ip: 'Çekinme, zaten mühürlü.', ipy: 'Gözlerinin içine bakarak söyle.' },
  { s: 'Hayatındaki en utanç verici anlardan birini paylaş.', ip: 'Gülmek serbest, dalga geçmek yasak.' },
  { s: 'En son ne zaman birinin yanında ağladın? Peki ya tek başına?', ip: 'Seni ne ağlatmıştı?' },
  { s: 'Tanıştığınız ilk günlerde onda hemen sevdiğin şey neydi?', ip: 'İlk izlenimini hatırla…' },
  { s: 'Hangi konu, şakası yapılamayacak kadar ciddi senin için?', ip: 'Neden o konu?' },
  { s: 'Bu gece kimseyle konuşma şansın kalmadan gidecek olsan, neyi söylemediğine en çok pişman olurdun?', ip: 'Kime? Neden hâlâ söylemedin?' },
  { s: 'Evin yanıyor. Sevdiklerin ve Lila güvende. Son bir kez içeri girip tek bir şey alabilirsin: ne alırdın?', ip: 'Neden o?' },
  { s: 'Ailenden kimin yokluğu seni en derinden sarsardı?', ip: 'Neden o?' },
  { s: 'Şu an seni zorlayan bir derdini anlat ve ona “sen olsan ne yapardın?” diye sor.', ip: 'Zarflar açılınca birbirinize akıl verin.', ipy: 'Sonra birbirinize akıl verin.' },
];
// 1991 seti: sıralama özgün görevlerin sırasını izler, ortak olanlar yukarıdaki metni kullanır.
const Q91 = [
  Q97[10], Q97[30], Q97[28], Q97[32], Q97[26],
  { s: 'Sana göre kusursuz bir akşam nasıl geçer?', ip: 'Neredesiniz, ne çalıyor, gece nasıl bitiyor?' },
  { s: 'Onda çekici bulduğun on şeyi say. Görünüşü, giyimi, huyu, hepsi olur.', tip: 'liste', n: 10, ipy: 'Birer birer, sırayla söyleyin. Tekrar etmek yok.' },
  Q97[8], Q97[11], Q97[22], Q97[16], Q97[17],

  Q97[5], Q97[14], Q97[4], Q97[13], Q97[12], Q97[35], Q97[7], Q97[1], Q97[18], Q97[34], Q97[2], Q97[33], Q97[0], Q97[24],

  Q97[27],
  { s: 'Bir ilişkide senin için her şeyden önce gelen ne?', ip: 'O olmasa kalmazdım dediğin şey…' },
  { s: 'Bu gece onu nefessiz bırakmak istesen ne giyerdin?', ip: 'Baştan ayağa tarif et.' },
  Q97[20],
  { s: 'Hiç sevgili olmamışsınız gibi yap ve ona ilk kez çıkma teklif et.', rol: 1, ip: 'Teklifini yaz. Zarflar açılınca ikiniz de ne hissettiğinizi söyleyin.', ipy: 'Teklifi alan, o an ne hissettiğini söylesin. Sonra yer değiştirin.' },
  Q97[25],
  { s: 'Bir oyunun sahnesindesiniz. Senaryoda ona âşık olmaya başladığını ilk kez itiraf ediyorsun. Oyna.', rol: 1, ip: 'Repliğini yaz. Zarflar açılınca birbirinize sesli okuyun.', ipy: 'Karşındaki sahnede kalıp cevap versin: bunu duymak nasıl hissettirdi? Sonra yer değiştirin.' },
  { s: 'Üç dakika boyunca hiç konuşmadan birbirinizin gözlerine bakın.', rol: 1, dk: 3, ip: 'Süre bitince tek cümleyle yaz: ne hissettin?', ipy: 'Süreyi başlatın ve telefonu bırakın. Gülmek serbest, konuşmak yasak.' },
  Q97[29], Q97[9], Q97[23], Q97[6],
  { s: 'Sevgi senin için ne demek?', ip: 'Sözlükteki değil, seninki.' },
  Q97[31],
];
const SETS = {
  97: {
    ad: '36 Soru', yil: '1997', q: Q97, bas: [0, 12, 24], doc: 'otuzalti', goz: true, sure: ['Bir buçuk saat', 'Bir saat'], son: '<li><b>Finalde dört dakika göz göze bakın.</b> Hiç konuşmadan.</li>',
    lead: 'Psikolog Arthur Aron ve ekibi, birbirini hiç tanımayan insanları 36 soruyla yakınlaştırmayı denedi. Siz yabancı değilsiniz, o yüzden daha da derine ineceksiniz.',
    perde: [
      { ad: 'Tanışma', alt: 'Birbirinizi zaten tanıyorsunuz. Şimdi ilk kez karşılaşmış gibi yapın.' },
      { ad: 'Yakınlaşma', alt: 'Sorular derinleşiyor. Acele yok, bu perdede biraz daha yavaşlayın.' },
      { ad: 'Kalp', alt: 'En cesur kısım. Buradan sonrası sadece ikinizin arasında.' }],
  },
  91: {
    ad: 'Romantik Sürüm', yil: '1991', q: Q91, bas: [0, 12, 26], doc: 'kirk', goz: false, sure: ['İki saat', 'Bir buçuk saat'], son: '<li><b>Rol yapmaktan çekinmeyin.</b> Çıkma teklifi, aşk itirafı ve üç dakikalık göz göze bakma üçüncü perdede.</li>',
    lead: 'Meşhur 36 sorunun 1991’deki ilk hâli: 40 görev, daha cesur ve açıkça romantik. Bu deneyde tanışan bir çift sonradan evlendi.',
    perde: [
      { ad: 'Kıvılcım', alt: 'Bu sürüm beklemez. Daha ilk perdeden birbirinizi neden çekici bulduğunuzu söyleyeceksiniz.' },
      { ad: 'Yakınlık', alt: 'Biraz soluklanın. Hayaller, korkular ve ikinizin ortak yanları.' },
      { ad: 'Ateş', alt: 'Soruların yanına roller ekleniyor. Oyunu ciddiye alın, birbirinizi değil.' }],
  },
};
const GAZE = 240;
let cur = '', S = null, Q = null, N = 0, PERDE = null, STEPS = [], PTS = [];
const pOf = i => (i >= S.bas[2] ? 2 : i >= S.bas[1] ? 1 : 0);
function useSet(id) {
  cur = SETS[id] ? String(id) : '97';
  S = SETS[cur]; Q = S.q; N = Q.length; PERDE = S.perde;
  STEPS = [{ k: 'giris' }];
  Q.forEach((q, i) => { if (S.bas.includes(i)) STEPS.push({ k: 'perde', p: pOf(i) }); STEPS.push({ k: 'soru', i }); });
  if (S.goz) STEPS.push({ k: 'goz' });
  STEPS.push({ k: 'son' });
  buildSky();
}

/* ---------------- Firebase ---------------- */
let F = null, db = null, ref = null, live = null;
async function connect() {
  if (live) return;
  const cfg = window.FIREBASE_CONFIG;
  if (!cfg) throw new Error('nocfg');
  const [A, FS] = await Promise.all([import(SDK + 'firebase-app.js'), import(SDK + 'firebase-firestore.js')]);
  F = FS;
  db = F.getFirestore(A.getApps().length ? A.getApp() : A.initializeApp(cfg));
  live = F.doc(db, 'game', 'otuzalti', 'meta', 'canli');
}
const fresh = () => ({ v: 1, mod: '', step: 0, n: {}, go: { kagan: -1, sinem: -1 }, a: {}, h: {}, goz: { kagan: false, sinem: false } });

/* ---------------- durum ---------------- */
const root = $('#otuz'), stage = $('#kStage'), sky = $('#kSky'), scroller = $('#kScroll');
const mem = $('#kMem'), toast = $('#kToast'), beat = $('#kBeat');
let me = null, D = null, isOpen = false, unsub = null, unsubLive = null, lastKey = '', lastStep = -1, wasBoth = false;

const step = () => STEPS[D?.step] || STEPS[0];
const ans = (i, who) => D?.a?.[i]?.[who];
const both = i => !!(ans(i, 'kagan') && ans(i, 'sinem'));
const done = () => Q.reduce((n, _, i) => n + (both(i) ? 1 : 0), 0);
const went = who => D?.go?.[who] === D?.step;

async function act(fn) { try { await fn(); } catch (e) { flash('Bağlantı sorunu, tekrar dene.'); } }
let flashT = 0;
function flash(t) {
  toast.textContent = t; toast.classList.add('show');
  clearTimeout(flashT); flashT = setTimeout(() => toast.classList.remove('show'), 3000);
}

/* ---------------- gökyüzü: yıldızlardan kalp ---------------- */
const heartPt = i => {                          // alt uçtan başlar, saat yönünde bir kalp çizer
  const t = Math.PI + (i / N) * Math.PI * 2;
  const x = 16 * Math.sin(t) ** 3, y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
  return [160 + x * 8.6, 132 - y * 8.2];
};
function buildSky() {
  PTS = Q.map((_, i) => heartPt(i));
  const lines = PTS.map((p, i) => { const q = PTS[(i + 1) % N]; return `<line data-l="${i}" x1="${p[0]}" y1="${p[1]}" x2="${q[0]}" y2="${q[1]}" pathLength="1"/>`; }).join('');
  const stars = PTS.map((p, i) => `<g class="k-star p${pOf(i)}" data-s="${i}" transform="translate(${p[0].toFixed(1)} ${p[1].toFixed(1)})"><circle class="hit" r="12"/><circle class="halo" r="8"/><circle class="core" r="2.6"/></g>`).join('');
  sky.innerHTML = `<svg viewBox="0 0 320 290" role="img" aria-label="Yıldız haritası"><path class="k-fill" d="M${PTS.map(p => p.map(v => v.toFixed(1)).join(' ')).join('L')}Z"/>${lines}${stars}</svg><p class="k-count" id="kCount"></p>`;
}
function drawSky() {
  const s = step(), n = done();
  for (let i = 0; i < N; i++) {
    const g = $(`[data-s="${i}"]`, sky), on = both(i), cur = s.k === 'soru' && s.i === i;
    if (on && !g.classList.contains('on') && lastStep >= 0) g.classList.add('born');
    g.classList.toggle('on', on);
    g.classList.toggle('cur', cur && !on);
    g.setAttribute('aria-label', `${i + 1}. soru`);
    $(`[data-l="${i}"]`, sky).classList.toggle('on', on && both((i + 1) % N));
  }
  $('#kCount').textContent = n ? `${n} yıldız yandı${n < N ? `, ${N - n} kaldı` : ''}` : '';
  root.classList.toggle('full', n === N);
}
function makeStars() {                          // arka plan: üç katman, sadece saydamlık değişir
  const box = $('#kStars');
  if (box.childElementCount) return;
  for (let l = 0; l < 3; l++) {
    const d = document.createElement('i');
    d.style.boxShadow = Array.from({ length: 34 }, () => `${(Math.random() * 100).toFixed(1)}vw ${(Math.random() * 100).toFixed(1)}vh 0 ${Math.random() < 0.15 ? 0.6 : 0}px rgba(255,${225 + (Math.random() * 30 | 0)},${225 + (Math.random() * 30 | 0)},${(0.3 + Math.random() * 0.6).toFixed(2)})`).join(',');
    d.style.animationDelay = `${-l * 2.3}s`;
    box.append(d);
  }
}

/* ---------------- çizim ---------------- */
function mode() {
  if (!me) return 'kim';
  if (!D) return 'bekle';
  const s = step();
  if (s.k !== 'soru') return s.k;
  if (yan()) return 'yan';
  return both(s.i) ? 'acik' : ans(s.i, me) ? 'muhur' : 'yaz';
}
function render() {
  if (!isOpen) return;
  const m = mode(), key = [cur, me, D?.step, yan(), D?.mod, m].join('|');
  root.dataset.mode = m;
  if (D) {
    const s = step(), p = s.k === 'soru' ? pOf(s.i) : s.k === 'perde' ? s.p : s.k === 'giris' ? 0 : 2;
    root.dataset.perde = p;
    drawSky();
  }
  if (key !== lastKey) {
    const opened = m === 'acik' && lastKey.endsWith('|muhur') || (m === 'acik' && lastKey.endsWith('|yaz'));
    const same = !!lastKey && lastStep === D?.step && m === 'giris';   // mod seçince sayfa zıplamasın
    lastKey = key;
    stopGaze();
    stage.innerHTML = VIEW[m]();
    stage.classList.toggle('instant', m === 'acik' && !opened);
    stage.classList.toggle('still', same);
    if (yan() && lastStep >= 0 && D.step === lastStep + 1 && STEPS[lastStep].k === 'soru') { sfx().sunrise?.(); navigator.vibrate?.(30); heartsUp(4); }
    if (!same) scroller.scrollTo?.({ top: 0, behavior: 'smooth' });
    if (opened) { sfx().sunrise?.(); navigator.vibrate?.([20, 60, 40]); setTimeout(() => heartsUp(6), 1500); }
    if (m === 'son' && lastStep >= 0 && lastStep !== D.step) { sfx().sunrise?.(); heartsUp(26); }
    if (m === 'yaz') restoreDraft();
  }
  lastStep = D ? D.step : -1;
  liveBits();
}
const words = s => s.split(' ').map((w, i) => `<span style="--i:${i}">${esc(w)}</span>`).join(' ');
const goBtn = label => `<div class="k-go"><button class="k-btn" data-act="go" data-label="${esc(label)}">${esc(label)}</button><p class="k-wait" id="kWait"></p></div>`;
const seal = who => `<span class="k-seal ${who}">${NAMES[who][0]}</span>`;

function ansHTML(q, a) {                         // bir cevabın okunur hâli
  if (!a) return '<p class="k-soft">cevap yok</p>';
  if (a.pas) return '<p class="k-soft">Bu soruyu pas geçti. Belki başka bir gece…</p>';
  if (a.talk) return '<p class="k-soft">Bunu sesli anlattı 🎙️</p>';
  let h = '';
  if (q.tip === 'sec' && q.sec[a.c]) h += `<p class="k-pickd">${esc(q.sec[a.c])}</p>`;
  if (q.tip === 'olcek') h += `<div class="k-meter"><i style="--v:${+a.o || 0}%"></i><span>${esc(q.uc[0])}</span><span>${esc(q.uc[1])}</span></div>`;
  if (q.tip === 'liste') h += `<ol>${(a.l || []).map(x => `<li>${esc((q.on || '') + x)}</li>`).join('')}</ol>`;
  if (a.t) h += `<p>${esc(a.t)}</p>`;
  return h;
}
const letter = (i, who, delay) => {
  const h = D.h?.[i]?.[who];                     // bu cevaba karşı tarafın bıraktığı kalp
  return `<article class="k-letter ${who}" style="--d:${delay}s"><header>${seal(who)}<b>${NAMES[who]}${who === me ? ' <em>(sen)</em>' : ''}</b>
    ${who !== me ? `<button type="button" class="k-heart" data-heart="${i}" aria-label="Bu cevaba kalp bırak" aria-pressed="${!!h}">♥</button>` : `<span class="k-heart got" data-got="${i}" ${h ? '' : 'hidden'} title="${NAMES[other(me)]} kalp bıraktı">♥</span>`}</header>
    <div class="k-text">${ansHTML(Q[i], ans(i, who))}</div></article>`;
};
const qHead = i => `<p class="k-no">${PERDE[pOf(i)].ad} · ${i + 1}/${N}${Q[i].rol ? ' · canlandırma' : ''}</p><h2 class="k-q">${words(Q[i].s)}</h2>`;

// Giriş ekranında ve üstteki "kurallar" düğmesinde aynı metin görünür.
const STEPSUZAK = () => `
    <li><b>İkiniz de aynı anda girin.</b> Telefonda ya da görüntülü konuşurken oynayın. ${S.sure[0]} kadar ayırın.</li>
    <li><b>Aynı soruyu ikiniz de cevaplayın.</b> Yazıp “Mühürle”ye basın. Sesli anlatmak isterseniz “sesli anlattım”a dokunun.</li>
    <li><b>Zarflar birlikte açılır.</b> İkiniz de mühürlemeden kimse kimsenin cevabını göremez.</li>
    <li><b>Cevapları konuşun.</b> Asıl oyun burada. “Neden?” diye sorun, sevdiğiniz cevaba ♥ bırakın.</li>
    <li><b>Hazır olunca ilerleyin.</b> Sonraki soru ikiniz de basınca gelir ve gökyüzünde bir yıldız yanar.</li>
    ${S.son}`;
const STEPSYAN = () => `
    <li><b>Tek telefon yeter.</b> Aranıza koyun. İkiniz de açarsanız ekranlar birlikte ilerler. ${S.sure[1]} kadar ayırın.</li>
    <li><b>Soruyu sesli okuyun.</b> Kimin önce anlatacağı ekranda yazar, her soruda değişir.</li>
    <li><b>İkiniz de anlatın.</b> Yazmak yok. Biri anlatırken diğeri sadece dinlesin, sonra “neden?” diye sorsun.</li>
    <li><b>Bitince “İkimiz de anlattık”a basın.</b> Bir yıldız yanar, sonraki soru gelir.</li>
    <li><b>İsterseniz bir not bırakın.</b> Unutmak istemediğiniz bir cümle hatıra defterinize girer.</li>
    ${S.son}`;
const yan = () => D?.mod === 'yan';
const modeCards = () => `<div class="k-modes" role="radiogroup" aria-label="Nasıl oynayacaksınız?">
    <button type="button" role="radio" data-mod="yan" aria-checked="${yan()}"><span class="k-duo near"><i></i><i></i></span><b>Yan yanayız</b><small>Yazmak yok, konuşarak. Tek telefon yeter.</small></button>
    <button type="button" role="radio" data-mod="uzak" aria-checked="${D?.mod === 'uzak'}"><span class="k-duo far"><i></i><i></i></span><b>Uzaktayız</b><small>Yazıp mühürlersiniz, zarflar birlikte açılır.</small></button></div>`;
const setCards = () => `<div class="k-modes k-sets" role="radiogroup" aria-label="Hangi sorular?">${['97', '91'].map(k => `
    <button type="button" role="radio" data-set="${k}" aria-checked="${cur === k}"><em>${SETS[k].yil}</em><b>${SETS[k].ad}</b><small>${k === '97' ? 'Hafiften derine. 36 soru, sonunda dört dakika göz göze.' : 'Daha cesur. 40 görev; flört, itiraf ve rol yapma var.'}</small></button>`).join('')}</div>`;
const DENEY91 = `<section class="k-info"><h3>Deneyin sonunda ne olmuş?</h3>
  <p>Psikolog Edward Dean Melinat, 1991’de birbirini tanımayan 48 kadınla 48 erkeği eşleştirdi. Her çift bir odada baş başa bir buçuk saat geçirip bu görevleri yaptı.</p>
  <ul class="k-rules">
    <li><b>Tek buluşma yetebiliyor.</b> Teze göre karşılıklı açılmak ve rol yapmak, tek oturumda bile hatırı sayılır bir yakınlık kurabiliyor.</li>
    <li><b>Bir çift evlendi.</b> “36 soruyla âşık olup evlendiler” hikâyesinin aslı bu deney.</li>
    <li><b>Asıl liste sonradan ortaya çıktı.</b> Bir meraklı Arthur Aron’a yazıp özgün görevleri istedi, liste öyle yayımlandı.</li>
    <li><b>36 sorunun atası bu.</b> 40 görevin çoğu 1997 listesinde de var; flört ve rol yapma kısımları ise yok.</li>
  </ul>
  <p class="k-src">Görevler Edward Dean Melinat’ın 1991 tarihli tezine dayanır; özgün metnin hakları ona aittir. Buradaki Türkçe metin çeviri değildir, bu oyun için yeniden yazıldı. Bilgi kaynağı: tezin yayımlanan özeti ve Scientific American.</p></section>`;
const info = () => `<section class="k-info"><h3>Nasıl oynanır?</h3>
  <ol class="k-steps">${yan() ? STEPSYAN() : STEPSUZAK()}
  </ol></section>
  <section class="k-info"><h3>Kurallar</h3>
  <ul class="k-rules">
    <li><b>Dürüst olun.</b> Güzel görünen cevabı değil, gerçek olanı yazın.</li>
    <li><b>Sırayla gidin.</b> Sorular bilerek kolaydan zora diziliyor.</li>
    <li><b>Yargılamak yok.</b> Burada söylenen, sonraki kavgada kullanılmaz.</li>
    <li><b>Zorlamak yok.</b> Ağır gelen soruyu “bunu pas geç” ile atlayın, nedenini sormayın.</li>
    <li><b>Acele yok.</b> İstediğiniz yerde bırakın, kaldığınız yerden devam edersiniz.</li>
  </ul></section>
  ${cur === '91' ? DENEY91 : DENEY97}`;
const DENEY97 = `<section class="k-info"><h3>Deneyin sonunda ne olmuş?</h3>
  <p>1997’de yayımlanan deneyde birbirini tanımayan çiftlerin bir kısmı bu soruları, bir kısmı havadan sudan soruları 45 dakika boyunca konuştu.</p>
  <ul class="k-rules">
    <li><b>Soruları konuşanlar daha fazla yakınlaştı.</b> 45 dakika sonra hissettikleri yakınlık, başka insanların en yakın ilişkilerinde hissettiği ortalama yakınlığa ulaştı.</li>
    <li><b>Aynı fikirde olmak gerekmedi.</b> Önemli konularda farklı düşünen, hatta deneyin işe yarayacağına inanmayan çiftler de yakınlaştı.</li>
    <li><b>Evlenen bir çift gerçekten var.</b> Ama 1997’den değil, soruların 1991’deki daha romantik ilk hâlini deneyenlerden.</li>
    <li><b>Amaç âşık etmek değildi.</b> Araştırmacılar soruları yakınlık kurmak için hazırladı. “Âşık eden 36 soru” ününü 2015’te bir gazete yazısı yaydı.</li>
    <li><b>Birlikte olanlarda da işe yarıyor.</b> İki çiftin birlikte denediği çalışmalarda, çiftlerin kendi aralarındaki yakınlık ve tutku da arttı.</li>
  </ul>
  <p class="k-src">Kaynak: Aron ve ark., 1997, Personality and Social Psychology Bulletin; Greater Good in Action (UC Berkeley); Scientific American. Sorular burada size göre yeniden yazıldı.</p></section>`;

const VIEW = {
  bekle: () => '<p class="k-soft">gökyüzü açılıyor…</p>',
  kim: () => `<h2 class="k-title">Sen kimsin?</h2><div class="k-row"><button class="k-btn ghost" data-act="me-kagan">Kağan</button><button class="k-btn ghost" data-act="me-sinem">Sinem</button></div>`,
  giris: () => `<h2 class="k-title">${S.ad}</h2><p class="k-lead">${S.lead}</p>
    <h3 class="k-ask">Hangi sorular?</h3>${setCards()}
    <h3 class="k-ask">Nasıl oynayacaksınız?</h3>${modeCards()}${info()}${goBtn('Başlayalım')}<p class="k-small"><button class="k-link" data-act="swap">ben ${NAMES[other(me)]}’ım</button></p>`,
  perde: () => { const p = step().p; return `<p class="k-no">${['Birinci', 'İkinci', 'Üçüncü'][p]} perde</p><h2 class="k-title big">${PERDE[p].ad}</h2><p class="k-lead">${PERDE[p].alt}</p>${goBtn(p ? 'Devam edelim' : 'İlk soruya geç')}`; },
  yaz: () => {
    const { i } = step(), q = Q[i];
    let f = '';
    if (q.dk) f += `<div class="k-timer" id="kTimer"><button type="button" class="k-chip" data-act="timer">${q.dk} dakikayı başlat</button></div>`;
    if (q.tip === 'sec') f += `<div class="k-choices" role="radiogroup">${q.sec.map((s, c) => `<button type="button" role="radio" aria-checked="false" data-c="${c}">${esc(s)}</button>`).join('')}</div>`;
    if (q.tip === 'olcek') f += `<label class="k-scale"><input type="range" min="0" max="100" value="50" id="kRange" aria-label="${esc(q.uc.join(' – '))}"><span>${esc(q.uc[0])}</span><span>${esc(q.uc[1])}</span></label>`;
    if (q.tip === 'liste') f += `<ol class="k-list">${Array.from({ length: q.n }, (_, k) => `<li>${q.on ? `<em>${esc(q.on)}</em>` : ''}<input maxlength="140" data-n="${k}" autocomplete="off" enterkeyhint="next" aria-label="${k + 1}. madde"></li>`).join('')}</ol>`;
    else f += `<textarea id="kText" maxlength="1500" rows="4" placeholder="${esc(q.ip || '')}"></textarea>`;
    return `${qHead(i)}<form class="k-form" id="kForm">${f}<button class="k-btn" type="submit">Mühürle</button></form>
      <p class="k-small"><button class="k-link" data-act="talk">sesli anlattım</button> · <button class="k-link" data-act="pas">bunu pas geç</button></p><p class="k-wait" id="kWait"></p>`;
  },
  yan: () => {
    const { i } = step(), q = Q[i], first = i % 2 ? 'sinem' : 'kagan';
    return `${qHead(i)}${q.sec ? `<p class="k-or">${q.sec.map(esc).join(' <i>/</i> ')}</p>` : ''}
      ${q.ipy ?? q.ip ? `<p class="k-lead">${esc(q.ipy ?? q.ip)}</p>` : ''}
      <p class="k-turn">${seal(first)} <span>Önce <b>${NAMES[first]}</b> anlatsın, sonra ${NAMES[other(first)]}</span></p>
      ${q.dk ? `<div class="k-timer" id="kTimer"><button type="button" class="k-chip" data-act="timer">${q.dk} dakikayı başlat</button></div>` : ''}
      <div class="k-go"><button class="k-btn" data-act="told">${q.rol ? 'İkimiz de yaptık' : 'İkimiz de anlattık'}</button></div>
      <label class="k-note"><span>Unutmak istemediğiniz bir cümle var mı? (isteğe bağlı)</span><input id="kNote" maxlength="240" autocomplete="off" value="${esc(D.n?.[i] || '')}"></label>
      <p class="k-small"><button class="k-link" data-act="prev">önceki soru</button> · <button class="k-link" data-act="skip">bunu pas geçelim</button></p>`;
  },
  muhur: () => { const { i } = step(); return `${qHead(i)}<div class="k-envs"><div class="k-env closed ${me}">${seal(me)}<span>Senin zarfın mühürlü</span></div><div class="k-env ${other(me)}" id="kTheirs"><span class="k-pen">✎</span><span>${NAMES[other(me)]}</span></div></div>
      <p class="k-wait" id="kWait"></p><p class="k-small"><button class="k-link" data-act="edit">mührü kırıp düzelt</button></p>`; },
  acik: () => { const { i } = step(); return `${qHead(i)}<div class="k-letters">${letter(i, 'kagan', 0.25)}${letter(i, 'sinem', 0.7)}</div>${goBtn(i === N - 1 ? (S.goz ? 'Son bir şey kaldı' : 'Gökyüzüne bak') : pOf(i + 1) !== pOf(i) ? 'Perdeyi kapat' : 'Sonraki yıldız')}`; },
  goz: () => `<p class="k-no">Son adım</p><h2 class="k-title">Dört dakika göz göze</h2>
    <p class="k-lead">Karşı karşıya geçin ya da görüntülü arayın. Hiç konuşmadan, dört dakika boyunca sadece birbirinizin gözlerine bakın. İlk dakika garip gelir, sonrası gelmez.</p>
    <p class="k-small">Bu adım 1997 listesinde yok; soruların 1991’deki ilk hâlinde üç dakika olarak geçiyor.</p>
    <div class="k-gaze" id="kGaze"><i class="kagan"></i><i class="sinem"></i><b id="kClock">4:00</b></div>
    <div id="kGazeBtns"><button class="k-btn" data-act="gaze">Hazırım</button></div><p class="k-wait" id="kWait"></p>
    <p class="k-small"><button class="k-link" data-act="go" data-label="bunu tamamladık, bitir">bunu tamamladık, bitir</button></p>`,
  son: () => {
    let w = 0, hearts = 0, talk = 0;
    for (let i = 0; i < N; i++) for (const k of ['kagan', 'sinem']) {
      const a = ans(i, k) || {};
      w += [a.t || '', ...(a.l || [])].join(' ').split(/\s+/).filter(Boolean).length;
      if (a.talk) talk++;
      if (D.h?.[i]?.[k]) hearts++;
    }
    return `<h2 class="k-title big">Kağan <span class="k-red">♥</span> Sinem</h2><p class="k-lead">${N} soru, ${N} yıldız, bir kalp. Bir yıldıza dokun, o gece ne söylediğinizi yeniden oku.</p>
      <div class="k-stats">${w ? `<span><b>${w}</b>kelime yazdınız</span>` : `<span><b>${N}</b>soruyu geride bıraktınız</span>`}${hearts || w ? `<span><b>${hearts}</b>kalp bıraktınız</span>` : `<span><b>${Object.values(D.n || {}).filter(Boolean).length}</b>hatıra notu bıraktınız</span>`}<span><b>${talk}</b>cevabı sesli anlattınız</span></div>
      <button class="k-btn" data-act="book">Hatıra defterini aç</button><p class="k-small"><button class="k-link" data-act="reset">cevapları silip baştan başla</button></p>
      <h3 class="k-ask" style="margin-top:2.4rem">Diğer set</h3>${setCards()}`;
  },
};

/* Sahneyi yeniden çizmeden değişen küçük parçalar (yazarken imleç kaybolmasın). */
let ptOn = false, ptTyping = false;
function liveBits() {
  const o = me && other(me), dot = $('#kWho');
  dot.innerHTML = o ? `<i class="${ptOn ? 'on' : ''}"></i>${NAMES[o]}${ptOn ? ' burada' : ''}` : '';
  if (!D || !me) return;
  const s = step(), wait = $('#kWait'), m = mode();
  stage.querySelectorAll('[data-act="go"]').forEach(b => {
    b.classList.toggle('waiting', went(me));
    b.textContent = went(me) ? `${NAMES[o]} bekleniyor…` : b.dataset.label;
  });
  let t = '';
  if (m === 'yaz' || m === 'muhur') t = ans(s.i, o) ? `${NAMES[o]} zarfını mühürledi. Sıra sende.` : ptTyping ? `${NAMES[o]} yazıyor…` : m === 'muhur' ? `${NAMES[o]} mühürleyince zarflar birlikte açılacak.` : '';
  else if (m === 'goz' && !gaze) t = D.goz?.[o] ? `${NAMES[o]} hazır, seni bekliyor.` : D.goz?.[me] ? `${NAMES[o]} hazır olunca süre başlayacak.` : '';
  else if (went(o) && !went(me)) t = `${NAMES[o]} hazır, seni bekliyor.`;
  if (wait && wait.textContent !== t) wait.textContent = t;
  $('#kTheirs')?.classList.toggle('writing', ptTyping);
  if (m === 'goz' && !gaze) {
    const b = $('[data-act="gaze"]', stage);
    if (b) { b.textContent = D.goz?.kagan && D.goz?.sinem ? 'Süreyi yeniden başlat' : yan() ? 'Süreyi başlat' : D.goz?.[me] ? 'Vazgeç' : 'Hazırım'; }
  }
  if (s.k === 'soru') {
    stage.querySelectorAll('[data-heart]').forEach(b => b.setAttribute('aria-pressed', !!D.h?.[b.dataset.heart]?.[o]));
    stage.querySelectorAll('[data-got]').forEach(b => { const on = !!D.h?.[b.dataset.got]?.[me]; if (on && b.hidden) navigator.vibrate?.(15); b.hidden = !on; });
  }
}

/* ---------------- cevap yazma ---------------- */
const draftKey = () => `k36_${cur}_${me}_${step().i}`;
function readForm() {
  const q = Q[step().i], a = {};
  const t = $('#kText'); if (t) a.t = t.value.trim();
  if (q.tip === 'sec') { const c = $('.k-choices [aria-checked="true"]', stage); a.c = c ? +c.dataset.c : -1; }
  if (q.tip === 'olcek') a.o = +$('#kRange').value;
  if (q.tip === 'liste') a.l = [...stage.querySelectorAll('.k-list input')].map(x => x.value.trim());
  return a;
}
function saveDraft() { try { localStorage.setItem(draftKey(), JSON.stringify(readForm())); } catch (e) { /* dolu olabilir */ } }
function restoreDraft() {
  let a = null;
  try { a = JSON.parse(localStorage.getItem(draftKey())); } catch (e) { /* bozuk taslak */ }
  if (a) {
    const t = $('#kText'); if (t) t.value = a.t || '';
    if (a.c >= 0) $(`.k-choices [data-c="${a.c}"]`, stage)?.setAttribute('aria-checked', 'true');
    if (a.o !== undefined && $('#kRange')) $('#kRange').value = a.o;
    (a.l || []).forEach((v, k) => { const x = $(`.k-list [data-n="${k}"]`, stage); if (x) x.value = v; });
  }
  growText(); paintRange();
}
function growText() { const t = $('#kText'); if (t) { t.style.height = 'auto'; t.style.height = Math.max(t.scrollHeight, 120) + 'px'; } }
function paintRange() { const r = $('#kRange'); if (r) r.style.setProperty('--v', r.value + '%'); }
function submit(a) {
  const { i } = step(), form = $('#kForm');
  if (!a) {
    a = readForm();
    const q = Q[i], bad = q.tip === 'sec' ? a.c < 0 : q.tip === 'liste' ? a.l.some(x => !x) : q.tip === 'olcek' ? false : !a.t;
    if (bad) {
      form.classList.remove('shake'); void form.offsetWidth; form.classList.add('shake');
      flash(q.tip === 'sec' ? 'Önce birini seç.' : q.tip === 'liste' ? 'Hepsini doldur, sonra mühürle.' : 'Zarfı boş mühürleme, bir şeyler yaz.');
      return;
    }
  }
  sfx().crackle?.(); navigator.vibrate?.(25);
  ping({ typ: 0 });
  act(() => F.updateDoc(ref, { [`a.${i}.${me}`]: a }));
}
function edit() {
  const { i } = step(), mine = ans(i, me);
  if (mine && !mine.pas && !mine.talk) try { localStorage.setItem(draftKey(), JSON.stringify(mine)); } catch (e) { /* taslak yazılamadı */ }
  act(() => F.runTransaction(db, async tx => {       // karşı taraf o sırada mühürlediyse zarflar açılmıştır, geri alma
    const d = (await tx.get(ref)).data();
    if (d && !d.a?.[i]?.[other(me)]) tx.update(ref, { [`a.${i}.${me}`]: F.deleteField() });
  }));
}
function advance() {
  if (yan()) return;                             // yan yana modda tek dokunuş ilerletir
  const at = D.step;
  if (D.go?.kagan !== at || D.go?.sinem !== at || at >= STEPS.length - 1) return;
  F.runTransaction(db, async tx => {
    const d = (await tx.get(ref)).data();
    if (d && d.step === at && d.go?.kagan === at && d.go?.sinem === at) tx.update(ref, { step: at + 1 });
  }).catch(() => {});
}

/* Yan yana: iki telefon da açıksa aynı anda basılsa bile tek adım ilerler. */
function forward(extra) {
  const at = D.step, s = step();
  act(() => F.runTransaction(db, async tx => {
    const d = (await tx.get(ref)).data();
    if (!d || d.step !== at || at >= STEPS.length - 1) return;
    const up = { step: at + 1 };
    if (extra) for (const w of ['kagan', 'sinem']) if (!d.a?.[s.i]?.[w]) up[`a.${s.i}.${w}`] = extra;   // daha önce yazılmış cevabı ezme
    tx.update(ref, up);
  }));
}
function back() {
  const at = D.step;
  let to = at - 1;
  while (to > 0 && STEPS[to].k !== 'soru') to--;
  if (to < 1) { flash('Bu ilk soru.'); return; }
  act(() => F.runTransaction(db, async tx => { const d = (await tx.get(ref)).data(); if (d && d.step === at) tx.update(ref, { step: to }); }));
}
function saveNote() {
  const x = $('#kNote'), { i } = step();
  if (x && i !== undefined && x.value.trim() !== (D.n?.[i] || '')) act(() => F.updateDoc(ref, { [`n.${i}`]: x.value.trim() }));
}
function setMod(m) {
  if (!D || D.mod === m) return;
  navigator.vibrate?.(8);
  act(() => F.updateDoc(ref, { mod: m, go: { kagan: -1, sinem: -1 } }));
  if (!mem.hidden) { closeMem(); flash(m === 'yan' ? 'Yan yana moda geçildi.' : 'Uzaktan moda geçildi.'); }
}

function setSet(id) {                            // her setin yeri ve cevapları ayrı saklanır
  if (id === cur || !live) return;
  navigator.vibrate?.(8);
  if (!mem.hidden) closeMem();
  act(() => F.setDoc(live, { set: id }, { merge: true }));
}

/* ---------------- süreler ---------------- */
let timerI = 0, gaze = null, lock = null;
const mmss = s => `${(s / 60) | 0}:${String(s % 60).padStart(2, '0')}`;
function startTimer() {
  const box = $('#kTimer'), end = Date.now() + Q[step().i].dk * 60000;
  clearInterval(timerI);
  const tick = () => {
    if (!box.isConnected) { clearInterval(timerI); return; }
    const s = Math.max(0, Math.round((end - Date.now()) / 1000));
    box.innerHTML = s ? `<b>${mmss(s)}</b>` : '<b>süre doldu, toparla…</b>';
    if (!s) { clearInterval(timerI); sfx().sunrise?.(); navigator.vibrate?.(60); }
  };
  tick(); timerI = setInterval(tick, 500);
}
function startGaze() {
  stopGaze();
  const end = Date.now() + GAZE * 1000, box = $('#kGaze');
  if (!box) return;
  $('#kGazeBtns').hidden = true; $('#kWait').textContent = '';
  navigator.wakeLock?.request('screen').then(l => { if (gaze) lock = l; else l.release(); }).catch(() => {});
  box.classList.add('run');
  const tick = () => {
    const s = Math.max(0, Math.round((end - Date.now()) / 1000));
    box.style.setProperty('--p', 1 - s / GAZE);
    $('#kClock').textContent = s ? mmss(s) : '♥';
    if (s) return;
    stopGaze();
    box.classList.add('met');
    sfx().sunrise?.(); navigator.vibrate?.([40, 80, 40, 80, 120]); heartsUp(18);
    $('#kGazeBtns').hidden = false;
    $('#kGazeBtns').innerHTML = '<button class="k-btn" data-act="go" data-label="Gökyüzüne bak">Gökyüzüne bak</button>';
    liveBits();
  };
  gaze = setInterval(tick, 250); tick();
}
function stopGaze() {
  clearInterval(gaze); gaze = null;
  lock?.release?.().catch?.(() => {}); lock = null;
  $('#kGaze')?.classList.remove('run');
}

/* ---------------- canlı işaretler: burada mı, yazıyor mu, kalp ---------------- */
let L = null, onT = 0, typT = 0, beatT = 0, typSent = 0, onI = 0;
function ping(v) { if (live && me) F.setDoc(live, { [me]: v }, { merge: true }).catch(() => {}); }
function onLive(s) {
  const d = s.data() || {};
  if (!unsub || (d.set || '97') !== cur) subscribe(d.set || '97');
  const o = me && other(me), now = (o && d[o]) || {}, was = L && o ? L[o] || {} : null;
  L = d;
  if (!was) return;                              // ilk kayıt eski olabilir
  if (now.on !== was.on) { ptOn = !!now.on; clearTimeout(onT); if (ptOn) onT = setTimeout(() => { ptOn = false; liveBits(); }, 32000); }
  if (now.typ !== was.typ) { ptTyping = !!now.typ; clearTimeout(typT); if (ptTyping) typT = setTimeout(() => { ptTyping = false; liveBits(); }, 4500); }
  if (now.beat !== was.beat && now.beat) { heartsUp(3, o); navigator.vibrate?.([30, 90, 30]); }
  liveBits();
}
function heartsUp(n, who = me) {                 // ekrandan yükselen kalpler
  if (!isOpen || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (let k = 0; k < n; k++) {
    const h = document.createElement('i');
    h.className = `k-float ${n > 3 && k % 2 ? other(who || 'kagan') : who}`;
    h.textContent = '♥';
    h.style.cssText = `left:${n > 3 ? 8 + Math.random() * 84 : 78 + Math.random() * 14}%;--x:${(Math.random() * 80 - 40).toFixed(0)}px;--s:${(0.8 + Math.random() * 0.9).toFixed(2)};animation-delay:${(k * 0.09).toFixed(2)}s`;
    root.append(h);
    setTimeout(() => h.remove(), 3400 + k * 90);
  }
}
beat.addEventListener('click', () => {
  if (!me) return;
  heartsUp(1);
  const now = Date.now();
  if (now - beatT > 500) { beatT = now; ping({ beat: now }); }
});

/* ---------------- hatıralar ---------------- */
let memI = -1;
function openMem(i) {
  if (!both(i)) return;
  memI = i;
  const list = Q.map((_, k) => k).filter(both), at = list.indexOf(i);
  mem.innerHTML = `<div class="k-sheet" role="dialog" aria-modal="true" aria-label="${i + 1}. soru"><button type="button" class="k-x" data-m="x" aria-label="Kapat">×</button>
    <p class="k-no">${PERDE[pOf(i)].ad} · ${i + 1}/${N}</p><h3>${esc(Q[i].s)}</h3>
    ${D.n?.[i] ? `<blockquote class="k-quote">${esc(D.n[i])}</blockquote>` : ''}
    ${ans(i, 'kagan').talk && ans(i, 'sinem').talk ? '<p class="k-soft">Bu soruyu yan yana, sesli konuştunuz 🎙️</p>' : `<div class="k-letters">${['kagan', 'sinem'].map(w => `<article class="k-letter ${w}"><header>${seal(w)}<b>${NAMES[w]}</b>${D.h?.[i]?.[w] ? '<span class="k-heart got">♥</span>' : ''}</header><div class="k-text">${ansHTML(Q[i], ans(i, w))}</div></article>`).join('')}</div>`}
    <nav><button type="button" class="k-chip" data-m="${list[at - 1] ?? ''}" ${at > 0 ? '' : 'disabled'}>← önceki</button><button type="button" class="k-chip" data-m="${list[at + 1] ?? ''}" ${at < list.length - 1 ? '' : 'disabled'}>sonraki →</button></nav></div>`;
  mem.hidden = false;
  $('.k-x', mem).focus?.();
}
function closeMem() { mem.hidden = true; memI = -1; }
mem.addEventListener('click', e => {
  const md = e.target.closest('[data-mod]');
  if (md) { setMod(md.dataset.mod); return; }
  const st = e.target.closest('[data-set]');
  if (st) { setSet(st.dataset.set); return; }
  const b = e.target.closest('[data-m]');
  if (e.target === mem || b?.dataset.m === 'x') closeMem();
  else if (b && b.dataset.m !== '') openMem(+b.dataset.m);
});
addEventListener('keydown', e => {
  if (!isOpen || mem.hidden) return;
  if (e.key === 'Escape') closeMem();
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') $(`nav button:${e.key === 'ArrowLeft' ? 'first' : 'last'}-child`, mem)?.click();
});
sky.addEventListener('click', e => {
  const s = e.target.closest('.k-star.on');
  if (s && (root.classList.contains('map') || ['son', 'perde'].includes(root.dataset.mode))) { openMem(+s.dataset.s); return; }
  if (done()) toggleMap();                      // küçük haritaya dokununca büyür
});
function toggleMap(on) {
  const v = root.classList.toggle('map', on);
  $('#kMap').textContent = v ? 'soruya dön' : 'gökyüzü';
}
$('#kInfo').addEventListener('click', () => {
  memI = -1;
  mem.innerHTML = `<div class="k-sheet" role="dialog" aria-modal="true" aria-label="Kurallar"><button type="button" class="k-x" data-m="x" aria-label="Kapat">×</button>${D && D.step ? `<h3>Oyun modu</h3>${modeCards()}<h3>Soru seti</h3>${setCards()}<p class="k-small">Set değiştirince buradaki yeriniz ve cevaplarınız saklanır.</p>` : ''}${info()}</div>`;
  mem.hidden = false;
  $('.k-x', mem).focus?.();
});
$('#kMap').addEventListener('click', () => toggleMap());

/* ---------------- olaylar ---------------- */
stage.addEventListener('submit', e => { e.preventDefault(); submit(); });
stage.addEventListener('change', e => { if (e.target.id === 'kNote') saveNote(); });
stage.addEventListener('input', e => {
  if (e.target.id === 'kNote') return;
  if (e.target.id === 'kText') growText();
  paintRange(); saveDraft();
  if (Date.now() - typSent > 2000) { typSent = Date.now(); ping({ typ: typSent }); }
});
stage.addEventListener('keydown', e => {
  if (e.key !== 'Enter') return;
  if (e.target.matches('.k-list input')) {      // Enter sonraki kutuya geçsin, sonuncuda mühürlesin
    const next = $(`.k-list [data-n="${+e.target.dataset.n + 1}"]`, stage);
    if (next) { e.preventDefault(); next.focus(); }
  } else if (e.target.id === 'kText' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); submit(); }
});
stage.addEventListener('click', e => {
  const md = e.target.closest('[data-mod]');
  if (md) { setMod(md.dataset.mod); return; }
  const st = e.target.closest('[data-set]');
  if (st) { setSet(st.dataset.set); return; }
  const c = e.target.closest('[data-c]');
  if (c) {
    stage.querySelectorAll('[data-c]').forEach(b => b.setAttribute('aria-checked', b === c));
    navigator.vibrate?.(8); saveDraft(); return;
  }
  const h = e.target.closest('[data-heart]');
  if (h) {
    const i = h.dataset.heart, o = other(me), on = !D.h?.[i]?.[o];
    if (on) heartsUp(3);
    act(() => F.updateDoc(ref, { [`h.${i}.${o}`]: on })); return;
  }
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const a = b.dataset.act;
  if (a === 'me-kagan' || a === 'me-sinem' || a === 'swap') {
    me = a === 'swap' ? other(me) : a.slice(3);
    localStorage.setItem('g_me', me);
    L = null; ptOn = ptTyping = false; ping({ on: Date.now() });
    lastKey = ''; render(); return;
  }
  if (!D) return;
  if (a === 'go' && step().k === 'giris' && !D.mod) {
    flash('Önce nasıl oynayacağınızı seçin.');
    $('.k-modes', stage)?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
    return;
  }
  if (a === 'told') { saveNote(); forward({ talk: true }); }
  if (a === 'skip') forward({ pas: true });
  if (a === 'prev') { saveNote(); back(); }
  if (a === 'go' && yan()) forward();
  else if (a === 'go') act(() => F.updateDoc(ref, { [`go.${me}`]: went(me) ? -1 : D.step }));
  if (a === 'talk') submit({ talk: true });
  if (a === 'pas') submit({ pas: true });
  if (a === 'edit') edit();
  if (a === 'timer') startTimer();
  if (a === 'gaze') {
    if (D.goz?.kagan && D.goz?.sinem) act(async () => { await F.updateDoc(ref, { goz: { kagan: false, sinem: false } }); await F.updateDoc(ref, yan() ? { goz: { kagan: true, sinem: true } } : { [`goz.${me}`]: true }); });
    else if (yan()) act(() => F.updateDoc(ref, { goz: { kagan: true, sinem: true } }));
    else act(() => F.updateDoc(ref, { [`goz.${me}`]: !D.goz?.[me] }));
  }
  if (a === 'book') openMem(0);
  if (a === 'reset' && confirm('Bu setteki bütün cevaplarınız kalıcı olarak silinecek ve geri getirilemez. Baştan başlayalım mı?')) {
    act(async () => {
      await F.setDoc(ref, fresh());
      Object.keys(localStorage).filter(k => k.startsWith(`k36_${cur}_`)).forEach(k => localStorage.removeItem(k));
    });
  }
});

/* ---------------- aç / kapat ---------------- */
function hello() { if (isOpen && !document.hidden) ping({ on: Date.now() }); }
document.addEventListener('visibilitychange', () => { if (isOpen) document.hidden ? ping({ on: 0, typ: 0 }) : hello(); });
addEventListener('pagehide', () => { if (isOpen) ping({ on: 0, typ: 0 }); });

function subscribe(id) {
  unsub?.(); stopGaze(); clearInterval(timerI);
  useSet(id);
  D = null; lastKey = ''; lastStep = -1; wasBoth = false;
  toggleMap(false);
  ref = F.doc(db, 'game', S.doc);
  const mine = ref;
  unsub = F.onSnapshot(mine, s => {
    if (mine !== ref) return;
    if (!s.exists()) { if (!s.metadata?.fromCache) F.setDoc(mine, fresh()).catch(() => {}); return; }
    const first = !D;
    D = s.data();
    const bothGaze = !!(D.goz?.kagan && D.goz?.sinem);
    render();
    if (me && !first && bothGaze && !wasBoth && step().k === 'goz') startGaze();
    wasBoth = bothGaze;
    advance();
  }, () => flash('Bağlantı koptu.'));
  render();
}
addEventListener('part6:open', async () => {
  isOpen = true;
  const k = localStorage.getItem('g_me');
  me = NAMES[k] ? k : null;
  D = null; L = null; lastKey = ''; lastStep = -1; wasBoth = false; ptOn = ptTyping = false;
  if (!cur) useSet('97');
  makeStars(); toggleMap(false); closeMem();
  root.classList.add('open');
  root.setAttribute('aria-hidden', 'false');
  root.dataset.mode = 'bekle'; root.dataset.perde = 0;
  stage.innerHTML = VIEW.bekle();
  try { await connect(); }
  catch (e) { stage.innerHTML = '<h2 class="k-title">Bağlanılamadı</h2><p class="k-lead">İnternetini kontrol edip tekrar aç.</p>'; return; }
  if (!isOpen || unsubLive) return;
  unsubLive = F.onSnapshot(live, onLive, () => { if (!unsub) subscribe('97'); });   // önce seçili set öğrenilir
  hello();
  onI = setInterval(hello, 14000);
  render();
});
$('#kBack').addEventListener('click', () => {
  if (D && me && went(me) && D.step < STEPS.length - 1) F.updateDoc(ref, { [`go.${me}`]: -1 }).catch(() => {});
  ping({ on: 0, typ: 0 });
  isOpen = false;
  clearInterval(onI); clearInterval(timerI); stopGaze();
  unsub?.(); unsubLive?.(); unsub = unsubLive = null;
  root.querySelectorAll('.k-float').forEach(x => x.remove());
  root.classList.remove('open');
  root.setAttribute('aria-hidden', 'true');
  dispatchEvent(new CustomEvent('part6:close'));
});
