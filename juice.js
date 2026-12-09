'use strict';
/* 손맛: 카메라 펀치, 날리는 서류, 튀는 책상 소품, 연타 표시, 움직이는 배경 */
const Juice = (() => {
  let zoom = 0, zx = 0, zy = 0, combo = 0, comboT = 0, comboPop = 0, jolt = 0, joltV = 0, mic = 0, micV = 0;
  let papers = [], tint = [207, 230, 247];
  const MOOD = { calm: [190, 222, 248], love: [255, 190, 211], ouch: [255, 214, 74], gloom: [190, 184, 214], no: [255, 186, 150] };
  const dots = mk(24, 24); { const d = dots.getContext('2d'); d.fillStyle = 'rgba(255,255,255,.55)'; d.beginPath(); d.arc(6, 6, 3.2, 0, 7); d.arc(18, 18, 3.2, 0, 7); d.fill(); }
  let pattern;

  function reset() { zoom = combo = comboT = jolt = joltV = mic = micV = 0; papers = []; }
  function hit(x, y, k) {
    zoom = 1; zx = x; zy = y; combo = comboT > 0 ? combo + 1 : 1; comboT = 1.3; comboPop = 0; joltV -= 430; micV += (x < W / 2 ? 1 : -1) * 9.5 + rnd(-3, 3);
    for (let i = 0; i < 1 + Math.min(combo, 3) / 2; i++) papers.push({ x: W / 2 + rnd(-150, 150) * k, y: 0, vx: rnd(-190, 190), vy: -rnd(260, 620), r: rnd(0, 6), vr: rnd(-7, 7), s: rnd(.7, 1.15), t: 0, desk: true });
    if (papers.length > 14) papers.splice(0, papers.length - 14);
  }
  function update(dt) {
    zoom = Math.max(0, zoom - dt * 5); comboT -= dt; comboPop += dt;
    joltV += (-jolt * 520 - joltV * 13) * dt; jolt += joltV * dt;
    micV += (-mic * 145 - micV * 5.2) * dt; mic += micV * dt;
  }
  function camera() {
    if (zoom <= 0) return;
    const z = 1 + zoom * zoom * .075;
    g.translate(zx, zy); g.scale(z, z); g.rotate((zx < W / 2 ? 1 : -1) * zoom * zoom * .014); g.translate(-zx, -zy);
  }
  function back(a, cx, cy, k, t, dt) {
    const m = MOOD[moodOf(a)], f = Math.min(1, dt * 11);
    tint = tint.map((v, i) => lerp(v, m[i], f));
    const col = (add) => `rgb(${tint.map(v => clamp(v + add, 0, 255) | 0).join(',')})`;
    const gr = g.createRadialGradient(cx, cy, 20, cx, cy, H * .75); gr.addColorStop(0, col(60)); gr.addColorStop(.45, col(18)); gr.addColorStop(1, col(-62));
    g.fillStyle = gr; g.fillRect(-60, -60, W + 120, H + 120);
    g.save(); g.translate(cx, cy); g.rotate(t * (a.ouch > 0 ? .9 : .09)); g.fillStyle = 'rgba(255,255,255,.2)';
    for (let i = 0; i < 16; i++) { g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, H, i / 16 * 6.283, i / 16 * 6.283 + .19); g.fill(); }
    g.restore();
    pattern = pattern || g.createPattern(dots, 'repeat');
    g.save(); g.globalAlpha = .55; g.translate((t * 9) % 24, (t * 6) % 24); g.fillStyle = pattern; g.fillRect(-60, -60, W + 96, H * .42); g.restore();
  }
  function desk(a, cx, dy, k) {
    const ink = '#281810';
    const y = dy + jolt * .065 * k;
    g.save(); g.translate(0, jolt * .065 * k);

    // 국회 단상/책상 몸통
    g.beginPath(); g.roundRect(cx - 264 * k, dy, 528 * k, H - dy + 60, 20 * k);
    const wood = g.createLinearGradient(0, dy, 0, dy + 200 * k);
    wood.addColorStop(0, '#ce8e55'); wood.addColorStop(.45, '#9d6036'); wood.addColorStop(1, '#5a331d');
    g.fillStyle = wood; g.fill();
    g.save(); g.clip();
    // 나뭇결
    for (let i = 0; i < 9; i++) {
      const yy = dy + (34 + i * 24) * k;
      line(g, [cx - 270 * k, yy, cx + Math.sin(i * 2.3) * 90 * k, yy + Math.sin(i) * 13 * k, cx + 270 * k, yy + 3 * k], 'rgba(60,28,10,.22)', (1 + i % 3) * k);
    }
    // 국회 단상 전면 몰딩 패널
    g.beginPath(); g.roundRect(cx - 224 * k, dy + 42 * k, 448 * k, 128 * k, 12 * k);
    g.fillStyle = 'rgba(42,20,8,.16)'; g.fill();
    g.strokeStyle = 'rgba(255,220,175,.28)'; g.lineWidth = 3 * k; g.stroke();
    g.beginPath(); g.roundRect(cx - 216 * k, dy + 48 * k, 432 * k, 116 * k, 9 * k);
    g.strokeStyle = 'rgba(40,18,8,.28)'; g.lineWidth = 2.2 * k; g.stroke();
    // 상판 바로 아래 드리워진 그림자
    g.fillStyle = 'rgba(28,12,6,.28)'; g.fillRect(cx - 270 * k, dy + 22 * k, 540 * k, 14 * k);
    g.restore();
    g.strokeStyle = ink; g.lineWidth = 4.5; g.stroke();

    // 두툼한 책상 상판
    g.beginPath(); g.roundRect(cx - 282 * k, dy - 13 * k, 564 * k, 38 * k, 14 * k);
    const top = g.createLinearGradient(0, dy - 13 * k, 0, dy + 25 * k);
    top.addColorStop(0, '#f4c58a'); top.addColorStop(.6, '#cf8f55'); top.addColorStop(1, '#a66939');
    g.fillStyle = top; g.fill(); g.strokeStyle = ink; g.lineWidth = 4.5; g.stroke();
    line(g, [cx - 264 * k, dy - 6 * k, cx + 264 * k, dy - 6 * k], 'rgba(255,255,255,.55)', 3.5 * k);
    g.restore();

    const hop = Math.min(0, jolt) * .54 * k, wob = jolt * .0065;

    // 1) 국회 명패 (아크릴 + 금테 + 유리 광택)
    g.save(); g.translate(cx, y + 78 * k + hop * .48); g.rotate(-wob * .38);
    // 그림자
    g.beginPath(); g.roundRect(-118 * k, -26 * k, 236 * k, 64 * k, 12 * k);
    g.fillStyle = 'rgba(24,12,6,.28)'; g.fill();
    // 받침대
    g.beginPath(); g.roundRect(-122 * k, 24 * k, 244 * k, 12 * k, 5 * k);
    g.fillStyle = '#734525'; g.fill(); g.strokeStyle = ink; g.lineWidth = 2.5 * k; g.stroke();
    // 명패 본체
    g.beginPath(); g.roundRect(-118 * k, -33 * k, 236 * k, 62 * k, 11 * k);
    const plate = g.createLinearGradient(0, -33 * k, 0, 29 * k);
    plate.addColorStop(0, '#fffdf5'); plate.addColorStop(1, '#f4e6c8');
    g.fillStyle = plate; g.fill();
    g.save(); g.clip();
    // 대각선 유리 광택
    g.fillStyle = 'rgba(255,255,255,.55)';
    g.beginPath(); g.moveTo(-95 * k, -36 * k); g.lineTo(-55 * k, -36 * k); g.lineTo(-82 * k, 36 * k); g.lineTo(-112 * k, 36 * k); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(-42 * k, -36 * k); g.lineTo(-26 * k, -36 * k); g.lineTo(-53 * k, 36 * k); g.lineTo(-65 * k, 36 * k); g.closePath(); g.fill();
    g.restore();
    g.beginPath(); g.roundRect(-118 * k, -33 * k, 236 * k, 62 * k, 11 * k);
    g.strokeStyle = '#d9a416'; g.lineWidth = 6.5 * k; g.stroke();
    g.strokeStyle = ink; g.lineWidth = 2.5 * k; g.stroke();
    text(a.p.name, 0, -1 * k, 26 * k, '#2a1a14', '#fff9ea');
    g.restore();

    // 2) 물컵 (흔들리는 수면 + 얼음 + 물방울 튀김)
    g.save(); g.translate(cx - 178 * k, y + hop * 1.18); g.rotate(wob * 1.1);
    // 컵 바닥 그림자
    ell(g, 0, 4 * k, 18 * k, 5 * k, 'rgba(30,14,6,.22)');
    g.beginPath(); g.moveTo(-19 * k, -44 * k); g.lineTo(19 * k, -44 * k); g.lineTo(14.5 * k, 2 * k); g.lineTo(-14.5 * k, 2 * k); g.closePath();
    g.fillStyle = 'rgba(232,248,255,.88)'; g.fill();
    g.save(); g.clip();
    const slosh = clamp(joltV * .025, -9, 9) * k;
    g.beginPath();
    g.moveTo(-22 * k, -22 * k - slosh);
    g.quadraticCurveTo(0, -25 * k + Math.abs(slosh) * .4, 22 * k, -22 * k + slosh);
    g.lineTo(22 * k, 8 * k); g.lineTo(-22 * k, 8 * k); g.closePath();
    const water = g.createLinearGradient(0, -24 * k, 0, 4 * k);
    water.addColorStop(0, 'rgba(115,204,255,.82)'); water.addColorStop(1, 'rgba(54,148,220,.88)');
    g.fillStyle = water; g.fill();
    // 수면 빛줄기 & 작은 얼음 조각
    line(g, [-17 * k, -22 * k - slosh * .7, 17 * k, -22 * k + slosh * .7], 'rgba(255,255,255,.65)', 2.4 * k);
    g.save(); g.translate(3 * k, -16 * k); g.rotate(.25 + wob);
    g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(-5 * k, -5 * k, 9 * k, 9 * k); g.restore();
    // 유리 반사 하이라이트
    g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(-13 * k, -42 * k, 5 * k, 42 * k);
    g.restore();
    g.beginPath(); g.moveTo(-19 * k, -44 * k); g.lineTo(19 * k, -44 * k); g.lineTo(14.5 * k, 2 * k); g.lineTo(-14.5 * k, 2 * k); g.closePath();
    g.strokeStyle = '#324c60'; g.lineWidth = 3.2 * k; g.stroke();
    ell(g, 0, -44 * k, 19 * k, 4.5 * k, 'rgba(255,255,255,.45)', '#324c60', 2.4 * k);
    if (jolt < -4) {
      for (let i = -2; i <= 2; i++) {
        drop(g, i * 14 * k, (-54 + jolt * 1.45 + i * i * 5) * k, 6.2 * k, i * .38);
      }
    }
    g.restore();

    // 3) 구즈넥 국회 마이크 (독립 스프링 반동 + ON-AIR LED)
    g.save(); g.translate(cx + 182 * k, y);
    ell(g, 0, 3 * k, 34 * k, 11 * k, 'rgba(24,12,6,.24)');
    ell(g, 0, 0, 31 * k, 10 * k, '#3c404a', '#14161b', 3.2 * k);
    ell(g, -7 * k, -2 * k, 12 * k, 3.5 * k, 'rgba(255,255,255,.2)');
    g.rotate(clamp(mic * .18 - wob * 1.2, -.45, .45));
    // 유연한 구즈넥 줄기
    line(g, [0, -5 * k, 6 * k, -56 * k, -35 * k, -85 * k], '#14161b', 12 * k);
    line(g, [0, -5 * k, 6 * k, -56 * k, -35 * k, -85 * k], '#353942', 7.5 * k);
    line(g, [-2 * k, -10 * k, 3 * k, -54 * k, -35 * k, -83 * k], 'rgba(255,255,255,.22)', 2.2 * k);
    // 마이크 헤드
    g.translate(-40 * k, -89 * k); g.rotate(-.92);
    g.beginPath(); g.roundRect(-14 * k, -23 * k, 28 * k, 43 * k, 14 * k);
    const mg = g.createLinearGradient(-14 * k, 0, 14 * k, 0);
    mg.addColorStop(0, '#6a707e'); mg.addColorStop(.5, '#464a55'); mg.addColorStop(1, '#262930');
    g.fillStyle = mg; g.fill(); g.strokeStyle = '#14161b'; g.lineWidth = 3.2 * k; g.stroke();
    for (let i = -2; i <= 1; i++) line(g, [-9.5 * k, (i * 7 - 2) * k, 9.5 * k, (i * 7 - 2) * k], 'rgba(255,255,255,.32)', 2 * k);
    // 빨간 ON-AIR 링라이트
    const onAir = a.ouch > 0 || Math.sin(a.time * 5) > -.2;
    if (onAir) ell(g, 0, 24 * k, 10 * k, 10 * k, 'rgba(255,61,79,.32)');
    ell(g, 0, 24 * k, 5.2 * k, 5.2 * k, onAir ? '#ff4254' : '#7a252d', '#14161b', 1.8 * k);
    ell(g, -1.5 * k, 22.5 * k, 1.8 * k, 1.8 * k, '#ffd0d4');
    g.restore();
  }

  function front(dt, deskY, k) {
    for (const p of papers) {
      if (p.desk) { p.y = deskY; p.desk = false; }
      p.t += dt; p.vy += 760 * dt; p.vx *= 1 - dt * .9; if (p.vy > 150) p.vy = 150; p.x += (p.vx + Math.sin(p.t * 6 + p.r) * 55) * dt; p.y += p.vy * dt; p.r += p.vr * dt;
      g.save(); g.globalAlpha = clamp((2 - p.t) * 2, 0, 1); g.translate(p.x, p.y); g.rotate(p.r); g.scale(p.s * k, p.s * k * (.35 + Math.abs(Math.sin(p.t * 5 + p.r)) * .65));
      g.fillStyle = '#fff'; g.strokeStyle = '#8b93a5'; g.lineWidth = 2; g.beginPath(); g.rect(-19, -25, 38, 50); g.fill(); g.stroke();
      for (let i = 0; i < 4; i++) line(g, [-12, -14 + i * 9, 12 - (i % 2) * 8, -14 + i * 9], '#aeb6c8', 2.5);
      g.restore();
    }
    papers = papers.filter(p => p.t < 2);
  }
  function comboMark(x, y, k) {
    if (combo < 2 || comboT <= 0) return;
    const s = comboPop < .18 ? 1 + (1 - comboPop / .18) * .8 : 1, hot = combo >= 5;
    g.save(); g.translate(x, y); g.rotate(-.13 + (hot ? Math.sin(comboPop * 40) * .025 : 0)); g.scale(s, s); g.globalAlpha = clamp(comboT * 3, 0, 1);
    text(String(combo), 0, 0, (hot ? 66 : 52) * k, hot ? '#ff4b3e' : '#ffd21f'); text(hot ? '연타!!' : '연타', 4 * k, 43 * k, 21 * k, '#fff'); g.restore();
  }
  function speed(t) {
    if (combo < 4 || zoom <= 0) return;
    g.save(); g.globalAlpha = zoom; g.fillStyle = 'rgba(30,18,20,.5)';
    const R = Math.hypot(W, H);
    for (let i = 0; i < 34; i++) { const a = i / 34 * 6.283 + Math.sin(i * 77 + Math.floor(t * 22)) * .08; g.beginPath(); g.moveTo(zx + Math.cos(a - .018) * R, zy + Math.sin(a - .018) * R); g.lineTo(zx + Math.cos(a + .018) * R, zy + Math.sin(a + .018) * R); const r = 170 + (i * 53 % 90); g.lineTo(zx + Math.cos(a) * r, zy + Math.sin(a) * r); g.fill(); }
    g.restore();
  }
  return { reset, hit, update, camera, back, desk, front, comboMark, speed };
})();
