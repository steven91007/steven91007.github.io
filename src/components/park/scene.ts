// Amo's AI Park — the Three.js scene of the home page (spec: docs/specs/3d-skill-park.md §2, §3, §6).
// Loaded lazily by Park.astro. The scene only *shows* things: what a ride means, when a result is ready and which
// stamps were earned is decided by the controller in Park.astro, so the static fallback behaves the same way.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { rides, island, type RideId, type Ride } from '../../data/rides';
import { PITCH, fit, overviewPoints, overviewRect, ridePoints, anchorWorld, project, type Layout, type View } from './layout';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2;
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const ease = (x: number) => { x = clamp01(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
const easeOut = (x: number) => 1 - Math.pow(1 - clamp01(x), 3);
const frac = (x: number) => x - Math.floor(x);
const HOLD = 3.5; // seconds a finished ride keeps its end pose before it goes back to its overview loop

// ------------------------------------------------------------------ palette (spec §2: dusk table-top model)
const C = {
  grass: '#4f8f7a', clay: '#2c3160', path: '#f3e6c8', cream: '#f2e8d5', track: '#ff5a3c', car: '#66e3c4',
  yellow: '#ffd15c', coral: '#ff7a59', purple: '#8c6cf0', blue: '#3fa9d6', water: '#46b4e0', asphalt: '#3b4066',
  wood: '#c9925e', pine: '#2f6f5e', trunk: '#7a5a3a', red: '#e5484d', green: '#3ddc97', dim: '#6b6f8f',
  mlflow: '#2a9ae6', sql: '#cc2927', fastapi: '#0fa595',
};

const matCache = new Map<string, THREE.Material>();
function mat(color: string, o: { emissive?: string; ei?: number; rough?: number; metal?: number; opacity?: number; basic?: boolean } = {}) {
  const key = JSON.stringify([color, o]);
  let m = matCache.get(key);
  if (!m) {
    if (o.basic) m = new THREE.MeshBasicMaterial({ color, transparent: o.opacity !== undefined, opacity: o.opacity ?? 1 });
    else m = new THREE.MeshStandardMaterial({
      color, roughness: o.rough ?? 0.72, metalness: o.metal ?? 0,
      emissive: o.emissive ?? '#000000', emissiveIntensity: o.ei ?? 1,
      transparent: o.opacity !== undefined, opacity: o.opacity ?? 1, depthWrite: o.opacity === undefined,
    });
    matCache.set(key, m);
  }
  return m;
}
const lampOff = (c: string) => mat(c, { rough: 0.4, emissive: c, ei: 0.08 });
const lampOn = (c: string) => mat(c, { rough: 0.3, emissive: c, ei: 1.6 });

const geoCache = new Map<string, THREE.BufferGeometry>();
function rbox(w: number, h: number, d: number, r = 0.06) {
  const key = `rb${w},${h},${d},${r}`;
  let g = geoCache.get(key);
  if (!g) { g = new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w * 0.49, h * 0.49, d * 0.49)); geoCache.set(key, g); }
  return g;
}
const sphere = (r: number) => { const k = `s${r}`; let g = geoCache.get(k); if (!g) { g = new THREE.SphereGeometry(r, 12, 8); geoCache.set(k, g); } return g; };

function mesh(geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z);
  return o;
}
/** a cylinder between two points */
function rod(a: THREE.Vector3, b: THREE.Vector3, r: number, m: THREE.Material) {
  const len = a.distanceTo(b);
  const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 8), m);
  o.position.copy(a).add(b).multiplyScalar(0.5);
  o.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize());
  return o;
}
/** a wire box made of thin bars (line widths are always 1 px in WebGL, too thin to read) */
function edgeBox(w: number, h: number, d: number, t: number, m: THREE.Material) {
  const g = new THREE.Group();
  for (const [sx, sy, sz, px, py, pz] of [
    [w + t, t, t, 0, 1, 1], [w + t, t, t, 0, 1, -1], [w + t, t, t, 0, -1, 1], [w + t, t, t, 0, -1, -1],
    [t, h + t, t, 1, 0, 1], [t, h + t, t, 1, 0, -1], [t, h + t, t, -1, 0, 1], [t, h + t, t, -1, 0, -1],
    [t, t, d + t, 1, 1, 0], [t, t, d + t, 1, -1, 0], [t, t, d + t, -1, 1, 0], [t, t, d + t, -1, -1, 0],
  ]) g.add(mesh(new THREE.BoxGeometry(sx, sy, sz), m, (px * w) / 2, (py * h) / 2, (pz * d) / 2));
  return g;
}
/** flat strip along a curve (paths, water channels) */
function ribbon(curve: THREE.Curve<THREE.Vector3>, width: number, segments: number, closed: boolean, y = 0) {
  const pos: number[] = [], idx: number[] = [];
  const n = closed ? segments : segments + 1;
  for (let i = 0; i < n; i++) {
    const u = i / segments;
    const p = curve.getPointAt(Math.min(u, 1));
    const t = curve.getTangentAt(Math.min(u, 1));
    const side = V(-t.z, 0, t.x).normalize().multiplyScalar(width / 2);
    pos.push(p.x + side.x, y + p.y, p.z + side.z, p.x - side.x, y + p.y, p.z - side.z);
  }
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const a = i * 2, b = ((i + 1) % n) * 2;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals(); // winding (a, b, a+1) faces up
  return g;
}
function roundedRect(w: number, d: number, r: number) {
  const s = new THREE.Shape();
  const x = -w / 2, y = -d / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + d - r); s.quadraticCurveTo(x + w, y + d, x + w - r, y + d);
  s.lineTo(x + r, y + d); s.quadraticCurveTo(x, y + d, x, y + d - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}
/** closed rounded-rectangle loop as a smooth curve in the XZ plane */
function loopCurve(hx: number, hz: number, r: number, y = 0, start = 0) {
  const pts: THREE.Vector3[] = [];
  // traversal: front edge (+z) left → right, right edge front → back, back edge, left edge
  const corner = (cx: number, cz: number, a0: number) => { for (let i = 0; i <= 4; i++) { const a = a0 - (i / 4) * (Math.PI / 2); pts.push(V(cx + r * Math.cos(a), y, cz + r * Math.sin(a))); } };
  corner(hx - r, hz - r, Math.PI / 2);
  corner(hx - r, -hz + r, 0);
  corner(-hx + r, -hz + r, -Math.PI / 2);
  corner(-hx + r, hz - r, -Math.PI);
  const c = new THREE.CatmullRomCurve3(rotateList(pts, start), true, 'centripetal');
  return c;
}
const rotateList = <T,>(a: T[], k: number) => a.slice(k).concat(a.slice(0, k));

/** constant-time lookup of where something is on a curve after t seconds, with an optional speed profile */
function timedPath(curve: THREE.Curve<THREE.Vector3>, period: number, speed?: (p: THREE.Vector3) => number) {
  const N = 480, ts = new Float32Array(N + 1);
  let prev = curve.getPointAt(0), t = 0;
  for (let i = 1; i <= N; i++) {
    const p = curve.getPointAt(i / N);
    const mid = prev.clone().add(p).multiplyScalar(0.5);
    t += p.distanceTo(prev) / (speed ? speed(mid) : 1);
    ts[i] = t; prev = p;
  }
  for (let i = 0; i <= N; i++) ts[i] *= period / t;
  return {
    u(time: number) {
      const tm = frac(time / period) * period;
      let lo = 0, hi = N;
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (ts[m] <= tm) lo = m; else hi = m; }
      return (lo + (tm - ts[lo]) / Math.max(1e-6, ts[hi] - ts[lo])) / N;
    },
    timeAt(u: number) { const f = frac(u) * N, i = Math.floor(f); return ts[i] + (ts[Math.min(N, i + 1)] - ts[i]) * (f - i); },
  };
}
function place(o: THREE.Object3D, curve: THREE.Curve<THREE.Vector3>, u: number, lift = 0) {
  u = frac(u);
  const p = curve.getPointAt(u), t = curve.getTangentAt(u);
  o.position.set(p.x, p.y + lift, p.z);
  o.lookAt(p.x + t.x, p.y + lift + t.y, p.z + t.z);
}

// ------------------------------------------------------------------ ambient motion: every part of the park keeps moving
type Tick = (t: number) => void;
let rideTicks: Tick[] = [];   // registered by the ride builders
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), EUL = new THREE.Euler(), COL = new THREE.Color();
const isLit = (t: number, period: number, off = 0) => frac(t / period + off) < 0.5;
/** running lights: two colours chase around a string of bulbs */
function chase(b: THREE.InstancedMesh, t: number, a: string, c: string, speed = 5, every = 4) {
  for (let i = 0; i < b.count; i++) b.setColorAt(i, COL.set((i + Math.floor(t * speed)) % every === 0 ? c : a));
  if (b.instanceColor) b.instanceColor.needsUpdate = true;
}
/** little people: body and head, instanced; put(i) says where each one stands */
function crowd(parent: THREE.Object3D, n: number) {
  const shirts = [C.coral, C.yellow, C.car, C.purple, C.blue, '#ffffff'];
  const body = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.11, 0.2, 3, 8), mat('#fff'), n);
  const head = new THREE.InstancedMesh(sphere(0.1), mat('#f0c8a0'), n);
  for (let i = 0; i < n; i++) body.setColorAt(i, new THREE.Color(shirts[i % shirts.length]));
  body.frustumCulled = head.frustumCulled = false;
  parent.add(body, head);
  return {
    put(i: number, x: number, y: number, z: number, lean = 0) {
      Q.setFromEuler(EUL.set(0, 0, lean));
      body.setMatrixAt(i, M4.compose(V(x, y + 0.22, z), Q, V(1, 1, 1)));
      head.setMatrixAt(i, M4.makeTranslation(x - lean * 0.3, y + 0.5, z));
    },
    done() { body.instanceMatrix.needsUpdate = head.instanceMatrix.needsUpdate = true; },
  };
}
/** a waving pennant on a pole */
function flag(parent: THREE.Object3D, x: number, y: number, z: number, color: string, ticks: Tick[], pole = 0.8) {
  parent.add(mesh(new THREE.CylinderGeometry(0.025, 0.025, pole, 5), mat(C.cream), x, y + pole / 2, z));
  const g = new THREE.PlaneGeometry(0.7, 0.34, 6, 1).translate(0.35, 0, 0);
  const m = new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, roughness: 0.8 });
  const f = mesh(g, m, x, y + pole - 0.18, z);
  parent.add(f);
  const pos = g.getAttribute('position');
  ticks.push((t) => {
    for (let i = 0; i < pos.count; i++) { const px = pos.getX(i); pos.setZ(i, Math.sin(t * 7 - px * 8 + x) * 0.16 * px); }
    pos.needsUpdate = true;
    f.rotation.y = 0.25 * Math.sin(t * 1.3 + x);
  });
}
/** puffs of steam rising from a chimney */
function steam(parent: THREE.Object3D, x: number, y: number, z: number, ticks: Tick[]) {
  const N = 4, puffs = new THREE.InstancedMesh(sphere(0.12), mat('#fff8ea', { basic: true, opacity: 0.55 }), N);
  puffs.frustumCulled = false; parent.add(puffs);
  ticks.push((t) => {
    for (let i = 0; i < N; i++) {
      const u = frac(t / 2.6 + i / N), k = 0.4 + u * 1.3 * (u > 0.8 ? (1 - u) * 5 : 1);
      puffs.setMatrixAt(i, M4.compose(V(x + 0.15 * Math.sin(u * 5 + i), y + u * 1.1, z), Q.identity(), V(k, k, k)));
    }
    puffs.instanceMatrix.needsUpdate = true;
  });
}

