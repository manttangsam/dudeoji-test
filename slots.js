'use strict';
/* 「자리」 = 통계를 세는 단위. 이용자가 붙인 별명이나 사진과 상관없이 같은 사람은 같은 자리 번호로 센다.
   r_*·t* 가상 인물 / m:이름 현직 의원 / p:이름 전직 인물 / n:이름 이용자가 새로 넣은 인물 */
const Slots = (() => {
  let past = [], pmap = new Map();
  const TITLE = /(전직|전|前|현|대통령|총리|의원|대표|위원장|장관|시장|지사|후보|님|씨)$/;
  function norm(s) {   // 띄어쓰기·꺼풀(직함·님)을 없애 「노무현 대통령」 → 「노무현」
    let t = String(s || '').normalize('NFC').toLowerCase().replace(/[\s\-_.·,'"“”‘’()]/g, '');
    t = t.replace(/^(전직|전|前)(?=.{2,})/, '');
    for (let i = 0; i < 3 && t.length > 2 && TITLE.test(t); i++) t = t.replace(TITLE, '');
    return t;
  }
  function build() {
    pmap = new Map();
    for (const m of members) pmap.set(norm(m.name), { sid: 'm:' + m.name, name: m.name });
    for (const m of past) if (!pmap.has(norm(m.name))) pmap.set(norm(m.name), { sid: 'p:' + m.name, name: m.name });
  }
  async function load() {
    try { const r = await fetch('roster/past.json', { cache: 'no-cache' }); if (r.ok) past = await r.json(); } catch (e) { console.warn(e); }
    build();
  }
  const preset = (name) => pmap.get(norm(name)) || null;
  // 사람 하나 → 자리 {sid, name(자리 이름)}  (셀 수 없으면 null)
  function of(p) {
    if (!p.mine && !p.who) return { sid: p.id, name: p.name0 || p.name };       // 가상 인물·만화 인물
    const raw = p.who || p.name0 || p.name, h = preset(raw);
    if (h) return h;
    const n = norm(raw); if (!n || n === norm('이름없음')) return null;
    return { sid: 'n:' + n.slice(0, 18), name: String(raw).slice(0, 12) };
  }
  // 화면에 보일 이름: 가상 인물은 그대로, 실제 인물은 성만 («한○○»)
  const mask = (name) => { const a = [...String(name)]; return a.length < 2 ? a.join('') : a[0] + '○'.repeat(Math.min(a.length - 1, 3)); };
  const label = (sid, name) => {
    if (sid[1] === ':') return mask(sid[0] === 'n' ? name || sid.slice(2) : sid.slice(2));
    const p = people.find(x => x.id === sid); return p ? (p.name0 || p.name) : sid;
  };
  return { load, build, preset, of, norm, mask, label, get past() { return past; } };
})();
