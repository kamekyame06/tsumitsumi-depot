import { THREE, $, el, cars, carsReady, makeCar, box, setup, stage, net, banner, nameOf, play, tone, hiss, pop, COLORS } from './common.js?v=eb27febe';
import { heft, FLY, G, WALL } from './core.js?v=eb27febe';

const st = stage({ fov: 26, light: 0xfff6ea, ground: 0xa06a4a, frame }), { scene, camera, sun, canvas } = st, TEAM = ['#e8402a', '#2f6bff'], SIZE = 0.52, MAXV = 27;
// ───────── 子ども部屋 ─────────
box(60, 0.6, 14, 0xd8a66b, 0, -0.3, 0, scene); for (const [s, c] of [[-1, 0xffb3a3], [1, 0xa9c8ff]]) box(10.6, 0.06, 5, c, s * 6.2, 0.03, 0, scene);
[0xffc21a, 0x1fb36b, 0xe8402a, 0x2f7bff].forEach((c, i) => box(1.3, WALL / 4 - 0.03, 2.4, c, 0, WALL / 4 * (i + 0.5), 0, scene));

const men = new Map(), shots = new Map(), bits = [];
let at = 0, dir = 0, aim = null, shake = 0, lastN = 0;
const me = () => net.S?.players.find(p => p.id === net.me), on = () => net.S?.phase === 'play' && at >= 0;
const clay = c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 });
function man(p) {
  const o = new THREE.Group(), body = new THREE.Mesh(man.b ??= new THREE.CylinderGeometry(0.42, 0.62, 1.5, 16), clay(TEAM[p.team])), head = new THREE.Mesh(man.h ??= new THREE.SphereGeometry(0.62, 20, 16), clay(0xffd9b0)), cap = new THREE.Mesh(man.c ??= new THREE.SphereGeometry(0.66, 20, 10, 0, 6.3, 0, 1.35), clay(COLORS[p.color])), s = p.team ? -1 : 1, hand = new THREE.Group();
  body.position.y = 0.8; head.position.y = 2.1; cap.position.y = 2.16; box(0.5, 0.1, 0.8, COLORS[p.color], s * 0.6, 2.35, 0, o); for (const z of [-0.2, 0.2]) box(0.08, 0.2, 0.12, 0x222222, s * 0.58, 2.1, z, o); hand.position.set(s * 0.3, 3.1, 0.2);
  for (const m of [body, head, cap]) m.castShadow = true; const net_ = new THREE.Mesh(man.r ??= new THREE.TorusGeometry(1.3, 0.09, 8, 28), new THREE.MeshBasicMaterial({ color: 0x35e08a })); net_.position.y = 1.6; net_.visible = false; o.add(body, head, cap, hand, net_); const tag = el('div', 'tag' + (p.id === net.me ? ' me' : ''), p.name); tag.style.background = TEAM[p.team]; document.body.append(tag); scene.add(o);
  return { o, hand, ring: net_, tag, team: p.team, color: p.color, hv: -2, x: 0, stun: 0 };
}
function clearAll() { for (const m of men.values()) { scene.remove(m.o); m.tag.remove(); } men.clear(); for (const s of shots.values()) scene.remove(s.o); shots.clear(); aim = null; dots.visible = false; }
const dots = new THREE.Group(); for (let i = 0; i < 14; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.17 - i * 0.007, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 - i * 0.05 })); dots.add(m); } dots.visible = false; scene.add(dots);
function burst(x, y, n, color) { for (let i = 0; i < n; i++) { const m = new THREE.Mesh(burst.g ??= new THREE.BoxGeometry(0.2, 0.2, 0.2), new THREE.MeshBasicMaterial({ color })), a = Math.random() * 6.28, v = 3 + Math.random() * 9; m.position.set(x, y, 0.8); m.userData = { vx: Math.cos(a) * v, vy: Math.sin(a) * v + 3, life: 0.6 }; scene.add(m); bits.push(m); } }

