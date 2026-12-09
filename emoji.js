'use strict';
/* 이모티콘식 꾸밈: 기분 배경, 손글씨 감탄사, 볼터치·땀·핏대, 팻말 */
const INK = '#241812';
function moodOf(a) {
  if (a.happy > 0) return 'love';
  if (a.guard.x > .5) return 'no';
  if (a.dizzy > 0) return 'gloom';
  if (a.ouch > 0) return 'ouch';
  return a.bumps.length > 3 ? 'gloom' : 'calm';
}
function blob(g, x, y, r, color, seed) {
  g.beginPath();
  for (let i = 0; i <= 40; i++) { const a = i / 40 * 6.283, q = r * (1 + .13 * Math.sin(a * 3 + seed) + .07 * Math.sin(a * 7 - seed * 1.7)); g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q * .94); }
  g.fillStyle = color; g.fill();
}
function paw(g, x, y, r) { ell(g, x, y, r, r * .8, 'rgba(60,50,60,.16)'); for (let i = -1; i <= 1; i++) ell(g, x + i * r * .95, y - r * 1.15 + Math.abs(i) * r * .3, r * .4, r * .5, 'rgba(60,50,60,.16)'); }
function moodBack(g, a, cx, cy, k, t) {
  const m = moodOf(a);
  blob(g, cx, cy, 215 * k, { calm: '#cfe6f7', love: '#ffd3df', ouch: '#ffe58a', gloom: '#d9d6e4', no: '#ffd9c2' }[m], m === 'calm' ? 1.3 : t * 2);
  if (m === 'love') {
    g.save(); g.setLineDash([9 * k, 8 * k]); g.beginPath(); g.arc(cx, cy, 196 * k, 0, 6.283); g.strokeStyle = '#ff7f9f'; g.lineWidth = 3 * k; g.stroke(); g.restore();
    for (let i = 0; i < 7; i++) { const q = i * .9 + t * .4; heart(cx + Math.cos(q) * 190 * k, cy + Math.sin(q) * 215 * k, (9 + (i % 3) * 5) * k, .9); }
  } else if (m === 'gloom') for (let i = -9; i <= 9; i++) line(g, [cx + i * 22 * k, cy - 250 * k, cx + i * 22 * k, cy - (95 + (i * i * 37 % 70) - Math.sin(t * 5 + i) * 7) * k], 'rgba(50,45,80,.55)', (i % 2 ? 3 : 5) * k);
  else if (m === 'ouch') for (let i = 0; i < 18; i++) { const q = i / 18 * 6.283 + (i % 2) * .09; line(g, [cx + Math.cos(q) * 196 * k, cy + Math.sin(q) * 205 * k, cx + Math.cos(q) * 245 * k, cy + Math.sin(q) * 256 * k], INK, (i % 3 + 2) * k); }
  else for (const [x, y, r] of [[-190, -150, 11], [-165, -185, 9], [188, 60, 12], [170, 105, 9]]) paw(g, cx + x * k, cy + y * k, r * k);
}
/* 얼굴 위에 덧그리는 표시. (x,y,w,h) = 머리 상자 */
function moodMarks(g, a, b, t) {
  const m = moodOf(a), s = b.w / 360;
  g.save(); g.translate(b.x + b.w / 2, b.y + b.h * .92); g.rotate(b.r); g.scale(1 + b.sq * .8, 1 - b.sq); g.translate(-b.w / 2, -b.h * .92);
  const P = (u, v) => { const q = a.warp(u, v); return [q[0] * b.w, q[1] * b.h]; };
  if (m === 'love' || m === 'ouch') for (const u of [.25, .75]) {
    const [x, y] = P(u, .6); ell(g, x, y, 34 * s, 20 * s, 'rgba(255,70,100,.4)');
    for (let i = -1; i <= 1; i++) line(g, [x + (i * 15 + 6) * s, y - 11 * s, x + (i * 15 - 6) * s, y + 11 * s], '#e8325a', 4.5 * s);
  }
  if (m === 'ouch' || m === 'no') {   // 핏대
    const [x, y] = P(.76, .22), p = (1 + Math.sin(t * 14) * .14) * s * 17;
    for (let i = 0; i < 4; i++) { g.save(); g.translate(x, y); g.rotate(i * 1.5708 + .3); line(g, [p * .35, p * 1.1, p * .35, p * .35, p * 1.1, p * .35], '#fff', 11 * s); line(g, [p * .35, p * 1.1, p * .35, p * .35, p * 1.1, p * .35], '#e5243b', 6 * s); g.restore(); }
  }
  if (m === 'gloom') { const [x, y] = P(.84, .4); drop(g, x, y + (t * 40 % 24) * s, 27 * s, .12); }
  g.restore();
}
/* 손글씨 감탄사: 먹물 말풍선(검정) 또는 세로 큰 글씨 */
function sticker(g, str, x, y, s, k, tilt, style) {
  if (s <= 0) return;
  g.save(); g.translate(x, y); g.rotate(tilt); g.scale(s, s);
  g.font = `900 ${30 * k}px "Gaegu","Paperlogy","Malgun Gothic",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  if (str === '단호박') {
    line(g, [0, 24 * k, 0, 82 * k], '#895e3c', 10 * k);
    g.beginPath(); g.roundRect(-42 * k, -66 * k, 84 * k, 137 * k, 12 * k);
    g.fillStyle = '#fff4d1'; g.fill(); g.strokeStyle = INK; g.lineWidth = 4 * k; g.stroke();
    line(g, [-32 * k, -57 * k, 30 * k, -57 * k], '#fff', 4 * k);
    [...str].forEach((c, i) => { g.fillStyle = INK; g.fillText(c, 0, (i - 1) * 36 * k); });
  } else if (style === 'ink') {
    const w = g.measureText(str).width / 2 + 24 * k, h = 31 * k;
    g.beginPath();
    for (let i = 0; i <= 30; i++) { const a = i / 30 * 6.283, q = 1 + .09 * Math.sin(a * 5 + str.length); g.lineTo(Math.cos(a) * w * q, Math.sin(a) * h * q); }
    g.moveTo(-w * .55, h * .7); g.lineTo(-w * .95, h * 1.55); g.lineTo(-w * .15, h * .9);
    g.strokeStyle = '#fff'; g.lineWidth = 9 * k; g.stroke(); g.fillStyle = INK; g.fill();
    g.fillStyle = '#fff'; g.fillText(str, 0, 2);
  } else {
    const ch = [...str], step = 38 * k;
    g.font = `900 ${42 * k}px "Gaegu","Paperlogy","Malgun Gothic",sans-serif`;
    ch.forEach((c, i) => { const yy = (i - (ch.length - 1) / 2) * step, xx = i % 2 ? 5 * k : -4 * k; g.strokeStyle = '#fff'; g.lineWidth = 11 * k; g.strokeText(c, xx, yy); g.fillStyle = style === 'pink' ? '#e8325a' : INK; g.fillText(c, xx, yy); });
  }
  g.restore();
}
function xSign(g, x, y, k, wob) {
  g.save(); g.translate(x, y); g.rotate(-.35 + Math.sin(wob * 12) * .09);
  line(g, [0, 20 * k, 10 * k, 90 * k], '#8a5a32', 10 * k);
  ell(g, 0, 0, 38 * k, 38 * k, '#ef4056', INK, 5 * k); ell(g, 0, 0, 29 * k, 29 * k, null, '#fff', 3 * k);
  line(g, [-14 * k, -14 * k, 14 * k, 14 * k], '#fff', 8 * k); line(g, [14 * k, -14 * k, -14 * k, 14 * k], '#fff', 8 * k);
  g.restore();
}
