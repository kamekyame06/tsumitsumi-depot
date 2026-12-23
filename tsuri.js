import { THREE, $, el, cars, carsReady, makeCar, box, setup, stage, net, banner, nameOf, play, tone, hiss, pop, COLORS } from './common.js?v=eb27febe';

const K = 0.6, HALF = 8, TOP = 1.2, BOTTOM = -13.6;
const EVENTS = { reverse: '全線 逆走！', dark: '停電！', gold: '金の車両が来た！', boots: '長ぐつ大量発生！', rush: '終電ラッシュ！ 点が2倍' };

const st = stage({ fov: 26, light: 0xdffcff, ground: 0x2f6f86, frame });
const { scene, camera, sun, canvas } = st;

// ───────── 舞台 ─────────
const surface = [];
{
  const back = new THREE.PlaneGeometry(160, 60, 1, 6), c = [], hi = new THREE.Color(0x35c3c9), lo = new THREE.Color(0x0a3566);
  for (let i = 0; i < back.attributes.position.count; i++) { const y = back.attributes.position.getY(i); hi.clone().lerp(lo, Math.min(1, (30 - y) / 34)).toArray(c, i * 3); }
  back.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  const m = new THREE.Mesh(back, new THREE.MeshBasicMaterial({ vertexColors: true })); m.position.set(0, -30.1, -9); scene.add(m);
  for (const [z, color, o] of [[-6, 0x7fe6e2, 0.5], [2.2, 0xd6fffb, 0.38]]) {   // 波
    const g = new THREE.PlaneGeometry(90, 0.5, 120, 1), w = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: o, depthWrite: false }));
    w.position.set(0, 0, z); scene.add(w); surface.push(w);
  }
  box(160, 60, 14, 0xd9b36c, 0, BOTTOM - 30.2, -3, scene);   // 底には沈んだ線路
  for (let x = -40; x <= 40; x += 1.3) box(0.5, 0.16, 3, 0x6b4a34, x, BOTTOM - 0.15, -3, scene);
  for (const z of [-3.9, -2.1]) box(160, 0.2, 0.18, 0x9fb1b8, 0, BOTTOM, z, scene);
  for (const [x, h, c1] of [[-7.4, 3.4, 0xff5a36], [6.6, 2.5, 0xffc21a]]) {   // 沈んだ信号機
    box(0.2, h, 0.2, 0x37525e, x, BOTTOM + h / 2, -5, scene); box(0.7, 1.3, 0.4, 0x1d3440, x, BOTTOM + h, -5, scene);
    const l = new THREE.Mesh(new THREE.CircleGeometry(0.2, 20), new THREE.MeshBasicMaterial({ color: c1 })); l.position.set(x, BOTTOM + h + 0.3, -4.78); scene.add(l);
  }
}
function boot() {
  const g = new THREE.Group(); box(0.42, 0.85, 0.42, 0x3f9b4b, -0.18, 0.12, 0, g); box(0.9, 0.36, 0.44, 0x3f9b4b, 0.08, -0.32, 0, g); box(0.96, 0.12, 0.5, 0xf4efe2, 0.08, -0.52, 0, g); box(0.5, 0.12, 0.5, 0xf4efe2, -0.18, 0.56, 0, g);
  return g;
}
const model = (v, gold) => { if (v < 0) { const o = new THREE.Group(); o.userData.turn = boot(); o.add(o.userData.turn); return o; } return makeCar(v, { gold: !!gold, size: K }); };

// ───────── 泡 ─────────
const bubbles = Array.from({ length: 46 }, () => { const m = new THREE.Mesh(bubbles0(), new THREE.MeshBasicMaterial({ color: 0xdffcff, transparent: true, opacity: 0.45 })); m.position.set((Math.random() - 0.5) * 24, BOTTOM + Math.random() * 13, -2 + Math.random() * 3); m.scale.setScalar(0.04 + Math.random() * 0.1); scene.add(m); return m; });
function bubbles0() { return bubbles0.g ??= new THREE.SphereGeometry(1, 8, 6); }

