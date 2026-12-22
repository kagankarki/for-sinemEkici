(() => {
  'use strict';

  /* ================= YARDIMCILAR ================= */
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
  const rand = (a, b) => a + Math.random() * (b - a);
  const TAU = Math.PI * 2;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = matchMedia('(pointer: fine)').matches;
  const liteQ = matchMedia('(max-width: 800px), (pointer: coarse)');
  const lite = () => liteQ.matches;                 // mobil / dokunmatik: daha hafif çizim
  const dprCap = () => (lite() ? 1.5 : 2);
  // Sık değişen stilleri yalnızca değer değişince yaz (her karede stil yazmak kasıyordu)
  const setStyle = (el, prop, val) => { const k = '_s_' + prop; if (el[k] !== val) { el[k] = val; el.style[prop] = val; } };
  const fade = (el, o, dy) => {
    const q = Math.round(o * 200) / 200;
    setStyle(el, 'opacity', String(q));
    setStyle(el, 'transform', q >= 1 ? 'none' : `translate3d(0, ${((1 - q) * dy).toFixed(1)}px, 0)`);
    setStyle(el, 'visibility', q <= 0 ? 'hidden' : 'visible');
  };
  const rgb = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const mixA = (A, B, t) => [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t];
  const css = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
  const mkCanvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

  /* =====================================================
     1) AÇILIŞ: GÜL YAPRAK YAPRAK AÇILIR, ARKASINDA "SİNEM"
     Fotoğraftaki gül, gerçek yaprak biçimli parçalara
     ayrılır (dibi dar, ucu yuvarlak ve çentikli). Scroll
     ile dıştan içe yapraklar önce açılır, sonra kopup
     kendi ekseninde dönerek süzülür. Kamera göbeğe dalar.
     ===================================================== */
  const IMG_W = 1344, IMG_H = 756;            // images/rose.jpg boyutu
  const PIVOT = { x: 672, y: 318 };           // yaprakların çıktığı merkez
  const CORE  = { x: 672, y: 292 };           // spiral göbek (dalış hedefi)
  const ROSE_BOX = { w: 560, h: 500 };
  const FINAL = '#5c1226';                    // dalışın bittiği bordo = hero'nun üst rengi
  const NAME = 'SİNEM';

  // içten dışa halkalar (görsel pikseli cinsinden)
  const RINGS = [
    { r0: 0,   r1: 58,  n: 5 },
    { r0: 40,  r1: 106, n: 6 },
    { r0: 86,  r1: 160, n: 7 },
    { r0: 138, r1: 214, n: 8 },
    { r0: 190, r1: 274, n: 9 },
  ];
  const shape = a => 0.93 + 0.12 * Math.sin(a);   // gül üstte basık, altta uzun

  // Tek bir gül yaprağı: x 0→1 boy (dipten uca), y -1→1 en. Uçta hafif çentik.
  const PETAL = new Path2D(
    'M0,-0.45 C0.3,-0.8 0.55,-1 0.78,-1 C0.95,-1 1.03,-0.62 1,-0.28 ' +
    'Q0.985,-0.07 0.95,0 Q0.985,0.07 1,0.28 C1.03,0.62 0.95,1 0.78,1 ' +
    'C0.55,1 0.3,0.8 0,0.45 Z');

  const intro = $('#intro');
  const introText = $('.intro-text');
  const cv = $('#rose');
  const ctx = cv.getContext('2d');
  const img = new Image();
  img.src = 'images/rose.jpg';

  let W = 0, H = 0, dpr = 1, fit = 1;
  let pTarget = 0, p = 0;
  const petals = [];
  const hole = new Path2D();
  const sparks = [];

  function buildPetals() {
    RINGS.forEach((ring, k) => {
      const step = TAU / ring.n;
      const off = k * step * 0.5 + rand(-0.2, 0.2);   // halkalar birbirine şaşırtmalı
      const pad = (ring.r1 - ring.r0) * 0.18;
      for (let i = 0; i < ring.n; i++) {
        const th = off + i * step + rand(-0.08, 0.08);
        const rs = shape(th);
        const rA = Math.max(0, ring.r0 - pad) * rs, rB = (ring.r1 + pad) * rs;
        const L = rB - rA;
        const hw = (ring.r0 + 0.75 * (ring.r1 - ring.r0)) * rs * Math.sin(step / 2) * 1.4 + 4;
        const hx = PIVOT.x + Math.cos(th) * rA, hy = PIVOT.y + Math.sin(th) * rA;
        const local = new Path2D(); local.addPath(PETAL, new DOMMatrix().scale(L, hw));
        const world = new Path2D();
        world.addPath(PETAL, new DOMMatrix().translate(hx, hy).rotate(th * 180 / Math.PI).scale(L, hw));
        hole.addPath(world);
        petals.push({
          k, th, L, hw, hx, hy, local,
          side: Math.random() < 0.5 ? -1 : 1,
          spin: rand(0.4, 1.0), dist: rand(0.85, 1.3), delay: rand(0, 0.05),
          ph: rand(0, TAU), rate: rand(1.2, 2.6),
        });
      }
    });
    petals.sort((a, b) => b.k - a.k);          // önce dış halka, iç yapraklar üstte

    for (let i = 0; i < 70; i++) {             // görseldeki altın tozu
      const a = rand(0, TAU), r = rand(60, 330);
      sparks.push({ x: PIVOT.x + Math.cos(a) * r, y: PIVOT.y + Math.sin(a) * r * 0.85,
                    s: rand(0.5, 1.6), ph: rand(0, TAU), sp: rand(0.6, 2) });
    }
  }

  // Görseli ikiye ayır (kırmızı gül / geri kalanı) ve her yaprağın dokusunu önceden hazırla.
  let texRose = img, texBase = img, masked = false;
  function buildTextures() {
    try {
      const mc = mkCanvas(IMG_W, IMG_H), mx = mc.getContext('2d');
      mx.fillStyle = '#fff'; mx.fill(hole);
      const area = mx.getImageData(0, 0, IMG_W, IMG_H).data;
      mx.clearRect(0, 0, IMG_W, IMG_H); mx.drawImage(img, 0, 0);
      const src = mx.getImageData(0, 0, IMG_W, IMG_H).data;
      const rc = mkCanvas(IMG_W, IMG_H), bc = mkCanvas(IMG_W, IMG_H);
      const rd = rc.getContext('2d').createImageData(IMG_W, IMG_H);
      const bd = bc.getContext('2d').createImageData(IMG_W, IMG_H);
      for (let i = 0; i < src.length; i += 4) {
        const r = src[i], g = src[i + 1], b = src[i + 2];
        let t = ((r - Math.max(g, b)) / 255 - 0.045) / 0.09;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const m = t * t * (3 - 2 * t) * (area[i + 3] / 255);
        rd.data[i] = bd.data[i] = r; rd.data[i + 1] = bd.data[i + 1] = g; rd.data[i + 2] = bd.data[i + 2] = b;
        rd.data[i + 3] = 255 * m;
        bd.data[i + 3] = 255 * (1 - m);
      }
      rc.getContext('2d').putImageData(rd, 0, 0);
      bc.getContext('2d').putImageData(bd, 0, 0);
      texRose = rc; texBase = bc; masked = true;
    } catch (e) { /* file:// ile açılırsa maske çıkarılamaz; düz moda düşer */ }

    for (const pt of petals) {
      const w = Math.ceil(pt.L + 6), h = Math.ceil(pt.hw * 2 + 6);
      const ox = 3, oy = pt.hw + 3;
      const photo = (c) => {                    // yaprağın fotoğraftaki dokusu, yaprak çerçevesinde
        c.save(); c.translate(ox, oy); c.clip(pt.local);
        c.rotate(-pt.th); c.translate(-pt.hx, -pt.hy);
        c.drawImage(texRose, 0, 0);
        c.restore();
      };
      // ön: yalnızca fotoğraf (dururken birebir aynı görünür)
      const front = mkCanvas(w, h); photo(front.getContext('2d'));

      // tam yaprak: kadife bordo zemin + fotoğraf + dipte gölge + kenarda ışık
      const full = mkCanvas(w, h), fx = full.getContext('2d');
      fx.save(); fx.translate(ox, oy); fx.clip(pt.local);
      const bg = fx.createLinearGradient(0, 0, pt.L, 0);
      bg.addColorStop(0, '#1e050b'); bg.addColorStop(0.55, '#5a1020'); bg.addColorStop(1, '#8a1a34');
      fx.fillStyle = bg; fx.fillRect(0, -pt.hw, pt.L, pt.hw * 2);
      fx.restore();
      photo(fx);
      fx.save(); fx.translate(ox, oy); fx.clip(pt.local);
      const sh = fx.createLinearGradient(0, 0, pt.L, 0);
      sh.addColorStop(0, 'rgba(8,1,4,.65)'); sh.addColorStop(0.4, 'rgba(8,1,4,0)');
      fx.fillStyle = sh; fx.fillRect(0, -pt.hw, pt.L, pt.hw * 2);
      fx.lineWidth = 3; fx.strokeStyle = 'rgba(255,150,170,.22)'; fx.stroke(pt.local);
      fx.restore();

      // arka yüz: daha koyu (yaprak dönünce arkası görünür)
      const back = mkCanvas(w, h), bx = back.getContext('2d');
      bx.drawImage(full, 0, 0);
      bx.globalCompositeOperation = 'source-atop';
      bx.fillStyle = 'rgba(14,2,6,.5)'; bx.fillRect(0, 0, w, h);

      pt.front = front; pt.full = full; pt.back = back;
    }
    bakeBase();
  }

  // Zemin bir kez hazırlanır: yeşil yapraklar + leylak dalları + kenar geçişleri
  let baseBaked = null;
  function bakeBase() {
    baseBaked = mkCanvas(IMG_W, IMG_H);
    const b = baseBaked.getContext('2d');
    b.drawImage(texBase, 0, 0);
    drawLilacs(b);
    const e = 90;
    [[0, 0, IMG_W, e, 0, 0, 0, e], [0, IMG_H - e, IMG_W, e, 0, IMG_H, 0, IMG_H - e],
     [0, 0, e, IMG_H, 0, 0, e, 0], [IMG_W - e, 0, e, IMG_H, IMG_W, 0, IMG_W - e, 0]]
      .forEach(([x, y, w, h, x0, y0, x1, y1]) => {
        const g = b.createLinearGradient(x0, y0, x1, y1);
        g.addColorStop(0, '#070204'); g.addColorStop(1, 'rgba(7,2,4,0)');
        b.fillStyle = g; b.fillRect(x, y, w, h);
      });
  }

  // Gülün iki yanından yükselen leylak salkımları (yüzlerce küçük dört yapraklı çiçek)
  function drawLilacs(c) {
    let seed = 1337;
    const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const COLS = ['#45325f', '#5d4682', '#7a5fa3', '#957bbd', '#b09ad3'];
    const sprig = (bx, by, qx, qy, tx, ty, sc) => {
      const P = t => { const u = 1 - t; return [u * u * bx + 2 * u * t * qx + t * t * tx, u * u * by + 2 * u * t * qy + t * t * ty]; };
      const D = t => { const u = 1 - t; return [2 * u * (qx - bx) + 2 * t * (tx - qx), 2 * u * (qy - by) + 2 * t * (ty - qy)]; };
      c.save();
      c.lineCap = 'round';
      c.strokeStyle = '#26281a'; c.lineWidth = 3.2 * sc;
      c.beginPath(); c.moveTo(bx, by); c.quadraticCurveTo(qx, qy, tx, ty); c.stroke();
      // kalp biçimli yapraklar (fotoğraftaki zeytin yeşili yapraklarla uyumlu)
      [[0.1, -1], [0.2, 1]].forEach(([t, side]) => {
        const [x, y] = P(t), [dx, dy] = D(t);
        const L = 62 * sc;
        c.save();
        c.translate(x, y); c.rotate(Math.atan2(dy, dx) + side * 1.05);
        const g = c.createLinearGradient(0, -L * 0.3, 0, L * 0.3);
        g.addColorStop(0, '#596443'); g.addColorStop(1, '#22281a');
        c.fillStyle = g;
        c.beginPath(); c.moveTo(0, 0);
        c.bezierCurveTo(L * 0.25, -L * 0.42, L * 0.75, -L * 0.38, L, 0);
        c.bezierCurveTo(L * 0.75, L * 0.38, L * 0.25, L * 0.42, 0, 0);
        c.fill();
        c.strokeStyle = 'rgba(18,22,10,.6)'; c.lineWidth = 1;
        c.beginPath(); c.moveTo(0, 0); c.lineTo(L * 0.95, 0); c.stroke();
        c.restore();
      });
      // salkım: uca doğru incelen koni
      const N = Math.round(240 * sc), flor = [];
      for (let i = 0; i < N; i++) {
        const u = Math.pow(r(), 0.9);                    // 0 = salkımın dibi, 1 = ucu
        const t = 0.28 + 0.72 * u;
        const [x, y] = P(t), [dx, dy] = D(t);
        const len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
        const wdt = 46 * sc * Math.pow(1 - u, 0.7) * (0.6 + 0.4 * Math.min(1, u * 5));
        const off = (r() * 2 - 1) * wdt;
        flor.push({
          x: x + nx * off + (r() - 0.5) * 6, y: y + ny * off + (r() - 0.5) * 6,
          z: r(), rr: (3 + r() * 2.6) * sc, rot: r() * TAU, edge: Math.abs(off) / (wdt + 1),
        });
      }
      flor.sort((a, b2) => a.z - b2.z);                  // arkadakiler önce, koyu
      for (const f of flor) {
        const shade = Math.max(0, Math.min(4, Math.floor((f.z * 0.7 + (1 - f.edge) * 0.3) * 5)));
        c.fillStyle = COLS[shade];
        c.save();
        c.translate(f.x, f.y); c.rotate(f.rot);
        for (let k = 0; k < 4; k++) {
          c.rotate(Math.PI / 2);
          c.beginPath(); c.ellipse(f.rr * 0.55, 0, f.rr * 0.55, f.rr * 0.36, 0, 0, TAU); c.fill();
        }
        c.fillStyle = 'rgba(240,225,200,.55)';
        c.beginPath(); c.arc(0, 0, f.rr * 0.16, 0, TAU); c.fill();
        c.restore();
      }
      c.restore();
    };
    sprig(505, 372, 430, 250, 380, 112, 1);    // sol
    sprig(842, 362, 930, 245, 972, 100, 1);    // sağ
    sprig(470, 470, 400, 470, 330, 500, 0.6);  // sol altta küçük bir dal
  }

  function resizeRose() {
    dpr = Math.min(devicePixelRatio || 1, lite() ? 1 : 1.25);   // fotoğraf zaten 1344px: daha fazlası boşa
    W = cv.clientWidth; H = cv.clientHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    const cover = Math.max(W / IMG_W, H / IMG_H);
    fit = Math.min(cover, (W * 0.92) / ROSE_BOX.w, (H * 0.74) / ROSE_BOX.h);
    bakeName();
  }

  // Gülün arkasındaki isim (ekran uzayında, kendi derinliğinde)
  let nameCv = null, nameW = 0, nameH = 0;
  function bakeName() {
    const m = mkCanvas(8, 8).getContext('2d');
    const letters = [...NAME];
    m.font = '300 100px "Cormorant Garamond", Georgia, serif';
    const ws = letters.map(l => m.measureText(l).width);
    const gap = 0.42;
    const total100 = ws.reduce((s, v) => s + v, 0) + gap * 100 * (letters.length - 1);
    const target = Math.min(W * 0.96, ROSE_BOX.w * fit * 1.95);
    const size = 100 * target / total100;
    const pad = 80, k = dpr;
    nameW = target + pad * 2; nameH = size * 1.4 + pad * 2;
    nameCv = mkCanvas(Math.ceil(nameW * k), Math.ceil(nameH * k));
    const c = nameCv.getContext('2d');
    c.scale(k, k);
    c.translate(pad, nameH / 2 + size * 0.04);
    c.font = `400 ${size}px "Cormorant Garamond", Georgia, serif`;
    c.textBaseline = 'middle';
    c.fillStyle = '#ffffff';
    const pass = (color, blur) => {
      c.shadowColor = color; c.shadowBlur = blur * k;
      let x = 0;
      letters.forEach((l, i) => { c.fillText(l, x, 0); x += ws[i] * size / 100 + gap * size; });
    };
    pass('rgba(192,48,79,.85)', 60);   // dışta bordo hale
    pass('rgba(255,255,255,.9)', 14);  // net beyaz kenar ışığı
  }

  function drawName(coreY, Z) {
    const a = (0.9 + 0.1 * smooth(0.04, 0.3, p)) * (1 - smooth(0.5, 0.72, p));
    if (a <= 0.001 || !nameCv) return;
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const zs = 1 + (Z - 1) * 0.18;
    ctx.translate(W / 2, coreY);
    ctx.scale(zs, zs);
    ctx.globalAlpha = a;
    ctx.drawImage(nameCv, -nameW / 2, -nameH / 2, nameW, nameH);
    ctx.restore();
  }

  function drawRose(now) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#070204';
    ctx.fillRect(0, 0, cv.width, cv.height);

    // kamera: hafif nefes, sonra göbeğe hızlanan dalış
    const breathe = reduce ? 1 : 1 + 0.012 * Math.sin(now * 0.0011);
    const dive = Math.pow(clamp((p - 0.32) / 0.66), 2.6);
    const Z = 1 + 11 * dive;
    const f = smooth(0.15, 0.6, p);
    const fx = lerp(PIVOT.x, CORE.x, f), fy = lerp(PIVOT.y + 20, CORE.y, f);
    const s = fit * Z * breathe;
    const sx = W / 2, sy = H * 0.47;
    const world = () => ctx.setTransform(dpr * s, 0, 0, dpr * s, dpr * (sx - fx * s), dpr * (sy - fy * s));
    world();

    // gülün içi: önce karanlık (yaprak araları gölge gibi), açıldıkça bordo ışık
    const paintCore = () => {
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#0e0207';
      ctx.fill(hole);
      const glow = smooth(0.06, 0.45, p);
      if (glow > 0) {
        const g = ctx.createRadialGradient(CORE.x, CORE.y, 0, CORE.x, CORE.y, 270);
        g.addColorStop(0, '#c0304f'); g.addColorStop(0.1, '#8e1b36'); g.addColorStop(0.3, FINAL);
        g.addColorStop(0.65, '#2b0a12'); g.addColorStop(1, '#12030a');
        ctx.globalAlpha = glow; ctx.fillStyle = g; ctx.fill(hole); ctx.globalAlpha = 1;
      }
    };

    if (masked) paintCore();
    const baseA = 1 - smooth(0.1, 0.5, p);
    if (baseA > 0) {
      ctx.globalAlpha = baseA;
      ctx.drawImage(baseBaked || texBase, 0, 0);
    }
    if (!masked) paintCore();
    ctx.globalAlpha = 1;

    const aura = smooth(0.05, 0.45, p) * (1 - smooth(0.85, 1, p));
    if (aura > 0) {
      const ag = ctx.createRadialGradient(CORE.x, CORE.y, 120, CORE.x, CORE.y, 420);
      ag.addColorStop(0, `rgba(142,27,54,${0.35 * aura})`);
      ag.addColorStop(1, 'rgba(142,27,54,0)');
      ctx.fillStyle = ag;
      ctx.fillRect(CORE.x - 420, CORE.y - 420, 840, 840);
    }

    // gülün arkasındaki isim
    drawName(sy + (CORE.y - fy) * s, Z);
    world();

    // yapraklar (gül henüz bütünken çizmeye gerek yok: üstünü bütün gül kaplıyor)
    if (p > 0.002) for (const pt of petals) {
      const st = 0.03 + (4 - pt.k) * 0.1 + pt.delay;
      const lp = clamp((p - st) / 0.4);
      if (lp >= 1) continue;
      const o = smooth(0, 0.3, lp);                    // açılma (dışa yaslanma)
      const d = clamp((lp - 0.2) / 0.8), dd = d * d;    // kopup süzülme
      const ux = Math.cos(pt.th), uy = Math.sin(pt.th), vx = -uy, vy = ux;
      const travel = dd * (230 + pt.k * 40) * pt.dist + o * 6;
      const sway = Math.sin(d * 5 + pt.ph) * 28 * d;
      const X = pt.hx + ux * travel + vx * sway;
      const Y = pt.hy + uy * travel + vy * sway + dd * 140;
      const ang = pt.th + pt.side * (o * 0.07 + pt.spin * d * 1.8);
      const flip = Math.cos(d * Math.PI * pt.rate);    // kendi ekseninde dönme
      const grow = 1 + d * 0.5;
      const kx = (1 + o * 0.22 - d * 0.15) * grow;
      const ky = (Math.abs(flip) * 0.85 + 0.15) * grow;
      const alpha = 1 - smooth(0.6, 1, d);
      const fl = smooth(0, 0.25, d);

      ctx.save();
      ctx.translate(X, Y);
      ctx.rotate(ang);
      ctx.scale(kx, ky);
      if (fl < 1) {
        ctx.globalAlpha = alpha * (1 - fl);
        ctx.drawImage(pt.front, -3, -pt.hw - 3);
      }
      if (fl > 0) {
        ctx.globalAlpha = alpha * fl;
        if (!lite()) {                                   // gölge pahalı: yalnızca masaüstünde ve hafif
          ctx.shadowColor = `rgba(0,0,0,${0.55 * alpha})`;
          ctx.shadowBlur = 12 * d * dpr;
          ctx.shadowOffsetY = 10 * d * dpr;
        }
        ctx.drawImage(flip < 0 ? pt.back : pt.full, -3, -pt.hw - 3);
      }
      ctx.restore();
    }

    // en başta gül bütün dursun: ilk kıpırdanışta yerini yapraklara bırakır
    const intact = 1 - smooth(0, 0.05, p);
    if (intact > 0) { ctx.globalAlpha = intact; ctx.drawImage(texRose, 0, 0); ctx.globalAlpha = 1; }

    // altın tozu
    const sa = 1 - smooth(0.25, 0.55, p);
    if (sa > 0) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = '#e8b878';
      for (const k of sparks) {
        const tw = 0.5 + 0.5 * Math.sin(now * 0.001 * k.sp + k.ph);
        ctx.globalAlpha = sa * tw * 0.9;
        ctx.beginPath();
        ctx.arc(k.x, k.y - (now * 0.004 * k.sp) % 40, k.s, 0, TAU);
        ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
    }

    // dalışın sonu: ekran bordoya boyanır → hero aynı renkten başlar
    const fin = smooth(0.84, 0.99, p);
    if (fin > 0) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = fin;
      ctx.fillStyle = FINAL;
      ctx.fillRect(0, 0, cv.width, cv.height);
    }
    ctx.globalAlpha = 1;
  }

  const sectionProgress = el => {
    const r = el.getBoundingClientRect();
    return clamp(-r.top / (r.height - innerHeight));
  };

  /* =====================================================
     1.5) "SEN HEP GÜL DİYE…" → SOĞUK → BİR ANDA ALEVLER
     Bordo başlar, buz gibi soğur (kar, buğu), sonra
     "sana abayı da yakarız" ile her yer alev alır; alevler
     köze döner, gece olur → kayık hikâyesine bağlanır.
     ===================================================== */
  const love = $('#love');
  const lstage = $('.love-stage', love);
  const lcv = $('#fire');
  const lx = lcv.getContext('2d');
  const LT = { a: $('.love-a', love), b: $('.love-b', love), c: $('.love-c', love), d: $('.love-d', love) };
  const FW = 160, FH = 100;
  const fireBuf = new Uint8Array(FW * FH);
  const fcv = mkCanvas(FW, FH), fctx = fcv.getContext('2d'), fimg = fctx.createImageData(FW, FH);
  const FIRE_PAL = (() => {
    const stops = [[0, [8, 4, 4]], [0.15, [70, 8, 10]], [0.35, [155, 22, 12]], [0.55, [222, 74, 14]],
                   [0.75, [246, 150, 34]], [0.9, [255, 220, 112]], [1, [255, 250, 232]]];
    const out = [];
    for (let i = 0; i < 37; i++) {
      const v = i / 36; let k = 0;
      while (k < stops.length - 2 && v > stops[k + 1][0]) k++;
      const [a0, c0] = stops[k], [a1, c1] = stops[k + 1];
      const tt = (v - a0) / (a1 - a0);
      out.push(c0.map((c, j) => c + (c1[j] - c) * tt));
    }
    return out;
  })();
  const L = {
    final: rgb('#5c1226'), icy: rgb('#0c1622'), fireBg: rgb('#1c0604'), night: rgb('#05030a'),
  };
  let LW = 0, LH = 0, ldpr = 1, lpT = 0, lp = 0, flakes = [], embers = [];

  let frost = [], smoke = [];
  function resizeLove() {
    ldpr = 1;                                                     // alev/kar/buz: düşük çözünürlük yeter
    LW = lcv.clientWidth; LH = lcv.clientHeight;
    lcv.width = Math.round(LW * ldpr); lcv.height = Math.round(LH * ldpr);
    const w = LW, h = LH;
    flakes = Array.from({ length: w < 700 ? 80 : 170 }, () => {
      const z = Math.random();                      // derinlik: yakındakiler büyük ve bulanık
      return { x: rand(0, w), y: rand(0, h), z, r: 0.6 + z * z * 4.5, vy: 0.3 + z * 1.4, ph: rand(0, TAU), tw: rand(0.5, 2) };
    });
    // Kenarlardan içeri büyüyen buz kristalleri (dallanan çizgiler)
    frost = []; frostK = -1;
    const half = Math.min(w, h) * 0.5;
    const grow = (x, y, ang, len, depth, d0) => {
      if (depth > 4 || len < 5) return;
      let px0 = x, py0 = y, d = d0;
      for (let i = 0; i < 4; i++) {
        const nx = px0 + Math.cos(ang) * len / 4, ny = py0 + Math.sin(ang) * len / 4;
        d += len / 4 / half;
        frost.push([px0, py0, nx, ny, d, depth]);
        if (Math.random() < 0.5) grow(nx, ny, ang + (Math.random() < 0.5 ? -1 : 1) * rand(0.5, 1.1), len * rand(0.35, 0.6), depth + 1, d);
        px0 = nx; py0 = ny; ang += rand(-0.15, 0.15);
      }
    };
    const seeds = w < 700 ? 24 : 44;
    for (let i = 0; i < seeds; i++) {
      const side = i % 4, k = Math.random();
      let x, y, a;
      if (side === 0) { x = k * w; y = 0; a = Math.PI / 2; }
      else if (side === 1) { x = w; y = k * h; a = Math.PI; }
      else if (side === 2) { x = k * w; y = h; a = -Math.PI / 2; }
      else { x = 0; y = k * h; a = 0; }
      grow(x, y, a + rand(-0.6, 0.6), half * rand(0.25, 0.6), 0, 0);
    }
  }

  // klasik piksel ateşi: alttan beslenir, yukarı doğru söner
  function stepFire(intensity) {
    const src = Math.round(intensity * 36);
    for (let x = 0; x < FW; x++) fireBuf[(FH - 1) * FW + x] = src;
    for (let x = 0; x < FW; x++) {
      for (let y = 1; y < FH; y++) {
        const i = y * FW + x, v = fireBuf[i];
        if (v === 0) { fireBuf[i - FW] = 0; continue; }
        const r = (Math.random() * 3.4) | 0;
        const d = i - r + 1 - FW;
        fireBuf[d < 0 ? 0 : d] = Math.max(0, v - (r & 1));
      }
    }
    const data = fimg.data;
    for (let i = 0; i < fireBuf.length; i++) {
      const v = fireBuf[i], c = FIRE_PAL[v], o = i * 4;
      data[o] = c[0]; data[o + 1] = c[1]; data[o + 2] = c[2];
      data[o + 3] = v === 0 ? 0 : Math.min(255, v * 16);
    }
    fctx.putImageData(fimg, 0, 0);
  }

  let frostCv = null, frostK = -1;
  function drawFrost(k) {
    if (k <= 0.01) return;
    const q = Math.round(k * 40) / 40;                 // yalnızca büyüdükçe yeniden çiz
    if (!frostCv || frostCv.width !== lcv.width || frostCv.height !== lcv.height) { frostCv = mkCanvas(lcv.width, lcv.height); frostK = -1; }
    const lim = q * 0.85;
    if (q !== frostK) {
      frostK = q;
      const c = frostCv.getContext('2d');
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, frostCv.width, frostCv.height);
      c.setTransform(ldpr, 0, 0, ldpr, 0, 0);
      c.lineCap = 'round';
      for (const pass of [[4, 0.1], [1.1, 0.7]]) {
        c.lineWidth = pass[0];
        c.strokeStyle = `rgba(220,238,255,${pass[1] * Math.min(1, q * 1.4)})`;
        c.beginPath();
        for (const s of frost) {
          if (s[4] > lim) continue;
          c.moveTo(s[0], s[1]); c.lineTo(s[2], s[3]);
        }
        c.stroke();
      }
    }
    lx.save(); lx.setTransform(1, 0, 0, 1, 0, 0); lx.drawImage(frostCv, 0, 0); lx.restore();
    // kristal uçlarında parıltılar
    lx.fillStyle = '#fff';
    for (let i = 0; i < frost.length; i += 23) {
      const s = frost[i];
      if (s[4] > lim || s[5] < 2) continue;
      lx.globalAlpha = (0.5 + 0.5 * Math.sin(performance.now() * 0.004 + i)) * k * 0.8;
      lx.fillRect(s[2] - 1, s[3] - 1, 2, 2);
    }
    lx.globalAlpha = 1;
  }

  const softSprite = (rgba) => {
    const c = mkCanvas(64, 64), g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, rgba); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return c;
  };
  const flakeSprite = softSprite('rgba(240,248,255,.75)');
  const smokeSprite = softSprite('rgba(30,18,16,.22)');

  let prevLp = 0;
  function loveSfx() {
    const a = prevLp, b = lp; prevLp = lp;
    if (b <= a) return;
    if (a < 0.3 && b >= 0.3) SFX.freeze();
    if (a < 0.505 && b >= 0.505) SFX.ignite();
  }

  function drawLove(t) {
    const w = LW, h = LH;
    lx.setTransform(ldpr, 0, 0, ldpr, 0, 0);
    lx.globalAlpha = 1;
    lx.globalCompositeOperation = 'source-over';

    const coolK = smooth(0.26, 0.4, lp);
    const ign = smooth(0.5, 0.53, lp);               // bir anda tutuşma
    const burn = ign * (1 - smooth(0.78, 0.9, lp));
    const toNight = smooth(0.84, 1, lp);
    const cold = coolK * (1 - ign);
    AMB.wind = Math.max(AMB.wind, cold);
    AMB.fire = Math.max(AMB.fire, burn);

    let base = mixA(L.final, L.icy, coolK);
    base = mixA(base, L.fireBg, ign);
    base = mixA(base, L.night, toNight);
    const bg = lx.createRadialGradient(w / 2, h * 0.45, 0, w / 2, h * 0.45, Math.max(w, h) * 0.75);
    bg.addColorStop(0, css(mixA(base, [255, 255, 255], 0.07 * (1 - toNight))));
    bg.addColorStop(1, css(base.map(v => v * 0.5)));
    lx.fillStyle = bg; lx.fillRect(0, 0, w, h);

    /* ---- SOĞUK: buz sisi, kristaller, derinlikli kar ---- */
    if (cold > 0.01) {
      lx.globalCompositeOperation = 'screen';
      for (let i = 0; i < 3; i++) {
        const fx = w * (0.2 + 0.3 * i) + Math.sin(t * 0.0002 + i * 2) * w * 0.12;
        const fy = h * (0.3 + 0.25 * (i % 2)) + Math.cos(t * 0.00017 + i) * h * 0.06;
        const r = Math.max(w, h) * 0.45;
        const g = lx.createRadialGradient(fx, fy, 0, fx, fy, r);
        g.addColorStop(0, `rgba(140,185,235,${0.2 * cold})`);
        g.addColorStop(1, 'rgba(140,185,235,0)');
        lx.fillStyle = g; lx.fillRect(0, 0, w, h);
      }
      lx.globalCompositeOperation = 'source-over';
      const fr = lx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.75);
      fr.addColorStop(0, 'rgba(210,232,255,0)');
      fr.addColorStop(1, `rgba(210,232,255,${0.4 * cold})`);
      lx.fillStyle = fr; lx.fillRect(0, 0, w, h);
      drawFrost(cold);
      for (const f of flakes) {
        f.y += f.vy; f.x += Math.sin(t * 0.0008 + f.ph) * (0.3 + f.z * 0.6);
        if (f.y > h + 8) { f.y = -8; f.x = rand(0, w); }
        const a = cold * (0.35 + 0.65 * (0.6 + 0.4 * Math.sin(t * 0.003 * f.tw + f.ph)));
        if (f.z > 0.8) {                           // yakındaki iri, bulanık taneler
          lx.globalAlpha = a * 0.93;
          lx.drawImage(flakeSprite, f.x - f.r * 1.8, f.y - f.r * 1.8, f.r * 3.6, f.r * 3.6);
          lx.globalAlpha = 1;
        } else {
          lx.globalAlpha = a; lx.fillStyle = '#f2f8ff';
          lx.beginPath(); lx.arc(f.x, f.y, f.r, 0, TAU); lx.fill(); lx.globalAlpha = 1;
        }
      }
    }

    /* ---- SICAK: alevler altta, kor ışığı, duman, kıvılcım izleri ---- */
    const anyFire = burn > 0.001 || fireBuf[(FH - 2) * FW + (FW >> 1)] > 0 || fireBuf[(FH >> 1) * FW + (FW >> 1)] > 0;
    if (anyFire) {
      stepFire(burn);
      const warm = lx.createRadialGradient(w / 2, h * 1.1, 0, w / 2, h * 1.1, Math.max(w, h) * 0.9);
      warm.addColorStop(0, `rgba(255,120,30,${0.6 * burn})`);
      warm.addColorStop(0.5, `rgba(200,40,10,${0.25 * burn})`);
      warm.addColorStop(1, 'rgba(120,10,0,0)');
      lx.fillStyle = warm; lx.fillRect(0, 0, w, h);
      lx.imageSmoothingEnabled = true;
      lx.globalCompositeOperation = 'lighter';
      // ısı dalgası: alev katmanı iki kez, hafif kaydırılarak
      const wob = Math.sin(t * 0.004) * w * 0.004;
      lx.drawImage(fcv, 0, 0, FW, FH - 1, -w * 0.02 + wob, h * 0.3, w * 1.04, h * 0.72);
      lx.globalAlpha = 0.45;
      lx.drawImage(fcv, 0, 0, FW, FH - 1, -w * 0.04 - wob, h * 0.36, w * 1.08, h * 0.66);
      lx.globalAlpha = 1;
      lx.globalCompositeOperation = 'source-over';
    }
    // duman
    if (burn > 0.1 && !reduce && Math.random() < burn * 0.25) {
      smoke.push({ x: rand(0, w), y: h * 0.55, r: rand(60, 160), vy: rand(0.4, 1), life: 1 });
    }
    for (let i = smoke.length - 1; i >= 0; i--) {
      const s = smoke[i];
      s.y -= s.vy; s.r += 0.4; s.life -= 0.004;
      if (s.life <= 0) { smoke.splice(i, 1); continue; }
      lx.globalAlpha = s.life;
      lx.drawImage(smokeSprite, s.x - s.r, s.y - s.r, s.r * 2, s.r * 2);
      lx.globalAlpha = 1;
    }
    // kıvılcımlar (izli), gece olunca yıldız gibi söner
    if (burn > 0.05 && !reduce) {
      for (let i = 0; i < (lite() ? 2 : 4); i++) if (Math.random() < burn) {
        embers.push({ x: rand(0, w), y: h + 5, vy: rand(1.2, 4), vx: rand(-0.8, 0.8), r: rand(0.8, 2.4), life: 1, ph: rand(0, TAU) });
      }
      if (Math.random() < burn * 0.2) SFX.crackle();
    }
    lx.globalCompositeOperation = 'lighter';
    lx.lineCap = 'round';
    for (let i = embers.length - 1; i >= 0; i--) {
      const e = embers[i];
      const sx = Math.sin(t * 0.003 + e.ph) * 0.8;
      e.y -= e.vy; e.x += e.vx + sx; e.life -= 0.004;
      if (e.life <= 0 || e.y < -10) { embers.splice(i, 1); continue; }
      const col = `rgba(255,${(140 + 90 * e.life) | 0},70,${e.life})`;
      lx.strokeStyle = col; lx.lineWidth = e.r;
      lx.beginPath(); lx.moveTo(e.x, e.y); lx.lineTo(e.x - (e.vx + sx) * 4, e.y + e.vy * 4); lx.stroke();
    }
    lx.globalCompositeOperation = 'source-over';

    // yazının arkasına koyu hale: alevlerin önünde okunur kalsın
    const back = smooth(0.49, 0.53, lp) * (1 - smooth(0.8, 0.88, lp));
    if (back > 0) {
      const cy = h * 0.32, rx = Math.max(w * 0.5, 320);
      lx.save();
      lx.translate(w / 2, cy); lx.scale(1, 0.45);
      const g = lx.createRadialGradient(0, 0, 0, 0, 0, rx);
      g.addColorStop(0, `rgba(10,2,2,${0.72 * back})`); g.addColorStop(0.6, `rgba(10,2,2,${0.45 * back})`); g.addColorStop(1, 'rgba(10,2,2,0)');
      lx.fillStyle = g; lx.fillRect(-rx, -rx, rx * 2, rx * 2);
      lx.restore();
    }

    // tutuşma anının parlaması ve sarsıntı
    const flash = Math.exp(-Math.pow((lp - 0.515) / 0.012, 2));
    if (flash > 0.01) { lx.fillStyle = `rgba(255,190,120,${flash * 0.75})`; lx.fillRect(0, 0, w, h); }
    setStyle(lstage, 'transform', flash > 0.05 && !reduce
      ? `translate(${((Math.random() - 0.5) * 16 * flash).toFixed(1)}px, ${((Math.random() - 0.5) * 12 * flash).toFixed(1)}px)` : '');

    const show = (el, o) => fade(el, o, 24);
    show(LT.a, smooth(0.02, 0.08, lp) * (1 - smooth(0.2, 0.26, lp)));
    show(LT.b, smooth(0.08, 0.14, lp) * (1 - smooth(0.2, 0.26, lp)));
    show(LT.c, smooth(0.33, 0.4, lp) * (1 - smooth(0.8, 0.88, lp)));
    show(LT.d, smooth(0.505, 0.53, lp) * (1 - smooth(0.8, 0.88, lp)));
    LT.c.classList.toggle('warm', ign > 0.5);
  }

  /* ---------- SES EFEKTLERİ (Web Audio ile sentez; dosya gerekmez) ---------- */
  const AMB = { wind: 0, rain: 0, fire: 0, sea: 0 };
  const SFX = (() => {
    let ac = null, master = null, white = null, brown = null, isMuted = false;
    const amb = {};
    function loop(buf, type, freq, q) {
      const src = ac.createBufferSource(); src.buffer = buf; src.loop = true;
      const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = ac.createGain(); g.gain.value = 0;
      src.connect(f); f.connect(g); g.connect(master); src.start();
      return { g, f };
    }
    function init() {
      if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try { ac = new AC(); } catch (e) { return; }
      master = ac.createGain(); master.gain.value = isMuted ? 0 : 0.9; master.connect(ac.destination);
      const len = ac.sampleRate * 2;
      white = ac.createBuffer(1, len, ac.sampleRate);
      brown = ac.createBuffer(1, len, ac.sampleRate);
      const wd = white.getChannelData(0), bd = brown.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) { const r = Math.random() * 2 - 1; wd[i] = r; last = (last + 0.02 * r) / 1.02; bd[i] = last * 3.5; }
      amb.wind = loop(white, 'bandpass', 500, 0.8);
      amb.rain = loop(white, 'highpass', 2800, 0.5);
      amb.fire = loop(brown, 'lowpass', 700, 0.7);
      amb.sea = loop(brown, 'lowpass', 380, 0.6);
    }
    const live = () => ac && ac.state === 'running' && !isMuted;
    function burst({ buf, type = 'bandpass', f0 = 1000, f1, q = 1, dur = 0.5, gain = 0.5, attack = 0.005, delay = 0 }) {
      if (!live()) return;
      const t = ac.currentTime + delay;
      const src = ac.createBufferSource(); src.buffer = buf || white;
      const f = ac.createBiquadFilter(); f.type = type; f.Q.value = q;
      f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1 || f0, t + dur);
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(f); f.connect(g); g.connect(master);
      src.start(t, Math.random() * 1.2); src.stop(t + dur + 0.05);
    }
    function tone({ type = 'sine', f0 = 440, f1, dur = 0.5, gain = 0.2, attack = 0.01, delay = 0 }) {
      if (!live()) return;
      const t = ac.currentTime + delay;
      const o = ac.createOscillator(); o.type = type;
      o.frequency.setValueAtTime(f0, t); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(master);
      o.start(t); o.stop(t + dur + 0.05);
    }
    function meow(delay = 0) {
      if (!live()) return;
      const t = ac.currentTime + delay;
      const o = ac.createOscillator(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(520, t); o.frequency.linearRampToValueAtTime(880, t + 0.18); o.frequency.linearRampToValueAtTime(600, t + 0.6);
      const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 3;
      f.frequency.setValueAtTime(900, t); f.frequency.linearRampToValueAtTime(1800, t + 0.2); f.frequency.linearRampToValueAtTime(1000, t + 0.6);
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.3, t + 0.06);
      g.gain.setValueAtTime(0.3, t + 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
      o.connect(f); f.connect(g); g.connect(master); o.start(t); o.stop(t + 0.75);
    }
    return {
      init,
      mute(m) { isMuted = m; if (master) master.gain.setTargetAtTime(m ? 0 : 0.9, ac.currentTime, 0.05); },
      applyAmb(A) {
        if (!ac || ac.state !== 'running') return;
        const now = ac.currentTime;
        amb.wind.g.gain.setTargetAtTime(A.wind * 0.45, now, 0.25);
        amb.wind.f.frequency.setTargetAtTime(380 + 520 * (0.5 + 0.5 * Math.sin(now * 0.7)), now, 0.3);
        amb.rain.g.gain.setTargetAtTime(A.rain * 0.3, now, 0.25);
        amb.fire.g.gain.setTargetAtTime(A.fire * 0.9, now, 0.2);
        amb.sea.g.gain.setTargetAtTime(A.sea * (0.6 + 0.4 * Math.sin(now * 0.5)), now, 0.4);
      },
      thunder() {
        burst({ type: 'highpass', f0: 900, dur: 0.35, gain: 0.7 });
        burst({ buf: brown, type: 'lowpass', f0: 420, f1: 60, dur: 3.4, gain: 1.4, attack: 0.06, delay: 0.1 });
      },
      splash() {
        burst({ type: 'bandpass', f0: 2200, f1: 500, q: 0.7, dur: 0.8, gain: 0.8, attack: 0.01 });
        for (let i = 0; i < 6; i++) tone({ f0: rand(300, 700), f1: rand(900, 1500), dur: 0.07, gain: 0.08, delay: 0.15 + i * 0.06 });
      },
      dive() {
        burst({ buf: brown, type: 'lowpass', f0: 900, f1: 120, dur: 1.3, gain: 1.0, attack: 0.02 });
        for (let i = 0; i < 8; i++) tone({ f0: rand(250, 500), f1: rand(700, 1200), dur: 0.06, gain: 0.06, delay: 0.3 + i * 0.09 });
      },
      chomp() {
        tone({ type: 'square', f0: 140, f1: 50, dur: 0.18, gain: 0.22 });
        burst({ type: 'highpass', f0: 2500, dur: 0.06, gain: 0.4 });
      },
      bonk() {
        tone({ f0: 220, f1: 55, dur: 0.4, gain: 0.7 });
        burst({ type: 'bandpass', f0: 1800, dur: 0.12, gain: 0.4 });
      },
      meow,
      freeze() {
        burst({ type: 'bandpass', f0: 1400, f1: 300, q: 0.6, dur: 2.2, gain: 0.45, attack: 0.5 });
        [1760, 2349, 2637, 3136].forEach((f, i) => tone({ f0: f, dur: 1.6, gain: 0.04, attack: 0.02, delay: 0.2 + i * 0.18 }));
      },
      ignite() {
        burst({ type: 'lowpass', f0: 150, f1: 5000, dur: 1.3, gain: 0.9, attack: 0.35 });
        burst({ buf: brown, type: 'lowpass', f0: 200, f1: 50, dur: 2, gain: 1.5, attack: 0.03, delay: 0.3 });
      },
      crackle() { burst({ type: 'highpass', f0: rand(1500, 4000), dur: rand(0.02, 0.06), gain: rand(0.08, 0.3), attack: 0.002 }); },
      sunrise() { [261.6, 329.6, 392, 523.3].forEach((f, i) => tone({ f0: f, dur: 3.6, gain: 0.05, attack: 1.2, delay: i * 0.08 })); },
    };
  })();

  window.SITE_SFX = SFX;                     // 12 Dilek bölümü de aynı sesleri kullanır

  /* ---------- açılış jeneriği ve müzik (düğmesiz) ---------- */
  const splash = $('#splash'), song = $('#song'), muteBtn = $('#mute');
  let assetsReady = false, splashDone = false, introTimerDone = false, musicOn = false, muted = false;
  song.volume = 0;
  function fadeInSong() {
    let v = 0;
    const f = setInterval(() => { v = Math.min(1, v + 0.03); song.volume = v * 0.8; if (v >= 1) clearInterval(f); }, 80);
  }
  function tryPlay() {
    SFX.init();
    if (musicOn) return;
    const ok = () => {
      if (musicOn) return;
      musicOn = true; fadeInSong();
      muteBtn.classList.add('on');
      document.body.classList.remove('needs-tap');
    };
    const pr = song.play();
    if (pr && pr.then) pr.then(ok).catch(() => document.body.classList.add('needs-tap'));
    else ok();
  }
  // Tarayıcı otomatik çalmaya izin verirse hemen başlar; vermezse ilk dokunuşta başlar.
  ['pointerdown', 'pointerup', 'click', 'keydown', 'touchend'].forEach(ev => addEventListener(ev, tryPlay, { passive: true }));
  tryPlay();
  setTimeout(() => { introTimerDone = true; endSplash(); }, 5600);
  function endSplash() {
    if (splashDone || !assetsReady || !introTimerDone) return;
    splashDone = true;
    splash.classList.add('out');
    if (startPart === 1) openPart(1); else showChooser();   // jenerik çözülürken altta bölüm seçimi belirir
    setTimeout(() => splash.remove(), 1900);
  }

  /* ---------- bölüm seçimi: I · Siyah Gül  /  II · 12 Dilek ---------- */
  const chooser = $('#chooser');
  function showChooser() { chooser.classList.add('show'); chooser.setAttribute('aria-hidden', 'false'); }
  function hideChooser() { chooser.classList.remove('show'); chooser.setAttribute('aria-hidden', 'true'); }

  /* Her bölümün kendi adresi var (#gul, #dilek, #ibre, #ok, #liste, #36): sayfa yenilenince
     aynı bölüm açılır, tarayıcının geri/ileri düğmeleri de bölümler arasında gezer. */
  const PARTS = {
    1: { hash: '#gul', title: 'Siyah Gül' },
    2: { hash: '#dilek', title: '12 Dilek', back: '#wishes .w-back' },
    3: { hash: '#ibre', title: 'İbre', back: '#gBack' },
    4: { hash: '#ok', title: 'Ok mu Nok mu', back: '#oBack' },
    5: { hash: '#liste', title: 'Tam Liste', back: '#lBack' },
    6: { hash: '#36', title: '36 Soru', back: '#kBack' },
  };
  const partOf = hash => +Object.keys(PARTS).find(n => PARTS[n].hash === hash) || 0;
  const startPart = partOf(location.hash);
  let curPart = 0, fromHistory = false;
  function setUrl(n, how) {
    history[how](null, '', PARTS[n]?.hash || location.pathname + location.search);
  }
  function openPart(n) {
    curPart = n;
    document.title = PARTS[n].title;
    hideChooser();
    if (n === 1) {
      document.body.classList.remove('splashing');
      document.body.classList.add('loaded');
    } else {
      document.body.classList.add('in-overlay');
      dispatchEvent(new CustomEvent(`part${n}:open`));
    }
  }
  function toChooser() {
    curPart = 0;
    document.title = 'Siyah Gül';
    showChooser();
  }
  $$('.ch-card', chooser).forEach(card => card.addEventListener('click', () => {
    const n = +card.dataset.part;
    setUrl(n, 'pushState');
    openPart(n);
  }));
  ['part2:close', 'part3:close', 'part4:close', 'part5:close', 'part6:close'].forEach(ev => addEventListener(ev, () => {
    document.body.classList.remove('in-overlay');
    if (!fromHistory) setUrl(0, 'replaceState');
    toChooser();
  }));
  addEventListener('popstate', () => {
    const n = partOf(location.hash);
    if (n === curPart || !splashDone) return;
    if (curPart > 1) {
      fromHistory = true;
      $(PARTS[curPart].back).click();
      fromHistory = false;
      if (curPart) { setUrl(curPart, 'pushState'); return; }   // dilek yanarken çıkılmaz
    } else if (curPart === 1) {
      document.body.classList.add('splashing');
      document.body.classList.remove('loaded');
      scrollTo(0, 0);
      toChooser();
    }
    if (n) openPart(n);
  });
  if (startPart === 1) introTimerDone = true;       // jenerik beklenmez, gül yüklenince açılır
  else if (startPart) {
    splashDone = true;
    splash.remove();
    // bölümlerin kendi dosyaları (module) DOMContentLoaded'dan önce çalışmış olur
    addEventListener('DOMContentLoaded', () => openPart(startPart), { once: true });
  }
  function splashReady() { assetsReady = true; endSplash(); }
  document.addEventListener('visibilitychange', () => {
    if (!musicOn) return;
    if (document.hidden) song.pause(); else if (!muted) song.play().catch(() => {});
  });
  splash.addEventListener('click', () => { introTimerDone = true; endSplash(); });
  muteBtn.addEventListener('click', () => {
    muted = !muted;
    song.muted = muted;
    SFX.mute(muted);
    muteBtn.classList.toggle('muted', muted);
  });


  /* =====================================================
     2) KAYIK HİKÂYESİ
     Gece → fırtına (scroll'la çakan şimşekler) → şafak →
     güneş doğar, içinde Sinem → köpekbalığı fırlar, kayıktaki
     kişiyi kapıp derinlere çeker → kamera suyun altına iner.
     ===================================================== */
  const story = $('#story');
  const sea = $('#sea');
  const sc = sea.getContext('2d');
  const beats = $$('.beat', story);
  const stormLine = $('.storm-line', story);
  const chEl = $('.story-ch', story), chTitle = $('.story-title', story);
  const navDots = $$('.story-nav i', story);
  const sinem = new Image();
  sinem.src = 'images/sinem.png';
  const CROP = { x: 0, y: 65, s: 360 };        // fotoğrafta yüzün bulunduğu kare

  // Hikâyenin zaman çizelgesi (0 → 1, bölümün scroll ilerlemesi)
  const CHAPTERS = [[0, 'I', 'Gece Denizi'], [0.088, 'II', 'Fırtına'], [0.3, 'III', 'Şafak'],
                    [0.42, 'IV', 'Güneş'], [0.54, 'V', 'Derinlik'], [0.74, 'VI', 'Kahraman']];
  const BOLTS = [0.099, 0.129, 0.153, 0.178, 0.207, 0.238, 0.269];
  const T = {
    stormIn: [0.08, 0.135], stormOut: [0.29, 0.36],
    dawn: [0.31, 0.435], part: [0.325, 0.435], rise: [0.38, 0.43], flash: 0.405, photo: [0.4, 0.47],
    stars: [0.34, 0.42], moon: [0.07, 0.135], gulls: [0.41, 0.48, 0.54, 0.58], cloudFade: [0.52, 0.6],
    boatMove: 0.41,
    fin: [0.49, 0.565], leap: [0.565, 0.615],
    dive: [0.61, 0.67], catIn: [0.75, 0.82], hit: [0.82, 0.845], rise2: [0.85, 0.92],
    ascend: [0.86, 0.92], board: [0.92, 0.935],
  };
  const catImg = new Image();
  catImg.src = 'images/cat.png';

  const seeded = s => () => (s = (s * 16807) % 2147483647) / 2147483647;

  let SW = 0, SH = 0, sdpr = 1, spT = 0, sp = 0, seaPhase = 0, lastSeaT = 0, strobeNow = 0, curCh = -1;
  let stars = [], hills = [], jit = [], clouds = [], boltPaths = [], gulls = [], bubbles = [];
  let ROWS = 18, COLS = 30;

  const C = {
    skyTopN: rgb('#05030a'), skyMidN: rgb('#13050e'), skyHzN: rgb('#2c0b18'),
    skyTopS: rgb('#020203'), skyMidS: rgb('#0a0810'), skyHzS: rgb('#1b1422'),
    skyTopD: rgb('#3a0b1c'), skyMidD: rgb('#a32c3e'), skyHzD: rgb('#f4a46c'),
    seaDarkN: rgb('#08040b'), seaLightN: rgb('#26111d'),
    seaDarkS: rgb('#040306'), seaLightS: rgb('#211c27'),
    seaDarkD: rgb('#3a0c1a'), seaLightD: rgb('#c65a48'),
    hillFarN: rgb('#1a0912'), hillFarS: rgb('#0d0a10'), hillFarD: rgb('#7c2a3a'),
    hillNearN: rgb('#0c0409'), hillNearS: rgb('#060508'), hillNearD: rgb('#4a1424'),
    cloudN: rgb('#170a13'), cloudS: rgb('#0c0a10'), cloudD: rgb('#8a3446'),
    cloudLitN: rgb('#3a2533'), cloudLitD: rgb('#ffc39a'),
    foam: rgb('#dcd2da'), gold: rgb('#ffd08a'), lantern: rgb('#ffb46e'), bolt: rgb('#e4dcff'),
  };
  const pal = (n, s, d, storm, dawn) => mixA(mixA(n, s, storm), d, dawn);

  function resizeSea() {
    sdpr = Math.min(devicePixelRatio || 1, lite() ? 1 : 1.25);
    SW = sea.clientWidth; SH = sea.clientHeight;
    sea.width = Math.round(SW * sdpr); sea.height = Math.round(SH * sdpr);
    ROWS = lite() ? 12 : 18; COLS = lite() ? 18 : 30;
    const w = SW, h = SH, hz = h * 0.6;

    stars = Array.from({ length: lite() ? 100 : 180 }, () => ({
      x: Math.random() * w, y: Math.pow(Math.random(), 1.4) * hz * 0.95,
      r: rand(0.3, 1.4), ph: rand(0, TAU), sp: rand(0.5, 2),
    }));
    const ridge = (n, hmax) => {
      const pts = []; let hh = rand(0.3, 0.7);
      for (let i = 0; i <= n; i++) { hh = clamp(hh + rand(-0.35, 0.35), 0.1, 1); pts.push([i / n * w, hz - hh * hmax]); }
      return pts;
    };
    hills = [ridge(22, h * 0.075), ridge(16, h * 0.04)];
    jit = Array.from({ length: (ROWS + 1) * (COLS + 1) }, () => [rand(-1, 1), rand(-1, 1)]);

    const r = seeded(7);
    clouds = [];
    for (let L = 0; L < 3; L++) {
      for (let i = 0; i < (lite() ? 6 : 9); i++) {
        const pts = [];
        for (let k = 0; k < 9; k++) pts.push(0.72 + r() * 0.4);
        clouds.push({ L, x: (r() * 1.3 - 0.15) * w, y: h * (0.05 + L * 0.1 + r() * 0.05),
          rx: (0.08 + r() * 0.1) * w, ry: (0.03 + r() * 0.035) * h, pts, drift: 0.4 + r() * 0.8 });
      }
    }

    boltPaths = BOLTS.map((_, i) => {
      const rr = seeded(101 + i * 13);
      const main = [];
      let x = (0.15 + rr() * 0.7) * w, y = h * 0.08;
      main.push([x, y]);
      while (y < hz - h * 0.03) {
        y += h * (0.025 + rr() * 0.035); x += (rr() - 0.5) * w * 0.06;
        main.push([x, Math.min(y, hz)]);
      }
      const branches = [];
      for (let b = 0; b < 2; b++) {
        const si = Math.max(1, Math.min(main.length - 2, 1 + Math.floor(rr() * (main.length - 2))));
        let [bx, by] = main[si];
        const br = [[bx, by]];
        const dir = rr() < 0.5 ? -1 : 1;
        for (let k = 0; k < 4; k++) {
          bx += dir * w * (0.01 + rr() * 0.025); by += h * (0.02 + rr() * 0.03);
          br.push([bx, by]);
        }
        branches.push(br);
      }
      return { main, branches };
    });

    gulls = Array.from({ length: 6 }, () => ({ x0: rand(0, w), y: rand(h * 0.12, h * 0.4), s: rand(0.6, 1.2), ph: rand(0, TAU), sp: rand(0.7, 1.3) }));
    bubbles = Array.from({ length: 70 }, () => ({ x: rand(0, w), r: rand(1, 4), sp: rand(0.03, 0.09), ph: rand(0, TAU), o: rand(0, 1) }));
  }

  /* ---------- çizim parçaları ---------- */

  function drawCloud(c, ox, col, litCol, lit) {
    const n = c.pts.length, cx = c.x + ox, cy = c.y;
    const P = k => {
      const a = (k % n) / n * TAU;
      return [cx + Math.cos(a) * c.rx * c.pts[k % n], cy + Math.sin(a) * c.ry * c.pts[k % n] * (Math.sin(a) > 0 ? 0.55 : 1)];
    };
    for (let k = 0; k < n; k++) {             // fasetli bulut: merkezden üçgenler
      const pa = P(k), pb = P(k + 1);
      const am = (k + 0.5) / n * TAU;
      const shade = 0.5 - 0.5 * Math.sin(am); // üst yüzler daha aydınlık
      const cc = mixA(col.map(v => v * (0.85 + 0.15 * shade)), litCol, shade * lit);
      sc.fillStyle = css(cc); sc.strokeStyle = css(cc);
      sc.beginPath(); sc.moveTo(cx, cy); sc.lineTo(pa[0], pa[1]); sc.lineTo(pb[0], pb[1]); sc.closePath();
      sc.fill(); sc.stroke();
    }
  }

  function drawBolt(path, k) {
    sc.save();
    sc.globalCompositeOperation = 'lighter';
    sc.lineJoin = 'round'; sc.lineCap = 'round';
    const line = pts => { sc.beginPath(); pts.forEach(([x, y], i) => i ? sc.lineTo(x, y) : sc.moveTo(x, y)); sc.stroke(); };
    sc.strokeStyle = `rgba(170,150,255,${0.35 * k})`; sc.lineWidth = 14; line(path.main);
    sc.strokeStyle = `rgba(230,220,255,${0.9 * k})`; sc.lineWidth = 3; line(path.main);
    sc.lineWidth = 1.6;
    path.branches.forEach(line);
    sc.restore();
  }

  function drawSun(t, sunX, sunY, R, sunE, w, hz) {
    sc.globalCompositeOperation = 'lighter';
    const halo = sc.createRadialGradient(sunX, sunY, R * 0.8, sunX, sunY, R * 5);
    halo.addColorStop(0, `rgba(255,190,130,${0.6 * sunE})`);
    halo.addColorStop(0.35, `rgba(240,110,80,${0.22 * sunE})`);
    halo.addColorStop(1, 'rgba(240,110,80,0)');
    sc.fillStyle = halo; sc.fillRect(0, 0, w, hz);
    sc.save();
    sc.translate(sunX, sunY);
    sc.rotate(t * 0.00005);
    sc.fillStyle = `rgba(255,205,150,${0.07 * sunE})`;
    for (let i = 0; i < 16; i++) {
      sc.rotate(TAU / 16);
      sc.beginPath(); sc.moveTo(0, 0);
      sc.lineTo(Math.max(w, SH), -R * 0.35); sc.lineTo(Math.max(w, SH), R * 0.35); sc.fill();
    }
    sc.restore();
    sc.globalCompositeOperation = 'source-over';

    sc.save();
    sc.beginPath(); sc.arc(sunX, sunY, R, 0, TAU); sc.clip();
    const disk = sc.createRadialGradient(sunX, sunY - R * 0.2, 0, sunX, sunY, R);
    disk.addColorStop(0, '#fff4dc'); disk.addColorStop(0.6, '#ffbf80'); disk.addColorStop(1, '#ef7246');
    sc.fillStyle = disk; sc.fillRect(sunX - R, sunY - R, R * 2, R * 2);
    const photoA = smooth(T.photo[0], T.photo[1], sp);
    if (photoA > 0 && sinem.complete && sinem.naturalWidth) {
      sc.globalAlpha = photoA;
      sc.drawImage(sinem, CROP.x, CROP.y, CROP.s, CROP.s, sunX - R, sunY - R, R * 2, R * 2);
      sc.globalAlpha = 1;
      const tint = sc.createRadialGradient(sunX, sunY, R * 0.45, sunX, sunY, R);
      tint.addColorStop(0, 'rgba(255,190,120,0)');
      tint.addColorStop(0.75, 'rgba(255,170,100,.35)');
      tint.addColorStop(1, 'rgba(255,150,80,.95)');
      sc.fillStyle = tint; sc.fillRect(sunX - R, sunY - R, R * 2, R * 2);
    }
    sc.restore();
    sc.globalCompositeOperation = 'lighter';
    sc.strokeStyle = `rgba(255,210,160,${0.8 * sunE})`;
    sc.lineWidth = 2;
    sc.beginPath(); sc.arc(sunX, sunY, R, 0, TAU); sc.stroke();
    sc.globalCompositeOperation = 'source-over';
  }

  // Kayıktaki yazılım mühendisi (bilgisayarıyla)
  function drawPerson(dawn, laptop) {
    sc.fillStyle = '#0a0406';
    sc.beginPath();
    sc.moveTo(-24, -2); sc.lineTo(8, -2); sc.lineTo(3, -38); sc.lineTo(-15, -41); sc.closePath(); sc.fill();
    sc.beginPath(); sc.arc(-6, -51, 9, 0, TAU); sc.fill();
    if (laptop) {
      sc.save();
      sc.translate(6, -20); sc.rotate(-0.5);
      sc.fillStyle = `rgba(190,215,255,${0.55 + 0.45 * (1 - dawn)})`;
      sc.fillRect(0, -9, 3, 12);
      sc.restore();
      if (dawn < 1) {
        sc.save();
        sc.globalCompositeOperation = 'lighter';
        const lg = sc.createRadialGradient(10, -22, 0, 10, -22, 38);
        lg.addColorStop(0, `rgba(150,180,255,${0.45 * (1 - dawn)})`); lg.addColorStop(1, 'rgba(150,180,255,0)');
        sc.fillStyle = lg; sc.fillRect(-30, -62, 80, 80);
        sc.restore();
      }
    }
    if (dawn > 0) {
      sc.strokeStyle = `rgba(255,170,110,${0.85 * dawn})`; sc.lineWidth = 1.4;
      sc.beginPath(); sc.arc(-6, -51, 9, -1.4, 0.9); sc.stroke();
      sc.beginPath(); sc.moveTo(3, -38); sc.lineTo(8, -2); sc.stroke();
    }
  }

  function drawBoat(t, x, y, s, dawn, storm, rowing, person, impact, cat) {
    const bob = Math.sin(t * 0.0021) * 4 * s * (1 + storm * 2.2);
    const tilt = Math.sin(t * 0.0017) * 0.045 * (1 + storm * 3) + impact * 0.22 * Math.sin(t * 0.012);
    sc.save();
    sc.translate(x, y + bob);
    sc.rotate(tilt);
    sc.scale(s, s);
    const rim = `rgba(255,170,110,${0.85 * dawn})`;

    if (rowing) {                               // dümen suyu
      sc.strokeStyle = 'rgba(243,230,223,.14)';
      sc.lineWidth = 1.5;
      for (let i = 1; i <= 3; i++) {
        const k = ((t * 0.0006 + i / 3) % 1);
        sc.globalAlpha = 1 - k;
        sc.beginPath();
        sc.moveTo(-90 - k * 160, 16 - k * 10); sc.lineTo(-90, 18); sc.lineTo(-90 - k * 160, 22 + k * 14);
        sc.stroke();
      }
      sc.globalAlpha = 1;
    }

    if (person) {                               // kürek
      const ph = t * (rowing ? 0.0032 * (1 + storm * 0.6) : 0.0009);
      const a = 2.35 + 0.32 * Math.sin(ph);
      const sxp = -6, syp = -36, Lr = 98;
      const ex = sxp + Math.cos(a) * Lr, ey = syp + Math.sin(a) * Lr;
      sc.strokeStyle = '#2a1410'; sc.lineWidth = 3; sc.lineCap = 'round';
      sc.beginPath(); sc.moveTo(sxp, syp); sc.lineTo(ex, ey); sc.stroke();
      sc.lineWidth = 8;
      sc.beginPath(); sc.moveTo(sxp + Math.cos(a) * Lr * 0.75, syp + Math.sin(a) * Lr * 0.75); sc.lineTo(ex, ey); sc.stroke();
      drawPerson(dawn, true);
    }

    if (cat && catImg.complete && catImg.naturalWidth) {     // kurtarıcı kedi kayığın burnunda
      const cw = 74, ch = cw * catImg.naturalHeight / catImg.naturalWidth;
      sc.drawImage(catImg, 12, -ch + 8, cw, ch);
    }
    const hullN = rgb('#1c0b0a'), hullD = rgb('#4a2018');
    const upN = rgb('#2e1410'), upD = rgb('#7a3826');
    sc.fillStyle = css(mixA(hullN, hullD, dawn));
    sc.beginPath();
    sc.moveTo(-88, -6); sc.lineTo(92, -12);
    sc.quadraticCurveTo(84, 10, 64, 18); sc.lineTo(-62, 18);
    sc.quadraticCurveTo(-82, 12, -88, -6); sc.fill();
    sc.fillStyle = css(mixA(upN, upD, dawn));
    sc.beginPath(); sc.moveTo(-88, -6); sc.lineTo(92, -12); sc.lineTo(86, -2); sc.lineTo(-84, 2); sc.closePath(); sc.fill();
    sc.fillStyle = 'rgba(0,0,0,.25)';
    sc.beginPath(); sc.moveTo(10, -9); sc.lineTo(92, -12); sc.quadraticCurveTo(84, 10, 64, 18); sc.lineTo(10, 18); sc.fill();
    sc.strokeStyle = 'rgba(0,0,0,.35)'; sc.lineWidth = 1;     // tahta çizgileri
    sc.beginPath(); sc.moveTo(-80, 8); sc.lineTo(80, 4); sc.stroke();
    if (dawn > 0) {
      sc.strokeStyle = rim; sc.lineWidth = 1.4;
      sc.beginPath(); sc.moveTo(-88, -6); sc.lineTo(92, -12); sc.stroke();
    }

    // fener (fırtınada sallanır)
    const sw = Math.sin(t * 0.004) * 0.25 * storm;
    sc.save();
    sc.translate(78, -11); sc.rotate(sw);
    sc.strokeStyle = '#1a0a08'; sc.lineWidth = 2;
    sc.beginPath(); sc.moveTo(0, 0); sc.lineTo(0, -45); sc.stroke();
    const la = (1 - dawn * 0.75) * (0.75 + 0.25 * Math.sin(t * 0.013) * storm + 0.25);
    sc.globalCompositeOperation = 'lighter';
    const lg = sc.createRadialGradient(0, -47, 0, 0, -47, 70);
    lg.addColorStop(0, `rgba(255,190,110,${0.55 * la})`); lg.addColorStop(1, 'rgba(255,150,90,0)');
    sc.fillStyle = lg; sc.fillRect(-70, -117, 140, 140);
    sc.globalCompositeOperation = 'source-over';
    sc.fillStyle = `rgba(255,214,150,${0.5 + 0.5 * la})`;
    sc.fillRect(-4, -52, 8, 10);
    sc.restore();

    sc.restore();
  }

  // Köpekbalığı (sağa bakar). open: ağız açıklığı, carry: ağzında kişi
  function drawShark(x, y, ang, s, open, carry, lit, flip = false) {
    sc.save();
    sc.translate(x, y); if (flip) sc.scale(-1, 1); sc.rotate(ang); sc.scale(s, s);
    const dark = '#1b161b';
    sc.fillStyle = dark;
    sc.beginPath(); sc.moveTo(-118, -4); sc.lineTo(-180, -60); sc.lineTo(-158, -2); sc.lineTo(-178, 44); sc.lineTo(-114, 8); sc.closePath(); sc.fill();
    sc.beginPath(); sc.moveTo(14, -30); sc.lineTo(-24, -98); sc.lineTo(-50, -26); sc.closePath(); sc.fill();
    const g = sc.createLinearGradient(0, -36, 0, 30);
    g.addColorStop(0, '#1d181d'); g.addColorStop(0.55, '#3b3339'); g.addColorStop(1, '#93858a');
    sc.fillStyle = g;
    sc.beginPath();
    sc.moveTo(136, 2); sc.quadraticCurveTo(118, -30, 40, -34); sc.lineTo(-60, -24);
    sc.quadraticCurveTo(-104, -14, -124, -3); sc.lineTo(-120, 7);
    sc.quadraticCurveTo(-60, 26, 20, 28); sc.quadraticCurveTo(106, 24, 136, 2); sc.fill();
    sc.fillStyle = 'rgba(255,255,255,.06)';
    sc.beginPath(); sc.moveTo(40, -34); sc.lineTo(136, 2); sc.lineTo(60, 2); sc.closePath(); sc.fill();
    sc.fillStyle = 'rgba(0,0,0,.2)';
    sc.beginPath(); sc.moveTo(-60, -24); sc.lineTo(40, -34); sc.lineTo(20, 2); sc.lineTo(-92, 2); sc.closePath(); sc.fill();
    sc.fillStyle = '#2a2328';
    sc.beginPath(); sc.moveTo(38, 18); sc.lineTo(-6, 66); sc.lineTo(6, 22); sc.closePath(); sc.fill();
    sc.strokeStyle = 'rgba(0,0,0,.45)'; sc.lineWidth = 1.5;
    [62, 70, 78].forEach(gx => { sc.beginPath(); sc.moveTo(gx, -12); sc.lineTo(gx - 4, 8); sc.stroke(); });
    if (open > 0.02) {                          // açılan çene ve dişler
      const jy = 4 + 32 * open;
      sc.fillStyle = '#12060a';
      sc.beginPath(); sc.moveTo(136, 2); sc.lineTo(80, 10); sc.lineTo(126, jy); sc.closePath(); sc.fill();
      sc.fillStyle = '#efe6e8';
      for (let i = 0; i < 5; i++) {
        const tx = 90 + i * 9;
        sc.beginPath(); sc.moveTo(tx, 6); sc.lineTo(tx + 4, 12); sc.lineTo(tx + 8, 6); sc.fill();
        const bx = lerp(84, 124, i / 4), by = lerp(10, jy, i / 4);
        sc.beginPath(); sc.moveTo(bx, by); sc.lineTo(bx + 4, by - 6); sc.lineTo(bx + 8, by); sc.fill();
      }
    } else {
      sc.strokeStyle = 'rgba(0,0,0,.6)'; sc.lineWidth = 1.5;
      sc.beginPath(); sc.moveTo(130, 6); sc.quadraticCurveTo(104, 14, 86, 9); sc.stroke();
    }
    sc.fillStyle = '#000';
    sc.beginPath(); sc.arc(104, -10, 3, 0, TAU); sc.fill();
    if (lit > 0) {
      sc.strokeStyle = `rgba(255,170,110,${0.8 * lit})`; sc.lineWidth = 1.6;
      sc.beginPath(); sc.moveTo(136, 2); sc.quadraticCurveTo(118, -30, 40, -34); sc.lineTo(-60, -24); sc.stroke();
    }
    if (carry) drawMan(112, 12, 1.1, 0.8);       // ağzında kayıktaki kişi
    sc.restore();
  }

  function drawSplash(x, y, tt, s, seed) {
    if (tt <= 0 || tt >= 1) return;
    const r = seeded(seed);
    sc.fillStyle = `rgba(240,230,235,${0.85 * (1 - tt)})`;
    for (let i = 0; i < 36; i++) {
      const a = -Math.PI / 2 + (r() - 0.5) * 2.2, v = (60 + r() * 150) * s;
      const dx = x + Math.cos(a) * v * tt, dy = y + Math.sin(a) * v * tt + 280 * s * tt * tt;
      const rad = (1.5 + r() * 3.5) * s * (1 - tt * 0.6);
      sc.beginPath(); sc.arc(dx, dy, rad, 0, TAU); sc.fill();
    }
    sc.strokeStyle = `rgba(240,230,235,${0.5 * (1 - tt)})`; sc.lineWidth = 2 * s;
    sc.beginPath(); sc.ellipse(x, y, 30 * s + 170 * s * tt, (8 + 40 * tt) * s, 0, 0, TAU); sc.stroke();
  }

  /* ---------- ana sahne ---------- */
  function drawSea(t) {
    const w = SW, h = SH, hz = h * 0.6;
    const dt = lastSeaT ? Math.min(64, t - lastSeaT) : 16;
    lastSeaT = t;
    sc.setTransform(sdpr, 0, 0, sdpr, 0, 0);
    sc.globalAlpha = 1;
    sc.globalCompositeOperation = 'source-over';

    const storm = smooth(T.stormIn[0], T.stormIn[1], sp) * (1 - smooth(T.stormOut[0], T.stormOut[1], sp));
    const dawn = smooth(T.dawn[0], T.dawn[1], sp);
    const part = smooth(T.part[0], T.part[1], sp);
    const rise = smooth(T.rise[0], T.rise[1], sp);
    const sunE = 1 - Math.pow(1 - rise, 3);
    seaPhase += dt * (1 + storm * 1.4);

    // şimşek: scroll şimşek noktalarından geçerken çakar
    let bolt = 0, boltI = -1;
    BOLTS.forEach((a, i) => { const k = Math.exp(-Math.pow((sp - a) / 0.005, 2)); if (k > bolt) { bolt = k; boltI = i; } });
    if (storm < 0.05) bolt = 0;
    const strobe = reduce ? bolt * 0.4 : bolt * (0.6 + 0.4 * Math.abs(Math.sin(t * 0.045)));
    strobeNow = strobe;

    const R = Math.min(w, h) * (w < 700 ? 0.23 : 0.17);
    const sunX = w * 0.5;
    const sunY = lerp(hz + R * 1.25, h * 0.3, sunE);

    // gökyüzü
    let top = pal(C.skyTopN, C.skyTopS, C.skyTopD, storm, dawn);
    let mid = pal(C.skyMidN, C.skyMidS, C.skyMidD, storm, dawn);
    let hzc = pal(C.skyHzN, C.skyHzS, C.skyHzD, storm, dawn);
    if (strobe > 0) { top = mixA(top, C.bolt, strobe * 0.3); mid = mixA(mid, C.bolt, strobe * 0.4); hzc = mixA(hzc, C.bolt, strobe * 0.3); }
    const g = sc.createLinearGradient(0, 0, 0, hz);
    g.addColorStop(0, css(top)); g.addColorStop(0.55, css(mid)); g.addColorStop(1, css(hzc));
    sc.fillStyle = g; sc.fillRect(0, 0, w, hz + 2);

    // yıldızlar ve ay (fırtına bulutları örter)
    const starA = (1 - storm) * (1 - smooth(T.stars[0], T.stars[1], sp));
    if (starA > 0.01) {
      sc.fillStyle = '#f3e6df';
      for (const s of stars) {
        sc.globalAlpha = starA * (0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 0.001 * s.sp + s.ph)));
        sc.beginPath(); sc.arc(s.x, s.y, s.r, 0, TAU); sc.fill();
      }
      sc.globalAlpha = 1;
    }
    const moonA = 1 - smooth(T.moon[0], T.moon[1], sp);
    if (moonA > 0) {
      const mx = w * 0.8, my = h * 0.15, mr = Math.min(w, h) * 0.035;
      sc.globalCompositeOperation = 'lighter';
      const mg = sc.createRadialGradient(mx, my, mr, mx, my, mr * 6);
      mg.addColorStop(0, `rgba(240,220,230,${0.25 * moonA})`); mg.addColorStop(1, 'rgba(240,220,230,0)');
      sc.fillStyle = mg; sc.fillRect(mx - mr * 6, my - mr * 6, mr * 12, mr * 12);
      sc.globalCompositeOperation = 'source-over';
      sc.fillStyle = `rgba(243,232,236,${moonA})`;
      sc.beginPath(); sc.arc(mx, my, mr, 0, TAU); sc.fill();
    }

    if (sunE > 0) drawSun(t, sunX, sunY, R, sunE, w, hz);

    // bulutlar: fırtınada yoğun, şafakta ikiye ayrılıp güneşe yol açar
    const cloudA = (0.4 + 0.6 * storm) * (1 - part * 0.25) * (1 - smooth(T.cloudFade[0], T.cloudFade[1], sp) * 0.4);
    const cCol = pal(C.cloudN, C.cloudS, C.cloudD, storm, dawn);
    let cLit = mixA(C.cloudLitN, C.cloudLitD, dawn);
    if (strobe > 0) cLit = mixA(cLit, C.bolt, strobe);
    const litAmt = 0.25 + dawn * 0.6 + strobe * 0.8;
    sc.globalAlpha = cloudA;
    for (const c of clouds) {
      const away = Math.sign(c.x - w / 2 || 1) * part * w * (0.35 + c.L * 0.1);
      const ox = c.drift * sp * w * 0.25 * (c.L + 1) * 0.5 + away;
      drawCloud(c, ox, cCol, cLit, litAmt);
    }
    sc.globalAlpha = 1;

    if (bolt > 0.02 && boltI >= 0) drawBolt(boltPaths[boltI], bolt);

    // ufuktaki dağlar
    hills.forEach((pts, li) => {
      let col = li ? pal(C.hillNearN, C.hillNearS, C.hillNearD, storm, dawn) : pal(C.hillFarN, C.hillFarS, C.hillFarD, storm, dawn);
      if (strobe > 0) col = mixA(col, C.bolt, strobe * 0.25);
      for (let i = 0; i < pts.length - 1; i++) {
        const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
        const shade = 0.85 + 0.3 * ((y0 - y1) / (h * 0.05));
        sc.fillStyle = css(col.map(v => v * clamp(shade, 0.6, 1.3)));
        sc.beginPath(); sc.moveTo(x0, hz + 1); sc.lineTo(x0, y0); sc.lineTo(x1, y1); sc.lineTo(x1, hz + 1); sc.fill();
      }
    });

    // low-poly deniz
    let dark = pal(C.seaDarkN, C.seaDarkS, C.seaDarkD, storm, dawn);
    let light = pal(C.seaLightN, C.seaLightS, C.seaLightD, storm, dawn);
    if (strobe > 0) light = mixA(light, C.bolt, strobe * 0.45);
    const boatX = lerp(w * (w < 700 ? 0.3 : 0.18), w * 0.5, smooth(0, T.boatMove, sp));
    const boatY = hz + (h - hz) * 0.26;
    const bs = Math.min(h / 900, w / 700) * (w < 700 ? 1.15 : 0.85);
    const waterY = boatY + 12 * bs;
    const lanternA = 1 - dawn * 0.8;
    const ampK = 1 + storm * 2.4;
    const V = [];
    for (let i = 0; i <= ROWS; i++) {
      const f = Math.pow(i / ROWS, 1.7);
      const y0 = hz + (h - hz + 40) * f;
      const spread = w * (1.7 + f * 2.6);
      const amp = (1.5 + f * 16) * (h / 900) * ampK;
      for (let j = 0; j <= COLS; j++) {
        const x0 = w / 2 + (j / COLS - 0.5) * spread;
        const wv = Math.sin(j * 1.25 + seaPhase * 0.0015 + i * 0.9) + 0.55 * Math.sin(j * 0.55 - seaPhase * 0.001 + i * 1.9);
        const J = jit[i * (COLS + 1) + j];
        V.push([x0 + J[0] * spread / COLS * 0.3, y0 + wv * amp + J[1] * amp * 0.5, wv, f]);
      }
    }
    const tri = (a, b, c) => {
      const s = clamp(0.5 + (a[2] - c[2]) * 0.28 + ((a[2] + b[2] + c[2]) / 3) * 0.12);
      const f = (a[3] + c[3]) / 2;
      let col = mixA(dark, light, s);
      col = mixA(col, hzc, Math.pow(1 - f, 5) * 0.6);
      const cx = (a[0] + b[0] + c[0]) / 3;
      const wmax = Math.max(a[2], b[2], c[2]);
      if (storm > 0.05) col = mixA(col, C.foam, storm * smooth(1.0, 1.45, wmax) * 0.55);
      const sunK = Math.exp(-Math.pow((cx - sunX) / (w * 0.035 * (1 + f * 4)), 2)) * sunE * (0.55 + 0.45 * s);
      if (sunK > 0.01) col = mixA(col, C.gold, Math.min(1, sunK * 0.9));
      const lanK = Math.exp(-Math.pow((cx - boatX - w * 0.03) / (w * 0.02 * (1 + f * 2)), 2)) * lanternA * 0.35 * s;
      if (lanK > 0.01 && f > 0.08) col = mixA(col, C.lantern, lanK);
      const st = css(col);
      sc.fillStyle = st; sc.strokeStyle = st;
      sc.beginPath(); sc.moveTo(a[0], a[1]); sc.lineTo(b[0], b[1]); sc.lineTo(c[0], c[1]); sc.closePath();
      sc.fill(); sc.stroke();
    };
    sc.lineWidth = 0.6;
    for (let i = 0; i < ROWS; i++) {
      for (let j = 0; j < COLS; j++) {
        const a = V[i * (COLS + 1) + j], b = V[i * (COLS + 1) + j + 1];
        const c = V[(i + 1) * (COLS + 1) + j], d = V[(i + 1) * (COLS + 1) + j + 1];
        if ((i + j) % 2) { tri(a, b, c); tri(b, d, c); } else { tri(a, b, d); tri(a, d, c); }
      }
    }

    // ufuk sisi
    const fog = sc.createLinearGradient(0, hz - h * 0.05, 0, hz + h * 0.08);
    fog.addColorStop(0, css(hzc, 0));
    fog.addColorStop(0.5, css(hzc, 0.35 + dawn * 0.2 + storm * 0.2));
    fog.addColorStop(1, css(hzc, 0));
    sc.fillStyle = fog; sc.fillRect(0, hz - h * 0.05, w, h * 0.13);

    // martılar (şafakta)
    const gullA = smooth(T.gulls[0], T.gulls[1], sp) * (1 - smooth(T.gulls[2], T.gulls[3], sp));
    if (gullA > 0) {
      sc.strokeStyle = `rgba(42,10,20,${0.85 * gullA})`; sc.lineWidth = 1.6; sc.lineCap = 'round';
      for (const gl of gulls) {
        const x = ((gl.x0 + t * 0.02 * gl.sp) % (w + 100)) - 50;
        const y = gl.y + Math.sin(t * 0.001 + gl.ph) * 8;
        const m = Math.sin(t * 0.008 * gl.sp + gl.ph), s = 10 * gl.s;
        sc.beginPath();
        sc.moveTo(x - s, y - 4 * gl.s * m); sc.quadraticCurveTo(x - s * 0.4, y - 5 * gl.s, x, y);
        sc.quadraticCurveTo(x + s * 0.4, y - 5 * gl.s, x + s, y - 4 * gl.s * m);
        sc.stroke();
      }
    }

    // köpekbalığı zamanlaması
    const qq = (sp - T.leap[0]) / (T.leap[1] - T.leap[0]);   // sıçrama (sınırsız)
    const q = clamp(qq);
    const grabbed = qq >= 0.5;
    const startX = boatX - 300 * bs, endX = boatX + 320 * bs;
    const impact = Math.exp(-Math.pow((qq - 0.55) / 0.25, 2));

    const boarded = sp >= T.board[0];
    drawBoat(t, boatX, boatY, bs, dawn, storm, sp < T.boatMove, !grabbed || boarded, impact, boarded);

    // yüzgeç: sağdan sessizce yaklaşır
    const finP = smooth(T.fin[0], T.fin[1], sp);
    if (finP > 0 && qq < 0) {
      const fx = lerp(w * 1.08, startX, finP), fy = waterY + 22 * bs;
      sc.fillStyle = '#1b161b';
      sc.beginPath();
      sc.moveTo(fx - 26 * bs, fy); sc.quadraticCurveTo(fx - 10 * bs, fy - 30 * bs, fx - 4 * bs, fy - 52 * bs);
      sc.quadraticCurveTo(fx + 8 * bs, fy - 26 * bs, fx + 24 * bs, fy); sc.closePath(); sc.fill();
      sc.strokeStyle = 'rgba(240,230,235,.35)'; sc.lineWidth = 1.2;
      for (let i = 1; i <= 3; i++) {
        const k = ((t * 0.001 + i / 3) % 1);
        sc.globalAlpha = 1 - k;
        sc.beginPath(); sc.moveTo(fx + 24 * bs + k * 120 * bs, fy - 4 * bs - k * 6 * bs); sc.lineTo(fx + 20 * bs, fy); sc.lineTo(fx + 24 * bs + k * 120 * bs, fy + 4 * bs + k * 10 * bs); sc.stroke();
      }
      sc.globalAlpha = 1;
    }

    // sıçrayış: suyun altından fırlar, kişiyi kapar, öbür taraftan dalar
    if (qq > 0 && qq < 1) {
      const x = lerp(startX, endX, q);
      const y = waterY + 34 * bs - Math.sin(Math.PI * q) * 150 * bs;
      const ang = Math.atan2(-Math.PI * Math.cos(Math.PI * q) * 150 * bs, endX - startX);
      const open = q < 0.5 ? smooth(0.15, 0.45, q) : 1 - smooth(0.5, 0.6, q);
      sc.globalAlpha = 0.2;                      // suyun altında kalan gölgesi
      drawShark(x, y, ang, bs, open, grabbed, dawn);
      sc.globalAlpha = 1;
      sc.save();
      sc.beginPath(); sc.rect(0, 0, w, waterY); sc.clip();
      drawShark(x, y, ang, bs, open, grabbed, dawn);
      sc.restore();
    }
    drawSplash(startX, waterY, clamp(qq / 0.4), bs, 11);
    drawSplash(endX, waterY, clamp((qq - 0.72) / 0.45), bs, 23);

    // yağmur
    if (storm > 0.02) {
      const n = Math.round((lite() ? 130 : 280) * storm);
      sc.strokeStyle = `rgba(205,195,225,${0.22 + strobe * 0.3})`; sc.lineWidth = 1;
      sc.beginPath();
      for (let i = 0; i < n; i++) {
        const x = ((i * 97.3 + t * 0.35 * (1 + (i % 5) * 0.15)) % (w + 200)) - 100;
        const y = ((i * 57.1 + t * 1.4 * (1 + (i % 3) * 0.25)) % (h + 100)) - 50;
        sc.moveTo(x, y); sc.lineTo(x - 9, y + 28);
      }
      sc.stroke();
    }

    // şimşek ve güneş doğuşunun ışık patlaması
    if (strobe > 0.01) { sc.fillStyle = `rgba(228,220,255,${strobe * 0.32})`; sc.fillRect(0, 0, w, h); }
    const flash = Math.exp(-Math.pow((sp - T.flash) / 0.014, 2));
    if (flash > 0.01) { sc.fillStyle = `rgba(255,225,190,${flash * 0.55})`; sc.fillRect(0, 0, w, h); }

    // eski film titremesi (gece ve fırtınada)
    if (!reduce) {
      const night = 1 - dawn;
      sc.fillStyle = `rgba(0,0,0,${Math.random() * 0.06 * night})`; sc.fillRect(0, 0, w, h);
      if (Math.random() < 0.05 * night) {
        sc.fillStyle = 'rgba(243,230,223,.08)';
        sc.fillRect(Math.random() * w, 0, 1, h);
      }
    }

    // kamera suyun altına iner; kahramanla birlikte yeniden yüzeye çıkar
    const u = smooth(T.dive[0], T.dive[1], sp) * (1 - smooth(T.ascend[0], T.ascend[1], sp));
    const wl = lerp(h + 30, -80, u);
    if (u > 0) {
      const edge = x => wl + Math.sin(x * 0.02 + t * 0.002) * 8;
      const deep = smooth(T.dive[0], T.dive[1], sp);
      const topC = mixA(rgb('#8a2a38'), rgb('#2a0a16'), deep);
      const g2 = sc.createLinearGradient(0, wl, 0, wl + h);
      g2.addColorStop(0, css(topC));
      g2.addColorStop(0.5, css(mixA(rgb('#3a0c1a'), rgb('#16050b'), deep)));
      g2.addColorStop(1, '#0b0306');
      sc.fillStyle = g2;
      sc.beginPath(); sc.moveTo(0, h + 10);
      for (let x = 0; x <= w + 20; x += 20) sc.lineTo(x, edge(x));
      sc.lineTo(w + 20, h + 10); sc.closePath(); sc.fill();
      sc.strokeStyle = 'rgba(255,200,170,.5)'; sc.lineWidth = 2;
      sc.beginPath();
      for (let x = 0; x <= w + 20; x += 20) x ? sc.lineTo(x, edge(x)) : sc.moveTo(x, edge(x));
      sc.stroke();

      sc.save();
      sc.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 7; i++) {                // su altına süzülen ışık huzmeleri
        const x = w * (0.12 + i * 0.13) + Math.sin(t * 0.0004 + i) * 20;
        sc.fillStyle = 'rgba(255,170,140,.05)';
        sc.beginPath(); sc.moveTo(x - 15, wl); sc.lineTo(x + 15, wl);
        sc.lineTo(x + 190, wl + h); sc.lineTo(x + 50, wl + h); sc.closePath(); sc.fill();
      }
      sc.restore();

      sc.fillStyle = 'rgba(243,230,223,.35)';
      for (const b of bubbles) {
        const y = wl + h * 1.1 * (1 - ((t * b.sp * 0.01 + b.o) % 1));
        if (y < wl + 6) continue;
        sc.beginPath(); sc.arc(b.x + Math.sin(t * 0.002 + b.ph) * 6, y, b.r, 0, TAU); sc.fill();
      }
    }

    // derinlikte: köpekbalığı kişiyi tutuyor → kedi gelir → köpekbalığı kaçar
    const hitMid = (T.hit[0] + T.hit[1]) / 2;
    const released = sp >= hitMid;
    const flee = smooth(hitMid, T.hit[1] + 0.03, sp);
    const sxBase = w * 0.42, syBase = h * 0.56, sS = bs * 1.25, sAng = 0.45;
    const mouthX = sxBase + (130 * Math.cos(sAng) - 6 * Math.sin(sAng)) * sS;
    const mouthY = syBase + (130 * Math.sin(sAng) + 6 * Math.cos(sAng)) * sS;
    const sharkA = smooth(T.dive[0] + 0.02, T.dive[1], sp) * (1 - smooth(T.hit[1], T.hit[1] + 0.03, sp)) * (u > 0.02 ? 1 : 0);
    if (sharkA > 0.01) {
      const surprised = Math.exp(-Math.pow((sp - hitMid) / 0.008, 2));
      const sx = released ? lerp(sxBase, -w * 0.4, flee) : sxBase;
      const sy = syBase + Math.sin(t * 0.0012) * 10 + flee * h * 0.1;
      sc.globalAlpha = sharkA;
      if (released) drawShark(sx, sy, -0.15, sS, surprised * 0.9, false, 0, true);
      else drawShark(sx, sy, sAng + Math.sin(t * 0.001) * 0.05, sS, 0, true, 0);
      sc.globalAlpha = 1;
    }

    // kahraman kedi: yüzeyden dalar, köpekbalığına çarpar, kişiyi kurtarıp kayığa taşır
    const catIn = smooth(T.catIn[0], T.catIn[1], sp);
    const up = smooth(T.rise2[0], T.rise2[1], sp);
    const catVis = sp > T.catIn[0] ? 1 - smooth(T.board[0], T.board[1], sp) : 0;
    const hitX = mouthX + 40 * bs, hitY = mouthY - 60 * bs;
    if (catVis > 0.01 && catImg.complete && catImg.naturalWidth) {
      const e = 1 - Math.pow(1 - catIn, 3);
      let cx = lerp(w * 1.15, hitX, e), cy = lerp(-h * 0.25, hitY, e);
      cx = lerp(cx, boatX + 30 * bs, up);
      cy = lerp(cy, boatY - 42 * bs, up);
      cy += Math.sin(t * 0.003) * 6 * (1 - up);
      const cw = lerp(230, 110, up) * bs;
      const ch = cw * catImg.naturalHeight / catImg.naturalWidth;
      const facing = released ? 1 : -1;            // önce köpekbalığına döner, sonra yüzeye
      const rot = released ? -0.45 * (1 - up) : lerp(0.55, 0.2, e);

      if (u > 0.05) {                              // kahraman ışığı
        sc.save();
        sc.globalCompositeOperation = 'lighter';
        const hg = sc.createRadialGradient(cx, cy, 0, cx, cy, cw * 1.1);
        hg.addColorStop(0, `rgba(255,205,160,${0.35 * u * catVis})`); hg.addColorStop(1, 'rgba(255,205,160,0)');
        sc.fillStyle = hg; sc.fillRect(cx - cw * 1.1, cy - cw * 1.1, cw * 2.2, cw * 2.2);
        sc.restore();
        if (catIn > 0 && catIn < 1 || (up > 0 && up < 1)) {   // kabarcık izi
          sc.fillStyle = 'rgba(243,230,223,.45)';
          for (let i = 0; i < 10; i++) {
            const k = ((t * 0.0015 + i / 10) % 1);
            sc.beginPath();
            sc.arc(cx + (released ? -1 : 1) * cw * 0.4 + Math.sin(i * 7 + t * 0.004) * 10, cy - (released ? -1 : 1) * k * 80 * bs, (1.5 + (i % 3)) * (1 - k), 0, TAU);
            sc.fill();
          }
        }
      }

      sc.save();
      sc.globalAlpha = catVis;
      sc.translate(cx, cy); sc.rotate(rot); sc.scale(facing, 1);
      if (released) drawMan(cw * 0.05, ch * 0.42, 0.35, bs * lerp(1.1, 0.7, up));
      sc.drawImage(catImg, -cw / 2, -ch / 2, cw, ch);
      sc.restore();
    }

    // çarpışma anı: ışık halkası
    const hitFlash = Math.exp(-Math.pow((sp - hitMid) / 0.006, 2));
    if (hitFlash > 0.01 && u > 0.05) {
      sc.save();
      sc.globalCompositeOperation = 'lighter';
      sc.strokeStyle = `rgba(255,230,200,${hitFlash})`; sc.lineWidth = 4;
      sc.beginPath(); sc.arc(mouthX, mouthY, (1.2 - hitFlash) * 140 * bs + 20, 0, TAU); sc.stroke();
      sc.fillStyle = `rgba(255,220,190,${hitFlash * 0.25})`; sc.fillRect(0, 0, w, h);
      sc.restore();
    }

    AMB.rain = Math.max(AMB.rain, storm);
    AMB.wind = Math.max(AMB.wind, storm * 0.8);
    AMB.sea = Math.max(AMB.sea, (0.35 + storm * 0.4) * (1 - u * 0.8));

    // hikâyenin sonu: karanlığa geçiş → sonraki bölüm
    const endInk = smooth(0.965, 1, sp);
    if (endInk > 0) { sc.fillStyle = `rgba(11,3,6,${endInk})`; sc.fillRect(0, 0, w, h); }
  }

  // Kurtarılan / taşınan kişi
  function drawMan(x, y, rot, s) {
    sc.save();
    sc.translate(x, y); sc.rotate(rot); sc.scale(s, s);
    sc.fillStyle = '#0a0406';
    sc.beginPath(); sc.moveTo(-10, 0); sc.lineTo(12, 0); sc.lineTo(8, 34); sc.lineTo(-8, 36); sc.closePath(); sc.fill();
    sc.beginPath(); sc.arc(0, 46, 9, 0, TAU); sc.fill();
    sc.strokeStyle = '#0a0406'; sc.lineWidth = 5; sc.lineCap = 'round';
    sc.beginPath(); sc.moveTo(-6, 2); sc.lineTo(-16, -22); sc.moveTo(6, 2); sc.lineTo(12, -24); sc.stroke();
    sc.restore();
  }

  let prevSp = 0;
  function storySfx() {
    const a = prevSp, b = sp; prevSp = sp;
    if (b <= a) return;                        // yalnızca ileri kaydırırken
    const X = v => a < v && b >= v;
    BOLTS.forEach(v => { if (X(v)) SFX.thunder(); });
    if (X(T.flash - 0.008)) SFX.sunrise();
    const L0 = T.leap[0], LD = T.leap[1] - T.leap[0];
    if (X(L0 + LD * 0.02)) SFX.splash();
    if (X(L0 + LD * 0.5)) SFX.chomp();
    if (X(L0 + LD * 0.75)) SFX.splash();
    if (X(T.dive[0] + 0.01)) SFX.dive();
    if (X(T.catIn[0] + 0.01)) SFX.dive();
    const hm = (T.hit[0] + T.hit[1]) / 2;
    if (X(hm)) { SFX.bonk(); SFX.meow(0.25); }
    if (X(T.ascend[1] - 0.012)) SFX.splash();
  }

  function updateBeats() {
    for (const b of beats) {
      const a = parseFloat(b.dataset.a), z = parseFloat(b.dataset.b);
      const o = smooth(a, a + 0.025, sp) * (1 - smooth(z - 0.025, z, sp));
      fade(b, o, 18);
    }
    // şimşek çakınca yazı da aydınlanır, sahne sarsılır
    setStyle(stormLine, 'textShadow', strobeNow > 0.02
      ? `0 0 ${(10 + 40 * strobeNow).toFixed(0)}px rgba(228,220,255,${strobeNow.toFixed(2)}), 0 2px 30px rgba(0,0,0,.85)` : '');
    setStyle(sea, 'transform', strobeNow > 0.05 && !reduce
      ? `translate(${((Math.random() - 0.5) * 10 * strobeNow).toFixed(1)}px, ${((Math.random() - 0.5) * 8 * strobeNow).toFixed(1)}px)` : '');

    let ci = 0;
    CHAPTERS.forEach((c, i) => { if (sp >= c[0]) ci = i; });
    if (ci !== curCh) {
      curCh = ci;
      chEl.textContent = CHAPTERS[ci][1];
      chTitle.textContent = CHAPTERS[ci][2];
      chTitle.parentElement.classList.remove('swap');
      void chTitle.offsetWidth;
      chTitle.parentElement.classList.add('swap');
      navDots.forEach((d, i) => { d.classList.toggle('on', i === ci); d.classList.toggle('past', i < ci); });
    }
  }

  /* ================= 3) DÜŞEN GÜL YAPRAKLARI ================= */
  const pcv = $('#petals'), px = pcv.getContext('2d');
  let PW, PH, pdpr;
  const COLORS = ['#5a0f1f', '#7a1428', '#3a0812', '#8e1b36', '#a3203f'];
  const LILAC_COLORS = ['#9a7fc4', '#b8a2dc'];
  const PETAL_SPRITES = [...COLORS, ...LILAC_COLORS].map((c, i) => {
    const S = 48, k = S / 2, s = k * 0.95;
    const cv2 = mkCanvas(S, S), g = cv2.getContext('2d');
    g.translate(k, k);
    const gr = g.createLinearGradient(0, -s, 0, s);
    gr.addColorStop(0, c); gr.addColorStop(1, i >= COLORS.length ? '#2a1a3a' : '#1a0408');
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(0, -s);
    g.bezierCurveTo(s * 0.95, -s * 0.6, s * 0.7, s * 0.7, 0, s);
    g.bezierCurveTo(-s * 0.7, s * 0.7, -s * 0.95, -s * 0.6, 0, -s);
    g.fill();
    return cv2;
  });
  const mouse = { x: -999, y: -999, vx: 0 };

  class Petal {
    constructor(init) { this.reset(init); }
    reset(init) {
      this.x = Math.random() * PW; this.y = init ? Math.random() * PH : -20;
      this.s = rand(5, 11); this.vy = rand(0.35, 1); this.vx = rand(-0.25, 0.25);
      this.r = rand(0, TAU); this.vr = rand(-0.025, 0.025); this.ph = rand(0, TAU);
      this.ci = Math.random() < 0.18 ? COLORS.length + ((Math.random() * 2) | 0) : (Math.random() * COLORS.length) | 0;
      this.a = rand(0.35, 0.8);
      this.flip = rand(0, TAU); this.push = 0;
    }
    step(t) {
      const dx = this.x - mouse.x, dy = this.y - mouse.y;
      if (dx * dx + dy * dy < 14000) this.push += mouse.vx * 0.04;
      this.push *= 0.96;
      this.y += this.vy;
      this.x += this.vx + this.push + Math.sin(t * 0.001 + this.ph) * 0.45;
      this.r += this.vr; this.flip += 0.02;
      if (this.y > PH + 20 || this.x < -40 || this.x > PW + 40) this.reset(false);
    }
    draw() {
      const s = this.s, sy = Math.abs(Math.cos(this.flip)) * 0.8 + 0.2;
      const cs = Math.cos(this.r), sn = Math.sin(this.r);
      px.setTransform(pdpr * cs, pdpr * sn, -pdpr * sn * sy, pdpr * cs * sy, pdpr * this.x, pdpr * this.y);
      px.globalAlpha = this.a;
      px.drawImage(PETAL_SPRITES[this.ci], -s, -s, s * 2, s * 2);
    }
  }
  let fallers = [];
  function resizePetals() {
    pdpr = 1;
    PW = innerWidth; PH = innerHeight;
    pcv.width = PW * pdpr; pcv.height = PH * pdpr;
    px.setTransform(pdpr, 0, 0, pdpr, 0, 0);
    const n = reduce ? 0 : (PW < 700 ? 14 : 26);
    fallers = Array.from({ length: n }, () => new Petal(true));
  }
  addEventListener('mousemove', e => {
    mouse.vx = e.clientX - (mouse.x < -900 ? e.clientX : mouse.x);
    mouse.x = e.clientX; mouse.y = e.clientY;
  });

  /* ================= 4) İMLEÇ ================= */
  const cursor = $('.cursor');
  let cx = innerWidth / 2, cy = innerHeight / 2;
  if (finePointer) {
    cursor.classList.add('on');
    $$('a, button, .card').forEach(b => {
      b.addEventListener('mouseenter', () => cursor.classList.add('big'));
      b.addEventListener('mouseleave', () => cursor.classList.remove('big'));
    });
  }

  /* ================= 5) METİN HAZIRLIĞI ================= */
  const quote = $('#quote');
  const HOT = ['sonsuza', 'karanlık', 'açık'];
  quote.innerHTML = quote.textContent.trim().split(/\s+/)
    .map(w => `<span class="w${HOT.some(h => w.toLocaleLowerCase('tr').startsWith(h)) ? ' hot' : ''}">${w}</span>`)
    .join(' ');
  const qWords = $$('.w', quote);

  /* ================= 6) GÖRÜNÜNCE BELİRME =================
     Bölümün kendisi izlenir (clip-path ile gizli öğeler
     IntersectionObserver'da hiç "görünür" sayılmıyordu). */
  const io = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (!e.isIntersecting) return;
      e.target.classList.add('in');
      $$('.reveal', e.target).forEach(el => el.classList.add('in'));
      io.unobserve(e.target);
    });
  }, { threshold: 0.2 });
  $$('.finale').forEach(el => io.observe(el));

  /* ================= 7) SCROLL ETKİLERİ ================= */
  const progBar = $('.progress span');

  function onScroll() {
    const vh = innerHeight;
    pTarget = sectionProgress(intro);
    spT = sectionProgress(story);
    lpT = sectionProgress(love);
    document.body.classList.toggle('past-intro', pTarget >= 1);

    const qr = quote.getBoundingClientRect();
    const qp = clamp((vh * 0.85 - qr.top) / (qr.height + vh * 0.35));
    const n = qWords.length;
    qWords.forEach((w, i) => { w.style.opacity = 0.1 + 0.9 * clamp(qp * n * 1.15 - i); });

    const doc = document.documentElement;
    const intEnd = intro.offsetHeight - vh;
    progBar.style.transform = `scaleY(${clamp((scrollY - intEnd) / (doc.scrollHeight - vh - intEnd))})`;
  }
  addEventListener('scroll', onScroll, { passive: true });

  $('#replay').addEventListener('click', () => scrollTo({ top: 0, behavior: 'smooth' }));

  /* ================= 8) ANA DÖNGÜ ================= */
  function loop(now) {
    AMB.wind = AMB.rain = AMB.fire = AMB.sea = 0;
    if (document.body.classList.contains('in-overlay')) {   // 2. veya 3. bölüm açıkken arka sahneyi çizme
      SFX.applyAmb(AMB);
      requestAnimationFrame(loop);
      return;
    }
    const k = reduce ? 1 : 0.085;
    p += (pTarget - p) * k; if (Math.abs(pTarget - p) < 0.0004) p = pTarget;
    sp += (spT - sp) * k;   if (Math.abs(spT - sp) < 0.0004) sp = spT;
    lp += (lpT - lp) * k;   if (Math.abs(lpT - lp) < 0.0004) lp = lpT;

    const ir = intro.getBoundingClientRect();
    if (ir.bottom > 0 && img.complete) {
      drawRose(now);
      const o = 1 - smooth(0.005, 0.07, p);
      fade(introText, o, -30);
    }

    const lr = love.getBoundingClientRect();
    if (lr.bottom > 0 && lr.top < innerHeight) drawLove(now);
    loveSfx();

    const sr = story.getBoundingClientRect();
    if (sr.bottom > 0 && sr.top < innerHeight) { drawSea(now); updateBeats(); }
    storySfx();
    SFX.applyAmb(AMB);

    px.setTransform(pdpr, 0, 0, pdpr, 0, 0);
    px.globalAlpha = 1;
    px.clearRect(0, 0, PW, PH);
    for (const pt of fallers) { pt.step(now); pt.draw(); }
    mouse.vx *= 0.9;

    if (finePointer) {
      cx += (mouse.x - cx) * 0.18; cy += (mouse.y - cy) * 0.18;
      cursor.style.transform = `translate(${cx}px, ${cy}px)`;
    }
    requestAnimationFrame(loop);
  }

  function onResize() { resizeRose(); resizeLove(); resizeSea(); resizePetals(); onScroll(); }
  let lastW = innerWidth, rzTimer = 0;
  addEventListener('resize', () => {
    clearTimeout(rzTimer);
    rzTimer = setTimeout(() => {
      if (lite() && innerWidth === lastW) { onScroll(); return; }   // yalnızca adres çubuğu değişti
      lastW = innerWidth;
      onResize();
    }, 140);
  });

  buildPetals();
  const fontReady = Promise.race([
    document.fonts ? document.fonts.load('300 100px "Cormorant Garamond"') : Promise.resolve(),
    new Promise(r => setTimeout(r, 1500)),
  ]).catch(() => {});
  Promise.all([img.decode().catch(() => {}), fontReady]).finally(() => {
    buildTextures();
    onResize();
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
    scrollTo(0, 0);
    p = pTarget = 0;
    requestAnimationFrame(t => { splashReady(); loop(t); });
  });
})();