function onSnap(m) {
  at = m.at; const s = net.S; if (s?.phase !== 'play') return; const tot = [0, 0];
  for (const [id, x, hv, hf, stun, guard, cool, score, d] of m.p) {
    const p = s.players.find(q => q.id === id); if (!p) continue; let k = men.get(id); if (!k || k.team !== p.team) { if (k) { scene.remove(k.o); k.tag.remove(); } k = man(p); k.x = x; men.set(id, k); } tot[p.team] += score; p.score = score;
    if (k.hv !== hv || k.hf !== hf) { k.hand.clear(); if (hv >= 0) { const c = makeCar(hv, { forward: true, size: SIZE, gold: !!(hf & 1) }); c.rotation.y = p.team ? Math.PI : 0; k.hand.add(c); } k.hv = hv; k.hf = hf; } Object.assign(k, { tx: x, stun, guard, d });
    if (id === net.me) { $('mycar').textContent = hv < 0 ? (stun ? '目が回っている…' : '次の電車を用意中…') : `${hf & 1 ? '金の' : ''}${cars[hv].name}　${['軽い・10点', '15点', '重い・25点'][heft(cars[hv])]}${hf & 2 ? '　投げ返し2倍' : ''}`; $('catch').classList.toggle('off', cool > 0); if (stun) aim = null; }
  }
  for (const id of [...men.keys()]) if (!m.p.some(q => q[0] === id)) { const k = men.get(id); scene.remove(k.o); k.tag.remove(); men.delete(id); }
  const seen = new Set(); for (const [id, v, gold, x, y, a, live] of m.s) { seen.add(id); let q = shots.get(id); if (!q) { q = { o: makeCar(v, { forward: true, size: SIZE, gold: !!gold }) }; q.o.position.set(x, y, 0); q.o.rotation.z = a; scene.add(q.o); shots.set(id, q); } Object.assign(q, { x, y, a, live }); } for (const [id, q] of shots) if (!seen.has(id)) { scene.remove(q.o); shots.delete(id); }
  $('red').textContent = tot[0]; $('blue').textContent = tot[1]; list(s);
}
function list(s) { $('players').replaceChildren(...[...s.players].sort((a, b) => a.team - b.team || b.score - a.score).map(p => { const li = el('li', p.online ? '' : 'off'), dot = el('i'); dot.style.background = s.phase === 'play' ? TEAM[p.team] : COLORS[p.color]; li.append(dot, el('span', '', p.name + (p.id === net.me ? '（自分）' : ''))); if (s.phase === 'play') li.append(el('b', '', p.score)); return li; })); }
function onState(s, old) {
  at = s.at; const live = s.phase === 'play'; if (!live) { clearAll(); banner(''); } $('pad').hidden = $('board').hidden = !live; list(s);
  if (live && s.at >= 0 && old?.phase === 'play' && old.at < 0) { say('投げろ！'); play('go'); }
}
let sayT = 0; const say = t => { banner(t); clearTimeout(sayT); sayT = setTimeout(() => banner(''), 1300); };
function onMessage(m) {
  if (m.t === 's') return onSnap(m); if (m.t !== 'fx') return;
  if (m.k === 'throw') play('throw'); else if (m.k === 'wall' || m.k === 'land') play('land'); else if (m.k === 'rush') { say('残り20秒 点が2倍！'); play('event'); }
  else if (m.k === 'clash') { play('clash'); burst(m.x, m.y, 14, 0xffe14a); pop(st, m.x, m.y, '相殺！', 'small'); }
  else if (m.k === 'catch') { play('catch'); pop(st, m.x, 3.6, 'キャッチ！ +10', m.id === net.me ? 'big' : 'small'); }
  else if (m.k === 'hit') { play('hit', m.n); burst(m.x, 1.8, 16, 0xffffff); pop(st, m.x, 3.6, `${m.head ? '頭に命中 ' : ''}+${m.n}`, m.by === net.me ? 'big' : m.id === net.me ? 'bad' : 'small'); if (m.id === net.me) { shake = 1; navigator.vibrate?.(100); } }
}
const result = s => { const w = s.totals[0] === s.totals[1] ? -1 : s.totals[0] > s.totals[1] ? 0 : 1, head = el('li'); head.append(el('b', '', w < 0 ? '引き分け' : ['赤組', '青組'][w] + 'の勝ち'), el('span'), el('em', '', `${s.totals[0]} 対 ${s.totals[1]}`)); head.style.setProperty('--c', w < 0 ? '#999' : TEAM[w]); return [head, ...[...s.players].sort((a, b) => b.score - a.score).map(p => { const li = el('li'); li.append(el('b', '', ['赤', '青'][p.team]), el('span', '', p.name), el('em', '', `${p.score}点`), el('small', '', `命中 ${p.hits}　キャッチ ${p.catches}　くらった ${p.hurt}`)); li.style.setProperty('--c', TEAM[p.team]); return li; })]; };
setup({
  game: 'nage', title: '投げ電車<br>合戦', max: 8, solo: 'コンピューターと対戦', side: '<div id="clock"></div>',
  lead: '赤組と青組に分かれて、壁ごしに電車を投げ合う90秒。',
  how: ['画面を<b>引っぱって、はなす</b>と投げる', '重い電車は遅いが高得点。<b>頭は2倍</b>、金は3倍', '当たる直前に<b>キャッチ</b>すると奪える。投げ返しは2倍', '空中でぶつかると相殺。最後の20秒は点が2倍'],
  pad: '<p id="mycar"></p><button type="button" id="left" aria-label="左へ">◀</button><button type="button" id="right" aria-label="右へ">▶</button><button type="button" id="catch">キャッチ</button><p id="keys">A・D か ←→: 動く　マウスで引っぱってはなす: 投げる　スペース: キャッチ</p>',
  sounds: { throw() { hiss(1200, 0.6, 0.25, 0.18); }, land() { tone('sine', 160, 70, 0.15, 0.08); }, clash() { tone('square', 900, 500, 0.12, 0.15); hiss(2400, 1, 0.4, 0.12); }, catch() { [880, 1175, 1568].forEach((f, i) => tone('triangle', f, f, 0.2, 0.1, i * 0.06)); }, hit(n) { tone('sine', 260, 60, 0.6, 0.2); hiss(1500, 1, 0.5, 0.1); if (n > 40) tone('square', 1200, 700, 0.12, 0.3); }, go() { tone('square', 880, 880, 0.12, 0.35); }, event() { [660, 880, 660, 880].forEach((f, i) => tone('square', f, f, 0.08, 0.14, i * 0.15)); } },
  state: onState, message: onMessage, result, reset() { clearAll(); $('board').hidden = true; },
});
const bd = el('div'); bd.id = 'board'; bd.hidden = true; bd.innerHTML = '<b id="red">0</b><b id="blue">0</b>'; document.body.append(bd);
const keys = new Set(), press = { l: false, r: false }; let sentDir = 0;
const move = () => { dir = (press.r || keys.has('r') ? 1 : 0) - (press.l || keys.has('l') ? 1 : 0); if (dir !== sentDir) { sentDir = dir; net.send({ t: 'in', d: dir }); } };
for (const [id, k] of [['left', 'l'], ['right', 'r']]) { const b = $(id); b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); press[k] = true; move(); }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, () => { press[k] = false; move(); }); b.addEventListener('contextmenu', e => e.preventDefault()); }
const grab = () => net.send({ t: 'catch' }); $('catch').addEventListener('pointerdown', grab);
const KEY = { ArrowLeft: 'l', a: 'l', ArrowRight: 'r', d: 'r' }; addEventListener('keydown', e => { if (e.target.tagName === 'INPUT') return; if (KEY[e.key]) { keys.add(KEY[e.key]); move(); } else if (e.key === ' ' && on()) { e.preventDefault(); if (!e.repeat) grab(); } }); addEventListener('keyup', e => { if (KEY[e.key]) { keys.delete(KEY[e.key]); move(); } }); addEventListener('blur', () => { keys.clear(); press.l = press.r = false; move(); });
const pull = e => { const k = MAXV / Math.min(170, innerWidth * 0.36), x = (aim.x0 - e.clientX) * k, y = (e.clientY - aim.y0) * k, l = Math.hypot(x, y), c = l > MAXV ? MAXV / l : 1; aim.vx = x * c; aim.vy = y * c; };
canvas.addEventListener('pointerdown', e => { if (e.button || !on()) return; canvas.setPointerCapture(e.pointerId); aim = { x0: e.clientX, y0: e.clientY, vx: 0, vy: 0 }; });
canvas.addEventListener('pointermove', e => { if (aim) pull(e); });
canvas.addEventListener('pointerup', e => { if (aim) { pull(e); if (Math.hypot(aim.vx, aim.vy) > 4) net.send({ t: 'throw', x: aim.vx, y: aim.vy }); } aim = null; }); canvas.addEventListener('pointercancel', () => { aim = null; });

