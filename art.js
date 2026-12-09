'use strict';
/* 얼굴 그림·사진 가공·머리 메시(WebGL) */
const HW = 512, HH = 640;                     // 머리 텍스처 크기
const FACE = { eyeY: 0.47, eyeL: 0.34, eyeR: 0.66, mouthY: 0.685 };

const TOONS = [
  { id: 't1', name: '호통 의원',   skin: '#f2c29b', hair: '#2b2220', style: 'side',  brow: 'angry', glasses: 0, extra: 'mole',  suit: '#33415c', tie: '#d1495b', w: 1.04 },
  { id: 't2', name: '꾸벅 의원',   skin: '#eab98e', hair: '#6d6a6a', style: 'bald',  brow: 'soft',  glasses: 1, extra: '',      suit: '#4a4e57', tie: '#6a994e', w: 1.08 },
  { id: 't3', name: '말바꿈 의원', skin: '#f6cfae', hair: '#1d1b22', style: 'perm',  brow: 'up',    glasses: 0, extra: 'lip',   suit: '#5b3a5e', tie: '#f2c14e', w: 0.98 },
  { id: 't4', name: '공약 의원',   skin: '#e4ac7f', hair: '#3a2a1c', style: 'two8',  brow: 'thick', glasses: 0, extra: 'stache',suit: '#2f4b45', tie: '#e07a5f', w: 1.0 },
  { id: 't5', name: '셀카 의원',   skin: '#f8d6bb', hair: '#7a4a2a', style: 'bob',   brow: 'soft',  glasses: 0, extra: 'blush', suit: '#8a3b4c', tie: '#f4f1de', w: 0.96 },
  { id: 't6', name: '버럭 의원',   skin: '#dda074', hair: '#15130f', style: 'spike', brow: 'angry', glasses: 2, extra: '',      suit: '#23252b', tie: '#3d8bfd', w: 1.06 },
  { id: 't7', name: '싱글벙글 의원', skin: '#f3c7a2', hair: '#9a9a9e', style: 'side', brow: 'up',   glasses: 1, extra: 'blush', suit: '#6b5844', tie: '#7bdff2', w: 1.1 },
  { id: 't8', name: '또박 의원',   skin: '#f5cdb0', hair: '#201a1a', style: 'long',  brow: 'thick', glasses: 2, extra: '',      suit: '#37506b', tie: '#ffcad4', w: 0.95 },
];

function mk(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function ell(g, x, y, rx, ry, fill, stroke, lw) {
  g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw || 6; g.stroke(); }
}
function line(g, pts, color, lw) {
  g.beginPath(); g.moveTo(pts[0], pts[1]);
  if (pts.length === 6) g.quadraticCurveTo(pts[2], pts[3], pts[4], pts[5]);
  else for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
  g.strokeStyle = color; g.lineWidth = lw; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke();
}

