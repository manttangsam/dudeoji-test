'use strict';
const $ = (s) => document.querySelector(s);
const cv = $('#stage'), g = cv.getContext('2d');
let W = 400, H = 700, DPR = 1;

/* ── 저장: 사진은 이 기기(IndexedDB)에만 ── */
const DB = {
  open() { return this.p || (this.p = new Promise((ok, no) => { const r = indexedDB.open('dudeoji', 1); r.onupgradeneeded = () => r.result.createObjectStore('people', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); })); },
  async run(mode, fn) { const db = await this.open(); return new Promise((ok, no) => { const t = db.transaction('people', mode), r = fn(t.objectStore('people')); t.oncomplete = () => ok(r.result); t.onerror = () => no(t.error); }); },
  all() { return this.run('readonly', s => s.getAll()); },
  put(v) { return this.run('readwrite', s => s.put(v)); },
  del(id) { return this.run('readwrite', s => s.delete(id)); },
};
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 사생활 보호 모드 */ } },
};

const loadImg = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
function skinOf(c) {   // 볼 언저리에서 밝은 쪽 절반의 평균 (안경·수염·그늘 제외)
  const d = c.getContext('2d').getImageData(HW * .28, HH * .56, HW * .44, HH * .1).data, px = [];
  for (let i = 0; i < d.length; i += 16) px.push([d[i], d[i + 1], d[i + 2]]);
  px.sort((a, b) => (b[0] + b[1] + b[2]) - (a[0] + a[1] + a[2]));
  const half = px.slice(px.length * .1 | 0, px.length * .55 | 0), m = [0, 1, 2].map(k => half.reduce((t, p) => t + p[k], 0) / half.length | 0);
  return `rgb(${m.join(',')})`;
}
async function photoPerson(rec, src) {
  const img = await loadImg(src);
  const c = mk(HW, HH); c.getContext('2d', { willReadFrequently: true }).drawImage(img, 0, 0, HW, HH);
  const hue = [...rec.id].reduce((a, ch) => a + ch.charCodeAt(0), 0) * 47 % 360;
  let tex = null, skin = null;   // 처음 쓸 때 만든다 (사진이 100장 넘어도 첫 화면이 느려지지 않게)
  return { id: rec.id, name: rec.name, get tex() { return tex || (tex = cutHead(rec.toon === true ? toonify(c) : paint(c), rec.path)); }, get skin() { return skin || (skin = skinOf(c)); }, face: rec.face, credit: rec.credit, who: rec.who || (rec.credit && rec.credit.who) || '', cat: rec.cat || 'pol', chin: rec.path ? Math.max(...rec.path.map(q => q[1])) / HH : .9, suit: rec.suit || `hsl(${hue},24%,28%)`, tie: rec.tie || `hsl(${(hue + 150) % 360},65%,58%)`, mine: !!rec.mine };
}

const PLAY = (() => { if (/[?&]play=1/.test(location.search)) store.set('play', 1); return !!store.get('play', 0); })();   // 플레이스토어용: 의원·전직 명단 카드를 숨긴다
document.documentElement.classList.toggle('play', PLAY);
let people = [], members = [], pendingWho = null, nick = store.get('nick', {});
let roles = store.get('roles', { t1: 'hit', t3: 'hit', t6: 'hit', t5: 'love' });
async function loadPeople() {
  let list = [];
  try { for (const r of await DB.all()) list.push(await photoPerson({ ...r, mine: true }, r.data)); } catch (e) { console.warn(e); }
  const pub = /[?&]pub=1/.test(location.search);   // ?pub=1 : 출시판처럼 (이 PC 전용 사진은 빼고) 본다
  const real = /[?&]real=1/.test(location.search);   // 12/09 대표님: 기본은 가상 인물 샘플만. 실제 의원 사진은 ?real=1 일 때 이 PC 시험용으로만
  for (const file of ['roster/roster.json', 'roster/virtual.json', 'roster/politician.json', ...(real && !pub ? ['roster/wiki.json', 'roster/auto.json', 'roster/local.json', 'roster/assembly.json'] : [])]) try {
    const res = await fetch(file, { cache: 'no-cache' });
    if (res.ok) list.push(...await Promise.all((await res.json()).map(r => photoPerson(r, 'roster/' + r.image).catch(e => (console.warn(r.id, e), null))))); list = list.filter(Boolean);
  } catch (e) { console.warn(e); }
  try { const res = await fetch('roster/members.json', { cache: 'no-cache' }); if (res.ok) members = await res.json(); } catch (e) { console.warn(e); }   // 현직 의원 명단 (이름·정당·국회 홈페이지 주소만, 사진 없음)
  await Slots.load();   // 전직 인물 명단 + 이름→자리 번호 표
  for (const t of TOONS) list.push({ id: t.id, name: t.name, cat: 'pol', toon: t, skin: t.skin, suit: t.suit, tie: t.tie });
  for (const p of list) { p.name0 = p.name; if (nick[p.id]) p.name = nick[p.id]; }   // 이 기기에서 직접 붙인 이름
  people = list;
}

/* ── 소리 (파일 없이 즉석 합성) ── */
let AC, muted = store.get('muted', false);
function audio() { if (!AC) { const C = window.AudioContext || window.webkitAudioContext; if (C) AC = new C(); } if (AC && AC.state === 'suspended') AC.resume(); return AC; }
function tone(type, f, dur, vol, delay = 0, filter) {
  const a = audio(); if (!a || muted) return;
  const t = a.currentTime + delay, o = a.createOscillator(), v = a.createGain();
  o.type = type; f.forEach(([hz, at], i) => i ? o.frequency.exponentialRampToValueAtTime(hz, t + at) : o.frequency.setValueAtTime(hz, t));
  v.gain.setValueAtTime(0.0001, t); v.gain.exponentialRampToValueAtTime(vol, t + .012); v.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  let n = o;
  if (filter) { const q = a.createBiquadFilter(); q.type = 'bandpass'; q.Q.value = 3; q.frequency.setValueAtTime(filter[0], t); q.frequency.exponentialRampToValueAtTime(filter[1], t + dur); o.connect(q); n = q; }
  n.connect(v); v.connect(a.destination); o.start(t); o.stop(t + dur + .02);
}
const sfx = {
  squeak() { tone('square', [[520, 0], [1250, .06], [380, .2]], .22, .12); tone('sine', [[150, 0], [60, .12]], .16, .45); },
  ouch(pitch) { tone('sawtooth', [[pitch, 0], [pitch * 1.25, .07], [pitch * .95, .13]], .14, .5, .05, [850, 1050]); tone('sawtooth', [[pitch * 1.3, 0], [pitch * .7, .24]], .27, .55, .19, [1250, 750]); },
  block() { tone('triangle', [[900, 0], [1800, .03], [700, .18]], .2, .3); },
  rub() { tone('sine', [[880 + rnd(0, 500), 0], [1500, .12]], .16, .05); },
  pop() { tone('sine', [[240, 0], [620, .09]], .11, .2); },
  love() { [660, 830, 990].forEach((f, i) => tone('sine', [[f, 0], [f, .1]], .22, .14, i * .09)); },
};
const buzz = (ms) => { if (!muted && navigator.vibrate) navigator.vibrate(ms); };

