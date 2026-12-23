import * as THREE from 'three';

const $ = id => document.getElementById(id);
const STEP = Math.PI / 12, LIMIT = 6;
const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };

// ───────── 舞台 ─────────
const canvas = $('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(32, 1, 0.1, 300);
scene.add(new THREE.HemisphereLight(0xffe6d0, 0x6a4a70, 2.1));
const sun = new THREE.DirectionalLight(0xffd9a8, 2.6);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 14, bottom: -12, near: 1, far: 60 });
scene.add(sun, sun.target);

const box = (w, h, d, color, x, y, z, parent = scene) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color, roughness: 0.85 }));
  m.position.set(x, y, z); m.receiveShadow = true; parent.add(m); return m;
};
{ // ホーム（x: ±4.2 が当たり判定と同じ幅）
  box(8.4, 0.24, 3.4, 0xf3e3c3, 0, -0.12, 0);
  box(8.4, 0.06, 0.28, 0xf2b61f, 0, -0.029, 1.25);
  box(8.4, 0.76, 3.0, 0x1d6b70, 0, -0.62, 0);
  for (const x of [-2.7, 0, 2.7]) { box(0.7, 14, 1.6, 0x2a4f5c, x, -8, 0); box(1.5, 0.4, 2.4, 0x1d6b70, x, -1.2, 0); }
  // 遠くの山と街。影は落とさない
  const flat = (pts, color, z) => {
    const m = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(pts.map(p => new THREE.Vector2(...p)))), new THREE.MeshBasicMaterial({ color }));
    m.position.z = z; scene.add(m);
  };
  const ridge = (seed, amp, base) => { const p = [[-90, -60]]; for (let x = -90; x <= 90; x += 3) p.push([x, base + amp * (Math.sin(x * 0.07 + seed) + 0.5 * Math.sin(x * 0.19 + seed * 2.3))]); p.push([90, -60]); return p; };
  flat(ridge(1, 4, -1), 0xc9688a, -60);
  flat(ridge(4, 3, -6), 0x8d4c7c, -48);
  const town = [[-70, -60]]; let s = 7;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let x = -70; x < 70;) { const w = 2 + rnd() * 4, h = -13 + rnd() * 6; town.push([x, h], [x + w, h]); x += w; }
  town.push([70, -60]);
  flat(town, 0x55345f, -36);
}

// ───────── 車両 ─────────
// 公開ページから開いたとき（# のあとに中継の住所があるとき）は、車両データも手元のサーバーから読む
const BASE = (h => h ? `https://${h[1]}/` : '')(/^#([a-z0-9-]+\.trycloudflare\.com)/i.exec(location.hash));
let cars = [], scale = 30;
const geos = new Map();
const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.02 });
// 透明・金色の仕上げは id で見分ける（車両データには色しか入っていない）
const clearPaint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12, transparent: true, opacity: 0.5 }), metalPaint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, metalness: 0.35, emissive: 0x3a2400 });
const paintOf = v => /_Clear/.test(cars[v].id) ? clearPaint : /_Gold/.test(cars[v].id) ? metalPaint : paint;
function geometry(v) {
  if (!geos.has(v)) geos.set(v, fetch(`${BASE}cars/${cars[v].id}.bin`).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(buf => {
    const [nv, ni] = new Uint32Array(buf, 0, 2), g = new THREE.BufferGeometry(), c = cars[v];
    const src = new Int16Array(buf, 8, nv * 4), pos = new Float32Array(nv * 3), col = new Float32Array(nv * 3), rgba = new Uint8Array(buf, 8 + nv * 12, nv * 4), t = new THREE.Color();
    for (let i = 0; i < nv; i++) {
      for (let k = 0; k < 3; k++) pos[i * 3 + k] = src[i * 4 + k] / 1e5 * scale;
      t.setRGB(rgba[i * 4] / 255, rgba[i * 4 + 1] / 255, rgba[i * 4 + 2] / 255, THREE.SRGBColorSpace).toArray(col, i * 3);
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(buf, 8 + nv * 8, nv * 4), 4, true));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(buf, 8 + nv * 16, ni), 1));
    g.translate(-c.cx, -c.cy, 0);
    g.computeBoundingSphere();
    return g;
  }).catch(e => { geos.delete(v); throw e; }));
  return geos.get(v);
}
function makeCar(v, f = 0) {
  const o = new THREE.Group(), turn = o.userData.turn = new THREE.Group();
  turn.rotation.y = f ? Math.PI : 0; o.add(turn);
  geometry(v).then(g => { const m = new THREE.Mesh(g, paintOf(v)); m.castShadow = m.receiveShadow = true; turn.add(m); }).catch(() => {});
  return o;
}

