import { THREE, $, el, cars, carsReady, makeCar, box, setup, stage, net, banner, nameOf, play, tone, hiss, pop, COLORS } from './common.js?v=ac36ca4f';

const st = stage({ fov: 26, light: 0xfff4e0, ground: 0xb0552f, frame }), { scene, camera, sun, canvas } = st;

// ───────── 舞台: 転車台の土俵 ─────────
{
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(30, 30, 60, 64), new THREE.MeshStandardMaterial({ color: 0x3a3550, roughness: 0.9 })); disc.position.set(0, -30, -12); disc.receiveShadow = true; scene.add(disc);
  for (let x = -26; x <= 26; x += 1.6) box(0.7, 0.14, 4.4, 0x8a5a3c, x, 0.02, 0, scene);
  for (const z of [-1.5, 1.5]) box(60, 0.24, 0.22, 0xd6dde0, 0, 0.12, z, scene);
}

// ───────── 選手 ─────────
const fighters = new Map(), sparks = [];
let half = 9, at = 0, shake = 0, lastTick = 0;
function make(p) {
  const f = { car: makeCar(p.v), hand: new THREE.Group(), links: [], v: p.v, alive: true, hp: 100, round: net.S.round, tag: el('div', 'tag hp') }, color = COLORS[p.color];
  box(1.1, 0.5, 0.8, color, 0, 0.35, 0, f.hand); box(0.5, 0.4, 0.5, 0x2b2540, 0, -0.05, 0, f.hand);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.1, 8, 24), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 })); ring.position.y = 0.95; f.hand.add(ring);
  for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(make.link ??= new THREE.TorusGeometry(0.15, 0.05, 6, 12), make.steel ??= new THREE.MeshStandardMaterial({ color: 0xc9d2d8, roughness: 0.3, metalness: 0.4 })); m.rotation.y = i % 2 ? Math.PI / 2 : 0; scene.add(m); f.links.push(m); }
  f.tag.append(el('span', '', p.name), el('u')); f.tag.lastChild.append(el('i')); f.tag.style.background = color; if (p.id === net.me) f.tag.classList.add('me');
  document.body.append(f.tag); scene.add(f.car, f.hand); return f;
}
function drop(id) { const f = fighters.get(id); if (f) { scene.remove(f.car, f.hand, ...f.links); f.tag.remove(); fighters.delete(id); } }
const clear = () => { for (const id of [...fighters.keys()]) drop(id); };

function onSnap(m) {
  at = m.at; const s = net.S; if (!s) return;
  for (const [id, alive, hx, hy, x, y, a, hp] of m.p) {
    const p = s.players.find(q => q.id === id); if (!p) continue;
    let f = fighters.get(id);
    if (!f || f.v !== p.v || f.round !== s.round) { drop(id); f = make(p); f.hand.position.set(hx, hy, 0); f.car.position.set(x, y, 0); f.car.rotation.z = a; fighters.set(id, f); }
    Object.assign(f, { alive, hx, hy, x, y, a, hp }); f.tag.lastChild.firstChild.style.width = hp + '%'; f.tag.classList.toggle('low', hp <= 30); f.tag.hidden = !alive;
  }
}
function burst(x, y, n, color) {
  for (let i = 0; i < n; i++) { const m = new THREE.Mesh(burst.g ??= new THREE.BoxGeometry(0.22, 0.22, 0.22), new THREE.MeshBasicMaterial({ color })), a = Math.random() * 6.28, v = 4 + Math.random() * 12; m.position.set(x, y, 0.8); m.userData = { vx: Math.cos(a) * v, vy: Math.sin(a) * v + 3, life: 0.6 }; scene.add(m); sparks.push(m); }
}

