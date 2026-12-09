'use strict';
/* 캐릭터 한 명의 상태와 움직임: 용수철 머리, 젤리 찌그러짐, 팔 막기, 혹, 약솜 */
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.random() * a.length | 0];

class Spring {
  constructor(k, d) { this.x = 0; this.v = 0; this.t = 0; this.k = k; this.d = d; }
  step(dt) { this.v += ((this.t - this.x) * this.k - this.v * this.d) * dt; this.x += this.v * dt; return this.x; }
}

class Actor {
  constructor(person) {
    this.p = person;               // {id,name,toon?|tex, suit, tie, skin}
    this.faces = {};
    this.sx = new Spring(190, 9); this.sy = new Spring(220, 10); this.rot = new Spring(150, 7);
    this.squash = new Spring(320, 11);
    this.guard = new Spring(260, 15);   // 0=책상, 1=머리 막기
    this.duck = new Spring(240, 11);    // 맞으면 몸이 책상 아래로 움츠러든다
    this.bodySq = new Spring(230, 10.5); this.tieRot = new Spring(120, 5.2); this.blockPop = 0;   // 어깨 눌림 · 넥타이 흔들림 · 막기 번쩍
    this.dents = []; this.bumps = []; this.tears = [];
    this.time = rnd(0, 9); this.ouch = 0; this.happy = 0; this.fear = 0; this.dizzy = 0;
    this.impact = 1; this.healing = 0; this.recoil = 0;
    this.guardT = 0; this.guardCool = 1.5; this.blink = rnd(1, 3); this.heat = 0;
  }
  expr() {
    if (this.ouch > 0) return 'ouch';
    if (this.dizzy > 0) return 'dizzy';
    if (this.happy > 0) return 'happy';
    if (this.fear > 0 || this.guard.x > .5) return 'fear';
    if (this.bumps.length > 5) return 'cry';
    return this.blink < .13 ? 'blink' : 'normal';
  }
  face(e) {
    if (!this.p.toon) return this.p.tex;
    return this.faces[e] || (this.faces[e] = drawToon(this.p.toon, e));
  }
  /* 머리 격자 변형 (u,v) */
  warp(u, v) {
    const F = this.p.face || FACE;   // 사진마다 눈·입 자리
    let [x, y] = this.p.toon ? [u, v] : comicWarp(u, v, F);
    for (const d of this.dents) {
      const dx = u - d.u, dy = (v - d.v) * 1.25, r2 = dx * dx + dy * dy;
      const f = Math.exp(-r2 / .035), wave = d.a * Math.exp(-d.t * 5.5) * Math.cos(d.t * 27);
      x += dx * f * wave * 1.15;
      y += (dy * .75 + .17) * f * wave;
      const ring = Math.sin(Math.sqrt(r2) * 26 - d.t * 30) * Math.exp(-d.t * 6) * Math.exp(-r2 / .2) * d.a * .045;
      x += dx * ring * 3; y += dy * ring * 3;
    }
    if (!this.p.toon) {   // 사진: 아야 할 때 턱이 벌어지고 눈두덩이 눌린다
      const mx = Math.exp(-((u - (F.mx || .5)) ** 2) / .05);
      const open = this.ouch > 0 ? Math.min(1, this.ouch * 4) : this.happy > 0 ? .35 : 0;
      if (v > F.mouthY) y += open * .075 * mx * Math.min(1, (v - F.mouthY) * 22) * clamp((1 - v) * 4, 0, 1);
      if (this.ouch > 0) y += (F.eyeY - v) * .35 * (Math.exp(-((u - F.eyeL) ** 2 + (v - F.eyeY) ** 2) / .006) + Math.exp(-((u - F.eyeR) ** 2 + (v - F.eyeY) ** 2) / .006));
    }
    // 머리카락 끝이 몸짓을 늦게 따라온다
    const top = Math.max(0, .55 - v);
    x -= clamp(this.sx.v * .00016, -.09, .09) * top * top * 3;
    return [x, y];
  }
  hit(u, v, power) {
    const blocked = this.guard.x > .6 && v < .62;
    if (blocked) {
      this.impact = 0; this.recoil = .32; this.blockPop = 1; this.bodySq.v += 1.2; this.guardT = Math.max(this.guardT, .48);
      this.guard.v -= 2.6; this.sy.v += 130; this.rot.v += (u - .5) * -2; this.squash.v += .8;
      return 'block';
    }
    this.impact = 0; this.healing = 0;
    this.bodySq.v += 3.6 * power; this.tieRot.v -= (.5 - u) * 12 * power;
    this.dents.push({ u, v, t: 0, a: power }); if (this.dents.length > 5) this.dents.shift();
    this.sy.v += 620 * power; this.sx.v += (.5 - u) * 620 * power;
    this.rot.v += (u - .5) * 8 * power; this.squash.v += 4.8 * power; this.duck.v += 430 * power;
    this.ouch = .68; this.happy = 0; this.fear = 0; this.heat += 1;
    const near = this.bumps.find(b => Math.hypot(b.u - u, b.v - v) < .13);
    if (near) { near.size = Math.min(1.7, near.size + .28); near.v2 += 6; near.heal = 0; near.fresh = 1; }
    else { this.bumps.push({ u: clamp(u, .18, .82), v: clamp(v, .16, .86), size: .65, s: 0, v2: 4, heal: 0, fresh: 1, rot: rnd(-.5, .5) }); if (this.bumps.length > 9) this.bumps.shift(); }
    for (let i = 0; i < 2; i++) this.tears.push({ side: i ? 1 : -1, t: 0, vx: (i ? 1 : -1) * rnd(.3, .6), vy: -rnd(.25, .6) });
    if (this.heat >= 7) { this.dizzy = 2.6; this.heat = 0; }
    // 몇 대 맞으면 팔을 든다
    if (this.guardCool <= 0 && this.dizzy <= 0 && Math.random() < .5) { this.guardT = rnd(.65, 1.05); this.guardCool = rnd(2.0, 3.2); }
    return 'hit';
  }
  rub(u, v, amt) {
    let healed = false;
    for (const b of this.bumps) if (Math.hypot(b.u - u, b.v - v) < .16) { b.size -= amt * 1.1; b.heal = 1; healed = true; }
    this.bumps = this.bumps.filter(b => b.size > .12);
    this.happy = .85; this.healing = 1; this.ouch = 0; this.dizzy = 0; this.guardT = 0; this.heat = 0;
    this.rot.t = (u - .5) * .22; this.sx.t = (u - .5) * 26;
    return healed;
  }
  update(dt) {
    this.time += dt; this.impact += dt; this.recoil = Math.max(0, this.recoil - dt); this.healing = Math.max(0, this.healing - dt * 1.8);
    for (const k of ['ouch', 'happy', 'fear', 'dizzy', 'guardT', 'guardCool']) this[k] -= dt;
    this.blink -= dt; if (this.blink < 0) this.blink = rnd(1.6, 4);
    this.heat = Math.max(0, this.heat - dt * 1.3);
    if (this.happy <= 0) { this.rot.t = 0; this.sx.t = 0; }
    if (this.dizzy > 0) { this.rot.t = Math.sin(this.time * 4.2) * .2; this.sx.t = Math.cos(this.time * 4.2) * 22; }
    this.guard.t = this.guardT > 0 ? 1 : 0;
    this.blockPop = Math.max(0, this.blockPop - dt * 3.4);
    this.tieRot.t = clamp(-this.sx.v * .0008 - this.rot.x * .5, -.55, .55);
    if (this.fear > 0 && this.ouch <= 0) { this.squash.t = -.075; this.sy.t = -9; }
    else { this.squash.t = 0; this.sy.t = 0; }
    this.duck.t = this.dizzy > 0 ? 34 : this.guardT > 0 ? 20 : this.happy > 0 ? -8 : 0;
    const n = Math.ceil(dt / .008);
    for (let i = 0; i < n; i++) { const h = dt / n; this.sx.step(h); this.sy.step(h); this.rot.step(h); this.squash.step(h); this.guard.step(h); this.duck.step(h); this.bodySq.step(h); this.tieRot.step(h); }
    if (this.ouch <= 0 && this.dizzy <= 0 && this.happy <= 0 && this.guardT <= 0 && (this.idle = (this.idle ?? 2.4) - dt) < 0) { this.idle = rnd(2, 3.6); this.rot.v += rnd(-1.3, 1.3); this.sy.v -= rnd(40, 110); this.squash.v -= .45; }
    for (const d of this.dents) d.t += dt; this.dents = this.dents.filter(d => d.t < 1);
    for (const b of this.bumps) { b.v2 += ((b.size - b.s) * 230 - b.v2 * 9) * dt; b.s += b.v2 * dt; b.heal = Math.max(0, b.heal - dt * .5); b.fresh = Math.max(0, (b.fresh || 0) - dt * .25); }
    for (const t of this.tears) t.t += dt; this.tears = this.tears.filter(t => t.t < .8);
  }
  /* 머리 배치: 중심 cx, 윗변 top, 폭 w */
  headBox(cx, top, w) {
    const k = w / 360, h = w * HH / HW;
    const breathe = Math.sin(this.time * 2.2) * 3;
    return { w, h, k, x: cx + this.sx.x * k - w / 2, y: top + (this.sy.x + breathe + this.duck.x) * k + this.guard.x * 16 * k, r: this.rot.x, sq: clamp(this.squash.x + (this.impact < .095 ? Math.sin(this.impact / .095 * Math.PI) * .16 : 0), -.28, .36) };
  }
  /* 화면 좌표 → 머리 (u,v) */
  toUV(b, px, py) {
    const ox = b.x + b.w / 2, oy = b.y + b.h * .92;
    const c = Math.cos(-b.r), s = Math.sin(-b.r), dx = px - ox, dy = py - oy;
    const rx = (dx * c - dy * s) / (1 + b.sq * .8), ry = (dx * s + dy * c) / (1 - b.sq);
    return [(rx + b.w / 2) / b.w, (ry + b.h * .92) / b.h];
  }
  drawHead(g, b) {
    g.save();
    g.translate(b.x + b.w / 2, b.y + b.h * .92); g.rotate(b.r); g.scale(1 + b.sq * .8, 1 - b.sq); g.translate(-b.w / 2, -b.h * .92);
    const e = this.expr();
    Mesh.draw(g, this.face(e), 0, 0, b.w, (u, v) => this.warp(u, v));
    const P = (u, v) => { const q = this.warp(u, v); return [q[0] * b.w, q[1] * b.h]; };
    const s = b.w / 360;
    if (this.bumps.length > 3 || this.ouch > 0) {   // 볼이 벌겋게
      g.globalAlpha = Math.min(.5, .15 + this.bumps.length * .05);
      for (const u of [.28, .72]) { const [x, y] = P(u, .61); const gr = g.createRadialGradient(x, y, 0, x, y, 38 * s); gr.addColorStop(0, '#ff3b4e'); gr.addColorStop(1, 'rgba(255,59,78,0)'); ell(g, x, y, 38 * s, 30 * s, gr); }
      g.globalAlpha = 1;
    }
    if (!this.p.toon) this.photoFace(g, P, s, e);
    for (const bm of this.bumps) this.drawBump(g, P(bm.u, bm.v), bm, s);
    for (const t of this.tears) {
      const [x, y] = P(t.side < 0 ? (this.p.face || FACE).eyeL : (this.p.face || FACE).eyeR, (this.p.face || FACE).eyeY);
      const tx = x + (t.side * 24 * s) + t.vx * t.t * 260 * s, ty = y + (t.vy * t.t + 1.1 * t.t * t.t) * 260 * s;
      drop(g, tx, ty, 9 * s * (1 - t.t * .5), Math.atan2(t.vy + 2.2 * t.t, t.vx) - Math.PI / 2);
    }
    if (this.fear > 0 || this.guard.x > .5) { const [x, y] = P(.83, .3); drop(g, x, y + Math.sin(this.time * 9) * 4 * s, 15 * s, .2); }
    g.restore();
  }
  photoFace(g, P, s, e) {
    const F = this.p.face || FACE, mx = F.mx || .5;
    if (e === 'happy') {
      for (const u of [F.eyeL, F.eyeR]) {
        const [x, y] = P(u, F.eyeY);
        const skin = g.createRadialGradient(x, y, 8 * s, x, y, 34 * s);
        skin.addColorStop(0, this.p.skin); skin.addColorStop(.6, this.p.skin); skin.addColorStop(1, 'rgba(255,220,195,0)');
        ell(g, x, y, 34 * s, 25 * s, skin);
        line(g, [x - 21 * s, y + 5 * s, x, y - 18 * s, x + 21 * s, y + 5 * s], '#3e2924', 5 * s);
      }
      const [x, y] = P(mx, F.mouthY);
      line(g, [x - 24 * s, y + 4 * s, x, y + 23 * s, x + 24 * s, y + 4 * s], '#874b46', 4 * s);
    }
    if (e === 'ouch' || e === 'dizzy') {
      for (const [u, d] of [[F.eyeL, -1], [F.eyeR, 1]]) {
        const [x, y] = P(u, F.eyeY);
        const gr = g.createRadialGradient(x, y, 0, x, y, 36 * s); const sk = this.p.skin, a0 = sk.replace('rgb(', 'rgba(').replace(')', ',0)'); gr.addColorStop(0, sk); gr.addColorStop(.7, sk); gr.addColorStop(1, a0);
        ell(g, x, y, 29 * s, 21 * s, gr);
        if (e === 'ouch') line(g, [x + d * 18 * s, y - 14 * s, x - d * 13 * s, y, x + d * 18 * s, y + 14 * s], '#2a1a14', 7.5 * s);
        else { g.beginPath(); for (let t = 0; t < 14; t += .35) g.lineTo(x + Math.cos(t * d + this.time * 9) * t * 1.8 * s, y + Math.sin(t * d + this.time * 9) * t * 1.8 * s); g.strokeStyle = '#2a1a14'; g.lineWidth = 4 * s; g.stroke(); }
      }
      const [x, y] = P(mx, F.mouthY + .014), o = e === 'ouch' ? Math.min(1, this.ouch * 4) : .55, mh = (7 + 29 * o) * s;
      g.save(); g.beginPath(); g.ellipse(x, y, 37 * s, mh, 0, 0, 6.283); g.fillStyle = '#4d111b'; g.fill(); g.clip();
      g.fillStyle = '#fbf6ee'; g.fillRect(x - 40 * s, y - mh, 80 * s, mh * .4); ell(g, x, y + mh * .8, 25 * s, mh * .5, '#e8707c'); g.restore();
      ell(g, x, y, 37 * s, mh, null, '#7a2c30', 4.5 * s);
    }
  }
  drawBump(g, [x, y], b, s) {
    const r = Math.max(0, b.s) * 30 * s; if (r < 1) return;
    g.save(); g.translate(x, y); g.rotate(b.rot);
    // 따뜻한 만화풍 발그레 베이스 (피·멍 느낌 배제)
    const glow = g.createRadialGradient(0, 0, r * .25, 0, 0, r * 1.48);
    glow.addColorStop(0, 'rgba(255,112,118,.78)'); glow.addColorStop(.62, 'rgba(255,148,140,.3)'); glow.addColorStop(1, 'rgba(255,148,140,0)');
    ell(g, 0, 0, r * 1.48, r * 1.25, glow);
    // 통통 솟은 만화 혹 돔
    const rise = r * .62;
    const dome = g.createRadialGradient(-r * .3, -rise - r * .35, r * .08, 0, -rise * .35, r * 1.25);
    dome.addColorStop(0, '#fff0e8'); dome.addColorStop(.38, '#ff9c94'); dome.addColorStop(1, '#dc4c60');
    g.beginPath(); g.moveTo(-r, r * .16);
    g.bezierCurveTo(-r * .92, -rise - r * 1.04, r * .92, -rise - r * 1.04, r, r * .16);
    g.quadraticCurveTo(0, r * .52, -r, r * .16);
    g.fillStyle = dome; g.fill();
    g.strokeStyle = '#6c202c'; g.lineWidth = 3 * s; g.stroke();
    // 탱글 하이라이트
    ell(g, -r * .33, -rise - r * .18, r * .22, r * .13, 'rgba(255,255,255,.92)');
    ell(g, -r * .14, -rise - r * .36, r * .08, r * .06, 'rgba(255,255,255,.85)');
    // 큰 혹에는 X자 반창고
    if (b.size > 1.08) {
      g.save(); g.translate(0, -rise * .45); g.rotate(.48);
      for (const a of [0, 1.38]) {
        g.save(); g.rotate(a);
        g.beginPath(); g.roundRect(-r * .96, -r * .21, r * 1.92, r * .42, r * .19);
        g.fillStyle = '#f8d8aa'; g.fill();
        g.strokeStyle = '#9e6f3f'; g.lineWidth = 2 * s; g.stroke();
        // 가운데 거즈 패드 + 구멍
        g.fillStyle = '#fff1d6'; g.fillRect(-r * .28, -r * .16, r * .56, r * .32);
        g.fillStyle = '#c49663';
        for (const dx of [-.65, -.48, .48, .65]) ell(g, dx * r, 0, r * .045, r * .045, '#c49663');
        g.restore();
      }
      g.restore();
    }
    // 갓 생긴 큰 혹에서 피어오르는 만화 김(~)
    if ((b.fresh > .15 || b.size > 1.0) && b.heal <= .05) {
      const ph = this.time * 4 + b.rot * 6;
      const lift = (ph % 1.4) * 18 * s;
      g.save(); g.globalAlpha = clamp(1 - (ph % 1.4) / 1.4, 0, .75);
      line(g, [-4 * s, -rise - r * .95 - lift, 4 * s, -rise - r * 1.25 - lift, -3 * s, -rise - r * 1.55 - lift], '#fff', 3.2 * s);
      g.restore();
    }
    // 약솜 치유 반짝 오라
    if (b.heal > 0) {
      g.save(); g.globalAlpha = b.heal * .85;
      ell(g, 0, -rise * .45, r * 1.08, r * .82, 'rgba(185,255,230,.55)', '#7cf5cb', 2.5 * s);
      miniSpark(g, r * .55, -rise - r * .35, 8 * s * b.heal, '#fff', '#76f2c7');
      g.restore();
    }
    g.restore();
  }
  /* 한국 스티커풍 치비 정장 몸체 (깃·라펠·포켓스퀘어·국회 금배지·넥타이 스프링) */
  drawBody(g, cx, neckY, k) {
    const p = this.p, lean = this.sx.x * k * .32, br = Math.sin(this.time * 2.4) * 2.2 * k;
    const bsq = clamp(this.bodySq.x * .08, -.12, .16);
    const ink = '#241812';
    g.save();
    g.translate(cx + lean, neckY);
    g.scale(1 + bsq * .75, 1 - bsq * .55);

    // 1) 흰 스티커 외곽 테두리 (큰 사진 머리의 흰 스티커 테두리와 통일)
    const jacketPath = () => {
      g.beginPath();
      g.moveTo(-76 * k, -6 * k + br);
      g.bezierCurveTo(-194 * k, 12 * k, -182 * k, 154 * k, -186 * k, 304 * k);
      g.lineTo(186 * k, 304 * k);
      g.bezierCurveTo(182 * k, 154 * k, 194 * k, 12 * k, 76 * k, -6 * k + br);
      g.closePath();
    };
    jacketPath();
    g.strokeStyle = '#ffffff'; g.lineWidth = 17 * k; g.lineJoin = 'round'; g.stroke();

    // 2) 목 + 턱 아래 부드러운 그림자
    g.beginPath(); g.roundRect(-45 * k, -64 * k, 90 * k, 102 * k, 28 * k);
    g.fillStyle = p.skin; g.fill();
    g.strokeStyle = ink; g.lineWidth = 5 * k; g.stroke();
    ell(g, 0, -28 * k, 43 * k, 22 * k, 'rgba(95,38,24,.26)');

    // 3) 정장 자켓 + 셀 셰이딩
    jacketPath();
    g.fillStyle = p.suit; g.fill();
    g.save(); g.clip();
    const sh = g.createLinearGradient(-192 * k, 0, 192 * k, 0);
    sh.addColorStop(0, 'rgba(0,0,0,.34)');
    sh.addColorStop(.26, 'rgba(255,255,255,.14)');
    sh.addColorStop(.58, 'rgba(255,255,255,0)');
    sh.addColorStop(1, 'rgba(0,0,0,.38)');
    g.fillStyle = sh; g.fillRect(-210 * k, -25 * k, 420 * k, 350 * k);
    // 어깨 윗선 하이라이트
    line(g, [-152 * k, 20 * k + br, -95 * k, 2 * k + br], 'rgba(255,255,255,.22)', 8 * k);
    line(g, [95 * k, 2 * k + br, 152 * k, 20 * k + br], 'rgba(255,255,255,.14)', 7 * k);
    // 턱 아래 어깨 그림자
    ell(g, 0, -6 * k, 108 * k, 38 * k, 'rgba(0,0,0,.22)');
    // 포켓 + 포켓스퀘어 (오른쪽 가슴)
    g.beginPath(); g.moveTo(74 * k, 118 * k); g.lineTo(94 * k, 96 * k); g.lineTo(116 * k, 114 * k); g.closePath();
    g.fillStyle = p.tie; g.fill(); g.strokeStyle = ink; g.lineWidth = 3 * k; g.stroke();
    line(g, [68 * k, 118 * k, 126 * k, 114 * k], ink, 5 * k);
    line(g, [68 * k, 122 * k, 126 * k, 118 * k], 'rgba(255,255,255,.22)', 2.5 * k);
    // 자켓 라펠(깃) 접힘선
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(s * 68 * k, -2 * k + br);
      g.lineTo(s * 108 * k, 50 * k);
      g.lineTo(s * 82 * k, 64 * k);
      g.lineTo(s * 96 * k, 74 * k);
      g.lineTo(s * 4 * k, 140 * k);
      g.strokeStyle = 'rgba(255,255,255,.2)'; g.lineWidth = 4.5 * k; g.lineJoin = 'round'; g.stroke();
      g.strokeStyle = 'rgba(18,12,10,.45)'; g.lineWidth = 3 * k; g.stroke();
    }
    // 자켓 단추
    ell(g, 0, 178 * k, 8.5 * k, 8.5 * k, '#2a2422', '#111', 2.5 * k);
    ell(g, -2 * k, 176 * k, 2.2 * k, 2.2 * k, 'rgba(255,255,255,.4)');
    g.restore();
    jacketPath(); g.strokeStyle = ink; g.lineWidth = 6 * k; g.stroke();