// ───────── 通信 ─────────
let ws = null, me = null, S = null, code = '', retry = 0, joined = false, turnEnds = 0;
// 住所の # のあと: 「合言葉」または「中継の住所/合言葉」（GitHub Pages に置いた画面から、手元のサーバーへつなぐとき）
let remote = '';
function readHash() {
  const m = /^#(?:([a-z0-9-]+\.trycloudflare\.com)\/?)?([a-z]{5})?$/i.exec(location.hash);
  remote = m?.[1]?.toLowerCase() || ''; $('code').value = (m?.[2] || '').toUpperCase();
  document.querySelector('.back').href = './' + (remote ? '#' + remote : '');
}
let key = store.get('tsumi.key');
if (!key) { key = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join(''); store.set('tsumi.key', key); }
const bodies = new Map();
const mine = () => S?.phase === 'aim' && S.turn === me;
const send = m => ws?.readyState === 1 && ws.send(JSON.stringify(m));

function connect(join) {
  if (ws) { ws.onclose = null; ws.close(); }
  if (!remote && location.hostname.endsWith('.github.io')) return fail('招待リンクから開いてください（サーバーの住所が入っていません）');
  ws = new WebSocket(remote ? 'wss://' + remote : (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host);
  ws.onopen = () => send({ t: 'join', g: 'tsumitsumi', key, name: $('name').value.trim(), code: join });
  ws.onmessage = e => handle(JSON.parse(e.data));
  ws.onclose = e => {
    if (e.code === 4001) { joined = false; return fail('別の画面で開いたため、こちらは切断しました'); }
    if (!joined) return fail('サーバーにつながりません');
    if (retry++ > 8) { joined = false; return fail('接続が切れました'); }
    banner('つなぎ直しています…');
    setTimeout(() => connect(code), 800 * retry);
  };
}
function fail(text) {
  joined = false; S = null; if (ws) { ws.onclose = null; ws.close(); ws = null; }
  $('error').textContent = text; $('lobby').hidden = false; $('wait').hidden = $('hud').hidden = $('pad').hidden = true; banner('');
  clearAim();
}
function handle(m) {
  if (m.t === 'err') return fail(m.text);
  if (m.t === 'go') { location.href = m.g + '.html#' + (remote ? remote + '/' : '') + m.code; return; }
  if (m.t === 'you') { me = m.id; code = m.code; joined = true; retry = 0; history.replaceState(null, '', '#' + (remote ? remote + '/' : '') + code); store.set('tsumi.name', $('name').value.trim()); $('lobby').hidden = true; $('hud').hidden = false; $('error').textContent = ''; }
  else if (m.t === 'b') setBodies(m.b);
  else if (m.t === 'hit') play('hit', m.p);
  else if (m.t === 'aim' && aim) { aim.x = m.x; aim.r = nearest(aim.r, m.r); aim.f = m.f; }
  else if (m.t === 'state') setState(m);
}
const nearest = (from, to) => { let d = ((to - from) % 24 + 24) % 24; if (d > 12) d -= 24; return from + d; };

function setBodies(list) {
  const seen = new Set();
  for (const [id, v, x, y, a, f] of list) {
    seen.add(id);
    let b = bodies.get(id);
    if (b && b.v !== v) { scene.remove(b.o); b = null; }
    if (!b) { b = { v, o: makeCar(v, f) }; b.o.position.set(x, y, 0); b.o.rotation.z = a; scene.add(b.o); bodies.set(id, b); }
    b.x = x; b.y = y; b.a = a;
  }
  for (const [id, b] of bodies) if (!seen.has(id)) { scene.remove(b.o); bodies.delete(id); }
}

// ───────── 状態と表示 ─────────
let aim = null;
const swayX = () => Math.max(-LIMIT, Math.min(LIMIT, aim.x + aim.sway * Math.sin((performance.now() - aim.t0) * 0.0024)));   // クレーンの揺れ
function rope() { const g = new THREE.Group(); g.name = "rope"; box(0.07, 30, 0.07, 0x3b1f3a, 0, 16, 0, g); box(0.5, 0.35, 0.5, 0xf2b61f, 0, 1.15, 0, g); return g; }
function clearAim() { if (aim) { scene.remove(aim.o); aim = null; } }
function setState(s) {
  const old = S; S = s;
  turnEnds = performance.now() + s.left;
  const same = aim && s.cur && aim.v === s.cur.v && old?.turn === s.turn && old?.count === s.count;
  if (!s.cur) clearAim();
  else if (!same) { clearAim(); aim = { v: s.cur.v, x: s.cur.x, y: s.cur.y, r: nearest(0, s.cur.r), f: s.cur.f, sway: s.cur.sway, t0: performance.now(), o: makeCar(s.cur.v, s.cur.f) }; aim.o.add(rope()); aim.o.position.set(aim.x, aim.y, 0); aim.o.rotation.z = aim.r * STEP; scene.add(aim.o); }
  geometry(s.next).catch(() => {});

  const name = id => s.players.find(p => p.id === id)?.name ?? '？';
  $('players').replaceChildren(...s.players.map(p => {
    const li = document.createElement('li'), n = document.createElement('span'), l = document.createElement('small');
    n.textContent = p.name + (p.id === me ? '（自分）' : ''); l.textContent = p.online ? `落とした ${p.lost}回` : '切断中'; li.append(n, l);
    li.className = (p.id === s.turn && s.phase === 'aim' ? 'on ' : '') + (p.online ? '' : 'off'); return li;
  }));
  $('count').textContent = s.phase === 'over' ? s.count - 1 : s.count;
  $('pad').hidden = !mine();
  const solo = s.players.length < 2, idle = s.phase === 'lobby' || s.phase === 'over';
  $('wait').hidden = !idle;
  if (idle) {
    $('result').textContent = s.phase === 'over' ? (solo ? `${s.count - 1}両つみました（最高 ${s.best}両）` : `${name(s.loser)}さんが落としました`) : '';
    $('roomcode').textContent = s.code; $('link').value = (s.share.pub || (/^(localhost|127\.)/.test(location.hostname) && s.share.lan) || location.origin + '/tsumitsumi.html#') + s.code;
    $('start').textContent = s.phase === 'over' ? 'もう一回' : solo ? 'ひとりで練習' : 'はじめる';
    $('start').disabled = s.host !== me;
    $('hint').textContent = s.host !== me ? `${name(s.host)}さんが始めるのを待っています` : solo ? '身内にリンクか合言葉を送ってください（8人まで）' : '';
  }
  banner(s.phase === 'aim' ? (s.turn === me ? `あなたの番：${cars[s.cur.v].name}` : `${name(s.turn)}さんの番：${cars[s.cur.v].name}`) : '');
  if (s.phase === 'drop' && old?.phase === 'aim') play('release');
  if (s.phase === 'over' && old && old.phase !== 'over') play('over');
  if (s.phase === 'aim' && old && (old.phase === 'lobby' || old.phase === 'over')) play('start');
  else if (mine() && !same) play('turn');
}
function banner(t) { $('banner').textContent = t; $('banner').hidden = !t; }

// ───────── 効果音（すべてその場で合成） ─────────
let audio = null, out = null, noise = null, muted = store.get('tsumi.mute') === '1', lastTick = 0;
function wake() {   // スマホは指を離したときにしか音を許可しないので、鳴らせるまで毎回試す
  try {
    if (!audio) {
      audio = new AudioContext();
      out = audio.createGain(); out.gain.value = muted ? 0 : 0.8;
      out.connect(audio.createDynamicsCompressor()).connect(audio.destination);
      noise = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
      const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (audio.state !== 'running') audio.resume().catch(() => {});
  } catch {}
}
for (const n of ['pointerdown', 'pointerup', 'click', 'keydown']) addEventListener(n, wake, true);
const ready = () => audio?.state === 'running' && !muted;
function env(vol, at, len) {
  const g = audio.createGain();
  g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, at + len);
  g.connect(out); return g;
}
function tone(type, from, to, vol, len, delay = 0) {
  const t = audio.currentTime + delay, o = audio.createOscillator();
  o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + len);
  o.connect(env(vol, t, len)); o.start(t); o.stop(t + len + 0.02);
}
function hiss(freq, q, vol, len, delay = 0) {
  const t = audio.currentTime + delay, s = audio.createBufferSource(), f = audio.createBiquadFilter();
  s.buffer = noise; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
  s.connect(f).connect(env(vol, t, len)); s.start(t, Math.random() * 0.4); s.stop(t + len + 0.02);
}
const SOUNDS = {
  turn() { tone('sine', 660, 660, 0.25, 0.18); tone('sine', 990, 990, 0.25, 0.4, 0.13); },               // 自分の番
  rotate() { tone('square', 900, 500, 0.12, 0.06); hiss(3200, 2, 0.3, 0.05); },                       // ラチェット
  flip() { hiss(900, 1.2, 0.3, 0.16); tone('triangle', 300, 620, 0.14, 0.15); },
  release() { hiss(2600, 3, 0.4, 0.05); tone('triangle', 720, 170, 0.18, 0.32, 0.03); },                // フックが外れて落ちる
  hit(p) {                                                                                              // おもちゃ同士のぶつかる音
    const k = 0.9 + Math.random() * 0.2;
    tone('sine', 190 * k, 60, 0.15 + 0.6 * p, 0.1 + 0.16 * p);
    hiss(1500 * k, 1.5, 0.08 + 0.4 * p, 0.05 + 0.05 * p);
    if (p > 0.35) tone('triangle', 1250 * k, 1100 * k, 0.08 * p, 0.12);
  },
  tick() { tone('square', 1200, 1100, 0.06, 0.04); },
  start() { tone('square', 1500, 1580, 0.07, 0.5); tone('square', 1535, 1615, 0.07, 0.5); hiss(3000, 1, 0.08, 0.45); },   // 発車の笛
  over() { [392, 330, 262, 175].forEach((f, i) => tone('triangle', f, f * 0.94, 0.3, 0.3, 0.12 + i * 0.17)); hiss(350, 0.7, 0.6, 0.7); },
};
function play(name, arg) { if (ready()) SOUNDS[name](arg); }
function showMute() { $('mute').textContent = muted ? '音なし' : '音あり'; $('mute').setAttribute('aria-pressed', String(!muted)); }
$('mute').onclick = () => { muted = !muted; store.set('tsumi.mute', muted ? '1' : '0'); if (out) out.gain.value = muted ? 0 : 0.8; showMute(); play('rotate'); };
showMute();
// ───────── 操作 ─────────
let sentAt = 0, pending = false;
function moved() { pending = true; }
function rotate(d) { if (mine() && aim) { aim.r += d; moved(); play('rotate'); } }
function drop() { if (mine() && aim) { send({ t: 'drop', f: aim.f, x: swayX(), r: ((aim.r % 24) + 24) % 24 }); $('pad').hidden = true; } }
function flip() { if (mine() && aim) { aim.f = aim.f ? 0 : 1; moved(); play('flip'); } }
$('flip').onclick = flip;
for (const [id, d] of [['left', 1], ['right', -1]]) {   // 押しっぱなしで回り続ける
  let timer = 0;
  const stop = () => clearInterval(timer);
  $(id).addEventListener('pointerdown', e => { if (e.button) return; rotate(d); stop(); timer = setInterval(() => mine() ? rotate(d) : stop(), 160); });
  for (const n of ['pointerup', 'pointerleave', 'pointercancel']) $(id).addEventListener(n, stop);
  $(id).addEventListener('click', e => { if (e.detail === 0) rotate(d); });   // キーボードで押したとき
  $(id).addEventListener('contextmenu', e => e.preventDefault());
}
$('go').onclick = drop;