/* 가상 캐릭터 얼굴. expr: normal | blink | fear | ouch | dizzy | happy | cry */
function drawToon(spec, expr) {
  const c = mk(HW, HH), g = c.getContext('2d');
  const cx = 256, ink = '#33231c', w = spec.w;
  const ey = HH * FACE.eyeY, ex1 = HW * FACE.eyeL, ex2 = HW * FACE.eyeR, my = HH * FACE.mouthY;
  // 뒷머리
  if (spec.style === 'long') { g.fillStyle = spec.hair; g.beginPath(); g.roundRect(70, 150, 372, 430, 150); g.fill(); }
  if (spec.style === 'bob') ell(g, cx, 290, 212 * w, 220, spec.hair);
  if (spec.style === 'perm') for (let i = 0; i < 16; i++) { const a = Math.PI * (0.85 + i / 15 * 1.3); ell(g, cx + Math.cos(a) * 175, 280 + Math.sin(a) * 180, 62, 62, spec.hair); }
  // 귀
  for (const s of [-1, 1]) { ell(g, cx + s * 185 * w, 325, 38, 52, spec.skin, ink, 7); ell(g, cx + s * 188 * w, 325, 15, 25, 'rgba(160,80,60,.25)'); }
  // 얼굴
  g.beginPath();
  g.moveTo(cx, 98);
  g.bezierCurveTo(cx + 150 * w, 98, cx + 190 * w, 200, cx + 182 * w, 330);
  g.bezierCurveTo(cx + 176 * w, 480, cx + 100 * w, 566, cx, 570);
  g.bezierCurveTo(cx - 100 * w, 566, cx - 176 * w, 480, cx - 182 * w, 330);
  g.bezierCurveTo(cx - 190 * w, 200, cx - 150 * w, 98, cx, 98);
  const grd = g.createRadialGradient(cx - 60, 220, 30, cx, 340, 290);
  grd.addColorStop(0, 'rgba(255,255,255,.35)'); grd.addColorStop(.5, 'rgba(255,255,255,0)'); grd.addColorStop(1, 'rgba(150,70,40,.25)');
  g.fillStyle = spec.skin; g.fill(); g.fillStyle = grd; g.fill(); g.strokeStyle = ink; g.lineWidth = 8; g.stroke();
  // 앞머리
  g.fillStyle = spec.hair; g.strokeStyle = ink; g.lineWidth = 7;
  const cap = (path) => { g.beginPath(); path(); g.closePath(); g.fill(); g.stroke(); };
  if (spec.style === 'side') cap(() => { g.moveTo(80, 300); g.bezierCurveTo(50, 40, 330, 10, 410, 120); g.bezierCurveTo(470, 190, 440, 270, 432, 300); g.bezierCurveTo(420, 210, 390, 180, 370, 165); g.bezierCurveTo(300, 230, 160, 220, 120, 190); g.bezierCurveTo(100, 220, 86, 260, 80, 300); });
  if (spec.style === 'bald') { for (const s of [-1, 1]) cap(() => { g.ellipse(cx + s * 172 * w, 250, 30, 68, s * -0.2, 0, Math.PI * 2); }); ell(g, 200, 150, 55, 22, 'rgba(255,255,255,.5)'); for (let i = -2; i <= 2; i++) line(g, [cx + i * 22, 100, cx + i * 34, 60, cx + i * 55 + 20, 62], spec.hair, 5); }
  if (spec.style === 'perm') for (let i = 0; i < 7; i++) ell(g, 130 + i * 42, 140 - Math.sin(i / 6 * Math.PI) * 52, 47, 45, spec.hair, ink, 5);
  if (spec.style === 'two8') cap(() => { g.moveTo(78, 290); g.bezierCurveTo(60, 70, 200, 60, 296, 92); g.bezierCurveTo(430, 70, 462, 200, 434, 290); g.bezierCurveTo(410, 180, 340, 140, 296, 120); g.bezierCurveTo(240, 190, 130, 170, 78, 290); });
  if (spec.style === 'bob') cap(() => { g.moveTo(72, 330); g.bezierCurveTo(50, 20, 462, 20, 440, 330); g.bezierCurveTo(420, 230, 400, 200, 380, 190); g.bezierCurveTo(300, 215, 180, 215, 132, 190); g.bezierCurveTo(100, 220, 84, 270, 72, 330); });
  if (spec.style === 'long') cap(() => { g.moveTo(74, 380); g.bezierCurveTo(40, 30, 472, 30, 438, 380); g.bezierCurveTo(420, 250, 370, 170, 270, 150); g.bezierCurveTo(200, 230, 110, 220, 74, 380); });
  if (spec.style === 'spike') cap(() => { g.moveTo(80, 270); const p = [[70,150],[130,170],[120,70],[195,125],[225,40],[272,115],[335,48],[345,132],[420,90],[392,178],[448,160],[432,270],[380,180],[256,165],[130,180]]; for (const [x, y] of p) g.lineTo(x, y); });
  // 눈썹
  const lift = (expr === 'fear' || expr === 'cry') ? 1 : 0;
  for (const [x, s] of [[ex1, -1], [ex2, 1]]) {
    const th = spec.brow === 'thick' ? 18 : 11;
    let inner = -46, outer = -46;
    if (spec.brow === 'angry') { inner = -34; outer = -60; }
    if (spec.brow === 'up') { inner = -58; outer = -52; }
    if (lift || expr === 'ouch') { inner = -72; outer = -44; }
    if (expr === 'happy') { inner = -60; outer = -56; }
    line(g, [x - s * 42, ey + inner, x, ey + (inner + outer) / 2 - 10, x + s * 42, ey + outer], spec.style === 'bald' ? '#777' : spec.hair, th);
  }
  // 눈
  for (const [x, s] of [[ex1, -1], [ex2, 1]]) {
    if (expr === 'ouch') line(g, [x + s * 28, ey - 24, x - s * 20, ey, x + s * 28, ey + 24], ink, 13);
    else if (expr === 'blink') line(g, [x - 28, ey, x, ey + 10, x + 28, ey], ink, 10);
    else if (expr === 'happy') line(g, [x - 30, ey + 10, x, ey - 30, x + 30, ey + 10], ink, 11);
    else if (expr === 'dizzy') { g.beginPath(); for (let t = 0; t < 15; t += .3) { const r = t * 2.1; g.lineTo(x + Math.cos(t * s) * r, ey + Math.sin(t * s) * r); } g.strokeStyle = ink; g.lineWidth = 6; g.stroke(); }
    else {
      const big = expr === 'fear' || expr === 'cry';
      ell(g, x, ey, big ? 36 : 30, big ? 40 : 27, '#fff', ink, 6);
      ell(g, x - s * 3, ey + 3, big ? 9 : 15, big ? 10 : 16, ink);
      ell(g, x - s * 3 + 5, ey - 3, 5, 5, '#fff');
    }
    if (expr === 'cry') line(g, [x - 30, ey + 36, x, ey + 50, x + 30, ey + 36], '#59b7ff', 12);
  }
  // 안경
  if (spec.glasses) {
    g.strokeStyle = spec.glasses === 1 ? '#6b4b2a' : '#14141a'; g.lineWidth = 9;
    for (const x of [ex1, ex2]) { g.beginPath(); if (spec.glasses === 1) g.arc(x, ey, 55, 0, Math.PI * 2); else g.roundRect(x - 60, ey - 42, 120, 84, 18); g.stroke(); }
    line(g, [ex1 + 56, ey - 8, 256, ey - 24, ex2 - 56, ey - 8], g.strokeStyle, 8);
  }
  // 코
  line(g, [250, ey + 28, 222, ey + 100, 266, ey + 98], 'rgba(90,40,25,.7)', 8);
  // 입
  if (expr === 'ouch' || expr === 'cry') {
    const h = expr === 'ouch' ? 58 : 38;
    g.beginPath(); g.moveTo(190, my); g.quadraticCurveTo(256, my - h * .8, 322, my); g.quadraticCurveTo(310, my + h * 1.2, 256, my + h * 1.15); g.quadraticCurveTo(202, my + h * 1.2, 190, my); g.closePath();
    g.fillStyle = '#5a1620'; g.fill(); ell(g, 256, my + h * .72, 40, h * .3, '#e8737d'); g.strokeStyle = ink; g.lineWidth = 7; g.stroke();
    line(g, [215, my - h * .22, 297, my - h * .22], '#fff', 9);
  } else if (expr === 'fear') {
    g.beginPath(); for (let i = 0; i <= 8; i++) g.lineTo(200 + i * 14, my + 12 + (i % 2 ? -9 : 9)); g.strokeStyle = ink; g.lineWidth = 8; g.stroke();
  } else if (expr === 'dizzy') ell(g, 266, my + 18, 30, 22, '#5a1620', ink, 7);
  else if (expr === 'happy') { g.beginPath(); g.moveTo(188, my - 6); g.quadraticCurveTo(256, my + 90, 324, my - 6); g.closePath(); g.fillStyle = '#7a1f2b'; g.fill(); g.strokeStyle = ink; g.lineWidth = 7; g.stroke(); }
  else line(g, [208, my + 8, 258, my + (spec.brow === 'angry' ? -14 : 36), 306, my + 4], ink, 10);
  if (spec.extra === 'mole') ell(g, 340, my - 10, 10, 10, '#4a2c20');
  if (spec.extra === 'lip') ell(g, 256, my + 40, 30, 8, 'rgba(200,70,80,.45)');
  if (spec.extra === 'stache') line(g, [200, my - 6, 256, my - 52, 312, my - 6], spec.hair, 18);
  if (spec.extra === 'blush' || expr === 'happy') for (const x of [150, 362]) ell(g, x, 395, 40, 24, 'rgba(255,90,110,.32)');
  return c;
}