// ------------------------------------------------------------------ ride objects
type Mode = 'loop' | 'act' | 'hold';
interface RideObj {
  id: RideId;
  group: THREE.Group;
  outline: THREE.Mesh;
  proxy: THREE.Mesh;
  mode: Mode;
  /** advance by dt seconds; speed is the loop speed factor (1 overview, 0.35 while another ride is selected, 0 paused) */
  update(dt: number, speed: number, time: number): void;
  /** start an action, returns its length in seconds */
  act(action: string, variant?: string): number;
  /** jump to the end of the running action */
  finish(): void;
  /** cancel and go back to the overview loop */
  reset(): void;
  busy(): boolean;
}

function base(r: Ride) {
  const group = new THREE.Group();
  const [a, b, c, d] = r.foot;
  const w = c - a, dd = d - b, cx = (a + c) / 2, cz = (b + d) / 2;
  const pad = mesh(new THREE.ShapeGeometry(roundedRect(w, dd, 0.6)), mat('#3f7a68', { rough: 0.95 }), cx, 0.012, cz);
  pad.rotation.x = -Math.PI / 2;
  pad.receiveShadow = true;
  group.add(pad);
  const ring = roundedRect(w + 0.5, dd + 0.5, 0.8);
  ring.holes.push(roundedRect(w + 0.1, dd + 0.1, 0.65) as unknown as THREE.Path);
  const outline = mesh(new THREE.ShapeGeometry(ring), mat(C.yellow, { basic: true }), cx, 0.03, cz);
  outline.rotation.x = -Math.PI / 2;
  outline.visible = false;
  group.add(outline);
  const proxy = mesh(new THREE.BoxGeometry(w, r.height, dd), mat('#fff', { basic: true }), cx, r.height / 2, cz);
  proxy.visible = false;
  proxy.userData.ride = r.id;
  group.add(proxy);
  return { group, outline, proxy };
}

function common(r: Ride) {
  const b = base(r);
  const o = { id: r.id, ...b, mode: 'loop' as Mode, actT: 0, dur: 0, holdT: 0 };
  return o;
}

// 01 · Agent Coaster ------------------------------------------------------------------------------------------
function coaster(r: Ride): RideObj {
  const o = common(r), g = o.group;
  const ctrl = [V(-2.6, 0.6, 1.6), V(-1.6, 0.6, 1.75), V(1.2, 0.7, 1.75), V(2.8, 1.0, 1.0), V(2.9, 2.4, -0.5), V(1.6, 3.7, -1.7),
    V(0.1, 1.4, -1.95), V(-1.5, 1.0, -1.5), V(-2.9, 2.0, -0.7), V(-3.2, 0.9, 0.6)];
  const main = new THREE.CatmullRomCurve3(ctrl, true, 'centripetal');
  g.add(new THREE.Mesh(new THREE.TubeGeometry(main, 260, 0.085, 6, true), mat(C.track, { rough: 0.5 })));
  // supports
  const sup = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.045, 0.06, 1, 6), mat(C.cream), 22);
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < 22; i++) {
    const p = main.getPointAt(i / 22);
    m4.compose(V(p.x, (p.y - 0.06) / 2, p.z), new THREE.Quaternion(), V(1, p.y - 0.06, 1));
    sup.setMatrixAt(i, m4);
  }
  g.add(sup);
  // station
  g.add(mesh(rbox(1.5, 0.5, 0.7, 0.08), mat(C.cream), -2.3, 0.25, 2.25));
  g.add(mesh(rbox(1.7, 0.12, 0.9, 0.05), mat(C.coral), -2.3, 1.25, 2.25));
  for (const x of [-3.0, -1.6]) g.add(mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.75, 6), mat(C.cream), x, 0.88, 2.25));
  // tool branches: SQL Server (out front) and Qdrant (inside the loop)
  const branch = (pts: THREE.Vector3[]) => new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const sql = branch([V(-1.6, 0.6, 1.75), V(-1.15, 0.55, 2.6), V(-0.2, 0.5, 3.0), V(0.75, 0.55, 2.6), V(1.2, 0.7, 1.75)]);
  const qd = branch([V(-1.6, 0.6, 1.75), V(-1.0, 0.6, 0.95), V(-0.2, 0.6, 0.55), V(0.7, 0.62, 0.95), V(1.2, 0.7, 1.75)]);
  const spurDim = mat(C.dim, { rough: 0.6 }), spurLit = mat(C.yellow, { emissive: C.yellow, ei: 0.9 });
  const sqlTube = new THREE.Mesh(new THREE.TubeGeometry(sql, 60, 0.07, 6), spurDim);
  const qdTube = new THREE.Mesh(new THREE.TubeGeometry(qd, 60, 0.07, 6), spurDim);
  g.add(sqlTube, qdTube);
  for (const c of [sql, qd]) for (const u of [0.25, 0.5, 0.75]) { const p = c.getPointAt(u); g.add(mesh(new THREE.CylinderGeometry(0.04, 0.04, p.y, 6), mat(C.cream), p.x, p.y / 2, p.z)); }
  const hut = (x: number, z: number, color: string) => {
    const h = new THREE.Group();
    h.add(mesh(rbox(0.9, 0.55, 0.5, 0.08), mat(color), 0, 0.28, 0));
    h.add(mesh(rbox(1.0, 0.1, 0.6, 0.04), mat(C.cream), 0, 0.6, 0));
    const lamp = mesh(sphere(0.11), lampOff(C.yellow), 0, 0.78, 0);
    h.add(lamp); h.position.set(x, 0, z); g.add(h);
    return lamp;
  };
  const sqlLamp = hut(-0.2, 3.55, C.sql);
  const qdLamp = hut(-0.2, -0.15, C.purple);
  // switch lever at the junction
  const lever = mesh(rbox(0.12, 0.5, 0.12, 0.04), mat(C.yellow), -1.95, 0.25, 2.2);
  g.add(mesh(rbox(0.36, 0.12, 0.36, 0.04), mat(C.dim), -1.95, 0.06, 2.2), lever);
  // train
  const cars = [0, 1, 2].map((k) => {
    const car = new THREE.Group();
    car.add(mesh(rbox(0.34, 0.24, 0.46, 0.08), mat(k === 0 ? C.yellow : C.car), 0, 0.18, 0));
    car.add(mesh(rbox(0.26, 0.1, 0.14, 0.03), mat(C.clay), 0, 0.32, -0.06));
    g.add(car); return car;
  });
  const tp = timedPath(main, 12, (p) => 0.55 + 1.05 * Math.sqrt(Math.max(0, 3.8 - p.y)));
  const Lm = main.getLength();
  const near = (p: THREE.Vector3) => { let best = 0, bd = Infinity; for (let i = 0; i < 1000; i++) { const d = main.getPointAt(i / 1000).distanceToSquared(p); if (d < bd) { bd = d; best = i / 1000; } } return best; };
  const uA = near(ctrl[1]), uB = near(ctrl[2]);
  const GAP = 0.5;
  let off = 0, phase = 0, route: THREE.CatmullRomCurve3 | null = null, routeLen = 1;

  const placeMain = (uLead: number) => cars.forEach((c, k) => place(c, main, uLead - (k * GAP) / Lm));
  const placeRoute = (d: number) => cars.forEach((c, k) => {
    const dk = d - k * GAP;
    if (dk < 0) place(c, main, uA + dk / Lm);
    else if (dk > routeLen) place(c, main, uB + (dk - routeLen) / Lm);
    else place(c, route!, dk / routeLen);
  });
  // approach 0.9 s, stop at the tool 0.6 s, back to the main line 0.9 s
  const routeD = (t: number) => t < 0.9 ? 0.5 * easeOut(t / 0.9) * routeLen : t < 1.5 ? 0.5 * routeLen : (0.5 + 0.5 * ease((t - 1.5) / 0.9)) * routeLen;
  const DUR = 2.4;
  const clear = () => { sqlTube.material = spurDim; qdTube.material = spurDim; sqlLamp.material = lampOff(C.yellow); qdLamp.material = lampOff(C.yellow); lever.rotation.z = 0; };
  const toLoop = () => { clear(); route = null; o.mode = 'loop'; off = tp.timeAt(uB) - phase; };
  placeMain(0);
  steam(g, 0.1, 0.65, -0.15, rideTicks); steam(g, 0.1, 0.65, 3.55, rideTicks);
  flag(g, -3.0, 1.3, 2.25, C.yellow, rideTicks);
  const queue = crowd(g, 4);
  rideTicks.push((t) => {
    for (let i = 0; i < 4; i++) queue.put(i, -2.85 + i * 0.36, 0.5 + 0.08 * Math.abs(Math.sin(t * 4 + i)), 2.35, 0.12 * Math.sin(t * 2 + i));
    queue.done();
    if (o.mode !== 'loop') return;
    lever.rotation.z = 0.5 * Math.sin(t * 1.6);
    sqlLamp.material = isLit(t, 1.4) ? lampOn(C.yellow) : lampOff(C.yellow);
    qdLamp.material = isLit(t, 1.4, 0.5) ? lampOn(C.yellow) : lampOff(C.yellow);
  });
  return {
    ...o,
    get mode() { return o.mode; },
    update(dt, speed) {
      phase += dt * speed;
      if (o.mode === 'loop') placeMain(tp.u(phase + off));
      else if (o.mode === 'act') { o.actT += dt; placeRoute(routeD(Math.min(o.actT, DUR))); if (o.actT >= DUR) { o.mode = 'hold'; o.holdT = 0; } }
      else { o.holdT += dt; if (o.holdT > HOLD) toLoop(); }
    },
    act(action) {
      clear();
      const isSql = action === 'order';
      route = isSql ? sql : qd; routeLen = route.getLength();
      (isSql ? sqlTube : qdTube).material = spurLit;
      (isSql ? sqlLamp : qdLamp).material = lampOn(C.yellow);
      lever.rotation.z = isSql ? 0.5 : -0.5;
      o.mode = 'act'; o.actT = 0; placeRoute(0);
      return DUR;
    },
    finish() { if (o.mode === 'act') { o.actT = DUR; placeRoute(routeLen); o.mode = 'hold'; o.holdT = 0; } },
    reset() { if (o.mode !== 'loop') toLoop(); },
    busy: () => o.mode === 'act',
  };
}