const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), hit = new THREE.Vector3();
const worldX = e => { ray.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), camera); return ray.ray.intersectPlane(plane, hit) ? hit.x : 0; };
let grab = null;
canvas.addEventListener('pointerdown', e => { if (mine() && aim) { grab = { from: worldX(e), x: aim.x }; canvas.setPointerCapture(e.pointerId); } });
canvas.addEventListener('pointermove', e => { if (grab && mine() && aim) { aim.x = Math.max(-LIMIT, Math.min(LIMIT, grab.x + worldX(e) - grab.from)); moved(); } });
for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, () => { grab = null; });
canvas.addEventListener('wheel', e => { e.preventDefault(); if (Math.abs(e.deltaY) > 3) rotate(e.deltaY > 0 ? -1 : 1); }, { passive: false });
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT' || !mine() || !aim) return;
  const k = e.key.toLowerCase();
  if (k === 'arrowleft' || k === 'a') { aim.x = Math.max(-LIMIT, aim.x - 0.15); moved(); }
  else if (k === 'arrowright' || k === 'd') { aim.x = Math.min(LIMIT, aim.x + 0.15); moved(); }
  else if (k === 'q' || k === 'arrowup') rotate(1);
  else if (k === 'f') { if (!e.repeat) flip(); }
  else if (k === 'e' || k === 'arrowdown') rotate(-1);
  else if ((k === ' ' || k === 'enter') && !e.repeat) drop();
  else return;
  e.preventDefault();
});