// ───────── 表示 ─────────
function onState(s, old) {
  half = s.half;
  $('players').replaceChildren(...s.players.map(p => { const li = el('li', p.online ? '' : 'off'), dot = el('i'); dot.style.background = COLORS[p.color]; li.append(dot, el('span', '', p.name + (p.id === net.me ? '（自分）' : '')), el('b', '', '●'.repeat(p.score) + '○'.repeat(Math.max(0, s.wins - p.score)))); return li; }));
  const mine = s.players.find(p => p.id === net.me), fight = s.phase === 'play' || s.phase === 'pause';
  $('pad').hidden = !fight;
  if (fight) $('mycar').textContent = mine?.alive ? `あなたの車両：${cars[mine.v].name}` : mine && !fighters.has(net.me) && s.phase === 'play' ? '次のラウンドから参加します' : '観戦中';
  if (s.phase === 'play' && s.round !== old?.round) play('start');
  if (s.phase === 'pause') { banner(s.winner ? `${nameOf(s.winner)}の勝ち！` : '相打ち！'); if (old?.phase === 'play') play('win'); }
  else if (!fight) { banner(''); clear(); }
  else if (at >= 0 && old?.phase === 'play' && s.at >= 0 && s.at < 0.2) { banner('はじめ！'); play('go'); setTimeout(() => { if (net.S?.phase === 'play') banner(''); }, 900); }
}
function result(s) {
  return [...s.players].sort((a, b) => (b.id === s.champ) - (a.id === s.champ) || b.score - a.score || b.dealt - a.dealt).map(p => { const li = el('li'); li.append(el('b', '', p.id === s.champ ? '優勝' : `${p.score}勝`), el('span', '', p.name), el('em', '', `${p.kos}両撃破`), el('small', '', `与えた傷 ${p.dealt}　最大の一撃 ${p.max}`)); li.style.setProperty('--c', COLORS[p.color]); return li; });
}
function onMessage(m) {
  if (m.t === 's') return onSnap(m);
  if (m.t !== 'fx') return;
  if (m.k === 'hit') {
    const d = Math.max(m.toA, m.toB); play('hit', Math.min(1, d / 40)); burst(m.x, m.y, 4 + Math.round(d / 4), d > 25 ? 0xffe14a : 0xffffff);
    if (d > 12) shake = Math.max(shake, Math.min(0.9, d / 50));
    if (m.toA) pop(st, fighters.get(m.a)?.x ?? m.x, m.y + 1, '-' + m.toA, m.toA > 25 ? 'big' : 'small'); if (m.toB) pop(st, fighters.get(m.b)?.x ?? m.x, m.y + 1, '-' + m.toB, m.toB > 25 ? 'big' : 'small');
    if ((m.a === net.me && m.toA > 10) || (m.b === net.me && m.toB > 10)) navigator.vibrate?.(60);
  } else if (m.k === 'ko') { const f = fighters.get(m.id); play('ko'); shake = 1; if (f) { burst(f.x, f.y, 26, 0xff5a36); pop(st, f.x, f.y + 1.5, '脱線！', 'bad'); } }
  else if (m.k === 'sudden') { banner('サドンデス！ 傷が2.5倍'); play('event'); }
}

// ───────── 操作: 持ち手を指やマウスについてこさせる ─────────
let tx = 0, ty = 7, dirty = false, sentAt = 0, grab = null;
const keys = new Set(), playing = () => net.S?.phase === 'play' && fighters.get(net.me)?.alive;
const aim = (x, y) => { tx = Math.max(-half, Math.min(half, x)); ty = Math.max(2.6, Math.min(10.5, y)); dirty = true; };
setup({
  game: 'bunmawashi', title: 'ぶんまわし<br>鉄道', max: 6, solo: 'コンピューターと対戦',
  lead: '鎖でつるした電車を振り回して、相手の電車を脱線させる。',
  how: ['持ち手を<b>左右に往復</b>させて勢いをつける', '<b>速く当てたほう</b>が大きな傷を与える', '車両は毎回くじ引き。先に<b>3勝</b>で優勝'],
  pad: '<p id="mycar"></p><p id="keys">マウスか指を動かすと、持ち手がついてくる（矢印キーでも可）</p>',
  sounds: {
    hit(p) { const k = 0.9 + Math.random() * 0.2; tone('sine', 210 * k, 55, 0.2 + 0.6 * p, 0.12 + 0.2 * p); hiss(1700 * k, 1.2, 0.15 + 0.5 * p, 0.07 + 0.08 * p); if (p > 0.4) { tone('square', 980 * k, 620, 0.09, 0.14); tone('triangle', 1420 * k, 1300, 0.12, 0.3); } },
    ko() { tone('sawtooth', 420, 60, 0.22, 0.7); hiss(500, 0.6, 0.7, 0.7); },
    go() { tone('square', 880, 880, 0.12, 0.35); },
    win() { [659, 784, 1047].forEach((f, i) => tone('triangle', f, f, 0.25, 0.25, i * 0.11)); },
    event() { [660, 880, 660, 880].forEach((f, i) => tone('square', f, f, 0.08, 0.14, i * 0.15)); },
  },
  state: onState, message: onMessage, result, reset: clear,
});
canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); const f = fighters.get(net.me), w = st.world(e); grab = e.pointerType === 'mouse' || !f ? null : { x: w.x - f.hx, y: w.y - f.hy }; });   // 指で隠れないよう、触った場所からのずれで動かす
canvas.addEventListener('pointermove', e => { if (!playing() || (e.pointerType !== 'mouse' && !e.buttons)) return; const w = st.world(e); if (grab && e.pointerType !== 'mouse') aim(w.x - grab.x, w.y - grab.y); else aim(w.x, w.y); });
addEventListener('keydown', e => { const k = e.key.toLowerCase(); if (e.target.tagName !== 'INPUT' && /^(arrow(left|right|up|down)|[wasd])$/.test(k)) { if (playing()) e.preventDefault(); keys.add(k); } });
addEventListener('keyup', e => keys.delete(e.key.toLowerCase())); addEventListener('blur', () => keys.clear());