// 02 · Replay Racers ------------------------------------------------------------------------------------------
function racers(r: Ride): RideObj {
  const o = common(r), g = o.group;
  const L = 3.6;
  const stadium = (rad: number) => (u: number) => {
    const P = 2 * L + TAU / 2 * rad * 2, s = frac(u) * P;
    const arc = Math.PI * rad;
    // u = 0 is the middle of the front straight
    let q = s + L / 2;
    if (q < L) return V(-L / 2 + q, 0, rad);                                     // front straight, +x
    q -= L; if (q < arc) { const f = q / rad; return V(L / 2 + rad * Math.sin(f), 0, rad * Math.cos(f)); }
    q -= arc; if (q < L) return V(L / 2 - q, 0, -rad);                           // back straight, −x
    q -= L; if (q < arc) { const f = q / rad; return V(-L / 2 - rad * Math.sin(f), 0, -rad * Math.cos(f)); }
    q -= arc; return V(-L / 2 + q, 0, rad);
  };
  const curveOf = (rad: number) => { const f = stadium(rad); return new (class extends THREE.Curve<THREE.Vector3> { getPoint(u: number, t = new THREE.Vector3()) { return t.copy(f(u)); } })(); };
  const shapeOf = (rad: number) => { const f = stadium(rad), s = new THREE.Shape(); for (let i = 0; i <= 64; i++) { const p = f(i / 64); if (i === 0) s.moveTo(p.x, -p.z); else s.lineTo(p.x, -p.z); } return s; };
  const track = shapeOf(2.15); track.holes.push(shapeOf(0.95) as unknown as THREE.Path);
  const tm = mesh(new THREE.ExtrudeGeometry(track, { depth: 0.08, bevelEnabled: false }), mat(C.asphalt, { rough: 0.9 }), 0, 0.08, 0);
  tm.rotation.x = -Math.PI / 2; g.add(tm);
  const lane = mesh(ribbon(curveOf(1.55), 0.05, 96, true), mat(C.path, { basic: true }), 0, 0.165, 0); g.add(lane);
  // start / finish: checkered strip
  const cv = document.createElement('canvas'); cv.width = 8; cv.height = 32;
  const cx = cv.getContext('2d')!; for (let i = 0; i < 2; i++) for (let j = 0; j < 8; j++) { cx.fillStyle = (i + j) % 2 ? '#111' : '#fff'; cx.fillRect(i * 4, j * 4, 4, 4); }
  const tex = new THREE.CanvasTexture(cv); tex.magFilter = THREE.NearestFilter; tex.colorSpace = THREE.SRGBColorSpace;
  const start = mesh(new THREE.PlaneGeometry(0.24, 1.2), new THREE.MeshBasicMaterial({ map: tex }), 0, 0.17, 1.55);
  start.rotation.x = -Math.PI / 2; g.add(start);
  // checkpoint gantry on the back straight
  for (const z of [-0.75, -2.35]) g.add(mesh(rbox(0.14, 1.25, 0.14, 0.04), mat(C.cream), 0, 0.62, z));
  g.add(mesh(rbox(0.2, 0.2, 1.8, 0.05), mat(C.purple), 0, 1.25, -1.55));
  const lampA = mesh(sphere(0.12), lampOff(C.dim), 0.12, 1.1, -1.25);   // inner lane = version A
  const lampB = mesh(sphere(0.12), lampOff(C.dim), 0.12, 1.1, -1.85);   // outer lane = version B
  g.add(lampA, lampB);
  // grandstand
  g.add(mesh(rbox(2.2, 0.4, 0.5, 0.08), mat(C.cream), 0, 0.2, 2.55), mesh(rbox(2.2, 0.35, 0.35, 0.08), mat(C.coral), 0, 0.5, 2.7));
  const fans = crowd(g, 7);
  rideTicks.push((t) => { for (let i = 0; i < 7; i++) fans.put(i, -0.9 + i * 0.3, 0.42 + 0.22 * Math.max(0, Math.sin(t * 5 - i * 0.9)), 2.45, 0.15 * Math.sin(t * 5 + i)); fans.done(); });
  flag(g, -1.15, 0.6, 2.7, C.car, rideTicks); flag(g, 0, 1.3, -2.35, C.coral, rideTicks);
  const car = (color: string) => {
    const c = new THREE.Group();
    c.add(mesh(rbox(0.3, 0.16, 0.52, 0.07), mat(color, { rough: 0.45 }), 0, 0.17, 0));
    c.add(mesh(rbox(0.2, 0.12, 0.2, 0.05), mat(C.clay), 0, 0.29, -0.04));
    g.add(c); return c;
  };
  const A = car(C.coral), B = car(C.car);
  const cA = curveOf(1.25), cB = curveOf(1.85);
  let phase = 0, offA = 0, offB = -0.12, uAend = 0, uBend = 0;
  const DUR = 2.6;
  rideTicks.push((t) => { if (o.mode !== 'loop') return; lampA.material = isLit(t, 1.2) ? lampOn(C.yellow) : lampOff(C.dim); lampB.material = isLit(t, 1.2, 0.5) ? lampOn(C.yellow) : lampOff(C.dim); });
  const clear = () => { lampA.material = lampOff(C.dim); lampB.material = lampOff(C.dim); };
  const pose = (t: number) => {
    const ub = ease(t / DUR), ua = 0.47 * easeOut(t / 1.5);
    place(A, cA, ua, 0.08); place(B, cB, ub, 0.08);
    lampB.material = ub >= 0.5 ? lampOn(C.green) : lampOff(C.dim);
    lampA.material = t >= 1.5 ? lampOn(C.red) : lampOff(C.dim);
    uAend = ua; uBend = ub;
  };
  const toLoop = () => { clear(); o.mode = 'loop'; offA = uAend - phase / 8; offB = uBend - phase / 8; };
  return {
    ...o,
    get mode() { return o.mode; },
    update(dt, speed) {
      phase += dt * speed;
      if (o.mode === 'loop') { place(A, cA, phase / 8 + offA, 0.08); place(B, cB, phase / 8 + offB, 0.08); }
      else if (o.mode === 'act') { o.actT += dt; pose(Math.min(o.actT, DUR)); if (o.actT >= DUR) { o.mode = 'hold'; o.holdT = 0; } }
      else { o.holdT += dt; if (o.holdT > HOLD) toLoop(); }
    },
    act() { clear(); o.mode = 'act'; o.actT = 0; pose(0); return DUR; },
    finish() { if (o.mode === 'act') { pose(DUR); o.mode = 'hold'; o.holdT = 0; } },
    reset() { if (o.mode !== 'loop') toLoop(); },
    busy: () => o.mode === 'act',
  };
}