$('name').value = store.get('tsumi.name') || '';
readHash(); addEventListener('hashchange', () => { if (!joined) location.reload(); });
$('form').onsubmit = e => { e.preventDefault(); const c = $('code').value.trim().toUpperCase(); if (c.length !== 5) { $('error').textContent = '合言葉は5文字です。初めてなら「部屋を作る」を押してください'; return; } connect(c); };
$('make').onclick = () => connect('');
$('start').onclick = () => send({ t: 'start' });
$('copy').onclick = async () => {
  const l = $('link'); l.select();
  let ok = false;
  try { await navigator.clipboard.writeText(l.value); ok = true; } catch { try { ok = document.execCommand('copy'); } catch {} }
  $('copy').textContent = ok ? 'コピーしました' : '長押しでコピー'; setTimeout(() => { $('copy').textContent = 'リンクをコピー'; }, 1500);
};

// ───────── 描画 ─────────
const look = { y: 1.5, d: 22 };
function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();
let prev = performance.now();
renderer.setAnimationLoop(now => {
  const dt = Math.min(0.1, (now - prev) / 1000); prev = now;
  const k = 1 - Math.exp(-dt * 22), slow = 1 - Math.exp(-dt * 3);
  let top = 0;
  for (const b of bodies.values()) {
    b.o.position.x += (b.x - b.o.position.x) * k; b.o.position.y += (b.y - b.o.position.y) * k; b.o.rotation.z += (b.a - b.o.rotation.z) * k;
    top = Math.max(top, b.y + 0.8);
  }
  if (aim) {
    aim.o.position.x = swayX(); aim.o.getObjectByName("rope").rotation.z = -aim.o.rotation.z; aim.o.rotation.z += (aim.r * STEP - aim.o.rotation.z) * k; aim.o.position.y = aim.y;
    const t = aim.o.userData.turn; t.rotation.y += ((aim.f ? Math.PI : 0) - t.rotation.y) * k;
    top = Math.max(top, aim.y + 1.5);
    if (pending && mine() && now - sentAt > 50) { send({ t: 'move', f: aim.f, x: aim.x, r: ((aim.r % 24) + 24) % 24 }); sentAt = now; pending = false; }
  }
  // 塔の上端から下 13 くらいまでと、横幅 13 が収まる距離
  const bottom = Math.max(-3.4, top - 13), tan = Math.tan(camera.fov * Math.PI / 360);
  const need = Math.max((Math.max(top, 6) - bottom) * 0.62 / tan, 6.6 / (tan * camera.aspect));
  look.y += ((Math.max(top, 6) + bottom) / 2 - look.y) * slow; look.d += (need - look.d) * slow;
  camera.position.set(look.d * 0.16, look.y + look.d * 0.13, look.d); camera.lookAt(0, look.y, 0);
  sun.target.position.set(0, look.y, 0); sun.position.set(-9, look.y + 18, 15);
  const sec = Math.ceil((turnEnds - now) / 1000);   // 残り5秒から秒読み
  if (sec !== lastTick) { lastTick = sec; if (mine() && sec > 0 && sec <= 5) play('tick'); }
  if (mine()) $('timer').firstElementChild.style.transform = `scaleX(${Math.max(0, Math.min(1, (turnEnds - now) / S.total))})`;
  renderer.render(scene, camera);
});

fetch(BASE + 'cars.json').then(r => r.json()).then(d => { cars = d.cars; scale = d.scale; }).catch(() => { $('error').textContent = '車両データを読めませんでした。再読み込みしてください'; });
