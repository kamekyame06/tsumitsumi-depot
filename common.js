// ゲーム集の共通部分: 部屋の画面、通信、効果音、車両モデル
import * as THREE from 'three';
import { facesBack } from './core.js?v=eb27febe';
export { THREE };
export const $ = id => document.getElementById(id);
export const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
export const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

// ───────── 車両 ─────────
// 公開ページから開いたとき（# のあとに中継の住所があるとき）は、車両データも手元のサーバーから読む
const BASE = (h => h ? `https://${h[1]}/` : '')(/^#([a-z0-9-]+\.trycloudflare\.com)/i.exec(location.hash));
export let cars = [];
let scale = 30;
const geos = new Map();
export const carsReady = fetch(BASE + 'cars.json').then(r => r.json()).then(d => { cars = d.cars; scale = d.scale; });
export const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.02 });
// 透明・金色の仕上げは id で見分ける（車両データには色しか入っていない）
const clearPaint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12, transparent: true, opacity: 0.5 }), metalPaint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, metalness: 0.35, emissive: 0x3a2400 });
export const paintOf = v => /_Clear/.test(cars[v].id) ? clearPaint : /_Gold/.test(cars[v].id) ? metalPaint : paint;
export const goldPaint = new THREE.MeshStandardMaterial({ color: 0xffd83d, roughness: 0.18, metalness: 0.15, emissive: 0xa86a00 });
export function geometry(v) {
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
    g.translate(-c.cx, -c.cy, 0); g.computeBoundingSphere();
    return g;
  }).catch(e => { geos.delete(v); throw e; }));
  return geos.get(v);
}
/** 車両 1 両。userData.turn を y 回転させると前後の向きが変わる */
export function makeCar(v, { gold = false, size = 1, forward = false } = {}) {
  const o = new THREE.Group(), turn = o.userData.turn = new THREE.Group();
  turn.scale.setScalar(size); if (forward && facesBack(cars[v].id)) turn.rotation.y = Math.PI; o.add(turn);
  geometry(v).then(g => { const m = new THREE.Mesh(g, gold ? goldPaint : paintOf(v)); m.castShadow = m.receiveShadow = true; turn.add(m); }).catch(() => {});
  return o;
}
export const box = (w, h, d, color, x, y, z, parent) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color, roughness: 0.8 }));
  m.position.set(x, y, z); m.receiveShadow = true; parent.add(m); return m;
};

// ───────── 効果音（すべてその場で合成） ─────────
let audio = null, out = null, noise = null, muted = store.get('tsumi.mute') === '1';
function wake() {   // スマホは指を離したときにしか音を許可しないので、鳴らせるまで毎回試す
  try {
    if (!audio) {
      audio = new AudioContext(); out = audio.createGain(); out.gain.value = muted ? 0 : 0.8;
      out.connect(audio.createDynamicsCompressor()).connect(audio.destination);
      noise = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
      const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (audio.state !== 'running') audio.resume().catch(() => {});
  } catch {}
}
for (const n of ['pointerdown', 'pointerup', 'click', 'keydown']) addEventListener(n, wake, true);
function env(vol, at, len) {
  const g = audio.createGain();
  g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, at + len);
  g.connect(out); return g;
}
export function tone(type, from, to, vol, len, delay = 0) {
  const t = audio.currentTime + delay, o = audio.createOscillator();
  o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + len);
  o.connect(env(vol, t, len)); o.start(t); o.stop(t + len + 0.02);
}
export function hiss(freq, q, vol, len, delay = 0) {
  const t = audio.currentTime + delay, s = audio.createBufferSource(), f = audio.createBiquadFilter();
  s.buffer = noise; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
  s.connect(f).connect(env(vol, t, len)); s.start(t, Math.random() * 0.4); s.stop(t + len + 0.02);
}
const COMMON_SOUNDS = {
  start() { tone('square', 1500, 1580, 0.07, 0.5); tone('square', 1535, 1615, 0.07, 0.5); hiss(3000, 1, 0.08, 0.45); },
  tick() { tone('square', 1200, 1100, 0.06, 0.05); },
  over() { [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, 0.28, 0.35, i * 0.13)); },
};
let sounds = COMMON_SOUNDS;
export function play(name, arg) { if (audio?.state === 'running' && !muted) sounds[name]?.(arg); }

// ───────── 部屋の画面と通信 ─────────
export const net = { S: null, me: null, send: m => ws?.readyState === 1 && ws.send(JSON.stringify(m)) };
let ws = null, code = '', retry = 0, joined = false, remote = '', opt = null;
let key = store.get('tsumi.key');
if (!key) { key = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join(''); store.set('tsumi.key', key); }