// ───────── 描画 ─────────
const V = new THREE.Vector3();
function frame(dt, now) {
  const f1 = st.fit(half * 2 + 3, 13, -0.8, 56, 84); shake = Math.max(0, shake - dt * 2.6);
  const sx = (Math.random() - 0.5) * shake * 0.7, sy = (Math.random() - 0.5) * shake * 0.7;
  camera.position.set(sx, f1.y + f1.d * 0.05 + sy, f1.d); camera.lookAt(sx, f1.y + sy, 0);
  sun.position.set(-8, 24, 16); sun.target.position.set(0, 4, 0); Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 16, bottom: -16, near: 1, far: 60 });
  const k = 1 - Math.exp(-dt * 30), me = fighters.get(net.me);
  if (playing() && keys.size) { let x = me.hx, y = me.hy; for (const q of keys) { if (/left|^a$/.test(q)) x -= 3; if (/right|^d$/.test(q)) x += 3; if (/up|^w$/.test(q)) y += 3; if (/down|^s$/.test(q)) y -= 3; } aim(x, y); }
  if (dirty && playing() && now - sentAt > 30) { dirty = false; sentAt = now; net.send({ t: 'in', x: tx, y: ty }); }
  if (net.S?.phase === 'play' && at < 0) { const n = Math.ceil(-at); banner(`第${net.S.round}回戦　${n}`); if (n !== lastTick) { lastTick = n; play('tick'); } }
  for (const f of fighters.values()) {
    f.hand.position.x += (f.hx - f.hand.position.x) * k; f.hand.position.y += (f.hy - f.hand.position.y) * k; f.car.position.x += (f.x - f.car.position.x) * k; f.car.position.y += (f.y - f.car.position.y) * k; f.car.rotation.z += (f.a - f.car.rotation.z) * k;
    f.hand.visible = !!f.alive;
    const e = cars[f.v].w / 2 - 0.15, a = f.car.rotation.z; V.set(f.car.position.x + Math.cos(a) * e, f.car.position.y + Math.sin(a) * e, 0);
    f.links.forEach((l, i) => { l.visible = !!f.alive; l.position.lerpVectors(f.hand.position, V, (i + 0.5) / f.links.length); l.rotation.z = Math.atan2(V.y - f.hand.position.y, V.x - f.hand.position.x); });
    const [px, py] = st.screen(f.hand.position.x, f.hand.position.y + 1.6); f.tag.style.transform = `translate(${px}px,${py}px) translate(-50%,-100%)`;
  }
  for (let i = sparks.length - 1; i >= 0; i--) { const s = sparks[i], u = s.userData; u.life -= dt; u.vy -= 26 * dt; s.position.x += u.vx * dt; s.position.y += u.vy * dt; s.rotation.z += dt * 9; if (u.life <= 0) { scene.remove(s); s.material.dispose(); sparks.splice(i, 1); } }
}
await carsReady;