/* 사진 → 캐리커처풍: 면 단순화 + 윤곽선 + 채도. 기기 안에서만 처리 */
function toonify(src) {
  const w = src.width, h = src.height;
  const soft = mk(w >> 1, h >> 1), sg = soft.getContext('2d');
  sg.filter = 'blur(1.4px) saturate(1.45) contrast(1.08) brightness(1.04)'; sg.drawImage(src, 0, 0, soft.width, soft.height);
  const out = mk(w, h), g = out.getContext('2d'); g.drawImage(soft, 0, 0, w, h);
  const im = g.getImageData(0, 0, w, h), d = im.data;
  const base = src.getContext('2d').getImageData(0, 0, w, h).data;
  const lum = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) lum[i] = base[i * 4] * .3 + base[i * 4 + 1] * .59 + base[i * 4 + 2] * .11;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, p = i * 4;
    const l = d[p] * .3 + d[p + 1] * .59 + d[p + 2] * .11;
    const q = (Math.floor(l / 30) + .55) * 30, k = l > 1 ? (q * .75 + l * .25) / l : 1;
    let e = 0;
    if (x > 1 && y > 1 && x < w - 2 && y < h - 2) {
      const gx = lum[i + 2] - lum[i - 2], gy = lum[i + 2 * w] - lum[i - 2 * w];
      e = Math.min(1, Math.max(0, (Math.hypot(gx, gy) - 34) / 70));
    }
    const m = k * (1 - e * .62);
    d[p] *= m; d[p + 1] *= m; d[p + 2] *= m;
  }
  g.putImageData(im, 0, 0);
  return out;
}