// 03 · Ops Wheel -----------------------------------------------------------------------------------------------
function wheel(r: Ride): RideObj {
  const o = common(r), g = o.group;
  const H = 4.3, R = 3.0, N = 8;
  const rim = new THREE.Group(); rim.position.set(0, H, 0); g.add(rim);
  for (const z of [-0.32, 0.32]) {
    rim.add(mesh(new THREE.TorusGeometry(R, 0.07, 6, 56), mat(C.cream), 0, 0, z));
    rim.add(mesh(new THREE.TorusGeometry(R * 0.55, 0.04, 5, 40), mat(C.coral), 0, 0, z));
    const sp = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.03, 0.03, R, 5), mat(C.cream), 16);
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; m4.compose(V(Math.cos(a) * R / 2, Math.sin(a) * R / 2, z), new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), a - Math.PI / 2), V(1, 1, 1)); sp.setMatrixAt(i, m4); }
    rim.add(sp);
  }
  const bulbs = new THREE.InstancedMesh(sphere(0.07), mat('#fff', { basic: true }), 32);
  { const m4 = new THREE.Matrix4(); for (let i = 0; i < 32; i++) { const a = (i / 32) * TAU; m4.makeTranslation(Math.cos(a) * R, Math.sin(a) * R, i % 2 ? 0.34 : -0.34); bulbs.setMatrixAt(i, m4); bulbs.setColorAt(i, new THREE.Color(i % 4 ? C.yellow : C.coral)); } }
  rim.add(bulbs);
  rim.add(mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.9, 12).rotateX(Math.PI / 2), mat(C.yellow)));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(rod(V(sx * 1.75, 0, sz * 0.8), V(0, H, sz * 0.45), 0.09, mat(C.cream)));
  // boarding / viewing platform
  g.add(mesh(rbox(2.0, 0.36, 1.3, 0.08), mat(C.cream), 0, 0.18, 0.25));
  const platLamp = mesh(rbox(2.04, 0.06, 1.34, 0.03), lampOff(C.yellow), 0, 0.38, 0.25); g.add(platLamp);
  const colors = [C.mlflow, C.yellow, C.coral, C.purple, C.car, C.yellow, C.coral, C.purple];
  const gondolas = colors.map((c) => {
    const q = new THREE.Group();
    q.add(mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.4, 5), mat(C.dim), 0, -0.2, 0));
    const body = mesh(rbox(0.56, 0.5, 0.5, 0.12), mat(c), 0, -0.6, 0);
    q.add(body, mesh(rbox(0.62, 0.08, 0.56, 0.04), mat(C.cream), 0, -0.33, 0));
    q.userData.body = body; q.userData.color = c;
    g.add(q); return q;
  });
  const ω = TAU / 24;
  let swing = 0;
  let phase = 0, off = 0, a0 = 0, a1 = 0, angle = 0, target = -1;
  let swingT = 0;
  const pose = (a: number) => { angle = a; rim.rotation.z = a; gondolas.forEach((q, i) => { const b = a + (i / N) * TAU; q.position.set(Math.cos(b) * R, H + Math.sin(b) * R, 0); q.rotation.z = swing * Math.sin(b * 2 + swingT * 2.2 + i); }); };
  const DUR = 2.2;
  const clear = () => { platLamp.material = lampOff(C.yellow); gondolas.forEach((q) => (q.userData.body.material = mat(q.userData.color))); };
  const toLoop = () => { clear(); o.mode = 'loop'; off = angle + phase * ω; target = -1; };
  pose(0);
  swing = 0.14;
  flag(g, 0, H + 0.2, 0.55, C.coral, rideTicks, 0.9);
  const waiting = crowd(g, 3);
  rideTicks.push((t) => {
    swingT = t;
    chase(bulbs, t, C.yellow, C.coral, 6);
    for (let i = 0; i < 3; i++) waiting.put(i, -0.75 + i * 0.3, 0.4 + 0.07 * Math.abs(Math.sin(t * 3.5 + i)), 0.72, 0.1 * Math.sin(t * 2 + i * 2));
    waiting.done();
    if (o.mode === 'loop') platLamp.material = isLit(t, 1.6) ? lampOn(C.yellow) : lampOff(C.yellow);
  });
  return {
    ...o,
    get mode() { return o.mode; },
    update(dt, speed) {
      phase += dt * speed;
      if (o.mode === 'loop') pose(off - phase * ω);
      else if (o.mode === 'act') {
        o.actT += dt; pose(a0 + (a1 - a0) * ease(o.actT / 1.9));
        if (o.actT >= 1.9) platLamp.material = lampOn(C.yellow);
        if (o.actT >= DUR) { o.mode = 'hold'; o.holdT = 0; }
      } else { o.holdT += dt; if (o.holdT > HOLD) toLoop(); }
    },
    act(action) {
      clear();
      target = action === 'model' ? 0 : 4;
      a0 = angle;
      // keep turning the loop's way (clockwise) until the gondola hangs at the bottom (−90°)
      let delta = frac((a0 + (target / N) * TAU + Math.PI / 2) / TAU) * TAU;
      if (delta < 0.6) delta += TAU;
      a1 = a0 - delta;
      const q = gondolas[target]; q.userData.body.material = mat(q.userData.color, { emissive: q.userData.color, ei: 0.6 });
      o.mode = 'act'; o.actT = 0;
      return DUR;
    },
    finish() { if (o.mode === 'act') { pose(a1); platLamp.material = lampOn(C.yellow); o.mode = 'hold'; o.holdT = 0; } },
    reset() { if (o.mode !== 'loop') toLoop(); },
    busy: () => o.mode === 'act',
  };
}

// 04 · Data Rapids ---------------------------------------------------------------------------------------------
function rapids(r: Ride): RideObj & { setOffline(v: boolean): void } {
  const o = common(r), g = o.group;
  const main = loopCurve(2.6, 1.6, 0.95, 0, 0);
  g.add(mesh(ribbon(main, 1.05, 160, true), mat(C.cream), 0, 0.04, 0));
  const waterM = mat(C.water, { rough: 0.25, emissive: C.blue, ei: 0.25 });
  g.add(mesh(ribbon(main, 0.72, 160, true), waterM, 0, 0.07, 0));
  const side = new THREE.CatmullRomCurve3([V(2.6, 0, 0.75), V(3.25, 0, 0.7), V(3.7, 0, 0), V(3.25, 0, -0.7), V(2.6, 0, -0.75)], false, 'centripetal');
  g.add(mesh(ribbon(side, 0.95, 40, false), mat(C.cream), 0, 0.045, 0));
  const sideWater = mesh(ribbon(side, 0.6, 40, false), mat(C.water, { rough: 0.25, emissive: C.blue, ei: 0.1, opacity: 0.55 }), 0, 0.075, 0);
  g.add(sideWater);
  const near = (c: THREE.Curve<THREE.Vector3>, p: THREE.Vector3) => { let best = 0, bd = Infinity; for (let i = 0; i < 800; i++) { const d = c.getPointAt(i / 800).distanceToSquared(p); if (d < bd) { bd = d; best = i / 800; } } return best; };
  const uDock = near(main, V(-1.4, 0, 1.6)), uGate = near(main, V(0.7, 0, 1.6)), uDiv = near(main, V(2.6, 0, 0.75)), uJoin = near(main, V(2.6, 0, -0.75));
  // dock
  g.add(mesh(rbox(1.2, 0.18, 0.55, 0.04), mat(C.wood), -1.4, 0.1, 2.35));
  // FastAPI gate over the front channel
  const gp = main.getPointAt(uGate);
  for (const dz of [-0.55, 0.55]) g.add(mesh(rbox(0.14, 1.2, 0.14, 0.04), mat(C.fastapi), gp.x, 0.6, gp.z + dz));
  g.add(mesh(rbox(0.22, 0.22, 1.34, 0.06), mat(C.fastapi), gp.x, 1.2, gp.z));
  const gateLamp = mesh(sphere(0.12), lampOff(C.fastapi), gp.x, 1.42, gp.z); g.add(gateLamp);
  // LLM extractor hut (behind the loop) and rule parser hut (beside the side channel)
  const hut = (x: number, z: number, color: string, roof: string) => {
    g.add(mesh(rbox(1.0, 0.6, 0.6, 0.08), mat(color), x, 0.3, z), mesh(rbox(1.1, 0.12, 0.72, 0.04), mat(roof), x, 0.66, z));
    const l = mesh(sphere(0.11), lampOff(C.green), x, 0.86, z); g.add(l); return l;
  };
  const llmLamp = hut(0, -2.45, C.cream, C.purple);
  const ruleLamp = hut(3.75, -1.25, C.cream, C.coral);
  // diverter sluice
  const sluice = mesh(rbox(0.06, 0.24, 0.7, 0.02), mat(C.yellow), 2.6, 0.16, 0.75); g.add(sluice);
  const boat = (color: string, doc = false) => {
    const b = new THREE.Group();
    b.add(mesh(rbox(0.3, 0.14, 0.48, 0.07), mat(color, { rough: 0.5 }), 0, 0.12, 0));
    if (doc) b.add(mesh(rbox(0.2, 0.05, 0.26, 0.01), mat('#ffffff'), 0, 0.23, 0), mesh(rbox(0.2, 0.05, 0.26, 0.01), mat('#ffffff'), 0.02, 0.27, 0.02));
    else b.add(mesh(rbox(0.22, 0.1, 0.16, 0.04), mat(C.clay), 0, 0.22, 0.05));
    g.add(b); return b;
  };
  const boats = [C.coral, C.yellow, C.purple].map((c) => boat(c));
  const docBoat = boat('#ffe9a8', true); docBoat.visible = false;
  const tp = timedPath(main, 15);
  const sample = (c: THREE.Curve<THREE.Vector3>, u0: number, u1: number, n: number) => Array.from({ length: n + 1 }, (_, i) => c.getPointAt(frac(u0 + ((u1 - u0) * i) / n)));
  const unwrap = (u: number) => (u < uDock ? u + 1 : u);
  const onlineRoute = new THREE.CatmullRomCurve3(sample(main, uDock, uDock + 0.999, 80), false);
  const offlineRoute = new THREE.CatmullRomCurve3([...sample(main, uDock, unwrap(uDiv), 30), ...side.getSpacedPoints(16).slice(1, -1), ...sample(main, unwrap(uJoin), uDock + 0.999, 40)], false);
  // foam streaks run with the current, the huts puff, the sluice paddles
  const foam = new THREE.InstancedMesh(rbox(0.05, 0.02, 0.26, 0.01), mat('#ffffff', { basic: true, opacity: 0.7 }), 22);
  foam.frustumCulled = false; g.add(foam);
  const sideFoam = new THREE.InstancedMesh(rbox(0.05, 0.02, 0.2, 0.01), mat('#ffffff', { basic: true, opacity: 0.7 }), 5);
  sideFoam.frustumCulled = false; g.add(sideFoam);
  const dummy = new THREE.Object3D();
  steam(g, 0.25, 0.75, -2.45, rideTicks); steam(g, 4.0, 0.75, -1.25, rideTicks);
  flag(g, -1.9, 0.18, 2.45, C.blue, rideTicks);
  rideTicks.push((t) => {
    for (let i = 0; i < 22; i++) { place(dummy, main, t / 11 + i / 22, 0.085); dummy.translateX(((i * 7) % 5 - 2) * 0.12); dummy.updateMatrix(); foam.setMatrixAt(i, dummy.matrix); }
    for (let i = 0; i < 5; i++) { place(dummy, side, Math.min(0.999, frac(t / 3.5 + i / 5)), 0.09); dummy.translateX((i % 3 - 1) * 0.12); dummy.updateMatrix(); sideFoam.setMatrixAt(i, dummy.matrix); }
    foam.instanceMatrix.needsUpdate = sideFoam.instanceMatrix.needsUpdate = true;
    boats.forEach((b, i) => b.rotateZ(0.12 * Math.sin(t * 3 + i * 2)));
    sluice.rotation.y = (offline ? -0.9 : 0) + 0.12 * Math.sin(t * 2.4);
    if (o.mode === 'loop') { gateLamp.material = isLit(t, 1.5) ? lampOn(C.fastapi) : lampOff(C.fastapi); ruleLamp.material = isLit(t, 1.5, 0.5) ? lampOn(C.green) : lampOff(C.green); if (!offline) llmLamp.material = isLit(t, 1.5, 0.25) ? lampOn(C.green) : lampOff(C.green); }
  });
  let phase = 0, offline = false, route: THREE.Curve<THREE.Vector3> = onlineRoute;
  const DUR = 2.8;
  const clear = () => { gateLamp.material = lampOff(C.fastapi); ruleLamp.material = lampOff(C.green); llmLamp.material = offline ? lampOn(C.red) : lampOff(C.green); };
  const setOffline = (v: boolean) => {
    offline = v;
    sluice.rotation.y = v ? -0.9 : 0;
    sideWater.material = v ? mat(C.water, { rough: 0.25, emissive: C.blue, ei: 0.3 }) : mat(C.water, { rough: 0.25, emissive: C.blue, ei: 0.1, opacity: 0.55 });
    clear();
  };
  const pose = (t: number) => { docBoat.visible = true; place(docBoat, route, Math.min(0.999, ease(t / DUR)), 0.05); };
  const toLoop = () => { o.mode = 'loop'; docBoat.visible = false; clear(); };
  return {
    ...o,
    get mode() { return o.mode; },
    setOffline,
    update(dt, speed) {
      phase += dt * speed;
      boats.forEach((b, i) => place(b, main, tp.u(phase) + i / 3, 0.05));
      if (o.mode === 'act') { o.actT += dt; pose(Math.min(o.actT, DUR)); if (o.actT >= DUR) { o.mode = 'hold'; o.holdT = 0; } }
      else if (o.mode === 'hold') { o.holdT += dt; if (o.holdT > HOLD) toLoop(); }
    },
    act(_a, variant) {
      route = variant === 'offline' ? offlineRoute : onlineRoute;
      clear();
      gateLamp.material = lampOn(C.fastapi);
      if (variant === 'offline') ruleLamp.material = lampOn(C.green); else llmLamp.material = lampOn(C.green);
      o.mode = 'act'; o.actT = 0; pose(0);
      return DUR;
    },
    finish() { if (o.mode === 'act') { pose(DUR); o.mode = 'hold'; o.holdT = 0; } },
    reset() { if (o.mode !== 'loop') toLoop(); },
    busy: () => o.mode === 'act',
  };
}