    // 4) 와이셔츠 V존 + 접힌 셔츠 카라
    g.beginPath(); g.moveTo(-66 * k, -5 * k + br); g.lineTo(0, 134 * k); g.lineTo(66 * k, -5 * k + br); g.lineTo(0, 26 * k); g.closePath();
    g.fillStyle = '#fffdf8'; g.fill(); g.strokeStyle = ink; g.lineWidth = 5 * k; g.stroke();
    // 넥타이 (별도 스프링으로 지연 흔들림)
    const sw = clamp(this.tieRot.x, -.55, .55);
    g.save(); g.translate(0, 27 * k); g.rotate(sw);
    g.beginPath(); g.moveTo(-14 * k, 0); g.lineTo(14 * k, 0); g.lineTo(9 * k, 19 * k); g.lineTo(25 * k, 122 * k); g.lineTo(0, 152 * k); g.lineTo(-25 * k, 122 * k); g.lineTo(-9 * k, 19 * k); g.closePath();
    g.fillStyle = p.tie; g.fill();
    g.save(); g.clip();
    // 넥타이 사선 스트라이프 + 하이라이트
    for (let i = 0; i < 6; i++) line(g, [-30 * k, (28 + i * 24) * k, 30 * k, (10 + i * 24) * k], 'rgba(255,255,255,.22)', 5 * k);
    line(g, [-8 * k, 14 * k, -10 * k, 122 * k], 'rgba(255,255,255,.25)', 5 * k);
    g.restore();
    g.strokeStyle = ink; g.lineWidth = 4.2 * k; g.stroke();
    // 매듭 하이라이트
    g.beginPath(); g.moveTo(-14 * k, -2 * k); g.lineTo(14 * k, -2 * k); g.lineTo(9 * k, 20 * k); g.lineTo(-9 * k, 20 * k); g.closePath();
    g.fillStyle = p.tie; g.fill(); g.stroke();
    g.restore();

