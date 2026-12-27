// Pure camera math shared by the Three.js scene, the static park (SVG) and the sign positions.
// No Three.js import here, so the static fallback can use it without loading the 3D bundle.
import { rides, island, type Ride } from '../../data/rides';

export type Layout = 'wide' | 'tall';
export const PITCH = (36 * Math.PI) / 180; // camera looks down at 36° from the horizon (orthographic)
const COS = Math.cos(PITCH), SIN = Math.sin(PITCH);

// World point → camera-plane coordinates (x right, y up). Camera up = (0, cos p, -sin p): +z (towards the viewer) goes down.
export function plane(x: number, y: number, z: number): [number, number] {
  return [x, y * COS - z * SIN];
}

export const ridePos = (r: Ride, layout: Layout) => r.pos[layout];

/** The box the overview camera must show: the island plus the tallest rides. */
export function overviewPoints(layout: Layout): [number, number, number][] {
  const { w, d } = island[layout];
  const pts: [number, number, number][] = [];
  for (const x of [-w / 2, w / 2]) for (const z of [-d / 2, d / 2]) { pts.push([x, 0.3, z]); pts.push([x, -1.4, z]); }
  for (const r of rides) {
    const [x, y, z] = anchorWorld(r, layout);
    pts.push([x, y + 0.9, z]);
  }
  return pts;
}

export function ridePoints(r: Ride, layout: Layout): [number, number, number][] {
  const [x, z] = r.pos[layout];
  const [a, b, c, d] = r.foot;
  const pts: [number, number, number][] = [];
  for (const px of [a, c]) for (const pz of [b, d]) { pts.push([x + px, 0, z + pz]); pts.push([x + px, r.height, z + pz]); }
  return pts;
}

export type View = { cx: number; cy: number; s: number }; // camera-plane centre and pixels per world unit
export type Rect = { x: number; y: number; w: number; h: number };

/** Fit points into a pixel rectangle of a W×H canvas. Returns where the canvas centre must look and the zoom. */
export function fit(points: [number, number, number][], W: number, H: number, rect: Rect, margin = 0.9, maxS = Infinity): View {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const [x, y, z] of points) {
    const [px, py] = plane(x, y, z);
    x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py);
  }
  const s = Math.min(maxS, (Math.min(rect.w / (x1 - x0), rect.h / (y1 - y0))) * margin);
  const ccx = (x0 + x1) / 2, ccy = (y0 + y1) / 2;
  // the box centre must land on the rect centre
  const ox = rect.x + rect.w / 2 - W / 2;
  const oy = H / 2 - (rect.y + rect.h / 2);
  return { cx: ccx - ox / s, cy: ccy - oy / s, s };
}

/** World point → canvas pixels for a view. */
export function project(v: View, W: number, H: number, x: number, y: number, z: number): [number, number] {
  const [px, py] = plane(x, y, z);
  return [W / 2 + (px - v.cx) * v.s, H / 2 - (py - v.cy) * v.s];
}

export const anchorWorld = (r: Ride, layout: Layout): [number, number, number] => {
  const [x, z] = r.pos[layout];
  const a = (layout === 'tall' && r.anchorTall) || r.anchor;
  return [x + a[0], a[1], z + a[2]];
};

/** The static park (SVG) is drawn at these viewBox sizes with the overview camera; signs map through `meet` scaling. */
export const STATIC_SIZES: Record<Layout, [number, number]> = { wide: [1440, 836], tall: [390, 780] };
/** Where the whole park sits in the full-screen stage: below the name on phones, above the hint line everywhere. */
export const overviewRect = (W: number, H: number, l: Layout): Rect => (l === 'wide' ? { x: 8, y: 14, w: W - 16, h: H - 40 } : { x: 4, y: 104, w: W - 8, h: H - 160 });
export const staticView = (layout: Layout) => { const [W, H] = STATIC_SIZES[layout]; return fit(overviewPoints(layout), W, H, overviewRect(W, H, layout), 0.98); };
export function staticAnchors(layout: Layout) {
  const [W, H] = STATIC_SIZES[layout];
  const v = staticView(layout);
  return Object.fromEntries(rides.map((r) => [r.id, project(v, W, H, ...anchorWorld(r, layout))])) as Record<Ride['id'], [number, number]>;
}