// 05 · Release Tower -------------------------------------------------------------------------------------------
type TowerState = 'loop' | 'rising' | 'awaiting' | 'dropping' | 'released';
function tower(r: Ride): RideObj & { arm(): number; approve(): number; state(): TowerState } {
  const o = common(r), g = o.group;
  const TOP = 7.4, STAGE = 4.6, LOW = 0.55;
  g.add(mesh(rbox(1.7, 0.3, 1.7, 0.1), mat(C.cream), 0, 0.15, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.24, 0.3, TOP, 14), mat(C.cream), 0, TOP / 2, 0));
  const bands: THREE.Mesh[] = [];
  for (let y = 1; y < TOP; y += 1.2) { const b = mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.14, 14), mat(C.coral), 0, y, 0); bands.push(b); g.add(b); }
  g.add(mesh(new THREE.ConeGeometry(0.42, 0.6, 14), mat(C.coral), 0, TOP + 0.3, 0));
  const beacon = mesh(sphere(0.13), lampOn(C.yellow), 0, TOP + 0.7, 0); g.add(beacon);
  flag(g, 0, TOP + 0.35, 0, C.yellow, rideTicks, 1.0);
  // staging platform ring + lamps
  g.add(mesh(new THREE.TorusGeometry(0.95, 0.05, 6, 32).rotateX(Math.PI / 2), mat(C.yellow), 0, STAGE + 0.25, 0));
  g.add(mesh(rbox(0.5, 0.1, 0.5, 0.04), mat(C.cream), -1.05, STAGE - 0.1, 0));
  const amber = mesh(sphere(0.14), lampOff('#ffb020'), -1.05, STAGE + 0.1, 0); g.add(amber);
  g.add(mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.6, 6), mat(C.cream), 1.15, 0.3, 0.55));
  const green = mesh(sphere(0.2), lampOff(C.green), 1.15, 0.75, 0.55); g.add(green);
  // carriage
  const car = new THREE.Group(); g.add(car);
  car.add(mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.3, 18), mat(C.coral, { rough: 0.5 })));
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.3; const s = mesh(rbox(0.26, 0.34, 0.22, 0.06), mat(C.car), Math.cos(a) * 0.72, 0.05, Math.sin(a) * 0.72); s.rotation.y = -a; car.add(s); }
  // safety gate: two arms under the carriage at the staging height
  const arms = [-1, 1].map((sx) => {
    const pivot = new THREE.Group(); pivot.position.set(sx * 0.3, STAGE - 0.32, 0);
    const arm = mesh(rbox(0.75, 0.08, 0.14, 0.03), mat(C.yellow, { emissive: C.yellow, ei: 0.2 }), sx * 0.37, 0, 0);
    pivot.add(arm); g.add(pivot); return { pivot, sx };
  });
  const setGate = (closed: number) => arms.forEach(({ pivot, sx }) => (pivot.rotation.z = -sx * (1 - closed) * (Math.PI / 2 - 0.05))); // 1 = closed (horizontal)
  rideTicks.push((time) => {
    const lit = Math.floor(time * 4) % bands.length;
    bands.forEach((b, i) => (b.material = i === lit ? lampOn(C.coral) : mat(C.coral)));
    beacon.scale.setScalar(1 + 0.35 * Math.sin(time * 4));
    car.rotation.y = time * 0.9;
  });
  let state: TowerState = 'loop', phase = 0, t = 0, y0 = LOW, y = LOW, blink = 0;
  const loopY = (p: number) => { const q = frac(p / 10) * 10; return q < 3.6 ? LOW + (STAGE - LOW) * ease(q / 3.6) : q < 5.4 ? STAGE : STAGE - (STAGE - LOW) * ease((q - 5.4) / 4.6); };
  const setY = (v: number) => { y = v; car.position.y = v; };
  const lamps = () => { amber.material = state === 'awaiting' || state === 'rising' ? (blink % 1 < 0.6 ? lampOn('#ffb020') : lampOff('#ffb020')) : lampOff('#ffb020'); green.material = state === 'released' ? lampOn(C.green) : lampOff(C.green); };
  rideTicks.push((time) => {
    if (state !== 'loop') return;
    amber.material = y > STAGE - 0.4 && isLit(time, 0.7) ? lampOn('#ffb020') : lampOff('#ffb020');
    green.material = y < LOW + 0.5 && isLit(time, 0.7) ? lampOn(C.green) : lampOff(C.green);
  });
  let loopOff = 0;
  const RISE = 1.2, DROP = 1.3;
  setGate(0); setY(LOW);
  const toLoop = () => {
    // continue the loop from the current height (rising part if below the platform)
    let best = 4.5, bd = Infinity;
    for (let p = 0; p <= 4.5; p += 0.02) { const d = Math.abs(loopY(p) - y); if (d < bd) { bd = d; best = p; } }
    loopOff = best - phase; state = 'loop'; o.mode = 'loop'; setGate(0); lamps();
  };
  const obj = {
    ...o,
    get mode() { return o.mode; },
    state: () => state,
    update(dt: number, speed: number) {
      phase += dt * speed; blink += dt;
      if (state === 'loop') setY(loopY(phase + loopOff));
      else if (state === 'rising') { t += dt; setY(y0 + (STAGE - y0) * ease(t / RISE)); setGate(clamp01((t - RISE + 0.35) / 0.35)); if (t >= RISE) { state = 'awaiting'; o.mode = 'hold'; setGate(1); } }
      else if (state === 'dropping') {
        t += dt;
        setGate(1 - clamp01(t / 0.25));
        if (t < 0.25) setY(STAGE);
        else if (t < 0.95) setY(STAGE - (STAGE - LOW) * Math.pow((t - 0.25) / 0.7, 2));
        else setY(LOW + 0.14 * Math.sin(((t - 0.95) / 0.35) * Math.PI) * (1 - clamp01((t - 0.95) / 0.35)));
        if (t >= DROP) { state = 'released'; o.mode = 'hold'; setY(LOW); }
      }
      lamps();
    },
    arm() { y0 = y; t = 0; state = 'rising'; o.mode = 'act'; lamps(); return RISE; },
    approve() { if (state !== 'awaiting') return 0; t = 0; state = 'dropping'; o.mode = 'act'; return DROP; },
    act() { return obj.approve(); },
    finish() {
      if (state === 'rising') { setY(STAGE); setGate(1); state = 'awaiting'; o.mode = 'hold'; }
      else if (state === 'dropping') { setGate(0); setY(LOW); state = 'released'; o.mode = 'hold'; }
      lamps();
    },
    reset() { if (state !== 'loop') toLoop(); },
    busy: () => state === 'rising' || state === 'dropping',
  };
  return obj;
}

