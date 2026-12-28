import type { Point } from "./harmony";
import { HANDLE_RADIUS, PHOTO_DOT_RADIUS, SCALE, byId, svg } from "./wheel";

// Sizes in SVG units.
const GAP = 1.5;
const MIN_LENGTH = 1;
const HEAD_LENGTH = 5;
const HEAD_HALF_WIDTH = 3;
const SHAFT_HALF_WIDTH = 0.8;

const layer = byId<SVGGElement>("arrows");

/** Outline of an arrow between the edges of two dots, or null if they already touch. */
function arrowPath(from: Point, to: Point): string | null {
  const dx = (to.x - from.x) * SCALE;
  const dy = (to.y - from.y) * SCALE;
  const distance = Math.hypot(dx, dy);
  const start = PHOTO_DOT_RADIUS + GAP;
  const end = distance - HANDLE_RADIUS - GAP;
  if (end - start < MIN_LENGTH) return null;

  const neck = Math.max(start, end - HEAD_LENGTH);
  const corners = [
    [start, -SHAFT_HALF_WIDTH],
    [neck, -SHAFT_HALF_WIDTH],
    [neck, -HEAD_HALF_WIDTH],
    [end, 0],
    [neck, HEAD_HALF_WIDTH],
    [neck, SHAFT_HALF_WIDTH],
    [start, SHAFT_HALF_WIDTH],
  ].map(([along, across]) => {
    const x = from.x * SCALE + (dx * along - dy * across) / distance;
    const y = from.y * SCALE + (dy * along + dx * across) / distance;
    return `${x} ${y}`;
  });
  return `M${corners.join("L")}Z`;
}

export function drawArrows(arrows: { from: Point; to: Point }[]) {
  const paths = arrows.map(({ from, to }) => arrowPath(from, to)).filter((d) => d !== null);
  layer.replaceChildren(...paths.map((d) => svg("path", { class: "arrow", d })));
}