// ───────── 泳ぐ車両と釣り人 ─────────
const fish = new Map(), rods = new Map();
let at = 0, endAt = 0, lastTick = 0;
function makeRod(p) {
  const o = { root: new THREE.Group(), cart: new THREE.Group(), magnet: new THREE.Group(), load: [], sig: '', tag: el('div', 'tag', p.name) }, color = COLORS[p.color];
  o.root.add(o.cart, o.magnet); scene.add(o.root);
  box(1.5, 0.45, 1, color, 0, 2.05, 0, o.cart); box(0.5, 0.7, 0.5, 0xfff7e2, -0.35, 2.6, 0, o.cart); box(0.62, 0.16, 0.62, color, -0.35, 3, 0, o.cart); box(1.7, 0.16, 1.1, 0x23424f, 0, 1.76, 0, o.cart);
  o.line = box(0.05, 1, 0.05, 0xfffbe8, 0, 0, 0, o.root); o.line.material = new THREE.MeshBasicMaterial({ color: 0xfffbe8 });
  const u = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.11, 10, 18, Math.PI), new THREE.MeshStandardMaterial({ color, roughness: 0.4 })); o.magnet.add(u);
  for (const s of [-1, 1]) { box(0.22, 0.2, 0.22, color, s * 0.26, -0.1, 0, o.magnet); box(0.22, 0.16, 0.22, 0xf1f4f5, s * 0.26, -0.27, 0, o.magnet); }
  if (p.id === net.me) o.tag.classList.add('me'); o.tag.style.background = color; document.body.append(o.tag);
  o.x = 0; o.y = TOP; o.ten = 0; o.surge = 0; o.st = 'idle';
  return o;
}
function dropRod(id) { const r = rods.get(id); if (r) { scene.remove(r.root); r.tag.remove(); rods.delete(id); } }

function onSnap(m) {
  at = m.at; endAt = performance.now() + ((net.S?.time ?? 90) - m.at) * 1000;
  const seen = new Set();
  for (const [id, v, x, y, vx, gold] of m.c) {
    seen.add(id); let f = fish.get(id);
    if (!f) { f = { o: model(v, gold), v, seed: id * 1.7 }; f.o.position.set(x, y, 0); f.o.userData.turn.rotation.y = vx > 0 ? 0 : Math.PI; scene.add(f.o); fish.set(id, f); }
    f.x = x; f.y = y; f.vx = vx; f.t = performance.now();
  }
  for (const [id, f] of fish) if (!seen.has(id)) { scene.remove(f.o); fish.delete(id); }
  const on = new Set();
  for (const [id, x, y, s, ten, surge, load] of m.p) {
    on.add(id); const p = net.S?.players.find(q => q.id === id); if (!p) continue;
    let r = rods.get(id); if (!r) { r = makeRod(p); r.x = x; r.y = y; rods.set(id, r); if (id === net.me && !touched) tx = x; }
    if (id === net.me && surge && !r.surge) { play('surge'); navigator.vibrate?.(80); }
    r.tox = x; r.toy = y; r.st = s; r.ten = ten; r.surge = surge;
    const sig = JSON.stringify(load);
    if (sig !== r.sig) { r.sig = sig; for (const c of r.load) r.root.remove(c); r.load = load.map(([v, g], i) => { const c = model(v, g); c.userData.turn.rotation.y = i % 2 ? Math.PI : 0; c.position.y = r.y - 0.75 - i * 0.95; r.root.add(c); return c; }); }
  }
  for (const id of [...rods.keys()]) if (!on.has(id)) dropRod(id);
  showPad();
}