// 06 · Vision Carousel -----------------------------------------------------------------------------------------
function carousel(r: Ride): RideObj {
  const o = common(r), g = o.group;
  const turn = new THREE.Group(); turn.position.y = 0.3; g.add(turn);
  g.add(mesh(new THREE.CylinderGeometry(1.98, 2.02, 0.2, 32), mat(C.coral), 0, 0.1, 0));
  turn.add(mesh(new THREE.CylinderGeometry(1.9, 1.9, 0.12, 32), mat(C.cream), 0, 0.0, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.17, 0.17, 3.2, 12), mat(C.yellow, { metal: 0.3, rough: 0.4 }), 0, 1.8, 0));
  // striped canopy
  const cone = new THREE.ConeGeometry(2.15, 0.9, 16, 1).toNonIndexed();
  const cols: number[] = [], pos = cone.getAttribute('position');
  const c1 = new THREE.Color(C.coral), c2 = new THREE.Color(C.cream);
  for (let i = 0; i < pos.count; i += 3) {
    const ax = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3, az = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3;
    const k = Math.floor(((Math.atan2(az, ax) + Math.PI) / TAU) * 16 + 0.5) % 2;
    for (let j = 0; j < 3; j++) cols.push(...(k ? c1 : c2).toArray());
  }
  cone.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  cone.computeVertexNormals();
  const canopy = mesh(cone, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }), 0, 3.45, 0); g.add(canopy);
  g.add(mesh(new THREE.CylinderGeometry(2.16, 2.16, 0.22, 32, 1, true), mat(C.yellow), 0, 2.9, 0));
  g.add(mesh(sphere(0.14), lampOn(C.yellow), 0, 4.0, 0));
  const bulbs = new THREE.InstancedMesh(sphere(0.06), mat('#fff', { basic: true }), 20);
  { const m4 = new THREE.Matrix4(); for (let i = 0; i < 20; i++) { const a = (i / 20) * TAU; m4.makeTranslation(Math.cos(a) * 2.2, 2.82, Math.sin(a) * 2.2); bulbs.setMatrixAt(i, m4); bulbs.setColorAt(i, new THREE.Color(i % 2 ? C.yellow : '#fff3c4')); } }
  g.add(bulbs);
  // horses
  const RAD = 1.3, saddles = [C.coral, C.car, C.purple, C.yellow, C.blue, C.coral];
  const horses = saddles.map((sc, k) => {
    const a = (k / 6) * TAU;
    const holder = new THREE.Group(); holder.position.set(RAD * Math.sin(a), 0, RAD * Math.cos(a)); holder.rotation.y = a + Math.PI / 2; turn.add(holder);
    holder.add(mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.6, 5), mat(C.yellow, { metal: 0.4, rough: 0.35 }), 0, 1.3, 0));
    const h = new THREE.Group(); holder.add(h);
    h.add(mesh(rbox(0.22, 0.24, 0.56, 0.09), mat('#fbf4e6'), 0, 0, 0));
    const neck = mesh(rbox(0.15, 0.34, 0.15, 0.05), mat('#fbf4e6'), 0, 0.2, 0.26); neck.rotation.x = 0.45; h.add(neck);
    h.add(mesh(rbox(0.15, 0.14, 0.3, 0.05), mat('#fbf4e6'), 0, 0.35, 0.38));
    for (const [lx, lz] of [[-0.07, 0.2], [0.07, 0.2], [-0.07, -0.2], [0.07, -0.2]]) h.add(mesh(rbox(0.05, 0.3, 0.05, 0.02), mat('#fbf4e6'), lx, -0.24, lz));
    h.add(mesh(rbox(0.26, 0.06, 0.22, 0.03), mat(sc), 0, 0.14, -0.02));
    return { holder, h, k };
  });
  // saddle ticket A06 on horse 0 (outward side = local −x)
  const cv = document.createElement('canvas'); cv.width = 128; cv.height = 64;
  const x2 = cv.getContext('2d')!; x2.fillStyle = '#fff4da'; x2.fillRect(0, 0, 128, 64); x2.fillStyle = '#10172f'; x2.font = 'bold 44px ui-monospace, monospace'; x2.textAlign = 'center'; x2.textBaseline = 'middle'; x2.fillText('A06', 64, 34);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const plate = mesh(new THREE.PlaneGeometry(0.4, 0.2), new THREE.MeshBasicMaterial({ map: tex }), -0.14, 0.02, -0.02); plate.rotation.y = -Math.PI / 2;
  horses[0].h.add(plate);
  const boxM = mat(C.yellow, { basic: true });
  const detectBox = edgeBox(0.5, 0.95, 1.0, 0.035, boxM); detectBox.position.set(0, 0.04, 0.08);
  const ocrBox = edgeBox(0.08, 0.3, 0.5, 0.045, boxM); ocrBox.position.set(-0.15, 0.02, -0.02);
  detectBox.visible = ocrBox.visible = false; horses[0].h.add(detectBox, ocrBox);
  // scan gate in front of the turntable (+z), facing the camera: a horse stops right behind it
  for (const x of [-0.62, 0.62]) g.add(mesh(rbox(0.12, 2.45, 0.12, 0.04), mat(C.purple), x, 1.22, 2.3));
  g.add(mesh(rbox(1.4, 0.14, 0.16, 0.05), mat(C.purple), 0, 2.45, 2.3));
  const cam = new THREE.Group(); cam.position.set(0, 2.62, 2.3); g.add(cam);
  cam.add(mesh(rbox(0.3, 0.18, 0.22, 0.05), mat(C.clay)), mesh(sphere(0.06), lampOn('#b9a6ff'), 0, 0, -0.12));
  const beam = mesh(rbox(1.12, 0.05, 0.05, 0.02), mat('#b9a6ff', { basic: true }), 0, 1.2, 2.3); g.add(beam);
  const scan = mesh(new THREE.PlaneGeometry(1.12, 2.2), mat(C.purple, { basic: true, opacity: 0.0 }), 0, 1.25, 2.3); g.add(scan);
  const scanOn = mat('#b9a6ff', { basic: true, opacity: 0.28 }), scanOff = mat(C.purple, { basic: true, opacity: 0.0 });
  const ω = TAU / 12;
  let phase = 0, off = 0, ang = 0, a0 = 0, a1 = 0, bobAmp = 1, which = 'detect';
  const pose = (a: number, bob: number) => {
    ang = a; turn.rotation.y = a;
    horses.forEach(({ h, k }) => (h.position.y = 0.95 + bob * 0.15 * Math.sin(phase * (TAU / 1.8) + k * Math.PI)));
  };
  const DUR = 2.2;
  const clear = () => { detectBox.visible = ocrBox.visible = false; scan.material = scanOff; };
  const toLoop = () => { clear(); o.mode = 'loop'; off = ang - phase * ω; bobAmp = 1; };
  pose(0, 1);
  flag(g, 0, 3.95, 0, C.car, rideTicks, 0.8);
  rideTicks.push((t) => {
    canopy.rotation.y = ang;
    chase(bulbs, t, '#fff3c4', C.coral, 5, 3);
    cam.rotation.y = o.mode === 'loop' ? 0.6 * Math.sin(t * 1.5) : 0;
    beam.position.y = 1.25 + 0.95 * Math.sin(t * 2.2);
  });
  return {
    ...o,
    get mode() { return o.mode; },
    update(dt, speed) {
      phase += dt * speed;
      if (o.mode === 'loop') pose(off + phase * ω, 1);
      else if (o.mode === 'act') {
        o.actT += dt;
        bobAmp = 1 - clamp01(o.actT / 0.8);
        pose(a0 + (a1 - a0) * ease(o.actT / 1.6), bobAmp);
        scan.material = o.actT > 1.6 ? scanOn : scanOff;
        if (o.actT >= 1.95) (which === 'detect' ? detectBox : ocrBox).visible = true;
        if (o.actT >= DUR) { o.mode = 'hold'; o.holdT = 0; }
      } else { o.holdT += dt; if (o.holdT > HOLD) toLoop(); }
    },
    act(action) {
      clear(); which = action;
      a0 = ang;
      // horse 0 sits at the turntable angle; angle 0 puts it at the front, behind the scan gate
      let delta = frac(-a0 / TAU) * TAU;
      if (delta < 0.5) delta += TAU;
      a1 = a0 + delta;
      o.mode = 'act'; o.actT = 0;
      return DUR;
    },
    finish() { if (o.mode === 'act') { pose(a1, 0); scan.material = scanOn; (which === 'detect' ? detectBox : ocrBox).visible = true; o.mode = 'hold'; o.holdT = 0; } },
    reset() { if (o.mode !== 'loop') toLoop(); },
    busy: () => o.mode === 'act',
  };
}

// ------------------------------------------------------------------ the park
export type ParkEvents = {
  onPick(id: RideId): void;
  onHover(id: RideId | null): void;
  /** sign anchors in canvas pixels, whenever the view changes */
  onAnchors(pos: Record<RideId, [number, number]>): void;
};

