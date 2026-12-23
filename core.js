// サーバーと画面の両方で使う計算: 車両の性能と、カートのコース・動き
const hash = s => { let h = 7; for (const c of s) h = (h * 31 + c.codePointAt(0)) >>> 0; return h; };
const STEAM = /F51|S12|S57|S62|機関車|除雪車/, FAST = /新幹線|超特急|おおだま|ドクトル|P[3567]系|ブルージョーズ/, EXPRESS = /特急|急行|エクスプレス|系 (はと|ありあけ|はつかり|みづほ)|踊る子|サロンカー/;
/** 1〜5。speed 最高速、accel 加速、turn 曲がりやすさ、weight 重さ。合計はほぼ同じ */
export function specOf(car) {
  const n = car.name, h = hash(car.id), s = STEAM.test(n) ? [2, 4, 2, 5] : FAST.test(n) ? [5, 2, 2, 3] : EXPRESS.test(n) ? [4, 3, 3, 3] : /2両|2005系|2009系|2001系|地下鉄|トイ電車/.test(n) ? [2, 5, 4, 2] : [3, 3, 4, 3];
  const a = h % 4, b = (h >>> 3) % 4; if (a !== b && s[a] < 5 && s[b] > 1) { s[a]++; s[b]--; }
  return { speed: s[0], accel: s[1], turn: s[2], weight: s[3] };
}
/** 編成の最後尾は、顔が後ろ（-x）を向いたモデル。3 号車の機関車は前向き */
export const facesBack = id => /_2$/.test(id) && !/Snowplow|C62Double/.test(id) || /Kansai(Blue|Red)_1$|(GreenRoof|NavyRoof)_1$/.test(id);
/** 投げるときの重さ: 0 軽い、1 ふつう、2 重い */
export const heft = car => STEAM.test(car.name) ? 2 : car.w < 4.3 ? 0 : 1;
export const FLY = [1.12, 1, 0.88], G = 22, WALL = 4;

// ───────── カートのコース ─────────
export const HALF = 7.5, LAPS = 3, N = 480;
const P = [[-62, -36], [-10, -43], [48, -40], [78, -14], [58, 14], [22, 8], [2, 26], [26, 52], [-6, 70], [-46, 58], [-50, 22], [-84, 4]];
export const track = (() => {
  const raw = [], c = (a, b, d, e, t) => 0.5 * (2 * b + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (3 * b - a - 3 * d + e) * t * t * t);
  for (let i = 0; i < P.length; i++) for (let k = 0; k < 60; k++) { const q = [-1, 0, 1, 2].map(j => P[(i + j + P.length) % P.length]); raw.push([0, 1].map(m => c(q[0][m], q[1][m], q[2][m], q[3][m], k / 60))); }
  const at = [0]; for (let i = 1; i <= raw.length; i++) { const a = raw[i - 1], b = raw[i % raw.length]; at.push(at[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const len = at.at(-1), pts = []; let j = 0;
  for (let i = 0; i < N; i++) { const d = i / N * len; while (at[j + 1] < d) j++; const t = (d - at[j]) / (at[j + 1] - at[j]), a = raw[j], b = raw[(j + 1) % raw.length]; pts.push({ x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t }); }
  pts.forEach((p, i) => { const a = pts[(i + N - 1) % N], b = pts[(i + 1) % N], l = Math.hypot(b.x - a.x, b.y - a.y); p.tx = (b.x - a.x) / l; p.ty = (b.y - a.y) / l; });
  return { pts, len };
})();
export const wrap = i => ((i % N) + N) % N;
export const spot = (i, lat) => { const p = track.pts[wrap(Math.round(i))]; return { x: p.x - p.ty * lat, y: p.y + p.tx * lat, a: Math.atan2(p.ty, p.tx) }; };
/** コース上のどこにいるか（idx, 中心からのずれ lat, 通算 prog）を更新 */
export function locate(k) {
  let best = k.idx, d = Infinity; for (let j = -12; j <= 12; j++) { const i = wrap(k.idx + j), p = track.pts[i], q = (p.x - k.x) ** 2 + (p.y - k.y) ** 2; if (q < d) { d = q; best = i; } }
  k.prog += wrap(best - k.idx + N / 2) - N / 2; k.idx = best; const p = track.pts[best]; k.lat = (k.x - p.x) * -p.ty + (k.y - p.y) * p.tx;
}
/** 1 コマ進める。i: { s: -1〜1 ハンドル, d: ドリフト, b: ブレーキ } */
export function stepKart(k, i, s, dt) {
  for (const n of ['boost', 'spin', 'slow']) k[n] = Math.max(0, k[n] - dt);
  if (k.spin > 0) { k.v *= Math.exp(-dt * 2.5); k.charge = 0; }
  else {
    const top = i.b ? 4 : (17.5 + s.speed * 1.05) * (Math.abs(k.lat) > HALF && !k.boost ? 0.5 : 1) * (k.slow ? 0.6 : 1) + (k.boost ? 9 : 0), acc = (k.boost ? 30 : 6 + s.accel * 2.4) * dt;
    k.v = k.v < top ? Math.min(top, k.v + acc) : Math.max(top, k.v - 18 * dt);
    k.a += i.s * (1.2 + s.turn * 0.14) * (i.d ? 1.55 : 1) * Math.min(1, k.v / 8) * dt;
    if (i.d && i.s && k.v > 9) k.charge += dt; else { if (k.charge > 0.9) k.boost = Math.max(k.boost, k.charge > 1.9 ? 1.3 : 0.7); k.charge = 0; }
  }
  k.x += Math.cos(k.a) * k.v * dt; k.y += Math.sin(k.a) * k.v * dt; locate(k);
  const over = Math.abs(k.lat) - HALF - 4; if (over > 0) { const p = track.pts[k.idx], g = Math.sign(k.lat) * over; k.x += p.ty * g; k.y -= p.tx * g; k.lat -= g; k.v *= 1 - 2 * dt; }
}