// ───────── 表示 ─────────
const rank = s => [...s.players].sort((a, b) => b.score - a.score);
function onState(s, old) {
  $('players').replaceChildren(...rank(s).map(p => { const li = el('li', p.online ? '' : 'off'), dot = el('i'); dot.style.background = COLORS[p.color]; li.append(dot, el('span', '', p.name + (p.id === net.me ? '（自分）' : '')), el('b', '', p.score)); return li; }));
  if (s.phase === 'play' && old?.phase !== 'play') { touched = false; for (const id of [...rods.keys()]) dropRod(id); }
  $('dark').hidden = s.event !== 'dark';
  if (s.event && s.event !== old?.event) { play(s.event === 'rush' ? 'rush' : 'event'); }
  banner(s.phase !== 'play' ? '' : s.event ? EVENTS[s.event] : '');
  document.body.classList.toggle('rush', s.event === 'rush');
  $('pad').hidden = s.phase !== 'play';
  if (s.phase !== 'play') { $('clock').textContent = ''; for (const id of [...rods.keys()]) if (s.phase === 'lobby') dropRod(id); }
}
function title(s, p) {   // 点とは別の、どうでもいい称号
  const top = k => p[k] > 0 && s.players.every(q => q === p || q[k] < p[k]);
  return top('steals') ? `横取り王（${p.steals}両）` : top('boots') ? `長ぐつコレクター（${p.boots}足）` : top('snaps') ? `糸切り職人（${p.snaps}回）` : top('chain') ? `連結の達人（${p.chain}両）` : p.score ? '' : '釣れない人';
}
function result(s) {
  return rank(s).map((p, i) => { const li = el('li'), solo = s.players.length < 2; li.append(el('b', '', solo ? '★' : `${rank(s).findIndex(q => q.score === p.score) + 1}位`), el('span', '', p.name), el('em', '', `${p.score}点`), el('small', '', solo ? `最高 ${s.best}点` : [p.wins ? `${p.wins}勝` : '', title(s, p)].filter(Boolean).join('　'))); li.style.setProperty('--c', COLORS[p.color]); return li; });
}
function onMessage(m) {
  if (m.t === 's') return onSnap(m);
  if (m.t !== 'fx') return;
  const r = rods.get(m.id), mine = m.id === net.me, y = r ? Math.min(r.y, 0) : 0, say = (t, c) => r && pop(st, r.x, y, t, c);
  if (m.k === 'cast') { if (mine) play('cast'); }
  else if (m.k === 'hook') { if (mine) { play('hook'); say(m.v < 0 ? '長ぐつ…' : cars[m.v].name, 'small'); } }
  else if (m.k === 'chain') { say(`${m.n}連結！`, 'small'); if (mine) play('chain', m.n); }
  else if (m.k === 'snap') { say('プチッ！', 'bad'); if (mine) { play('snap'); navigator.vibrate?.(200); } }
  else if (m.k === 'steal') { say('横取り！', 'bad'); if (mine || m.from === net.me) play('steal'); }
  else if (m.k === 'land') { say(`${m.pts >= 0 ? '+' : ''}${m.pts}${m.n > 1 ? ` ${m.n}両連結` : ''}`, m.pts < 0 ? 'bad' : m.pts >= 1000 ? 'big' : ''); if (mine) play(m.pts < 0 ? 'boot' : 'land', m.pts); }
}
function showPad() {
  const r = rods.get(net.me), b = $('act'); if (!r) return;
  const text = r.surge ? 'はなせ！' : { idle: '落とす', fall: '引き上げる', reel: '…', hook: '長押しで巻く', stun: '糸が切れた' }[r.st];
  if (b.textContent !== text) b.textContent = text;
  b.classList.toggle('warn', !!r.surge); $('tension').firstElementChild.style.transform = `scaleX(${r.ten})`; $('tension').classList.toggle('hot', r.ten > 0.7);
}