/* 사진을 손으로 칠한 듯하게(쿠와하라): 얼굴은 알아보게, 잡티는 면으로 */
function paint(src) {
  const w = src.width, h = src.height, c = mk(w, h), g = c.getContext('2d');
  g.filter = 'saturate(1.22) contrast(1.07) brightness(1.03)'; g.drawImage(src, 0, 0); g.filter = 'none';
  const im = g.getImageData(0, 0, w, h), s = im.data.slice(), d = im.data, R = 3;
  for (let y = R; y < h - R; y++) for (let x = R; x < w - R; x++) {
    let best = 1e12, br = 0, bg = 0, bb = 0;
    for (let q = 0; q < 4; q++) {
      const x0 = q & 1 ? x : x - R, y0 = q & 2 ? y : y - R;
      let r = 0, gg = 0, b = 0, l = 0, l2 = 0;
      for (let j = y0; j <= y0 + R; j++) for (let i = x0; i <= x0 + R; i++) {
        const p = (j * w + i) * 4, v = s[p] + s[p + 1] + s[p + 2];
        r += s[p]; gg += s[p + 1]; b += s[p + 2]; l += v; l2 += v * v;
      }
      const n = (R + 1) * (R + 1), va = l2 / n - (l / n) ** 2;
      if (va < best) { best = va; br = r / n; bg = gg / n; bb = b / n; }
    }
    const p = (y * w + x) * 4;
    d[p] = br * .75 + s[p] * .25; d[p + 1] = bg * .75 + s[p + 1] * .25; d[p + 2] = bb * .75 + s[p + 2] * .25;
  }
  g.putImageData(im, 0, 0);
  return c;
}

function hasAlpha(c) {
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let n = 0; for (let i = 3; i < d.length; i += 64) if (d[i] < 20) n++;
  return n > d.length / 64 * .04;
}

/* 실제 사진을 코믹하게: 큰 눈, 주먹코, 넓은 입, 넓은 이마, 갸름한 턱 */
function comicWarp(u, v, F = FACE) {
  const mx = F.mx || .5;
  let x = u, y = v;
  const puff = (cu, cv, sig, k) => { const dx = u - cu, dy = (v - cv) * 1.25, f = Math.exp(-(dx * dx + dy * dy) / sig) * k * .45; x += dx * f; y += (v - cv) * f; };
  puff(F.eyeL, F.eyeY, .0085, .55); puff(F.eyeR, F.eyeY, .0085, .55);
  puff(mx, .6, .006, .38);
  puff(mx, F.mouthY + .01, .012, .24);
  const top = clamp((.42 - v) / .42, 0, 1), chin = clamp((v - .66) / .34, 0, 1);
  x += (u - .5) * (top * .1 - chin * .1);
  return [x, y];
}

/* 사진을 머리 모양대로 오려 스티커 테두리를 두른다.
   path: 손가락으로 따라 그린 윤곽. 없으면 배경이 투명한 사진은 그 모양, 아니면 달걀형 */
