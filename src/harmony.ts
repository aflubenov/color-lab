/** Wheel space: center is (0,0), rim is radius 1, y points down, hue 0° (red) is at the top, clockwise. */
export interface Point {
  x: number;
  y: number;
}

export type Rgb = [r: number, g: number, b: number];

export interface Harmony {
  id: string;
  name: string;
  /** Points relative to the shape's own center. `radius` is a fraction of the placement's size. */
  nodes: { angle: number; radius: number }[];
  /** Outline goes through the shape's center, for harmonies that don't enclose it. */
  throughCenter?: boolean;
}

export interface Placement {
  /** Degrees, clockwise. */
  rotation: number;
  /** Where the shape's center sits on the wheel. */
  center: Point;
  /** Radius of the shape's bounding circle. A centered shape's outer colors have this saturation. */
  size: number;
}

/** Small enough for pale colors, large enough that the dots can still be told apart. */
const MIN_SIZE = 0.15;

const ring = (...angles: number[]) => angles.map((angle) => ({ angle, radius: 1 }));

export const HARMONIES: Harmony[] = [
  { id: "complementary", name: "Complementary", nodes: ring(0, 180) },
  { id: "analogous", name: "Analogous", nodes: ring(-30, 0, 30), throughCenter: true },
  { id: "triadic", name: "Triadic", nodes: ring(0, 120, 240) },
  { id: "split", name: "Split complementary", nodes: ring(0, 150, 210) },
  { id: "square", name: "Square", nodes: ring(0, 90, 180, 270) },
  { id: "tetradic", name: "Tetradic", nodes: ring(0, 60, 180, 240) },
  {
    id: "monochromatic",
    name: "Monochromatic",
    nodes: [1, 0.7, 0.4].map((radius) => ({ angle: 0, radius })),
    throughCenter: true,
  },
];

export function placeNodes(harmony: Harmony, { rotation, center, size }: Placement): Point[] {
  return harmony.nodes.map(({ angle, radius }) => {
    const rad = ((angle + rotation) * Math.PI) / 180;
    const r = radius * size;
    return { x: center.x + r * Math.sin(rad), y: center.y - r * Math.cos(rad) };
  });
}

/** Keeps the shape's bounding circle inside the wheel, so it also fits at any rotation. */
export function clampCenter(p: Point, size: number): Point {
  const max = 1 - size;
  const distance = Math.hypot(p.x, p.y);
  return distance <= max ? p : { x: (p.x / distance) * max, y: (p.y / distance) * max };
}

/** Largest size is where the bounding circle touches the wheel's rim. */
export function clampSize(size: number, center: Point): number {
  return Math.max(MIN_SIZE, Math.min(size, 1 - Math.hypot(center.x, center.y)));
}

/** The closest of `points` to `from`, in a straight line across the wheel. */
export function nearestPoint(from: Point, points: Point[]): Point {
  const distance = (p: Point) => Math.hypot(p.x - from.x, p.y - from.y);
  return points.reduce((best, p) => (distance(p) < distance(best) ? p : best));
}

/** Clockwise angle in degrees from straight up. */
export function angleOf(p: Point): number {
  return (Math.atan2(p.x, -p.y) * 180) / Math.PI;
}

/** HSV color at a point: angle is hue, distance is saturation. The wheel itself shows value = 1. */
export function colorAt(p: Point, value = 1): string {
  const hue = (angleOf(p) + 360) % 360;
  const saturation = Math.min(1, Math.hypot(p.x, p.y));
  const channel = (n: number) => {
    const k = (n + hue / 60) % 6;
    const level = value * (1 - saturation * Math.max(0, Math.min(k, 4 - k, 1)));
    return Math.round(level * 255).toString(16).padStart(2, "0");
  };
  return `#${channel(5)}${channel(3)}${channel(1)}`.toUpperCase();
}

/** Inverse of colorAt(), for channels 0-255. */
export function locateColor([r, g, b]: Rgb): { point: Point; value: number } {
  const max = Math.max(r, g, b);
  const chroma = max - Math.min(r, g, b);
  if (chroma === 0) return { point: { x: 0, y: 0 }, value: max / 255 };
  let sector: number;
  if (max === r) sector = (g - b) / chroma;
  else if (max === g) sector = (b - r) / chroma + 2;
  else sector = (r - g) / chroma + 4;
  const rad = (sector * Math.PI) / 3;
  const saturation = chroma / max;
  return {
    point: { x: saturation * Math.sin(rad), y: -saturation * Math.cos(rad) },
    value: max / 255,
  };
}