function frame(dt, now) {
  const f = st.fit(23.5, 11.5, -0.6, 70, 150), s = net.S; shake = Math.max(0, shake - dt * 3); const sx = (Math.random() - 0.5) * shake * 0.6; camera.position.set(sx, f.y + f.d * 0.09, f.d); camera.lookAt(sx, f.y, 0);
  sun.position.set(-9, 26, 16); sun.target.position.set(0, 3, 0); Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 18, bottom: -14, near: 1, far: 70 });
  if (s?.phase === 'play' && at < 0) { at += dt; const n = Math.ceil(-at); if (n > 0) { banner(`${me()?.team ? '青組' : '赤組'}です　${n}`); if (n !== lastN) { lastN = n; play('tick'); } } }
  const k = 1 - Math.exp(-dt * 22), sec = s?.phase === 'play' && at >= 0 ? Math.max(0, Math.ceil(s.time - at)) : ''; if ($('clock').textContent !== String(sec)) { $('clock').textContent = sec; if (sec && sec <= 5) play('tick'); } document.body.classList.toggle('rush', sec !== '' && sec <= 20);
  for (const m of men.values()) { m.x += (m.tx - m.x) * k; m.o.position.set(m.x, Math.abs(Math.sin(now / 70)) * (m.d ? 0.16 : 0), 0); m.o.rotation.z = m.stun > 0 ? Math.sin(now / 60) * 0.35 : 0; m.ring.visible = m.guard > 0; m.ring.lookAt(camera.position); const [px, py] = st.screen(m.x, -0.5); m.tag.style.transform = `translate(${px}px,${py}px) translate(-50%,0)`; }
  for (const q of shots.values()) { q.o.position.x += (q.x - q.o.position.x) * k; q.o.position.y += (q.y - q.o.position.y) * k; q.o.rotation.z += (q.a - q.o.rotation.z) * k; }
  const m = men.get(net.me); dots.visible = !!(aim && m && m.hv >= 0 && Math.hypot(aim.vx, aim.vy) > 4); if (dots.visible) { const h = FLY[heft(cars[m.hv])]; dots.children.forEach((d, i) => { const t = (i + 1) * 0.055; d.position.set(m.x + (m.team ? -0.4 : 0.4) + aim.vx * h * t, 2.6 + aim.vy * h * t - G * t * t / 2, 0.4); }); }
  for (let i = bits.length - 1; i >= 0; i--) { const b = bits[i], u = b.userData; u.life -= dt; u.vy -= 26 * dt; b.position.x += u.vx * dt; b.position.y += u.vy * dt; if (u.life <= 0) { scene.remove(b); b.material.dispose(); bits.splice(i, 1); } }
}
await carsReady;