export function banner(t) { $('banner').textContent = t; $('banner').hidden = !t; }
export const nameOf = id => net.S?.players.find(p => p.id === id)?.name ?? '？';

function readHash() {   // # のあと: 「合言葉」または「中継の住所/合言葉」
  const m = /^#(?:([a-z0-9-]+\.trycloudflare\.com)\/?)?([a-z]{5})?$/i.exec(location.hash);
  remote = m?.[1]?.toLowerCase() || ''; $('code').value = (m?.[2] || '').toUpperCase();
  $('back').href = './' + (remote ? '#' + remote : '');
}
function connect(join) {
  if (!cars.length) return carsReady.then(() => connect(join), () => {});
  if (ws) { ws.onclose = null; ws.close(); }
  if (!remote && location.hostname.endsWith('.github.io')) return fail('招待リンクから開いてください（サーバーの住所が入っていません）');
  ws = new WebSocket(remote ? 'wss://' + remote : (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host);
  ws.onopen = () => net.send({ t: 'join', g: opt.game, key, name: $('name').value.trim(), code: join });
  ws.onmessage = e => handle(JSON.parse(e.data));
  ws.onclose = e => {
    if (e.code === 4001) return fail('別の画面で開いたため、こちらは切断しました');
    if (!joined) return fail('サーバーにつながりません');
    if (retry++ > 8) return fail('接続が切れました');
    banner('つなぎ直しています…'); setTimeout(() => connect(code), 800 * retry);
  };
}
function fail(text) {
  joined = false; net.S = null; if (ws) { ws.onclose = null; ws.close(); ws = null; }
  $('error').textContent = text; $('lobby').hidden = false; $('wait').hidden = $('hud').hidden = $('pad').hidden = true; banner('');
  opt.reset?.();
}
function handle(m) {
  if (m.t === 'err') return fail(m.text);
  if (m.t === 'go') { location.href = `${m.g}.html#${remote ? remote + '/' : ''}${m.code}`; return; }
  if (m.t === 'you') {
    net.me = m.id; code = m.code; joined = true; retry = 0; banner('');
    history.replaceState(null, '', '#' + (remote ? remote + '/' : '') + code); store.set('tsumi.name', $('name').value.trim());
    $('lobby').hidden = true; $('hud').hidden = false; $('error').textContent = '';
  } else if (m.t === 'state') {
    const old = net.S, s = net.S = m, idle = s.phase === 'lobby' || s.phase === 'over', solo = s.players.filter(p => !p.cpu).length < 2;
    $('wait').hidden = !idle;
    if (idle) {
      $('ranking').replaceChildren(...(s.phase === 'over' ? opt.result(s) : [])); $('ranking').hidden = s.phase !== 'over';
      $('roomcode').textContent = s.code;
      $('link').value = (s.share.pub || (/^(localhost|127\.)/.test(location.hostname) && s.share.lan) || `${location.origin}/${opt.game}.html#`) + s.code;
      $('start').textContent = s.phase === 'over' ? 'もう一回' : solo ? opt.solo : 'はじめる'; $('start').disabled = s.host !== net.me;
      $('hint').textContent = s.host !== net.me ? `${nameOf(s.host)}さんが始めるのを待っています` : solo ? `身内にリンクか合言葉を送ってください（${opt.max}人まで）` : `${s.players.length}人います`;
    }
    if (old && s.phase === 'over' && old.phase !== 'over') play('over');
    if (old && !idle && (old.phase === 'lobby' || old.phase === 'over')) play('start');
    opt.state(s, old);
  } else opt.message(m);
}

/** 画面を組み立てる。opt: game, title, lead, how[], pad(HTML), side(HTML), solo, max, sounds, state(s,old), message(m), result(s), reset() */
export function setup(o) {
  opt = o; sounds = { ...COMMON_SOUNDS, ...o.sounds };
  document.body.insertAdjacentHTML('beforeend', `
<header id="hud" hidden><ol id="players"></ol><div id="side">${o.side || ''}<button id="mute" type="button" aria-label="効果音"></button></div></header>
<p id="banner" role="status" hidden></p>
<footer id="pad" hidden>${o.pad || ''}</footer>
<section id="lobby"><h1>${o.title}</h1><p>${o.lead}</p><ul class="how">${o.how.map(h => `<li>${h}</li>`).join('')}</ul>
<form id="form"><label for="name">名前</label><input id="name" maxlength="12" autocomplete="nickname" placeholder="ななし">
<label for="code">合言葉（部屋に入るとき）</label><input id="code" maxlength="5" autocomplete="off" autocapitalize="characters" placeholder="ABCDE">
<div class="row"><button type="submit" id="enter">部屋に入る</button><button type="button" id="make">部屋を作る</button></div></form>
<p id="error" role="alert"></p><a class="back" id="back" href="./">ほかのゲーム</a></section>
<section id="wait" hidden><ol id="ranking" hidden></ol><p id="invite">合言葉 <b id="roomcode"></b></p><input id="link" readonly aria-label="招待リンク">
<div class="row"><button id="copy">リンクをコピー</button><button id="start">はじめる</button></div><p id="hint"></p></section>`);
  const showMute = () => { $('mute').textContent = muted ? '音なし' : '音あり'; $('mute').setAttribute('aria-pressed', String(!muted)); };
  $('mute').onclick = () => { muted = !muted; store.set('tsumi.mute', muted ? '1' : '0'); if (out) out.gain.value = muted ? 0 : 0.8; showMute(); play('tick'); };
  showMute();
  $('name').value = store.get('tsumi.name') || '';
  readHash(); addEventListener('hashchange', () => { if (!joined) location.reload(); });
  $('form').onsubmit = e => { e.preventDefault(); const c = $('code').value.trim().toUpperCase(); if (c.length !== 5) { $('error').textContent = '合言葉は5文字です。初めてなら「部屋を作る」を押してください'; return; } connect(c); };
  $('make').onclick = () => connect('');
  $('start').onclick = () => net.send({ t: 'start' });
  $('copy').onclick = async () => {
    const l = $('link'); l.select(); let ok = false;
    try { await navigator.clipboard.writeText(l.value); ok = true; } catch { try { ok = document.execCommand('copy'); } catch {} }
    $('copy').textContent = ok ? 'コピーしました' : '長押しでコピー'; setTimeout(() => { $('copy').textContent = 'リンクをコピー'; }, 1500);
  };
  carsReady.catch(() => { $('error').textContent = '車両データを読めませんでした。再読み込みしてください'; });
}

/** 描画の土台。frame(dt, now) を毎回呼ぶ */
export function stage({ fov = 30, light = 0xffffff, ground = 0x88aabb, frame }) {
  const canvas = $('view'), renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(fov, 1, 0.5, 400);
  scene.add(new THREE.HemisphereLight(light, ground, 2.2));
  const sun = new THREE.DirectionalLight(0xfff2dc, 2.4); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target);
  const resize = () => { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); };
  addEventListener('resize', resize); resize();
  let prev = performance.now();
  renderer.setAnimationLoop(now => { const dt = Math.min(0.1, (now - prev) / 1000); prev = now; frame(dt, now); renderer.render(scene, camera); });
  const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), v = new THREE.Vector3();
  return {
    canvas, scene, camera, sun,
    /** 画面の点 → z=0 の面の位置 */
    world(e) { ray.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), camera); return ray.ray.intersectPlane(plane, v) ? { x: v.x, y: v.y } : { x: 0, y: 0 }; },
    /** 位置 → 画面の点 */
    screen(x, y) { v.set(x, y, 0).project(camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; },
    /** 幅 w が収まり、上端 top を画面の上から padTop px、下端 bottom を下から padBottom px 以内に置く */
    fit(w, top, bottom, padTop, padBottom) {
      const u = Math.max(w / innerWidth, (top - bottom) / Math.max(120, innerHeight - padTop - padBottom)), h = u * innerHeight;
      const spare = Math.max(0, h - (top - bottom) - (padTop + padBottom) * u), y = top + padTop * u + spare * 0.35 - h / 2;
      return { y, d: h / 2 / Math.tan(camera.fov * Math.PI / 360), u };
    },
  };
}
/** 画面に浮かぶ文字 */
export function pop(st, x, y, text, cls = '') {
  const e = el('div', 'pop ' + cls, text), [px, py] = st.screen(x, y);
  e.style.left = Math.max(70, Math.min(innerWidth - 70, px)) + 'px'; e.style.top = Math.max(90, py) + 'px';
  document.body.append(e); setTimeout(() => e.remove(), 1300);
}
export const COLORS = ['#ff5a36', '#2f7bff', '#ffc21a', '#1fb36b', '#b35cff', '#ff6fae', '#19c3d6', '#8a5a3c'];
