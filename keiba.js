import { THREE, $, el, cars, carsReady, makeCar, box, setup, stage, net, banner, nameOf, play, tone, hiss, COLORS } from './common.js?v=eb27febe';

const st = stage({ fov: 30, light: 0xffffff, ground: 0x6f9a4a, frame }), { scene, camera, sun, canvas } = st;
const LEN = 100, SIZE = 0.72, lane = i => (i - 2.5) * 1.75, yen = v => '¥' + v.toLocaleString('ja-JP');
// ───────── 競馬場 ─────────
{
  box(190, 0.4, 60, 0x7fb04f, 50, -0.45, -8, scene); box(150, 0.1, 11.4, 0xc79a63, 50, -0.2, 0, scene);
  const rail = new THREE.InstancedMesh(new THREE.BoxGeometry(0.35, 0.08, 1.2), new THREE.MeshStandardMaterial({ color: 0x7a5233 }), 6 * 130), m = new THREE.Matrix4(); let n = 0;
  for (let i = 0; i < 6; i++) { for (let k = 0; k < 130; k++) rail.setMatrixAt(n++, m.makeTranslation(-14 + k, -0.12, lane(i))); for (const z of [-0.38, 0.38]) box(130, 0.1, 0.08, 0xdfe5e8, 50, -0.04, lane(i) + z, scene); } scene.add(rail);
  for (let x = -20; x <= 120; x += 5) { box(0.18, 1.1, 0.18, 0xffffff, x, 0.4, -6.3, scene); box(1.7, 2.2 + (x * 7 % 3) * 0.5, 1.7, x % 10 ? 0x3f7d3a : 0x5a9a44, x + 2, 1, -14 - (x * 13 % 5), scene); } box(150, 0.14, 0.14, 0xffffff, 50, 0.9, -6.3, scene);
  for (const z of [-6, 6]) box(0.4, 5, 0.4, 0xd62f2f, LEN + 1.6, 2.4, z, scene); box(0.5, 1, 12.4, 0xd62f2f, LEN + 1.6, 4.9, 0, scene);
  for (let i = 0; i < 12; i++) for (let k = 0; k < 2; k++) box(0.5, 0.03, 0.88, (i + k) % 2 ? 0x222222 : 0xffffff, LEN + 1.6 + k * 0.5, -0.02, (i - 5.5) * 0.88, scene);
}
let key = '', runners = [], at = 0, sel = -1, amount = 0, camX = 0, lastN = 0, chug = 0;
function clearRace() { for (const r of runners) { scene.remove(r.car, r.bar); r.tag.remove(); } runners = []; key = ''; }
function build(s) {
  clearRace(); key = 'r' + s.race; sel = -1; amount = 0; camX = 0;
  runners = s.field.map((q, i) => { const car = makeCar(q.v, { size: SIZE, forward: true }), bar = new THREE.Group(), tag = el('div', 'tag', String(i + 1)); car.position.set(0, cars[q.v].h * SIZE / 2 - 0.05, lane(i)); box(0.12, 0.2, 1.5, 0xffcf1f, 0, 0.8, 0, bar); box(0.13, 0.21, 0.4, 0x222222, 0, 0.8, 0, bar); bar.visible = false; tag.style.background = COLORS[i]; document.body.append(tag); scene.add(car, bar); return { car, bar, tag, x: 0, v: 0, st: 0 }; });
  $('field').replaceChildren(...s.field.map((q, i) => { const b = el('button'), n = el('i', '', i + 1); b.type = 'button'; n.style.background = COLORS[i]; b.append(n, el('span', '', cars[q.v].name), el('b', '', q.odds.toFixed(1) + '倍'), el('small', '', `速さ ${q.speed}　粘り ${q.stamina}　出足 ${q.dash}　（5点満点）`), el('em', q.form > 0 ? 'up' : q.form < 0 ? 'down' : '', ['不調', '普通', '好調'][q.form + 1])); b.onclick = () => { sel = i; if (!amount) amount = Math.min(1000, me()?.cash ?? 0); showBet(); play('tick'); }; return b; })); showBet();
}
const me = () => net.S?.players.find(p => p.id === net.me);
function showBet() {
  const p = me(), done = !!p?.lock; [...$('field').children].forEach((b, i) => { b.setAttribute('aria-pressed', String(sel === i)); b.disabled = done; });
  $('bet').textContent = sel < 0 ? '車両を選んで' : amount ? `${sel + 1}番に ${yen(amount)}` : '賭けない'; for (const b of $('money').children) b.disabled = done; $('lock').disabled = done; $('lock').textContent = done ? 'ほかの人を待っています' : sel < 0 ? '見送る' : 'この車両に賭ける';
}
function onState(s, old) {
  at = s.at; const on = ['bet', 'race', 'show'].includes(s.phase); if (on && s.field && key !== 'r' + s.race) build(s); if (!on) { clearRace(); banner(''); }
  $('pad').hidden = !(s.phase === 'bet' || s.phase === 'race'); $('betting').hidden = s.phase !== 'bet'; $('racing').hidden = s.phase !== 'race';
  const p = me(); $('go').disabled = !p?.go || (p.h ?? -1) < 0; $('gate').disabled = !p?.gate; showBet(); $('mine').textContent = (p?.h ?? -1) >= 0 ? `あなたは ${p.h + 1}番 ${cars[s.field[p.h].v].name}` : '今回は見送り';
  $('players').replaceChildren(...s.players.map(p => { const li = el('li', p.online ? '' : 'off'), dot = el('i'); dot.style.background = COLORS[p.color]; li.append(dot, el('span', '', p.name + (p.id === net.me ? '（自分）' : ''))); if (s.phase === 'bet') li.append(el('small', '', p.lock ? '決めた' : '考え中')); else if (p.h >= 0) li.append(el('small', '', `${p.h + 1}番`)); li.append(el('b', '', yen(p.cash))); return li; }));
  if (s.phase === 'race' && s.at >= 0 && old?.at < 0) { banner('発車！'); play('bell'); setTimeout(() => banner(''), 900); }
  $('payout').hidden = s.phase !== 'show';
  if (s.phase === 'show' && old?.phase !== 'show') {
    banner(''); const ol = el('ol'); s.order.slice(0, 3).forEach((h, i) => { const li = el('li', i ? '' : 'sum'); li.append(el('span', '', `${i + 1}着　${h + 1}番 ${cars[s.field[h].v].name}`), el('b', '', i ? '' : s.field[h].odds.toFixed(1) + '倍')); ol.append(li); });
    for (const p of [...s.players].sort((a, b) => (b.back - b.bet) - (a.back - a.bet))) { const li = el('li', p.back > p.bet ? 'won' : ''), d = p.back - p.bet; li.append(el('span', '', p.name + (p.h >= 0 ? `（${p.h + 1}番に${yen(p.bet)}）` : '')), el('b', '', p.bet ? (d >= 0 ? '+' : '−') + yen(Math.abs(d)) : '見送り')); ol.append(li); }
    $('payout').replaceChildren(ol); play(p?.back > p?.bet ? 'win' : 'tick');
  }
}
function onMessage(m) {
  if (m.t === 's') { at = m.at; m.r.forEach((q, i) => { if (runners[i]) [runners[i].tx, runners[i].v, runners[i].st] = q; }); }
  else if (m.t === 'fx') {
    if (m.k === 'go') { say(`${nameOf(m.id)}が ${m.h + 1}番を加速！`); play('boost'); } else if (m.k === 'gate') { say(`${nameOf(m.id)}の踏切！ ${m.h + 1}番が停車`); play('gate'); } else if (m.k === 'goal') { say(`${m.h + 1}番がゴール！`); play('win'); }
  }
}
let sayT = 0; const say = t => { banner(t); clearTimeout(sayT); sayT = setTimeout(() => banner(''), 1500); };
const result = s => [...s.players].sort((a, b) => b.cash - a.cash).map((p, i) => { const li = el('li'); li.append(el('b', '', `${i + 1}位`), el('span', '', p.name), el('em', '', yen(p.cash)), el('small', '', `的中 ${p.hits}回　最大の払戻 ${yen(p.top)}`)); li.style.setProperty('--c', COLORS[p.color]); return li; });
document.body.append(Object.assign(el('div'), { id: 'payout', className: 'sheet', hidden: true }));
setup({
  game: 'keiba', title: '電車競馬', max: 8, solo: 'コンピューターと勝負', side: '<div id="clock"></div>',
  lead: '6両のレースを読んで、ゲームのお金を賭ける。5レースでいちばん増やした人の勝ち。',
  how: ['賭けた車両が<b>1着なら倍率ぶん</b>、2着なら半額もどる', '賭けはレースが始まるまで見えない', 'レース中に1回ずつ、<b>加速</b>と<b>踏切</b>（先頭を止める）', '¥1,000を下回ったら、¥1,000まで足してもらえる'],
  pad: '<div id="betting"><div id="field"></div><output id="bet"></output><div id="money"><button type="button">−1000</button><button type="button">+100</button><button type="button">+1000</button><button type="button">全額</button></div><button type="button" id="lock"></button></div><div id="racing"><p id="mine"></p><button type="button" id="go">加速！</button><button type="button" id="gate">踏切</button></div>',
  sounds: { bell() { for (let i = 0; i < 6; i++) tone('square', 1700, 1650, 0.06, 0.09, i * 0.1); }, boost() { tone('sawtooth', 200, 900, 0.14, 0.4); hiss(2000, 0.6, 0.3, 0.4); }, gate() { for (let i = 0; i < 5; i++) tone('triangle', i % 2 ? 700 : 760, 700, 0.2, 0.2, i * 0.2); }, run(v) { hiss(300, 0.8, 0.05 + v * 0.02, 0.06); }, win() { [659, 784, 1047, 1319].forEach((f, i) => tone('triangle', f, f, 0.25, 0.25, i * 0.1)); } },
  state: onState, message: onMessage, result, reset() { clearRace(); $('payout').hidden = true; },
});
[...$('money').children].forEach((b, i) => { b.onclick = () => { const c = Math.floor((me()?.cash ?? 0) / 100) * 100; amount = Math.max(0, Math.min(c, i === 3 ? c : amount + [-1000, 100, 1000][i])); showBet(); play('tick'); }; });
$('lock').onclick = () => { net.send({ t: 'bet', h: sel, y: sel < 0 ? 0 : amount, lock: true }); play('tick'); };
$('go').onclick = () => net.send({ t: 'use', k: 'go' }); $('gate').onclick = () => net.send({ t: 'use', k: 'gate' });
const V = new THREE.Vector3();
function frame(dt, now) {
  const s = net.S, bet = s?.phase === 'bet', tall = innerWidth < innerHeight; if (bet || s?.phase === 'race' && at < 0) at += dt;
  const k = 1 - Math.exp(-dt * 14); let lead = 0; for (const r of runners) { if (r.tx !== undefined && s?.phase !== 'bet') r.x += (r.tx - r.x) * k; r.car.position.x = r.x; lead = Math.max(lead, r.x); r.bar.visible = r.st === 2; r.bar.position.set(r.x + 2.4, 0, r.car.position.z); r.car.rotation.z = r.st === 1 ? 0.06 : 0; }
  camX += ((bet ? 0 : Math.min(lead - (tall ? 1.5 : 3), LEN)) - camX) * Math.min(1, dt * 4);
  const w = bet ? 9 : tall ? 11 : 21, d = Math.max(12, w / 2 / Math.tan(camera.fov * Math.PI / 360) / camera.aspect); camera.position.set(camX, d * 0.42, d); camera.lookAt(camX, 0.4, 0);
  const pad = bet ? $('pad').offsetHeight : 90; camera.setViewOffset(innerWidth, innerHeight, 0, bet ? pad * 0.42 : 0, innerWidth, innerHeight);
  sun.position.set(camX - 6, 16, 12); sun.target.position.set(camX, 0, 0); Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 10, bottom: -10, near: 1, far: 50 }); sun.shadow.camera.updateProjectionMatrix();
  camera.updateMatrixWorld(); runners.forEach(r => { V.set(r.car.position.x + (bet ? -2.4 : 0), bet ? 0.5 : 1.7, r.car.position.z).project(camera); r.tag.style.transform = `translate(${(V.x + 1) / 2 * innerWidth}px,${(1 - V.y) / 2 * innerHeight}px) translate(-50%,-50%)`; r.tag.hidden = Math.abs(V.x) > 1; r.tag.classList.toggle('me', runners[me()?.h] === r); });
  if (s?.phase === 'race' && at < 0) { const n = Math.ceil(-at); banner(`第${s.race}レース　${n}`); if (n !== lastN) { lastN = n; play('tick'); } }
  if (s?.phase === 'race' && at > 0 && now - chug > 160) { chug = now; play('run', 1); }
  const sec = bet ? Math.max(0, Math.ceil(s.time - at)) : ''; if ($('clock').textContent !== String(sec)) { $('clock').textContent = sec; if (sec && sec <= 5) play('tick'); }
}
await carsReady;