    // 접힌 셔츠 깃 (양쪽)
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(s * 65 * k, -6 * k + br);
      g.lineTo(s * 42 * k, 42 * k);
      g.lineTo(s * 12 * k, 24 * k);
      g.closePath();
      g.fillStyle = '#fffdf8'; g.fill();
      g.strokeStyle = ink; g.lineWidth = 4.5 * k; g.lineJoin = 'round'; g.stroke();
    }

    // 5) 국회 금배지 (무궁화 꽃잎 + 중앙 반짝 보석)
    const bx = 86 * k, by = 72 * k;
    g.save(); g.translate(bx, by);
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = i / 10 * 6.283 - 1.57, rr = (i % 2 ? 9.5 : 14.5) * k;
      if (i === 0) g.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      else g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    g.closePath(); g.fillStyle = '#ffd54a'; g.fill(); g.strokeStyle = '#7b5200'; g.lineWidth = 2.8 * k; g.stroke();
    ell(g, 0, 0, 5.5 * k, 5.5 * k, '#fff2a6', '#9a6800', 1.8 * k);
    ell(g, -2.5 * k, -2.5 * k, 2.2 * k, 2.2 * k, '#ffffff');
    g.restore();

    g.restore();
  }
  /* 표정·상태에 맞춰 연기하는 팔과 치비 손 */
  drawArms(g, cx, neckY, k, head) {
    const q = clamp(this.guard.x, -.15, 1.18);
    const ink = '#241812';
    const isGuard = q > .45;
    const isOuch = this.ouch > 0 && !isGuard;
    const isHappy = this.happy > 0 && !isGuard;
    const isDizzy = this.dizzy > 0 && !isGuard;
    const shake = isGuard ? Math.sin(this.time * 40) * (2.6 + this.blockPop * 7) * k : 0;
    const recoil = this.blockPop * 18 * k;

    for (const s of [-1, 1]) {
      const sx = cx + s * 144 * k + this.sx.x * k * .32, sy = neckY + 60 * k;
      let hx, hy, ex, ey;
      if (isHappy) {
        // 치유 시 기분 좋게 살랑 들썩이는 손
        const bob = Math.sin(this.time * 6.5 + s * 1.2) * 16 * k;
        const sway = Math.cos(this.time * 6.5 + s) * 10 * k;
        hx = cx + s * 124 * k + sway;
        hy = neckY + 148 * k + bob;
        ex = cx + s * 224 * k; ey = neckY + 146 * k + bob * .35;
      } else if (isDizzy) {
        // 어질어질 힘없이 책상 위에 기댄 비틀거리는 팔
        const wob = Math.sin(this.time * 3.8 + s * 2) * 14 * k;
        hx = cx + s * 126 * k + wob;
        hy = neckY + 216 * k + Math.cos(this.time * 3.8 + s) * 6 * k;
        ex = cx + s * 218 * k + wob * .4; ey = neckY + 162 * k;
      } else {
        const flail = isOuch ? Math.sin(this.ouch * 34 + s) * 32 * k * Math.min(1, this.ouch * 2.2) : 0;
        const shockUp = isOuch ? Math.min(1, this.ouch * 2.4) * 76 * k : 0;
        const rest = [cx + s * (120 * k + (isOuch ? 38 * k : 0)) + s * flail, neckY + 206 * k - shockUp + Math.sin(this.time * 2.4 + s) * 2.5 * k];
        // 막기 자세: 팔뚝을 얼굴 앞쪽으로 교차해 이마·눈을 방어!
        const up = [head.x + head.w / 2 - s * head.w * .14 + shake, head.y + head.h * (s < 0 ? .18 : .27) + recoil];
        hx = lerp(rest[0], up[0], q);
        hy = lerp(rest[1], up[1], q) - Math.sin(clamp(q, 0, 1) * Math.PI) * 36 * k;
        ex = lerp(cx + s * (216 + (isOuch ? 32 : 0)) * k, cx + s * 252 * k, q);
        ey = lerp(neckY + 150 * k - shockUp * .3, neckY - 26 * k + recoil * .5, q);
      }

      const path = () => { g.beginPath(); g.moveTo(sx, sy); g.quadraticCurveTo(ex, ey, hx, hy); };
      g.lineCap = 'round';
      // 흰 스티커 외곽선 → 진한 잉크선 → 정장 소매 → 안쪽 음영 하이라이트
      path(); g.strokeStyle = '#ffffff'; g.lineWidth = 82 * k; g.stroke();
      path(); g.strokeStyle = ink; g.lineWidth = 72 * k; g.stroke();
      path(); g.strokeStyle = this.p.suit; g.lineWidth = 60 * k; g.stroke();
      // 소매 윗면 부드러운 셀 하이라이트
      g.beginPath(); g.moveTo(sx, sy - 10 * k); g.quadraticCurveTo(ex, ey - 10 * k, hx, hy - 8 * k);
      g.strokeStyle = 'rgba(255,255,255,.14)'; g.lineWidth = 14 * k; g.stroke();

      // 손목 셔츠 커프스 + 커프링크 + 표정별 손
      const ang = Math.atan2(hy - ey, hx - ex);
      g.save(); g.translate(hx, hy); g.rotate(ang);
      // 셔츠 커프스
      g.beginPath(); g.roundRect(-10 * k, -33 * k, 24 * k, 66 * k, 9 * k);
      g.fillStyle = '#fffdf8'; g.fill(); g.strokeStyle = ink; g.lineWidth = 4.5 * k; g.stroke();
      ell(g, 2 * k, 18 * k, 4 * k, 4 * k, '#ffd54a', '#7b5200', 1.6 * k);

      // 치비 손
      const spread = isGuard ? 1.18 : isOuch ? 1.14 : isHappy ? 1.06 : .94;
      g.translate(33 * k, 0); g.scale(spread, spread);
      const skin = this.p.skin || '#f2c29b';
      const thumbDir = -s * Math.sign(Math.cos(ang) || 1);

      if (isGuard || isOuch) {
        // 활짝 펼친 "스톱!/깜짝!" 손바닥
        for (let i = 0; i < 4; i++) {
          const fy = (-27 + i * 18) * k, flen = (33 - Math.abs(i - 1.5) * 4.5) * k;
          const fan = (i - 1.5) * (isGuard ? .14 : .2);
          g.save(); g.rotate(fan);
          g.beginPath(); g.roundRect(6 * k, fy - 7.5 * k, flen, 15 * k, 7.5 * k);
          g.fillStyle = skin; g.fill(); g.strokeStyle = ink; g.lineWidth = 4.2 * k; g.stroke();
          g.restore();
        }
        // 엄지
        g.save(); g.translate(2 * k, thumbDir * 29 * k); g.rotate(thumbDir * .45);
        g.beginPath(); g.roundRect(-14 * k, -8 * k, 32 * k, 16 * k, 8 * k);
        g.fillStyle = skin; g.fill(); g.strokeStyle = ink; g.lineWidth = 4.2 * k; g.stroke();
        g.restore();
        // 손바닥
        ell(g, 0, 0, 27 * k, 31 * k, skin, ink, 4.5 * k);
        // 손바닥 안쪽 따뜻한 음영 + 손금
        ell(g, 3 * k, 0, 16 * k, 19 * k, 'rgba(210,115,95,.18)');
        line(g, [-4 * k, -10 * k, 5 * k, 0, -2 * k, 12 * k], 'rgba(130,65,48,.35)', 3 * k);
      } else {
        // 편안/치유/어질 동글동글 귀여운 치비 주먹·손
        for (let i = 0; i < 4; i++) {
          g.beginPath(); g.roundRect(5 * k, (-26 + i * 13.5) * k, (25 - Math.abs(i - 1.5) * 3.5) * k, 13.5 * k, 6.8 * k);
          g.fillStyle = skin; g.fill(); g.strokeStyle = ink; g.lineWidth = 4 * k; g.stroke();
        }
        ell(g, 0, 0, 26 * k, 29 * k, skin, ink, 4.5 * k);
        ell(g, -6 * k, -8 * k, 10 * k, 8 * k, 'rgba(255,255,255,.22)');
        ell(g, 3 * k, thumbDir * 27 * k, 16 * k, 10 * k, skin, ink, 4 * k);
      }
      g.restore();
    }

    // 팔 막기 성공 시 팅! 방어 실드 아크
    if (this.blockPop > .02) {
      const a = this.blockPop;
      const sx = head.x + head.w / 2, sy = head.y + head.h * .25;
      g.save(); g.globalAlpha = a;
      for (let i = 0; i < 2; i++) {
        const rr = (95 + (1 - a) * 58 + i * 24) * k;
        g.beginPath(); g.arc(sx, sy, rr, Math.PI * 1.15, Math.PI * 1.85);
        g.strokeStyle = i === 0 ? '#ffffff' : '#6ce5ff';
        g.lineWidth = (10 - i * 4) * a * k; g.lineCap = 'round'; g.stroke();
      }
      g.restore();
    }
  }
}

function miniSpark(g, x, y, r, fill, stroke) {
  if (r < 1) return;
  g.save(); g.translate(x, y); g.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4, rr = i % 2 ? r * .28 : r;
    if (i === 0) g.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    else g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  g.closePath(); g.fillStyle = fill; g.fill();
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = Math.max(1, r * .16); g.stroke(); }
  g.restore();
}

function drop(g, x, y, r, rot) {
  g.save(); g.translate(x, y); g.rotate(rot);
  g.beginPath(); g.moveTo(0, -r * 1.7); g.quadraticCurveTo(r * 1.2, 0, 0, r); g.quadraticCurveTo(-r * 1.2, 0, 0, -r * 1.7);
  g.fillStyle = '#8fd3ff'; g.fill(); g.strokeStyle = '#2d78b8'; g.lineWidth = Math.max(1, r * .18); g.stroke();
  ell(g, -r * .25, r * .2, r * .2, r * .3, '#fff'); g.restore();
}