/* ── 효과 ── */
let fx = [], shake = 0, hitstop = 0, flash = 0;
const addFx = (o) => { if (fx.length > 110) fx.splice(0, fx.length - 110); fx.push({ t: 0, life: .7, ...o }); };
function burst(x, y, k) {
  addFx({ type: 'ring', x, y, k: k * 1.85, life: .4, color: '#fff8c8', lw: 14 });
  addFx({ type: 'ring', x, y, k: k * 1.05, life: .26, color: '#ffffff', lw: 11 });
  addFx({ type: 'boom', x, y, k, life: .22 });
  // 만화 뽁! 구름 2개
  for (let i = 0; i < 3; i++) {
    const a = rnd(0, 6.283), d = rnd(18, 42) * k;
    addFx({ type: 'puff', x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, vx: Math.cos(a) * 90 * k, vy: Math.sin(a) * 90 * k - 35 * k, r: rnd(14, 24) * k, life: .38 });
  }
  // 별·반짝이·물방울 파편
  for (let i = 0; i < 14; i++) {
    const a = i / 14 * 6.283 + rnd(-.25, .25), v = rnd(235, 470) * k;
    addFx({ type: i % 3 ? 'star' : 'bit', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 100 * k, r: rnd(8.5, 17.5) * k, spin: rnd(-13, 13), life: rnd(.44, .74), color: i % 4 === 0 ? '#ff7d9b' : '#ffd524' });
  }
  addFx({ type: 'word', x: x + rnd(48, 88) * k * (x > W / 2 ? -1 : 1), y: y - rnd(36, 74) * k, text: pick(['뿅!', '뿅!', '뽁!', '뾰옹!']), color: '#ffe14d', size: 40 * k, rot: rnd(-.28, .28), life: .58 });
}

function blockBurst(x, y, k) {
  addFx({ type: 'ring', x, y, k: k * 1.25, life: .28, color: '#8ef0ff', lw: 12 });
  addFx({ type: 'ring', x, y, k: k * .75, life: .2, color: '#ffffff', lw: 8 });
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * 6.283 + rnd(-.2, .2), v = rnd(180, 340) * k;
    addFx({ type: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40 * k, grav: 320, r: rnd(9, 15) * k, life: .36, color: i % 2 ? '#8ef0ff' : '#ffffff' });
  }
  addFx({ type: 'word', x, y: y - 42 * k, text: '막았다!', color: '#8ef0ff', size: 34 * k, rot: rnd(-.18, .18), life: .72 });
}