function headShape(g, path) {
  g.beginPath();
  if (path && path.length > 5) {
    const n = path.length, mid = (i) => [(path[i % n][0] + path[(i + 1) % n][0]) / 2, (path[i % n][1] + path[(i + 1) % n][1]) / 2];
    g.moveTo(...mid(0));
    for (let i = 1; i <= n; i++) g.quadraticCurveTo(...path[i % n], ...mid(i));
  } else {
    g.moveTo(256, 60);
    g.bezierCurveTo(420, 60, 462, 190, 448, 330); g.bezierCurveTo(436, 480, 350, 586, 256, 590);
    g.bezierCurveTo(162, 586, 76, 480, 64, 330); g.bezierCurveTo(50, 190, 92, 60, 256, 60);
  }
  g.closePath();
}
function cutHead(photo, path) {
  const cut = mk(HW, HH), x = cut.getContext('2d');
  if (!path && hasAlpha(photo)) x.drawImage(photo, 0, 0, HW, HH);
  else { headShape(x, path); x.clip(); x.drawImage(photo, 0, 0, HW, HH); }
  const c = mk(HW, HH), g = c.getContext('2d');
  const rim = (color, r) => {
    const m = mk(HW, HH), mg = m.getContext('2d');
    for (let i = 0; i < 32; i++) mg.drawImage(cut, Math.cos(i / 32 * 6.283) * r, Math.sin(i / 32 * 6.283) * r);
    mg.globalCompositeOperation = 'source-in'; mg.fillStyle = color; mg.fillRect(0, 0, HW, HH); g.drawImage(m, 0, 0);
  };
  rim('#2a1c16', 11); rim('#ffffff', 7); rim('#2a1c16', 2);
  g.drawImage(cut, 0, 0);
  return c;
}

/* ── 머리 메시: 격자를 흔들어 젤리처럼 찌그러뜨린다 ── */
const Mesh = (() => {
  const NX = 26, NY = 32, PAD = 0.3;
  const cv = mk(640, 800);
  const gl = cv.getContext('webgl', { premultipliedAlpha: true, antialias: true });
  const pos = new Float32Array((NX + 1) * (NY + 1) * 2), uv = new Float32Array(pos.length);
  const idx = [];
  for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) { const k = (j * (NX + 1) + i) * 2; uv[k] = i / NX; uv[k + 1] = j / NY; }
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const a = j * (NX + 1) + i, b = a + 1, c = a + NX + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
  const tex = new WeakMap();
  let pb, ub;
  if (gl) {
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; };
    const pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, `attribute vec2 p,t;varying vec2 v;void main(){v=t;vec2 q=(p+${PAD})/${1 + 2 * PAD};gl_Position=vec4(q.x*2.-1.,1.-q.y*2.,0,1);}`));
    gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, 'precision mediump float;varying vec2 v;uniform sampler2D s;void main(){gl_FragColor=texture2D(s,v);}'));
    gl.linkProgram(pr); gl.useProgram(pr);
    pb = gl.createBuffer(); ub = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, ub); gl.bufferData(gl.ARRAY_BUFFER, uv, gl.STATIC_DRAW);
    const t = gl.getAttribLocation(pr, 't'); gl.enableVertexAttribArray(t); gl.vertexAttribPointer(t, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, pb);
    const p = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  }
  function texture(src) {
    let t = tex.get(src);
    if (!t) {
      t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      tex.set(src, t);
    } else gl.bindTexture(gl.TEXTURE_2D, t);
    return t;
  }
  /* (x,y) 에 폭 w 로 머리를 그린다. warp(u,v) → [u',v'] */
  function draw(g, src, x, y, w, warp) {
    const h = w * HH / HW;
    if (!gl) { g.drawImage(src, x, y, w, h); return; }
    for (let k = 0; k < pos.length; k += 2) { const q = warp(uv[k], uv[k + 1]); pos[k] = q[0]; pos[k + 1] = q[1]; }
    gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    texture(src);
    gl.bindBuffer(gl.ARRAY_BUFFER, pb); gl.bufferData(gl.ARRAY_BUFFER, pos, gl.DYNAMIC_DRAW);
    gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0);
    g.drawImage(cv, x - w * PAD, y - h * PAD, w * (1 + 2 * PAD), h * (1 + 2 * PAD));
  }
  return { draw };
})();