export function createPark(canvas: HTMLCanvasElement, ev: ParkEvents, opts: { coarse: boolean }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: window.devicePixelRatio < 2, alpha: true, powerPreference: 'high-performance' });
  let pixelRatio = Math.min(window.devicePixelRatio, opts.coarse ? 1.5 : 2);
  renderer.setPixelRatio(pixelRatio);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 220);
  camera.rotation.x = -PITCH;
  const right = V(1, 0, 0), up = V(0, Math.cos(PITCH), -Math.sin(PITCH)), back = V(0, Math.sin(PITCH), Math.cos(PITCH));

  scene.add(new THREE.HemisphereLight('#b8c4ff', '#3a2e5c', 1.5));
  const sun = new THREE.DirectionalLight('#ffd6a8', 2.6);
  sun.position.set(-12, 20, 14);
  sun.castShadow = true;
  sun.shadow.mapSize.set(opts.coarse ? 1024 : 2048, opts.coarse ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -19, right: 19, top: 19, bottom: -19, near: 1, far: 60 });
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);
  const rim = new THREE.DirectionalLight('#9f7bff', 0.8); rim.position.set(14, 8, -16); scene.add(rim);

  // rides
  rideTicks = [];
  const objs = rides.map((r) => ({ coaster, racers, wheel, rapids, tower, carousel })[r.id](r));
  const byId = Object.fromEntries(objs.map((o) => [o.id, o])) as Record<RideId, RideObj>;
  const towerObj = byId.tower as ReturnType<typeof tower>;
  const rapidsObj = byId.rapids as ReturnType<typeof rapids>;
  objs.forEach((o) => scene.add(o.group));
  const proxies = objs.map((o) => o.proxy);

  // island, path, lamps, trees, entrance (rebuilt per layout)
  let world = new THREE.Group(); scene.add(world);
  let worldTicks: Tick[] = [];
  let time = 0, celebrateT = -1;
  let entranceBulbs: THREE.InstancedMesh | null = null;
  let layout: Layout = 'wide';

  function buildWorld() {
    scene.remove(world);
    const shared = new Set(geoCache.values());
    world.traverse((m) => { const geo = (m as THREE.Mesh).geometry; if (geo && !shared.has(geo)) geo.dispose(); });
    world = new THREE.Group(); scene.add(world);
    worldTicks = [];
    const walks: { c: THREE.Curve<THREE.Vector3>; closed: boolean }[] = [];
    const { w, d, entrance } = island[layout];
    const isl = new THREE.Mesh(new THREE.ExtrudeGeometry(roundedRect(w, d, 2.6), { depth: 1.4, bevelEnabled: true, bevelSize: 0.35, bevelThickness: 0.3, bevelSegments: 3, curveSegments: 10 }),
      [mat(C.grass, { rough: 0.95 }), mat(C.clay, { rough: 0.9 })]);
    isl.rotation.x = -Math.PI / 2; isl.position.y = -1.7; isl.receiveShadow = true;
    world.add(isl);
    // path: perimeter promenade (wide) or a central boulevard (tall), plus the entrance spur
    const pathM = mat(C.path, { rough: 0.85 });
    const lampsAt: THREE.Vector3[] = [];
    if (layout === 'wide') {
      const loop = loopCurve(w / 2 - 1.5, d / 2 - 1.6, 2.2, 0, 0);
      world.add(mesh(ribbon(loop, 1.1, 220, true), pathM, 0, 0.02, 0));
      walks.push({ c: loop, closed: true }, { c: loop, closed: true }, { c: new THREE.LineCurve3(V(0, 0, entrance[1] + 0.6), V(0, 0, 5.0)), closed: false });
      for (let i = 0; i < 18; i++) { const p = loop.getPointAt(i / 18), t = loop.getTangentAt(i / 18); lampsAt.push(V(p.x - t.z * 0.8, 0, p.z + t.x * 0.8)); }
      world.add(mesh(ribbon(new THREE.LineCurve3(V(0, 0, entrance[1]), V(0, 0, 4.9)), 1.1, 4, false), pathM, 0, 0.021, 0));
    } else {
      world.add(mesh(ribbon(new THREE.LineCurve3(V(0, 0, entrance[1]), V(0, 0, -d / 2 + 2)), 0.9, 8, false), pathM, 0, 0.02, 0));
      world.add(mesh(ribbon(new THREE.LineCurve3(V(-w / 2 + 1.5, 0, 3.0), V(w / 2 - 1.5, 0, 3.0)), 0.8, 8, false), pathM, 0, 0.021, 0));
      world.add(mesh(ribbon(new THREE.LineCurve3(V(-w / 2 + 1.5, 0, -4.4), V(w / 2 - 1.5, 0, -4.4)), 0.8, 8, false), pathM, 0, 0.021, 0));
      walks.push({ c: new THREE.LineCurve3(V(0, 0, entrance[1]), V(0, 0, -d / 2 + 2)), closed: false }, { c: new THREE.LineCurve3(V(-w / 2 + 1.5, 0, 3.0), V(w / 2 - 1.5, 0, 3.0)), closed: false }, { c: new THREE.LineCurve3(V(-w / 2 + 1.5, 0, -4.4), V(w / 2 - 1.5, 0, -4.4)), closed: false });
      for (let z = -d / 2 + 2.5; z < entrance[1] - 1; z += 3.2) lampsAt.push(V(0.75, 0, z));
      for (const x of [-6, -2.5, 2.5, 6]) lampsAt.push(V(x, 0, 3.6), V(x, 0, -3.8));
    }
    const post = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.04, 0.05, 1.1, 6), mat(C.clay), lampsAt.length);
    const bulb = new THREE.InstancedMesh(sphere(0.12), mat('#ffe7a3', { basic: true }), lampsAt.length);
    const m4 = new THREE.Matrix4();
    lampsAt.forEach((p, i) => { post.setMatrixAt(i, m4.makeTranslation(p.x, 0.55, p.z)); bulb.setMatrixAt(i, m4.makeTranslation(p.x, 1.15, p.z)); });
    world.add(post, bulb);
    worldTicks.push((t) => { for (let i = 0; i < bulb.count; i++) bulb.setColorAt(i, COL.set('#ffe7a3').multiplyScalar(0.72 + 0.28 * Math.sin(t * 2.4 - i * 0.7))); bulb.instanceColor!.needsUpdate = true; });
    // visitors stroll along the paths
    const nV = opts.coarse ? 14 : 24, people = crowd(world, nV), at = new THREE.Vector3(), dir = new THREE.Vector3();
    const lens = walks.map((k) => k.c.getLength());
    worldTicks.push((t) => {
      for (let i = 0; i < nV; i++) {
        const k = i % walks.length, { c, closed } = walks[k];
        const run = (t * (0.55 + (i % 4) * 0.12)) / lens[k] + i * 0.381, back = i % 2 === 1;
        const u = closed ? (back ? 1 - frac(run) : frac(run)) : 1 - Math.abs(1 - 2 * frac(run / 2));
        c.getPointAt(Math.min(0.9999, u), at); c.getTangentAt(Math.min(0.9999, u), dir);
        const side = back ? 0.24 : -0.24;
        people.put(i, at.x - dir.z * side, 0.02 + 0.07 * Math.abs(Math.sin(t * 6 + i)), at.z + dir.x * side, 0.1 * Math.sin(t * 6 + i));
      }
      people.done();
    });
    // trees on free grass
    const free = (x: number, z: number) => {
      if (Math.abs(x) > w / 2 - 0.9 || Math.abs(z) > d / 2 - 0.9) return false;
      for (const r of rides) { const [px, pz] = r.pos[layout]; const [a, b, c, dd] = r.foot; if (x > px + a - 0.7 && x < px + c + 0.7 && z > pz + b - 0.7 && z < pz + dd + 0.7) return false; }
      if (Math.abs(x - entrance[0]) < 3.6 && Math.abs(z - entrance[1]) < 1.8) return false;
      for (const p of lampsAt) if (Math.hypot(p.x - x, p.z - z) < 0.9) return false;
      return true;
    };
    const spots: [number, number, number][] = [];
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 400 && spots.length < (opts.coarse ? 14 : 22); i++) {
      const x = (rnd() - 0.5) * w, z = (rnd() - 0.5) * d;
      if (free(x, z) && spots.every(([sx, sz]) => Math.hypot(sx - x, sz - z) > 1.4)) spots.push([x, z, 0.7 + rnd() * 0.6]);
    }
    const crown = new THREE.InstancedMesh(new THREE.ConeGeometry(0.45, 1.2, 7), mat(C.pine, { rough: 0.9 }), spots.length);
    const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.07, 0.09, 0.4, 5), mat(C.trunk), spots.length);
    spots.forEach(([x, z, s], i) => {
      crown.setMatrixAt(i, m4.compose(V(x, 0.4 + 0.6 * s, z), new THREE.Quaternion(), V(s, s, s)));
      trunk.setMatrixAt(i, m4.compose(V(x, 0.2 * s, z), new THREE.Quaternion(), V(s, s, s)));
    });
    world.add(crown, trunk);
    worldTicks.push((t) => { // trees sway in the evening breeze
      spots.forEach(([x, z, sc], i) => { const a = 0.07 * Math.sin(t * 1.7 + x * 0.5 + i); crown.setMatrixAt(i, M4.compose(V(x - a * 0.6 * sc, 0.4 + 0.6 * sc, z), Q.setFromEuler(EUL.set(0.03 * Math.cos(t * 1.3 + i), 0, a)), V(sc, sc, sc))); });
      crown.instanceMatrix.needsUpdate = true;
    });
    // entrance: two pillars, an arch with a bulb string, and the ticket booth
    const ent = new THREE.Group(); ent.position.set(entrance[0], 0, entrance[1]);
    for (const x of [-1.5, 1.5]) ent.add(mesh(rbox(0.5, 2.3, 0.5, 0.1), mat(C.cream), x, 1.15, 0), mesh(rbox(0.62, 0.22, 0.62, 0.08), mat(C.coral), x, 2.35, 0));
    ent.add(mesh(rbox(3.6, 0.34, 0.36, 0.1), mat(C.coral), 0, 2.6, 0));
    ent.add(mesh(rbox(1.0, 1.0, 0.8, 0.1), mat(C.cream), 2.7, 0.5, 0.3), mesh(new THREE.ConeGeometry(0.8, 0.5, 4).rotateY(Math.PI / 4), mat(C.purple), 2.7, 1.25, 0.3));
    entranceBulbs = new THREE.InstancedMesh(sphere(0.08), mat('#fff', { basic: true }), 14);
    for (let i = 0; i < 14; i++) { entranceBulbs.setMatrixAt(i, m4.makeTranslation(-1.6 + (3.2 * i) / 13, 2.82, 0.2)); entranceBulbs.setColorAt(i, new THREE.Color('#8a7a55')); }
    ent.add(entranceBulbs);
    const eb = entranceBulbs;
    worldTicks.push((t) => { if (celebrateT < 0) chase(eb, t, '#a8935f', C.yellow, 6, 3); });
    flag(ent, -1.5, 2.4, 0, C.yellow, worldTicks); flag(ent, 1.5, 2.4, 0, C.car, worldTicks); flag(ent, 2.7, 1.4, 0.3, C.coral, worldTicks, 0.7);
    const barrier = new THREE.Group(); barrier.position.set(-1.2, 0.6, 0.4); barrier.add(mesh(rbox(2.2, 0.09, 0.09, 0.03), mat(C.yellow), 1.1, 0, 0)); ent.add(barrier);
    worldTicks.push((t) => { barrier.rotation.z = 0.6 + 0.6 * Math.sin(t * 1.1); });
    world.add(ent);
    world.traverse((m) => { if ((m as THREE.Mesh).isMesh) { m.castShadow = m !== isl && (m as THREE.Mesh).geometry.type !== 'ShapeGeometry'; m.receiveShadow = true; } });
    isl.castShadow = false;
    // sky: drifting clouds and two hot-air balloons (no shadows)
    const clouds = Array.from({ length: 5 }, (_, i) => {
      const c = new THREE.Group();
      for (const [cx, cy, cr] of [[-0.9, 0, 0.55], [0, 0.25, 0.8], [0.95, 0, 0.6]]) { const b = mesh(sphere(1), mat('#6f63b8', { rough: 1 }), cx, cy, 0); b.scale.setScalar(cr); c.add(b); }
      c.scale.setScalar(0.75 + (i % 3) * 0.2); world.add(c); return c;
    });
    const span = w + 22;
    worldTicks.push((t) => clouds.forEach((c, i) => c.position.set(frac(i / 5 + (t * (0.35 + (i % 3) * 0.12)) / span) * span - span / 2, (i % 3) * 1.3 - 0.6, -d / 2 - 7)));
    const balloons = ([[layout === 'wide' ? -5.0 : 0.4, C.coral], [layout === 'wide' ? 13.4 : 7.6, C.car]] as [number, string][]).map(([x, color]) => {
      const b = new THREE.Group();
      const env = mesh(sphere(0.85), mat(color)); env.scale.y = 1.15;
      b.add(env, mesh(rbox(0.4, 0.3, 0.4, 0.06), mat(C.wood), 0, -1.5, 0));
      for (const sx of [-0.17, 0.17]) b.add(rod(V(sx, -1.4, 0), V(sx * 2.6, -0.7, 0), 0.02, mat(C.cream)));
      world.add(b); return { b, x };
    });
    worldTicks.push((t) => balloons.forEach(({ b, x }, i) => { b.position.set(x + 1.1 * Math.sin(t * 0.25 + i * 2), 3.1 + 0.5 * Math.sin(t * 0.6 + i * 2.5), -d / 2 - 1.5); b.rotation.set(0, t * 0.3, 0.06 * Math.sin(t * 0.9 + i)); }));
    for (const k of [...rideTicks, ...worldTicks]) k(time);   // valid poses for the first (possibly paused) frame
    // place rides
    for (const o of objs) { const [x, z] = rides.find((r) => r.id === o.id)!.pos[layout]; o.group.position.set(x, 0, z); }
  }
  objs.forEach((o) => o.group.traverse((m) => { if ((m as THREE.Mesh).isMesh && m !== o.outline) { m.castShadow = true; m.receiveShadow = true; } }));

  // ---------------------------------------------------------------- camera
  let W = 1, H = 1, insetRight = 0, selected: RideId | null = null, hover: RideId | null = null;
  let view: View = { cx: 0, cy: 0, s: 30 }, from: View = view, to: View = view, camT = 1;
  const CAM_MS = 450;
  function targetView(): View {
    const over = fit(overviewPoints(layout), W, H, overviewRect(W, H, layout), 0.98);
    if (!selected) return over;
    const r = rides.find((x) => x.id === selected)!;
    const top = layout === 'tall' ? 12 : 60;
    const rect = { x: 12, y: top, w: Math.max(120, W - insetRight - 24), h: H - top - 12 };
    return fit(ridePoints(r, layout), W, H, rect, 0.8, over.s * 2.6);
  }
  function applyView(v: View) {
    view = v;
    camera.left = -W / 2; camera.right = W / 2; camera.top = H / 2; camera.bottom = -H / 2;
    camera.zoom = v.s; camera.updateProjectionMatrix();
    camera.position.copy(right).multiplyScalar(v.cx).addScaledVector(up, v.cy).addScaledVector(back, 90);
    const pos = {} as Record<RideId, [number, number]>;
    for (const r of rides) pos[r.id] = project(v, W, H, ...anchorWorld(r, layout));
    ev.onAnchors(pos);
  }
  function retarget(instant: boolean) {
    to = targetView();
    if (instant || paused) { camT = 1; applyView(to); } else { from = { ...view }; camT = 0; }
    kick();
  }

  // ---------------------------------------------------------------- loop
  let paused = false, active = true, raf = 0, last = 0, dirty = true;
  let frames = 0, frameTime = 0, slowFrames = 0, quality = 2;
  const stats = { frames: 0, seconds: 0, pixelRatio: () => pixelRatio, shadows: () => renderer.shadowMap.enabled };
  function kick() { dirty = true; if (!raf && active) { last = performance.now(); raf = requestAnimationFrame(frame); } }
  function anyBusy() { return objs.some((o) => o.busy()); }
  function frame(now: number) {
    raf = 0;
    if (!active) return;
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    const moving = !paused || camT < 1 || anyBusy() || celebrateT >= 0;
    if (camT < 1) { camT = Math.min(1, camT + (dt * 1000) / CAM_MS); const e = ease(camT); applyView({ cx: from.cx + (to.cx - from.cx) * e, cy: from.cy + (to.cy - from.cy) * e, s: from.s + (to.s - from.s) * e }); }
    if (moving) advance(dt);
    if (moving || dirty) render(dt);
    if (moving) raf = requestAnimationFrame(frame);
  }
  function advance(dt: number) {
    {
      time += dt;
      for (const o of objs) {
        const loopSpeed = paused ? 0 : selected && selected !== o.id ? 0.6 : 1;
        // a running action plays at full speed even while paused would never happen: pausing finishes it first
        o.update(o.busy() ? dt : paused ? 0 : dt, loopSpeed, time);
      }
      for (const k of rideTicks) k(time);
      for (const k of worldTicks) k(time);
      if (celebrateT >= 0 && entranceBulbs) {
        celebrateT += dt;
        const lit = Math.floor(celebrateT / 0.1);
        for (let i = 0; i < 14; i++) entranceBulbs.setColorAt(i, new THREE.Color(i <= lit ? (i % 2 ? C.yellow : '#ffffff') : '#8a7a55'));
        entranceBulbs.instanceColor!.needsUpdate = true;
        if (celebrateT > 4.5) { celebrateT = -1; for (let i = 0; i < 14; i++) entranceBulbs.setColorAt(i, new THREE.Color('#8a7a55')); entranceBulbs.instanceColor!.needsUpdate = true; }
      }
    }
  }
  function render(dt: number) {
    {
      renderer.render(scene, camera);
      dirty = false;
      stats.frames++; stats.seconds += dt;
      // adaptive quality: lower the pixel ratio, then drop shadows, when frames stay slow (spec §6 budget)
      if (!paused) {
        frames++; frameTime += dt;
        if (frames >= 60) {
          const fps = frames / frameTime;
          if (fps < 42) slowFrames++; else slowFrames = 0;
          if (slowFrames >= 2 && quality > 0) {
            quality--;
            if (quality === 1) { pixelRatio = Math.max(1, pixelRatio * 0.7); renderer.setPixelRatio(pixelRatio); renderer.setSize(W, H, false); }
            else { renderer.shadowMap.enabled = false; scene.traverse((m) => { const mm = (m as THREE.Mesh).material as THREE.Material | undefined; if (mm) mm.needsUpdate = true; }); }
            slowFrames = 0;
          }
          frames = 0; frameTime = 0;
        }
      }
    }
  }

  // ---------------------------------------------------------------- input (ray casting on the click proxies)
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function pick(e: PointerEvent): RideId | null {
    const b = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(proxies, false)[0];
    return hit ? (hit.object.userData.ride as RideId) : null;
  }
  let down: { x: number; y: number } | null = null;
  canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; });
  canvas.addEventListener('pointerup', (e) => {
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8) { down = null; return; }
    down = null;
    const id = pick(e);
    if (id) ev.onPick(id);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const id = pick(e);
    canvas.style.cursor = id ? 'pointer' : '';
    if (id !== hover) ev.onHover(id);
  });
  canvas.addEventListener('pointerleave', () => { canvas.style.cursor = ''; if (hover) ev.onHover(null); });

  function outlines() { for (const o of objs) o.outline.visible = o.id === hover || o.id === selected; kick(); }

  // ---------------------------------------------------------------- API used by Park.astro
  const api = {
    stats,
    resize(w: number, h: number) {
      W = Math.max(1, w); H = Math.max(1, h);
      renderer.setSize(W, H, false);
      retarget(true);
    },
    setLayout(l: Layout) { if (l !== layout || !world.children.length) { layout = l; buildWorld(); retarget(true); } },
    setInsetRight(px: number) { insetRight = px; },
    select(id: RideId | null) {
      if (selected && selected !== id) byId[selected].reset();
      selected = id; outlines(); retarget(false);
    },
    setHover(id: RideId | null) { hover = id; outlines(); },
    act(id: RideId, action: string, variant?: string) {
      const o = byId[id];
      const d = o.act(action, variant);
      if (paused) o.finish();
      kick();
      return paused ? 0 : d;
    },
    towerArm() { const d = towerObj.arm(); if (paused) towerObj.finish(); kick(); return paused ? 0 : d; },
    towerApprove() { const d = towerObj.approve(); if (paused) towerObj.finish(); kick(); return paused ? 0 : d; },
    setOffline(v: boolean) { rapidsObj.setOffline(v); kick(); },
    finish(id: RideId) { byId[id].finish(); kick(); },
    reset(id: RideId) { byId[id].reset(); kick(); },
    setPaused(p: boolean) {
      paused = p;
      if (p) { for (const o of objs) if (o.busy()) o.finish(); if (camT < 1) { camT = 1; applyView(to); } celebrateT = -1; }
      kick();
    },
    celebrate() { if (!paused) { celebrateT = 0; kick(); } },
    setActive(a: boolean) { active = a; if (a) kick(); else if (raf) { cancelAnimationFrame(raf); raf = 0; } },
    dispose() { api.setActive(false); renderer.dispose(); },
    calls: () => renderer.info.render.calls,
    /** test hook (exposed on window only with ?debug): advance the scene by fixed 1/60 s steps and draw once */
    step(seconds: number) {
      for (let i = 0; i < Math.round(seconds * 60); i++) {
        if (camT < 1) { camT = Math.min(1, camT + 1000 / 60 / CAM_MS); const e = ease(camT); applyView({ cx: from.cx + (to.cx - from.cx) * e, cy: from.cy + (to.cy - from.cy) * e, s: from.s + (to.s - from.s) * e }); }
        advance(1 / 60);
      }
      renderer.render(scene, camera);
    },
  };
  return api;
}

export type Park = ReturnType<typeof createPark>;
