'use strict';
/* 인물별 통계: 맞은 횟수 · 막은 횟수 · 약솜 처방 건수. 이 기기에만 저장한다.
   다른 파일을 고치지 않도록 함수를 감싸서 센다. */
const Stats = (() => {
  let data = store.get('stats', {}), timer;
  const save = () => { clearTimeout(timer); timer = setTimeout(() => store.set('stats', data), 300); };
  function add(p, key) {
    const r = data[p.id] || (data[p.id] = { name: p.name, hit: 0, block: 0, care: 0 });
    r.name = p.name; r[key]++; save(); send(p, key);
  }
  // ── 전체 통계: 자리 번호별 증가분만 서버로 (별명·사진은 보내지 않는다) ──
  let dev = store.get('dev', ''); if (!dev) { dev = (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36)).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 36); store.set('dev', dev); }
  let pend = store.get('pend', {}), ptimer;
  function send(p, key) {
    const s = Slots.of(p); if (!s) return;
    const r = pend[s.sid] || (pend[s.sid] = { sid: s.sid, name: s.sid[0] === 'n' ? s.name : '', hit: 0, block: 0, care: 0 });
    r[key]++; clearTimeout(ptimer); ptimer = setTimeout(flush, 15000);
  }
  function flush(beacon) {
    const rows = Object.values(pend).slice(0, 40); if (!rows.length) return;
    const body = JSON.stringify({ dev, rows });
    const done = () => { for (const r of rows) delete pend[r.sid]; store.set('pend', pend); };
    store.set('pend', pend);
    if (beacon && navigator.sendBeacon) { if (navigator.sendBeacon('api/stat', new Blob([body], { type: 'application/json' }))) done(); return; }
    fetch('api/stat', { method: 'POST', headers: { 'content-type': 'application/json' }, body }).then(res => { if (res.ok || res.status === 404 || res.status === 405 || res.status === 429) done(); }).catch(() => {});
  }

  const hit = Actor.prototype.hit;
  Actor.prototype.hit = function (u, v, power) {
    const r = hit.call(this, u, v, power);
    if (power >= 1) add(this.p, r === 'block' ? 'block' : 'hit');   // 처음부터 있는 혹은 세지 않는다
    return r;
  };
  // 처방 1건 = 한 번 대고 문지르기 시작해 뗄 때까지 (상처가 있었을 때만)
  const rub = Actor.prototype.rub;
  Actor.prototype.rub = function (u, v, amt) {
    const now = performance.now(), had = this.bumps.length;
    const healed = rub.call(this, u, v, amt);
    if (healed && had && (!this.lastRub || now - this.lastRub > 900)) add(this.p, 'care');
    if (healed) this.lastRub = now;
    return healed;
  };
  const tap = tapMole;   // 두더지 모드의 자동 약솜
  tapMole = function (x, y) {
    tap(x, y);
    if (mole) for (const h of mole.holes) if (h.state === 'struck' && h.t === 0 && h.love) add(h.a.p, 'care');
  };

  const open = document.createElement('button');
  open.id = 'stats-open'; open.textContent = '📊 통계 보기';
  document.querySelector('#ui-home footer').prepend(open);
  const box = document.createElement('div');
  box.className = 'modal'; box.id = 'stats'; box.hidden = true;
  box.innerHTML = '<div class="box wide"><h2>인물별 통계</h2><div class="st-tabs"><button data-t="me" class="on">내 기기</button><button data-t="all">🌍 전체 사용자</button></div><p id="st-total"></p><div class="st-scroll"><table><thead><tr><th>인물</th><th data-k="hit">🔨 맞음</th><th data-k="block">🙅 막음</th><th data-k="care">☁️ 약솜</th></tr></thead><tbody></tbody></table></div><p id="st-note">이 기기에서 한 기록입니다 · 제목 칸을 누르면 순서가 바뀝니다</p><div class="row"><button id="st-reset" class="ghost">기록 지우기</button><button id="st-close" class="big">닫기</button></div></div>';
  document.querySelector('#app').append(box);

  let sortKey = 'hit', tab = 'me', global = null;
  async function renderAll() {
    const body = box.querySelector('tbody'), tot = box.querySelector('#st-total');
    box.querySelector('#st-reset').hidden = true;
    box.querySelector('#st-note').textContent = '모든 이용자가 때린 횟수를 자리 번호로 모은 기록입니다 · 실제 인물은 성만 보여요 · 새로 넣은 인물은 20곳 이상에서 쓰이면 올라와요';
    if (!global) { tot.textContent = '불러오는 중…'; body.textContent = ''; try { const r = await fetch('api/rank'); if (!r.ok) throw 0; global = await r.json(); } catch { tot.textContent = '전체 기록을 불러오지 못했어요 (서버에 올린 뒤부터 쓸 수 있어요)'; return; } }
    const g = global; tot.textContent = `${g.total.devices}곳에서 모두 ${g.total.hit}대 맞고 ${g.total.block}번 막았으며, 약솜 처방은 ${g.total.care}건`;
    body.textContent = '';
    g.rows.slice().sort((a, b) => b[sortKey] - a[sortKey] || b.hit - a.hit).forEach((r, i) => {
      const tr = document.createElement('tr');
      for (const v of [`${i + 1}. ${Slots.label(r.sid, r.name)}`, r.hit, r.block, r.care]) { const td = document.createElement('td'); td.textContent = v; tr.append(td); }
      body.append(tr);
    });
    if (!g.rows.length) tot.textContent += ' · 아직 순위가 없어요';
  }
  function render() {
    box.querySelectorAll('.st-tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === tab));
    box.querySelectorAll('th[data-k]').forEach(th => th.classList.toggle('on', th.dataset.k === sortKey));
    if (tab === 'all') return renderAll();
    box.querySelector('#st-reset').hidden = false;
    box.querySelector('#st-note').textContent = '이 기기에서 한 기록입니다 · 제목 칸을 누르면 순서가 바뀝니다';
    const rows = Object.values(data).sort((a, b) => b[sortKey] - a[sortKey] || b.hit - a.hit);
    const sum = (k) => rows.reduce((t, r) => t + r[k], 0);
    box.querySelector('#st-total').textContent = rows.length ? `모두 ${sum('hit')}대 맞고 ${sum('block')}번 막았으며, 약솜 처방은 ${sum('care')}건` : '아직 기록이 없어요';
    box.querySelectorAll('th[data-k]').forEach(th => th.classList.toggle('on', th.dataset.k === sortKey));
    const body = box.querySelector('tbody'); body.textContent = '';
    for (const r of rows) {
      const tr = document.createElement('tr');
      for (const v of [r.name, r.hit, r.block, r.care]) { const td = document.createElement('td'); td.textContent = v; tr.append(td); }
      body.append(tr);
    }
  }
  box.querySelectorAll('.st-tabs button').forEach(b => b.onclick = () => { tab = b.dataset.t; if (tab === 'all') global = null; render(); });
  open.onclick = () => { tab = 'me'; render(); box.hidden = false; };
  box.querySelector('#st-close').onclick = () => box.hidden = true;
  box.querySelector('#st-reset').onclick = () => { if (!confirm('통계를 모두 지울까요?')) return; data = {}; store.set('stats', data); render(); };
  box.querySelectorAll('th[data-k]').forEach(th => th.onclick = () => { sortKey = th.dataset.k; render(); });

  const css = document.createElement('style');
  css.textContent = '#stats-open{display:block;width:100%;margin-bottom:8px;background:rgba(255,255,255,.16);border-radius:12px;padding:8px;font-weight:800;font-size:14px}.st-scroll{overflow-y:auto;max-height:52vh;background:#fff8e6;color:#241812;border-radius:14px}#stats table{width:100%;border-collapse:collapse;font-size:14px;font-weight:800}#stats th{position:sticky;top:0;background:#ffd23f;padding:9px 4px;font-size:12px;cursor:pointer}#stats th.on{background:#ff8a5c}#stats td{padding:8px 4px;border-bottom:1px solid #eadfc4}#stats td:first-child{text-align:left;padding-left:10px}.st-tabs{display:flex;gap:6px;margin:4px 0 8px}.st-tabs button{flex:1;padding:8px;border-radius:10px;background:rgba(255,255,255,.16);font-weight:800;font-size:13px}.st-tabs button.on{background:#ffd23f;color:#241812}';
  document.head.append(css);
  addEventListener('pagehide', () => { store.set('stats', data); flush(true); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(true); });
  setTimeout(flush, 3000);   // 지난번 못 보낸 것
  return { all: () => data };
})();