// ───────── 操作 ─────────
let tx = 0, hold = false, touched = false, dirty = false, sentAt = 0;
const keys = new Set(), playing = () => net.S?.phase === 'play';
const push = () => { dirty = false; sentAt = performance.now(); net.send({ t: 'in', x: tx, h: hold ? 1 : 0 }); };
const aim = x => { tx = Math.max(-HALF, Math.min(HALF, x)); touched = true; dirty = true; };
const setHold = h => { if (hold !== h && (playing() || !h)) { hold = h; push(); $('act')?.classList.toggle('down', h); } };

setup({
  game: 'tsuri', title: 'ガタゴト<br>釣り堀', max: 8, solo: 'ひとりで練習',
  lead: '池を泳ぐ電車を磁石で釣る、90秒の早い者勝ち。',
  how: ['巻き上げ中にほかの電車へ当てると<b>連結</b>。両数が多いほど高得点', '電車が暴れたら<b>指をはなす</b>。引きすぎると糸が切れる', '人がつった電車に磁石を当てると<b>横取り</b>'],
  side: '<b id="clock"></b>',
  pad: '<div id="tension"><i></i></div><button id="act" type="button">落とす</button><p id="keys">マウスで左右、クリックかスペース長押しで巻く</p>',
  sounds: {
    cast() { tone('sine', 700, 180, 0.2, 0.25); hiss(700, 1, 0.3, 0.2, 0.05); },
    hook() { tone('square', 300, 620, 0.12, 0.08); hiss(2500, 2, 0.3, 0.05); },
    chain(n) { tone('triangle', 420 + n * 90, 460 + n * 90, 0.3, 0.16); hiss(1800, 2, 0.4, 0.06); },
    surge() { tone('sawtooth', 190, 240, 0.12, 0.16); tone('sawtooth', 190, 240, 0.12, 0.16, 0.2); },
    snap() { tone('square', 1800, 200, 0.16, 0.12); hiss(900, 0.8, 0.5, 0.35); },
    steal() { [880, 740, 988].forEach((f, i) => tone('square', f, f, 0.1, 0.1, i * 0.08)); },
    land(p) { const n = Math.min(6, 2 + Math.floor(p / 400)); for (let i = 0; i < n; i++) tone('triangle', 523 * 2 ** (i * 2 / 12), 523 * 2 ** (i * 2 / 12), 0.24, 0.16, i * 0.07); },
    boot() { tone('triangle', 260, 120, 0.3, 0.4); },
    event() { [660, 880, 660, 880].forEach((f, i) => tone('square', f, f, 0.08, 0.14, i * 0.15)); },
    rush() { for (let i = 0; i < 6; i++) tone('square', i % 2 ? 988 : 784, i % 2 ? 988 : 784, 0.09, 0.12, i * 0.12); },
  },
  state: onState, message: onMessage, result,
  reset() { for (const id of [...rods.keys()]) dropRod(id); for (const f of fish.values()) scene.remove(f.o); fish.clear(); $('dark').hidden = true; },
});
const act = $('act');
act.addEventListener('pointerdown', e => { if (e.button) return; act.setPointerCapture(e.pointerId); setHold(true); });
for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) act.addEventListener(n, () => setHold(false));
act.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('pointerdown', e => { if (!playing()) return; aim(st.world(e).x); canvas.setPointerCapture(e.pointerId); if (e.pointerType === 'mouse' && !e.button) setHold(true); });
canvas.addEventListener('pointermove', e => { if (playing() && (e.pointerType === 'mouse' || e.buttons)) aim(st.world(e).x); });
for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, e => { if (e.pointerType === 'mouse') setHold(false); });
addEventListener('keydown', e => { if (e.target.tagName === 'INPUT' || !playing()) return; const k = e.key.toLowerCase(); if (k === ' ' || k === 'enter') { e.preventDefault(); if (!e.repeat) setHold(true); } else if (/^(arrowleft|arrowright|a|d)$/.test(k)) { e.preventDefault(); keys.add(k); } });
addEventListener('keyup', e => { const k = e.key.toLowerCase(); keys.delete(k); if (k === ' ' || k === 'enter') setHold(false); });
addEventListener('blur', () => { keys.clear(); setHold(false); });