function star(x, y, r, rot, fill) {
  if (r < .8) return;
  g.save(); g.translate(x, y); g.rotate(rot); g.beginPath();
  for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, q = i % 2 ? r * .46 : r; g.lineTo(Math.cos(a) * q, Math.sin(a) * q); }
  g.closePath(); g.fillStyle = fill; g.fill();
  g.strokeStyle = '#6c3e00'; g.lineWidth = Math.max(1.2, r * .16); g.lineJoin = 'round'; g.stroke();
  ell(g, -r * .18, -r * .18, r * .18, r * .14, 'rgba(255,255,255,.55)');
  g.restore();
}
function heart(x, y, r, a) {
  if (r < .8) return;
  g.save(); g.globalAlpha = a; g.translate(x, y); g.beginPath(); g.moveTo(0, r);
  g.bezierCurveTo(-r * 1.6, -r * .1, -r * .8, -r * 1.3, 0, -r * .4); g.bezierCurveTo(r * .8, -r * 1.3, r * 1.6, -r * .1, 0, r);
  g.fillStyle = '#ff5c8a'; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = Math.max(1.2, r * .2); g.stroke();
  ell(g, -r * .36, -r * .28, r * .2, r * .14, 'rgba(255,255,255,.65)');
  g.restore();
}
function text(s, x, y, size, color, stroke = '#2a1a14') {
  g.font = `900 ${size}px "Paperlogy","Pretendard","Malgun Gothic",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineJoin = 'round'; g.lineWidth = size * .24; g.strokeStyle = stroke; g.strokeText(s, x, y); g.fillStyle = color; g.fillText(s, x, y);
}
const easeBack = (t) => { const c = 2.2; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; };
function bubble(x, y, s, str, k) {
  g.save(); g.translate(x, y); g.scale(s, s); g.font = `900 ${24 * k}px "Pretendard","Malgun Gothic",sans-serif`;
  const w = g.measureText(str).width + 34 * k, h = 48 * k;
  g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, h / 2); g.moveTo(-8 * k, h / 2 - 1); g.lineTo(-24 * k, h / 2 + 20 * k); g.lineTo(14 * k, h / 2 - 1);
  g.fillStyle = '#fff'; g.strokeStyle = '#2a1a14'; g.lineWidth = 4 * k; g.stroke(); g.fill();
  g.fillStyle = '#2a1a14'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(str, 0, 1); g.restore();
}
function say(who, str) { fx = fx.filter(f => !(f.type === 'say' && f.who === who)); addFx({ type: 'say', who, text: str, life: .95, x: rnd(-1, 1) }); }
function drawFx(dt) {
  for (const f of fx) {
    f.t += dt; const p = f.t / f.life; if (p >= 1) continue;
    if (f.vx !== undefined) { f.x += f.vx * dt; f.y += f.vy * dt; f.vy += (f.grav ?? 780) * dt; }
    if (f.type === 'aim') {
      // 타격 직전 0.08초 조준 반짝임
      g.save(); g.globalAlpha = (1 - p) * .75;
      g.beginPath(); g.arc(f.x, f.y, (38 - p * 22) * f.k, 0, 6.283);
      g.strokeStyle = '#fff7a8'; g.lineWidth = 4 * f.k; g.stroke();
      g.restore();
    }
    if (f.type === 'ring') {
      const rr = (16 + Math.pow(p, .72) * 108) * f.k;
      g.save(); g.globalAlpha = 1 - p;
      g.beginPath(); g.arc(f.x, f.y, rr, 0, 6.283);
      g.strokeStyle = f.color || '#fff'; g.lineWidth = ((f.lw || 13) * (1 - p) + 1.5) * f.k; g.stroke();
      g.restore();
    }
    if (f.type === 'boom') {
      // 만화책 잉크 테두리 2중 충격 스파이크
      const sc = .58 + Math.pow(p, .6) * .78;
      g.save(); g.translate(f.x, f.y); g.globalAlpha = 1 - p * p;
      g.beginPath();
      for (let i = 0; i < 24; i++) {
        const a = i / 24 * 6.283, r = (i % 2 ? 28 : (i % 4 === 0 ? 78 : 60)) * f.k * sc;
        if (i === 0) g.moveTo(Math.cos(a) * r, Math.sin(a) * r); else g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      g.closePath();
      g.fillStyle = '#ffe552'; g.fill();
      g.strokeStyle = '#241812'; g.lineWidth = 4.5 * f.k * (1 - p * .4); g.lineJoin = 'round'; g.stroke();
      // 안쪽 눈부신 흰 코어
      g.beginPath();
      for (let i = 0; i < 16; i++) {
        const a = i / 16 * 6.283 + .2, r = (i % 2 ? 15 : 40) * f.k * sc;
        if (i === 0) g.moveTo(Math.cos(a) * r, Math.sin(a) * r); else g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      g.closePath(); g.fillStyle = '#ffffff'; g.fill();
      g.restore();
    }
    if (f.type === 'puff') {
      g.save(); g.globalAlpha = (1 - p) * .72;
      ell(g, f.x, f.y, f.r * (.6 + p * .9), f.r * (.6 + p * .9), '#ffffff', 'rgba(36,24,18,.22)', 2);
      g.restore();
    }
    if (f.type === 'star') star(f.x, f.y, f.r * (1 - p * .48), f.t * f.spin, f.color || '#ffd21f');
    if (f.type === 'bit') drop(g, f.x, f.y, f.r * .56 * (1 - p * .85), Math.atan2(f.vy, f.vx) - 1.57);
    if (f.type === 'glow') {
      const r = 20 + p * 52, gl = g.createRadialGradient(f.x, f.y, 0, f.x, f.y, r);
      gl.addColorStop(0, `rgba(190,255,228,${.78 * (1 - p)})`); gl.addColorStop(1, 'rgba(190,255,228,0)');
      ell(g, f.x, f.y, r, r, gl);
    }
    if (f.type === 'trail') {
      g.save(); g.globalAlpha = (1 - p) * .6;
      ell(g, f.x, f.y, f.r * (1 - p * .5), f.r * (1 - p * .5), '#dffef2');
      g.restore();
    }
    if (f.type === 'heart') heart(f.x + Math.sin(f.t * 7.5) * 9, f.y, f.r * (p < .2 ? easeBack(p / .2) : 1), 1 - p * p);
    if (f.type === 'spark') {
      g.save(); g.globalAlpha = 1 - p;
      miniSpark(g, f.x, f.y, f.r * Math.sin(p * 3.1415), f.color || '#e9fff6', '#5ad9b5');
      g.restore();
    }
    if (f.type === 'word') {
      g.save(); g.translate(f.x, f.y - p * 34); g.rotate(f.rot);
      const s = p < .32 ? easeBack(p / .32) : 1;
      g.scale(s, s); g.globalAlpha = p > .72 ? (1 - p) / .28 : 1;
      text(f.text, 0, 0, f.size, f.color);
      g.restore();
    }
  }
  fx = fx.filter(f => f.t < f.life);
}

/* ── 뿅망치와 약솜 ── */
function drawHammer(x, y, k, dir, t, ghost) {
  if (!ghost && t > .085 && t < .145) for (const d of [.016, .009]) drawHammer(x, y, k, dir, t - d, d);
  // 젖혔다가(70ms) 내려치고(50ms) 잠깐 머문 뒤 튕겨 오른다
  let a, squash = 0, alpha = 1;
  if (t < .07) { const p = t / .07; a = lerp(.55, 1.32, 1 - (1 - p) ** 3); }
  else if (t < .12) { const p = (t - .07) / .05; a = lerp(1.32, 0, p * p * p); }
  else if (t < .155) { a = -.035; squash = Math.sin((t - .12) / .035 * Math.PI) * .46; }
  else { const p = t - .155; a = .95 * (1 - Math.exp(-p * 13)) + Math.sin(p * 24) * .12 * Math.exp(-p * 9); alpha = clamp(1 - (p - .19) / .16, 0, 1); }
  k *= 1.1; const L = 150 * k;
  g.save(); g.globalAlpha = ghost ? .22 : alpha; g.translate(x + dir * L, y + 8 * k); g.scale(dir, 1); g.rotate(a);
  if (t > .07 && t < .12) { g.beginPath(); g.arc(0, 0, L, Math.PI + .1, Math.PI + .85); g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 62 * k; g.stroke(); }
  g.beginPath(); g.roundRect(-L, -11 * k, L + 36 * k, 22 * k, 11 * k); g.fillStyle = '#ffd23f'; g.fill(); g.strokeStyle = '#2a1a14'; g.lineWidth = 4 * k; g.stroke();
  for (let n = 0; n < 4; n++) line(g, [(7 + n * 7) * k, -10 * k, (7 + n * 7) * k, 10 * k], '#21559b', 2 * k);
  g.beginPath(); g.roundRect(-8 * k, -15 * k, 48 * k, 30 * k, 13 * k); g.fillStyle = '#2f7de1'; g.fill(); g.stroke();
  g.translate(-L, 0); g.scale(1 + squash * .55, 1 - squash);
  const hw = 40 * k, hh = 58 * k;
  const red = g.createLinearGradient(-hw, 0, hw, 0); red.addColorStop(0, '#ff8a8f'); red.addColorStop(.45, '#ff3d4f'); red.addColorStop(1, '#a80f2c');
  g.fillStyle = red;
  for (let i = -3; i <= 3; i++) { g.beginPath(); g.roundRect(-hw - (i % 2 ? 0 : 6 * k), i * hh / 3.6 - 11 * k, 2 * (hw + (i % 2 ? 0 : 6 * k)), 22 * k, 11 * k); g.fill(); g.stroke(); }
  for (const s of [-1, 1]) { g.beginPath(); g.roundRect(-hw - 10 * k, s * hh - (s > 0 ? 6 : 14) * k, 2 * hw + 20 * k, 20 * k, 9 * k); g.fillStyle = '#ffd23f'; g.fill(); g.stroke(); }
  ell(g, -18 * k, -18 * k, 7 * k, 20 * k, 'rgba(255,255,255,.5)');
  g.restore();
}
function drawSwab(x, y, k, wob) {
  g.save(); g.translate(x, y); g.rotate(.72 + Math.sin(wob) * .17);
  g.beginPath(); g.roundRect(-7 * k, 12 * k, 14 * k, 150 * k, 7 * k); g.fillStyle = '#e9cfa3'; g.fill(); g.strokeStyle = '#7b5b33'; g.lineWidth = 3 * k; g.stroke();
  for (const [dx, dy, r] of [[-12, 4, 19], [12, 2, 19], [0, -12, 21], [0, 12, 18], [0, 0, 22]]) ell(g, dx * k, dy * k, r * k, r * k, '#fff', '#b9cbd6', 2 * k);
  ell(g, -2 * k, -9 * k, 15 * k, 11 * k, 'rgba(235,150,60,.35)');
  for (const [dx, dy] of [[-14, 1], [6, -14], [10, 13]]) line(g, [dx * k, dy * k, (dx + 7) * k, (dy - 4) * k], '#dce8ec', 2 * k);
  g.restore();
}

/* ── 배경 ── */
function backdrop() {
  if (mode === 'mole') {
    const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#143f49'); bg.addColorStop(1, '#36766e');
    g.fillStyle = bg; g.fillRect(-30, -30, W + 60, H + 60);
    // 본회의장 위쪽 장식
    const cx = W / 2;
    ell(g, cx, 108, 76, 32, 'rgba(209,236,207,.12)');
    g.fillStyle = 'rgba(209,236,207,.12)'; g.fillRect(cx - 91, 108, 182, 9);
    for (let i = -4; i <= 4; i++) g.fillRect(cx + i * 19 - 3, 117, 6, 27);
    for (let i = 0; i < 12; i++) ell(g, (i * 97 + 19) % W, 164 + (i * 131) % Math.max(1, H - 164), 2, 2, 'rgba(255,255,255,.12)');
    return;
  }
  const sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#243a63'); sky.addColorStop(1, '#6d4a6e'); g.fillStyle = sky; g.fillRect(-30, -30, W + 60, H + 60);
  g.fillStyle = 'rgba(255,255,255,.045)';
  for (let i = 0; i < 14; i++) { g.beginPath(); g.moveTo(W / 2, H * .34); const a = i / 14 * 6.283 + clock * .06; g.arc(W / 2, H * .34, H, a, a + .2); g.fill(); }
  for (let row = 0; row < 3; row++) { const y = H * (.46 + row * .1); g.fillStyle = ['#7a4f33', '#8c5b3a', '#9d6842'][row]; g.beginPath(); g.ellipse(W / 2, y + H * .5, W * (1.05 + row * .1), H * .5, 0, Math.PI, 0); g.fill(); g.strokeStyle = 'rgba(255,220,170,.3)'; g.lineWidth = 3; g.stroke(); }
}

/* ── 장면 ── */
let mode = 'home', clock = 0;
let solo = null, hammers = [], swab = null, count = 0, healCount = 0;
let mole = null;

function soloLayout() {
  const k = Math.min(W / 440, (H - 150) / 640);
  const headW = 340 * k, top = 112 + Math.max(0, (H - 150 - 640 * k) * .45), neck = top + headW * 1.25 * ((solo && solo.p.chin ? solo.p.chin - .01 : .88)), bk = k * .8;
  return { k, bk, headW, top, neck, desk: neck + 190 * bk };
}
function startSolo(p) {
  mode = 'solo'; solo = new Actor(p); solo.sy.x = 460; solo.squash.x = -.22; Juice.reset(); hammers = []; fx = []; swab = null; count = 0; healCount = 0;
  setTool(roles[p.id] === 'love' ? 'swab' : 'hammer');
  show('solo'); $('#who').textContent = p.name;
  if (roles[p.id] === 'love') { for (const [u, v] of [[.35, .27], [.66, .3], [.72, .62]]) { solo.hit(u, v, .5); } solo.ouch = 0; solo.guardT = 0; solo.fear = 0; solo.tears = []; say(solo, '아야…'); }
}
let tool = 'hammer';
function setTool(t) { tool = t; swab = null; document.querySelectorAll('.tool').forEach(b => b.classList.toggle('on', b.dataset.tool === t)); }

const LINES = ['아야!', '아야!', '아야야!', '아얏!', '헐..', '아이고!'];
function strike(actor, x, y, k, onDone) {
  const dir = x < W * .55 ? 1 : -1;
  hammers.push({ x, y, k, dir, t: 0, done: false, actor, onDone });
  if (actor && actor.ouch <= 0) actor.fear = .14;
}
function land(h) {
  const a = h.actor, b = h.box();
  if (!a || !b) return;
  const [u, v] = a.toUV(b, h.x, h.y);
  if (u < .06 || u > .94 || v < .06 || v > 1) { sfx.squeak(); addFx({ type: 'word', x: h.x, y: h.y - 20, text: '휙', color: '#fff', size: 26, rot: .2, life: .4 }); return; }
  const r = a.hit(u, v, 1);
  if (r === 'block') {
    sfx.block(); buzz(15); shake = 5;
    blockBurst(h.x, h.y, h.k);
    say(a, '단호박');
  } else {
    sfx.squeak(); sfx.ouch(a.p.toon && ['t3', 't5', 't8'].includes(a.p.id) ? 520 : 330); buzz(30);
    burst(h.x, h.y, h.k); Juice.hit(h.x, h.y, h.k); shake = 9; hitstop = .048; flash = .055;
    say(a, a.dizzy > 0 ? '어질어질~' : pick(LINES));
  }
  if (h.onDone) h.onDone(r);
}

function soothe(actor, box, x, y, dist) {
  const [u, v] = actor.toUV(box, x, y);
  if (u < .05 || u > .95 || v < .05 || v > 1) return;
  const had = actor.bumps.length;
  actor.rub(u, v, Math.min(dist, 40) / 420);
  swab.acc += dist;
  if (swab.acc > 38) {
    swab.acc = 0; sfx.rub(); addFx({ type: 'glow', x, y, life: .45 });
    addFx({ type: 'spark', x: x + rnd(-30, 30), y: y + rnd(-30, 30), r: rnd(7, 13), life: .5 });
    if (Math.random() < .55) addFx({ type: 'heart', x: x + rnd(-60, 60), y: y - 20, vx: 0, vy: -rnd(50, 110), grav: -20, r: rnd(8, 15), life: 1 });
    if (Math.random() < .12) say(actor, pick(['심쿵', '고마워', 'ㅎㅎㅎ', '살살~']));
  }
  if (actor.bumps.length < had) { healCount += had - actor.bumps.length; sfx.love(); if (!actor.bumps.length) { addFx({ type: 'word', x: W / 2, y: box.y, text: '다 나았다!', color: '#9dffd0', size: 36, rot: -.08, life: 1.3 }); say(actor, 'OK!'); } }
}

/* 펀치 모드 */
function startMole() {
  const hits = people.filter(p => roles[p.id] === 'hit'), loves = people.filter(p => roles[p.id] === 'love');
  if (!hits.length) { toast('먼저 🔨 때릴 사람을 한 명 이상 골라 주세요'); return; }
  mode = 'mole'; Juice.reset(); fx = []; hammers = []; swab = null; show('mole');
  const actors = new Map([...hits, ...loves].map(p => { const a = new Actor(p); if (roles[p.id] === 'love') { a.bumps.push({ u: .36, v: .26, size: .9, s: .9, v2: 0, heal: 0, rot: -.3 }); } return [p.id, a]; }));
  mole = { hits, loves, actors, holes: Array.from({ length: 9 }, () => ({ a: null, y: 0, t: 0, state: 'empty' })), time: 45, score: 0, combo: 0, next: .5, over: false };
}
function holeBox(i) {
  const top0 = 144, bot = H - 58, cw = Math.min(W, 520) / 3, ch = Math.min((bot - top0) / 3, cw * 1.55), ox = (W - cw * 3) / 2;
  const top = top0 + ((bot - top0) - ch * 3) / 2;   // 폰처럼 세로로 긴 화면에서도 구멍이 흩어지지 않게 가운데로 모은다
  return { cx: ox + cw * (i % 3 + .5), base: top + ch * (Math.floor(i / 3) + .86), w: Math.min(cw * .7, ch * .66) };
}
function moleHead(i) {
  const h = mole.holes[i], b = holeBox(i), a = h.a; if (!a) return null;
  const bx = a.headBox(b.cx, b.base - b.w * 1.13 * h.y + 4, b.w);
  return bx;
}
function updateMole(dt) {
  const m = mole; if (m.over) return;
  m.time -= dt; m.next -= dt;
  if (m.next <= 0) {
    const free = m.holes.map((h, i) => h.state === 'empty' ? i : -1).filter(i => i >= 0);
    const busy = new Set(m.holes.filter(h => h.a).map(h => h.a));
    if (free.length > 6) {
      const useLove = m.loves.length && Math.random() < .24;
      const pool = (useLove ? m.loves : m.hits).map(p => m.actors.get(p.id)).filter(a => !busy.has(a));
      let a = pool.length ? pick(pool) : null;
      if (!a) { const base = pick(useLove ? m.loves : m.hits); a = new Actor(base); a.faces = m.actors.get(base.id).faces; }
      const h = m.holes[pick(free)]; Object.assign(h, { a, state: 'up', t: 0, y: 0, vy: 0, stay: rnd(1.0, 1.7) * (m.time < 15 ? .72 : 1), love: roles[a.p.id] === 'love' });
      if (h.love && !a.bumps.length) a.bumps.push({ u: .62, v: .28, size: .9, s: 0, v2: 3, heal: 0, rot: .3 });
      a.ouch = a.happy = a.dizzy = a.guardT = a.heat = 0; a.guardCool = 99; a.dents = [];
      sfx.pop();
    }
    m.next = rnd(.35, .75) * (m.time < 15 ? .65 : 1);
  }
  for (const h of m.holes) {
    if (h.state === 'empty') continue;
    h.t += dt; h.a.update(dt);
    if (h.state === 'up' && h.t > h.stay) { h.state = 'down'; if (!h.love) m.combo = 0; }
    if (h.state === 'struck' && h.t > .62) h.state = 'down';
    const target = h.state === 'down' ? 0 : 1;
    h.vy += ((target - h.y) * 260 - h.vy * (h.state === 'down' ? 28 : 17)) * dt; h.y += h.vy * dt;
    if (h.state === 'down' && h.y < .03) { h.state = 'empty'; h.a = null; }
  }
  $('#ui-mole').style.setProperty('--remaining', Math.max(0, m.time / 45));
  $('#time').parentElement.classList.toggle('urgent', m.time < 10);
  $('#score').textContent = m.score; $('#time').textContent = Math.max(0, Math.ceil(m.time)); $('#combo').textContent = m.combo > 1 ? `${m.combo} 연속!` : '';
  if (m.time <= 0) { m.over = true; const best = Math.max(m.score, store.get('best', 0)); store.set('best', best); $('#final').textContent = m.score; $('#best').textContent = best; $('#over').hidden = false; sfx.love(); }
}
function tapMole(x, y) {
  const m = mole; if (m.over) return;
  for (let i = 8; i >= 0; i--) {
    const h = m.holes[i]; if (h.state !== 'up' || h.y < .35) continue;
    const bx = moleHead(i), b = holeBox(i);
    if (Math.abs(x - b.cx) > bx.w * .55 || y < bx.y - 10 || y > b.base + 8) continue;
    h.state = 'struck'; h.t = 0;
    const k = bx.w / 260;
    if (h.love) {   // 아끼는 사람은 자동으로 약솜
      const a = h.a; swab = { x, y, k, t: .6, acc: 0, auto: { a, i } }; a.bumps = []; a.happy = 1.2; a.healing = 1; a.squash.v -= 1.2; a.sy.v -= 95;
      m.score += 50; sfx.love(); say(a, '고마워~');
      for (let n = 0; n < 7; n++) addFx({ type: 'heart', x: b.cx + rnd(-45, 45), y: bx.y + rnd(0, 60), vx: 0, vy: -rnd(40, 120), grav: -10, r: rnd(7, 13), life: 1 });
      addFx({ type: 'word', x: b.cx, y: bx.y, text: '+50 호~', color: '#ffb3cd', size: 24, rot: 0 });
    } else {
      const a = h.a;
      strike(a, x, y, k, () => { m.combo++; const pts = 100 + Math.min(m.combo - 1, 10) * 20; m.score += pts; addFx({ type: 'word', x: b.cx, y: bx.y - 6, text: '+' + pts, color: '#fff', size: 24, rot: 0 }); });
      hammers[hammers.length - 1].box = () => moleHead(i) || null;
    }
    return;
  }
  strike(null, x, y, .5); hammers[hammers.length - 1].box = () => null; sfx.pop();
}
function drawMole() {
  const panelX = Math.max(8, (W - 504) / 2), panelW = Math.min(W - 16, 504);
  g.beginPath(); g.roundRect(panelX, 133, panelW, Math.max(60, H - 170), 28);
  g.fillStyle = '#edf1de'; g.fill(); g.strokeStyle = '#153d42'; g.lineWidth = 4; g.stroke();
  g.save(); g.clip();
  for (let row = 0; row < 3; row++) {
    const b = holeBox(row * 3);
    g.fillStyle = row % 2 ? '#dce7cf' : '#e7eddb';
    g.fillRect(panelX, b.base - b.w * 1.55, panelW, b.w * 1.85);
    line(g, [panelX + 10, b.base + b.w * .39, panelX + panelW - 10, b.base + b.w * .39], 'rgba(74,105,83,.15)', 2);
  }
  g.restore();
  for (let i = 0; i < 9; i++) {
    const h = mole.holes[i], b = holeBox(i), rx = b.w * .62, ry = b.w * .17;
    ell(g, b.cx + 2, b.base + 9, rx + 8, ry + 8, 'rgba(25,58,48,.14)');
    ell(g, b.cx, b.base, rx + 8, ry + 7, '#c7ac7d', '#67563e', 3);
    const well = g.createLinearGradient(0, b.base - ry, 0, b.base + ry); well.addColorStop(0, '#182e31'); well.addColorStop(1, '#536456');
    ell(g, b.cx, b.base, rx, ry, well);
    if (h.a) {
      g.save(); g.beginPath(); g.rect(b.cx - b.w, b.base - b.w * 2.2, b.w * 2, b.w * 2.2); g.ellipse(b.cx, b.base, rx, ry, 0, 0, Math.PI); g.clip();
      const bx = moleHead(i);
      h.a.drawBody(g, b.cx, bx.y + bx.h * .88, b.w / 480);
      h.a.drawHead(g, bx);
      h.a.drawArms(g, b.cx, bx.y + bx.h * .88, b.w / 480, bx);
      moodMarks(g, h.a, bx, clock);
      g.restore();
      if (h.a.dizzy > 0) for (let n = 0; n < 3; n++) { const t = clock * 5 + n * 2.094; star(b.cx + Math.cos(t) * b.w * .45, bx.y + 8 + Math.sin(t) * 7, 6, t, '#ffe190'); }
      if (h.love) heart(b.cx + b.w * .45, bx.y + 12 + Math.sin(clock * 6) * 4, 12, 1);
      drawSay(h.a, b.cx, Math.max(bx.y - 4, 105), .72);
    }
    g.beginPath(); g.ellipse(b.cx, b.base, rx + 4, ry + 3, 0, 0, Math.PI); g.strokeStyle = '#f3dba9'; g.lineWidth = 9; g.stroke(); g.strokeStyle = '#4a2c18'; g.lineWidth = 2; g.stroke();
    if (h.a) { const nm = h.a.p.name; g.font = '800 12px "Pretendard","Malgun Gothic",sans-serif'; const tw = g.measureText(nm).width + 16; g.beginPath(); g.roundRect(b.cx - tw / 2, b.base + ry + 2, tw, 19, 9); g.fillStyle = h.love ? '#ff7ca3' : '#fff3d6'; g.fill(); g.fillStyle = '#2a1a14'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(nm, b.cx, b.base + ry + 12); }
  }
}
function drawSay(a, cx, y, k) {
  const f = fx.find(f => f.type === 'say' && f.who === a); if (!f) return;
  const p = f.t / f.life, s = (p < .22 ? easeBack(p / .22) : 1) * (p > .85 ? (1 - p) / .15 : 1);
  const tall = ['단호박', '심쿵', '헐..'].includes(f.text);
  if (tall) sticker(g, f.text, clamp(cx + 135 * k, 56 * k, W - 64 * k), y + 120 * k, Math.max(0, s), k, .08, f.text === '심쿵' ? 'pink' : 'black');
  else sticker(g, f.text, clamp(cx + f.x * 30 * k + 80 * k, 80, W - 80), y + 12 * k, Math.max(0, s), k, f.x * .09, 'ink');
}
function drawSolo(dt) {
  const L = soloLayout(), a = solo, cx = W / 2, cy = L.top + L.headW * .72;
  const box = a.headBox(cx, L.top, L.headW), neck = L.neck + a.duck.x * L.k * .7;
  Juice.back(a, cx, cy, L.k, clock, dt);
  moodBack(g, a, cx, cy, L.k, clock);
  a.drawBody(g, cx, neck, L.bk);
  a.drawHead(g, box);
  moodMarks(g, a, box, clock);
  Juice.desk(a, cx, L.desk, L.k);
  a.drawArms(g, cx, neck, L.bk, box);
  if (a.guard.x > .6) xSign(g, cx - 168 * L.k, L.top + 120 * L.k, L.k, clock);
  if (a.dizzy > 0) for (let i = 0; i < 6; i++) { const t = clock * 4.5 + i * 1.047; star(box.x + box.w / 2 + Math.cos(t) * box.w * .52, box.y + box.h * .08 + Math.sin(t) * 30 * L.k, (14 + Math.sin(t) * 6) * L.k, t * 2, i % 2 ? '#ffd21f' : '#ff8fb3'); }
  Juice.front(dt, L.desk, L.k);
  drawSay(a, box.x + box.w * .62, Math.max(box.y - 8, 128), Math.max(.8, L.k));
  Juice.comboMark(56 * L.k + 8, 126, L.k);
  $('#count').textContent = count;
}

/* ── 루프 ── */
function frame(now) {
  const raw = Math.min(.04, (now - (frame.last || now)) / 1000); frame.last = now;
  let dt = raw; if (hitstop > 0) { hitstop -= raw; dt = raw * .08; }
  clock += dt; Juice.update(dt);
  g.setTransform(DPR, 0, 0, DPR, 0, 0);
  g.save();
  if (shake > .3) { g.translate(rnd(-shake, shake), rnd(-shake, shake) * .7); shake *= Math.pow(.0008, raw); }
  Juice.camera();
  if (mode !== 'solo') backdrop();
  if (mode === 'solo') { solo.update(dt); drawSolo(dt); }
  if (mode === 'mole') { updateMole(dt); drawMole(); }
  if (mode === 'home') drawHomeBg();
  for (const h of hammers) { h.t += raw; if (!h.done && h.t >= .12) { h.done = true; land(h); } drawHammer(h.x, h.y, Math.max(.55, h.k), h.dir, h.t); }
  hammers = hammers.filter(h => h.t < .52);
  Juice.speed(clock);
  drawFx(dt);
  if (swab) {
    if (swab.auto) { swab.t -= raw; const t = clock * 18; drawSwab(swab.x + Math.cos(t) * 18, swab.y + Math.sin(t * 2) * 7, swab.k, t); if (swab.t <= 0) swab = null; }
    else drawSwab(swab.x, swab.y, soloLayout().k, swab.acc * .22);
  }
  g.restore();
  if (flash > 0) { g.fillStyle = `rgba(255,255,255,${flash * 1.8})`; g.fillRect(0, 0, W, H); flash -= raw; }
  requestAnimationFrame(frame);
}
function drawHomeBg() {}

/* ── 입력 ── */
function pos(e) { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
cv.addEventListener('pointerdown', (e) => {
  e.preventDefault(); audio(); if (hammers.length >= 6) return; const [x, y] = pos(e);
  if (mode === 'mole') tapMole(x, y);
  if (mode === 'solo') {
    if (tool === 'hammer') {
      const a = solo, L = soloLayout();
      strike(a, x, y, L.k, (r) => { if (r === 'hit') count++; });
      hammers[hammers.length - 1].box = () => a === solo ? a.headBox(W / 2, L.top, L.headW) : null;
    } else { cv.setPointerCapture(e.pointerId); swab = { x, y, acc: 40 }; const L = soloLayout(); soothe(solo, solo.headBox(W / 2, L.top, L.headW), x, y, 16); }
  }
});
cv.addEventListener('pointermove', (e) => {
  if (mode !== 'solo' || !swab || swab.auto) return;
  const [x, y] = pos(e), d = Math.hypot(x - swab.x, y - swab.y); swab.x = x; swab.y = y;
  const L = soloLayout(); soothe(solo, solo.headBox(W / 2, L.top, L.headW), x, y, d);
});
for (const ev of ['pointerup', 'pointercancel']) cv.addEventListener(ev, () => { if (swab && !swab.auto) swab = null; });

function resize() {
  const r = $('#app').getBoundingClientRect(); W = r.width; H = r.height; DPR = Math.min(2, window.devicePixelRatio || 1);
  cv.width = W * DPR; cv.height = H * DPR;
}
addEventListener('resize', resize);

/* ── 화면 ── */
/* 사진 출처 (위키미디어 공용 이용조건 표시) */
function showCredits() {
  const rows = people.filter(p => p.credit).map(p => { const c = p.credit, e = (t) => String(t).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
    return `<li><b>${e(c.who)}</b> 사진 · ${e(c.by)} · <a href="${e(c.licUrl)}" target="_blank" rel="noopener">${e(c.lic)}</a> · <a href="${e(c.url)}" target="_blank" rel="noopener">원본</a></li>`; });
  $('#credit-list').innerHTML = rows.length ? rows.join('') : '<li>이 기기에서 쓰는 사진은 모두 직접 넣은 것입니다.</li>';
  $('#credits').hidden = false;
}
$('#credit-btn').onclick = showCredits; $('#credit-close').onclick = () => { $('#credits').hidden = true; };
function show(name) { for (const id of ['home', 'solo', 'mole']) $('#ui-' + id).hidden = id !== name; $('#over').hidden = true; mode = name; }
function toast(s) { const t = $('#toast'); t.textContent = s; t.hidden = false; clearTimeout(toast.h); toast.h = setTimeout(() => t.hidden = true, 2200); }
function thumb(p) {
  const c = mk(128, 160), x = c.getContext('2d');
  if (p.toon) x.drawImage(drawToon(p.toon, roles[p.id] === 'hit' ? 'fear' : roles[p.id] === 'love' ? 'happy' : 'normal'), 0, 0, 128, 160);
  else Mesh.draw(x, p.tex, 4, 5, 120, comicWarp);
  return c;
}
const CATS = [['pol', PLAY ? '🏛 인물' : '🏛 정치인'], ['bad', '🚨 나쁜 놈'], ['work', '💼 직장'], ['life', '🏠 생활']];
let curCat = store.get('cat', 'pol'); if (!CATS.some(c => c[0] === curCat)) curCat = 'pol';
function renderCats() {
  const bar = $('#cats'); bar.textContent = '';
  for (const [k, label] of CATS) {
    const b = document.createElement('button'); b.className = k === curCat ? 'on' : '';
    const n = pickMode === 'solo' ? 0 : people.filter(p => p.cat === k && roles[p.id]).length;   // 한 명 때리기 모드에선 「고른 사람」 숫자를 숨긴다
    b.innerHTML = label + (n ? ` <em>${n}</em>` : '');
    b.onclick = () => { audio(); sfx.pop(); curCat = k; store.set('cat', k); renderHome(); $('#list').scrollTop = 0; };
    bar.append(b);
  }
}
let pickMode = store.get('pickMode', 'mole');
function setPickMode(m) { pickMode = m; store.set('pickMode', m); renderHome(); }
document.querySelectorAll('#modes button').forEach(b => b.onclick = () => { audio(); sfx.pop(); setPickMode(b.dataset.m); });
const thumbObs = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { const el = e.target; thumbObs.unobserve(el); const c = el._p && thumb(el._p); if (c) { el.replaceWith(c); } } }, { root: null, rootMargin: '200px' });
function lazyThumb(p) {
  if (p.toon) return thumb(p);
  const ph = document.createElement('canvas'); ph.width = 128; ph.height = 160; ph._p = p; thumbObs.observe(ph); return ph;
}
function renderHome() {
  const solo = pickMode === 'solo';
  document.querySelectorAll('#modes button').forEach(b => b.classList.toggle('on', b.dataset.m === pickMode));
  $('#ui-home').classList.toggle('solo-pick', solo);
  document.querySelector('#ui-home header p').innerHTML = solo ? '때리고 싶은 사람을 <b>한 번 누르면</b> 바로 시작' : '카드를 누르면 <b>🔨 때릴 사람</b> · 아끼고 싶으면 <b>💗 버튼</b>';
  renderCats(); const list = $('#list'); list.textContent = '';
  const add = document.createElement('button'); add.className = 'card add'; add.innerHTML = `<b>＋</b><span>${CATS.find(c => c[0] === curCat)[1].slice(2)}<br>사진 넣기</span>`; add.onclick = () => { pendingWho = null; $('#file').click(); }; list.append(add);
  for (const p of people.filter(p => p.cat === curCat)) {
    const el = document.createElement('div'); el.className = 'card ' + (solo ? '' : roles[p.id] || '');
    const main = document.createElement('button'); main.className = 'pickbtn'; main.append(lazyThumb(p));
    const nm = document.createElement('span'); nm.textContent = p.name; main.append(nm);
    main.onclick = () => { audio(); if (solo) { startSolo(p); return; } if (roles[p.id] === 'hit') delete roles[p.id]; else roles[p.id] = 'hit'; store.set('roles', roles); sfx.pop(); renderHome(); };
    const badge = document.createElement('i'); badge.textContent = solo ? '' : roles[p.id] === 'hit' ? '🔨' : roles[p.id] === 'love' ? '💗' : '';
    const go = document.createElement('button'); go.className = 'go'; go.textContent = '1:1'; go.onclick = () => { audio(); startSolo(p); };
    const care = document.createElement('button'); care.className = 'care' + (roles[p.id] === 'love' ? ' on' : ''); care.textContent = roles[p.id] === 'love' ? '💗 아낌' : '💗'; care.setAttribute('aria-label', p.name + ' 아끼기'); care.onclick = () => { audio(); if (roles[p.id] === 'love') delete roles[p.id]; else roles[p.id] = 'love'; store.set('roles', roles); sfx.pop(); renderHome(); };
    el.append(main, badge); if (!solo) el.append(go, care);
    const ed2 = document.createElement('button'); ed2.className = 'ren'; ed2.textContent = '✏️'; ed2.setAttribute('aria-label', p.name + ' 이름 바꾸기');
    ed2.onclick = () => { const v = prompt('이 기기에서 부를 이름 (비우면 원래대로)', p.name); if (v === null) return; const t = v.trim().slice(0, 10); if (t && t !== p.name0) nick[p.id] = t; else delete nick[p.id]; store.set('nick', nick); p.name = nick[p.id] || p.name0; sfx.pop(); renderHome(); };
    el.append(ed2);
    if (p.mine) { const del = document.createElement('button'); del.className = 'del'; del.textContent = '×'; del.setAttribute('aria-label', p.name + ' 지우기'); del.onclick = async () => { if (!confirm(`'${p.name}' 사진을 이 기기에서 지울까요?`)) return; await DB.del(p.id); delete roles[p.id]; store.set('roles', roles); await loadPeople(); renderHome(); }; el.append(del); }
    list.append(el);
  }
  if (curCat === 'pol' && !PLAY) {   // 사진이 없는 의원: 이름 카드 + 국회 홈페이지 링크 + 사진 넣기
    const has = new Set(people.map(p => p.who).filter(Boolean));
    const mset = new Set(members.map(m => m.name));
    const rest = [...members, ...Slots.past.filter(m => !mset.has(m.name))].filter(m => !has.has(m.name));
    if (rest.length) { const h = document.createElement('div'); h.className = 'list-note'; h.innerHTML = `<b>사진이 없는 의원·전직 ${rest.length}명</b><br>「사진 ↗」(네이버 이미지 검색)에서 마음에 드는 사진을 눌러 크게 연 뒤 <b>길게 눌러 저장</b>하고(PC는 오른쪽 클릭 → 이미지 저장) 「넣기」로 고르면 얼굴이 자동으로 맞춰져요. 사진은 이 기기에만 저장돼요.`; list.append(h); }
    for (const m of rest) {
      const el = document.createElement('div'); el.className = 'card member';
      el.innerHTML = '<div class="sil"></div>';
      const nm = document.createElement(m.url ? 'a' : 'span'); nm.className = 'mname'; if (m.url) { nm.href = m.url; nm.target = '_blank'; nm.rel = 'noopener'; } nm.textContent = m.name; const pt = document.createElement('small'); pt.textContent = m.party; el.append(nm, pt);   // 이름 → 국회 의원 정보
      const row = document.createElement('div'); row.className = 'mrow';
      const a = document.createElement('a'); a.href = 'https://search.naver.com/search.naver?where=image&query=' + encodeURIComponent(m.name + (m.url ? ' 국회의원' : ' 정치인')); a.target = '_blank'; a.rel = 'noopener'; a.textContent = '사진 ↗';   // 12/09 국회 페이지는 저장이 막혀 네이버 이미지 검색으로 (링크만, API 아님)
      const b = document.createElement('button'); b.textContent = '＋ 넣기'; b.onclick = () => { audio(); pendingWho = m.name; $('#file').click(); };
      row.append(a, b); el.append(row); list.append(el);
    }
  }
  const n = Object.values(roles);
  { const H = people.filter(p => roles[p.id] === 'hit'), L = people.filter(p => roles[p.id] === 'love'), h = H.length, l = L.length;
    const nm = (a) => a.slice(0, 5).map(p => p.name).join(', ') + (a.length > 5 ? ` 외 ${a.length - 5}명` : '');
    $('#picked').innerHTML = h + l ? `고른 사람 ${h + l}명<br>${h ? `🔨 ${nm(H)}` : ''}${h && l ? '<br>' : ''}${l ? `💗 ${nm(L)}` : ''}` : '카드를 눌러 때릴 사람을 골라 보세요';
    $('#start').textContent = h + l ? `펀치 시작 (${h + l}명)` : '펀치 시작'; }
}

/* ── 사진 맞추기 ── */
const ed = { img: null, s: 1, x: 0, y: 0, min: 1, pts: new Map(), trace: false, path: [] };
const ec = $('#edit-cv'), eg = ec.getContext('2d');
function edDraw() {
  eg.fillStyle = '#1b2236'; eg.fillRect(0, 0, HW, HH);
  if (ed.img) eg.drawImage(ed.img, ed.x, ed.y, ed.img.width * ed.s, ed.img.height * ed.s);
  const traced = ed.path.length > 5;
  if (!ed.trace) { eg.save(); headShape(eg, traced ? ed.path : null); eg.rect(0, 0, HW, HH); eg.fillStyle = 'rgba(10,14,28,.62)'; eg.fill('evenodd'); eg.restore(); }
  if (ed.trace && ed.path.length > 1) { eg.beginPath(); ed.path.forEach(([a, b]) => eg.lineTo(a, b)); eg.strokeStyle = '#ffd23f'; eg.lineWidth = 6; eg.lineJoin = 'round'; eg.stroke(); }
  eg.setLineDash([12, 9]); if (!ed.trace) { headShape(eg, traced ? ed.path : null); eg.strokeStyle = '#fff'; eg.lineWidth = 4; eg.stroke(); }
  for (const u of [FACE.eyeL, FACE.eyeR]) ell(eg, u * HW, FACE.eyeY * HH, 38, 26, null, '#6ff0ff', 4);
  ell(eg, 256, FACE.mouthY * HH, 62, 24, null, '#ff8fab', 4); eg.setLineDash([]);
}
function edZoom(f, cx = 256, cy = 320) { ed.path = []; const s = clamp(ed.s * f, ed.min * .5, ed.min * 8); const k = s / ed.s; ed.x = cx - (cx - ed.x) * k; ed.y = cy - (cy - ed.y) * k; ed.s = s; edDraw(); }
$('#file').addEventListener('change', async (e) => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  const url = URL.createObjectURL(f);
  try {
    ed.img = await loadImg(url); ed.min = Math.max(HW / ed.img.width, HH / ed.img.height); ed.s = ed.min; ed.x = (HW - ed.img.width * ed.s) / 2; ed.y = (HH - ed.img.height * ed.s) / 2;
    ed.path = []; setTrace(false);
    $('#name').value = pendingWho || ''; nameHint(); $('#editor').hidden = false; edDraw();
    autoFace(ed.img);
  } catch { toast('이 사진은 열 수 없어요'); } finally { URL.revokeObjectURL(url); }
});
/* 얼굴 자동 맞춤: 사진 속 두 눈을 찾아 점선 눈 자리에 맞춘다 (사진은 기기 밖으로 나가지 않는다, 검출기만 받아 온다) */
let faceDet = null;
async function getFaceDet() {
  if (faceDet) return faceDet;
  const V = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0';
  const { FaceDetector, FilesetResolver } = await import(V + '/vision_bundle.mjs');
  const fs = await FilesetResolver.forVisionTasks(V + '/wasm');
  faceDet = await FaceDetector.createFromOptions(fs, { baseOptions: { modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite' }, runningMode: 'IMAGE', minDetectionConfidence: .4 });
  return faceDet;
}
async function autoFace(img) {
  const note = $('#edit-auto'); note.textContent = '얼굴 찾는 중…'; note.hidden = false;
  try {
    const det = await getFaceDet(); if (ed.img !== img) return;
    // 큰 사진은 줄여서 찾는다 (짧은 거리 모델이라 얼굴이 작으면 못 찾으므로 위쪽 정사각형도 한 번 더 본다)
    const tryOn = (sx, sy, sw, sh) => { const k = Math.min(1, 640 / Math.max(sw, sh)), c = mk(Math.round(sw * k), Math.round(sh * k)); c.getContext('2d').drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height); const r = det.detect(c).detections; return r.map(d => ({ d, sx, sy, sw, sh })); };
    let found = tryOn(0, 0, img.width, img.height);
    if (!found.length) { const w = Math.min(img.width, img.height); found = tryOn((img.width - w) / 2, 0, w, w); }
    if (!found.length) { note.textContent = '얼굴을 못 찾았어요. 손으로 맞춰 주세요'; return; }
    const best = found.sort((a, b) => b.d.boundingBox.width * b.d.boundingBox.height - a.d.boundingBox.width * a.d.boundingBox.height)[0];
    const P = best.d.keypoints.map(k => [best.sx + k.x * best.sw, best.sy + k.y * best.sh]);   // 0·1 = 두 눈
    const [e1, e2] = P[0][0] < P[1][0] ? [P[0], P[1]] : [P[1], P[0]];
    const want = (FACE.eyeR - FACE.eyeL) * HW, got = Math.hypot(e2[0] - e1[0], e2[1] - e1[1]);
    if (got < 4) throw 0;
    ed.path = []; ed.s = want / got; ed.x = FACE.eyeL * HW - e1[0] * ed.s; ed.y = FACE.eyeY * HH - ((e1[1] + e2[1]) / 2 + got * .18) * ed.s;   // 검출기의 눈 점은 눈동자보다 조금 위에 찍힌다
    edDraw(); note.textContent = '✓ 얼굴을 맞췄어요. 어긋나면 끌어서 고치세요';
  } catch (e) { console.warn(e); note.textContent = '자동 맞춤을 못 했어요. 손으로 맞춰 주세요'; }
}
const edPos = (e) => { const r = ec.getBoundingClientRect(); return [(e.clientX - r.left) * HW / r.width, (e.clientY - r.top) * HH / r.height]; };
function setTrace(on) { ed.trace = on; $('#trace').classList.toggle('on', on); $('#trace').textContent = on ? '머리 둘레를 한 번에 그리세요' : '✏️ 머리 윤곽 따라 그리기'; }
$('#trace').onclick = () => { setTrace(!ed.trace); if (ed.trace) ed.path = []; edDraw(); };
ec.addEventListener('pointerdown', (e) => { e.preventDefault(); ec.setPointerCapture(e.pointerId); if (ed.trace) ed.path = [edPos(e)]; ed.pts.set(e.pointerId, edPos(e)); });
ec.addEventListener('pointermove', (e) => {
  const old = ed.pts.get(e.pointerId); if (!old) return; const now = edPos(e);
  if (ed.trace) { const q = ed.path[ed.path.length - 1]; if (q && Math.hypot(now[0] - q[0], now[1] - q[1]) > 9) { ed.path.push(now); edDraw(); } return; }
  if (ed.pts.size === 1) { ed.path = []; ed.x += now[0] - old[0]; ed.y += now[1] - old[1]; ed.pts.set(e.pointerId, now); edDraw(); }
  else { const other = [...ed.pts].find(([id]) => id !== e.pointerId)[1]; const d0 = Math.hypot(old[0] - other[0], old[1] - other[1]), d1 = Math.hypot(now[0] - other[0], now[1] - other[1]); ed.pts.set(e.pointerId, now); if (d0 > 5) edZoom(d1 / d0, (now[0] + other[0]) / 2, (now[1] + other[1]) / 2); }
});
for (const ev of ['pointerup', 'pointercancel']) ec.addEventListener(ev, (e) => { ed.pts.delete(e.pointerId); if (ed.trace && ed.path.length) { if (ed.path.length < 8) ed.path = []; setTrace(false); edDraw(); } });
ec.addEventListener('wheel', (e) => { e.preventDefault(); edZoom(e.deltaY < 0 ? 1.08 : .92, ...edPos(e)); }, { passive: false });
$('#zin').onclick = () => edZoom(1.12); $('#zout').onclick = () => edZoom(.89);
$('#edit-cancel').onclick = () => $('#editor').hidden = true;
$('#edit-ok').onclick = async () => {
  const c = mk(HW, HH), cg = c.getContext('2d'); cg.drawImage(ed.img, ed.x, ed.y, ed.img.width * ed.s, ed.img.height * ed.s);
  const typed = $('#name').value.trim().slice(0, 10), hit = null;   // 명단에 있는 이름이면 그 자리(의원·전직)로 묶는다
  const rec = { id: 'u' + Date.now().toString(36), name: typed || '이름없음', cat: curCat, who: pendingWho || (hit ? hit.name : ''), toon: $('#toonify').checked, path: ed.path.length > 5 ? ed.path.map(([a, b]) => [Math.round(a), Math.round(b)]) : null, data: c.toDataURL('image/webp', .92) };
  try { await DB.put(rec); } catch { toast('이 브라우저에는 저장할 수 없어요'); return; }
  roles[rec.id] = 'hit'; store.set('roles', roles); $('#editor').hidden = true; await loadPeople(); renderHome();
};

$('#start').onclick = () => { audio(); startMole(); };
$('#again').onclick = () => startMole();
document.querySelectorAll('.back').forEach(b => b.onclick = () => { show('home'); fx = []; hammers = []; swab = null; renderHome(); });
document.querySelectorAll('.tool').forEach(b => b.onclick = () => { setTool(b.dataset.tool); sfx.pop(); });
const mb = $('#mute'); const mbt = () => mb.textContent = muted ? '🔇' : '🔊';
mb.onclick = () => { muted = !muted; store.set('muted', muted); mbt(); }; mbt();

resize(); show('home'); requestAnimationFrame(frame);
loadPeople().then(() => { fillNames(); renderHome(); });

/* 이름 칸: 명단 자동완성 + 어느 자리로 세는지 알려 줌 */
(function () {
  const dl = document.createElement('datalist'); dl.id = 'names'; document.body.append(dl); $('#name').setAttribute('list', 'names');
  window.fillNames = () => { dl.innerHTML = ''; for (const n of new Set([...members.map(m => m.name), ...Slots.past.map(m => m.name)])) { const o = document.createElement('option'); o.value = n; dl.append(o); } };
  window.nameHint = () => {
    const t = $('#name').value.trim(), el = $('#name-hint');
    el.textContent = !t ? '' : '📊 같은 이름은 같은 사람으로 세어요 · 전체 순위에는 「통계 보기」에서 직접 공개를 눌러야 올라가요';
  };
  $('#name').addEventListener('input', nameHint);
})();

/* 12/10 공유하기: 폰은 공유창(카카오톡 포함), PC는 주소 복사 */
$('#share-btn').onclick = async () => {
  const url = location.origin + location.pathname.replace(/index\.html$/, '');
  const data = { title: '국회 펀치게임', text: '웃자고 하는 풍자 펀치게임 🔨 같이 해봐요', url };
  if (navigator.share) { try { await navigator.share(data); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(url); toast('주소를 복사했어요. 카톡에 붙여 넣어 보내세요'); }
  catch { prompt('이 주소를 복사해서 보내세요', url); }
};