// ───────── 描画 ─────────
function frame(dt, now) {
  const f1 = st.fit(HALF * 2 + 2.4, 4.1, BOTTOM - 0.6, 64, 128); camera.position.set(0, f1.y + f1.d * 0.03, f1.d); camera.lookAt(0, f1.y, 0);
  sun.position.set(-6, 16, 14); sun.target.position.set(0, -5, 0); Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 14, bottom: -14, near: 1, far: 50 });
  const k = 1 - Math.exp(-dt * 18), fast = net.S?.event === 'rush' ? 1.35 : 1;
  for (const w of surface) { const p = w.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setY(i, (i < p.count / 2 ? 0.16 : -0.3) + Math.sin(x * 1.1 + now * 0.002 + w.position.z) * 0.12); } p.needsUpdate = true; }
  for (const b of bubbles) { b.position.y += dt * (0.8 + b.scale.x * 6); b.position.x += Math.sin(now * 0.002 + b.scale.x * 90) * dt * 0.3; if (b.position.y > -0.2) b.position.set((Math.random() - 0.5) * 24, BOTTOM, b.position.z); }
  for (const f of fish.values()) {   // 魚のように体をくねらせる
    const x = f.x + f.vx * fast * Math.min(0.25, (now - f.t) / 1000), o = f.o, w = now * 0.004 * (1 + Math.abs(f.vx) * 0.25) + f.seed;
    o.position.x += (x - o.position.x) * k; o.position.y += (f.y + Math.sin(w * 0.5) * 0.08 - o.position.y) * k;
    const to = (f.vx > 0 ? 0 : Math.PI) + Math.sin(w) * 0.28; o.userData.turn.rotation.y += (to - o.userData.turn.rotation.y) * k; o.rotation.z = Math.sin(w * 0.7) * 0.06;
  }
  if (playing()) {
    for (const key of keys) aim(tx + (/left|^a$/.test(key) ? -1 : 1) * 13 * dt);
    if (dirty && now - sentAt > 45) push();
    const left = (endAt - now) / 1000, sec = Math.ceil(left);
    $('clock').textContent = at < 0 ? '' : Math.max(0, sec);
    if (at < 0) banner(`よーい… ${Math.ceil(-at)}`);
    if (sec !== lastTick) { lastTick = sec; if (sec > 0 && sec <= 10) play('tick'); }
  }
  for (const [id, r] of rods) {
    r.x += (r.tox - r.x) * k; r.y += (r.toy - r.y) * k;
    const shake = r.surge ? Math.sin(now * 0.07) * 0.16 : 0;
    r.cart.position.set(r.x, Math.sin(now * 0.002 + r.x) * 0.06, 0); r.magnet.position.set(r.x + shake * 0.5, r.y, 0);
    r.line.position.set(r.x, (2.1 + r.y) / 2, 0); r.line.scale.y = Math.max(0.1, 2.1 - r.y);
    r.line.material.color.setHSL(0.12 - 0.12 * r.ten, 1, 0.95 - 0.4 * r.ten);
    r.load.forEach((c, i) => { c.position.x = r.x + shake * (1 + i * 0.4); c.position.y = r.y - 0.75 - i * 0.95; c.rotation.z = Math.sin(now * 0.003 + i) * 0.05 + shake * 0.7; });
    const [px, py] = st.screen(r.x, 3.35); r.tag.style.transform = `translate(${px}px,${py}px) translate(-50%,-100%)`;
    if (id === net.me && !$('dark').hidden) { const [dx, dy] = st.screen(r.x, r.y - 0.6); $('dark').style.background = `radial-gradient(circle at ${dx}px ${dy}px,#04101c00 70px,#04101cf2 170px)`; }
  }
}
await carsReady;
