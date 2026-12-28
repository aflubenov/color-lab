import type { Point } from "./harmony";

export const byId = <T extends Element>(id: string) => document.getElementById(id) as unknown as T;

export const overlay = byId<SVGSVGElement>("overlay");

/** SVG units per wheel radius; matches the overlay's viewBox. */
export const SCALE = 100;

/** Dot sizes in SVG units. */
export const HANDLE_RADIUS = 6;
export const PHOTO_DOT_RADIUS = 5.5;

export function svg<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attributes: Record<string, string | number>,
): SVGElementTagNameMap[K] {
  const element = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
  return element;
}

export function setPosition(element: SVGCircleElement, p: Point) {
  element.setAttribute("cx", String(p.x * SCALE));
  element.setAttribute("cy", String(p.y * SCALE));
}

/** Any HTML or SVG element. In this order, TypeScript finds the specific event types first. */
type InteractiveElement = GlobalEventHandlers & Element;

/** Pointer travel, in screen pixels, that turns a click into a drag. */
const DRAG_THRESHOLD = 3;

function pointerPosition(event: PointerEvent): Point {
  const box = overlay.getBoundingClientRect();
  return {
    x: ((event.clientX - box.left) / box.width) * 2 - 1,
    y: ((event.clientY - box.top) / box.height) * 2 - 1,
  };
}

/**
 * `start` receives the grab point and returns the handler for later pointer positions.
 * `locate` converts a pointer event to those positions; by default they are in wheel space.
 */
export function draggable(
  element: InteractiveElement,
  start: (from: Point) => (to: Point) => void,
  locate: (event: PointerEvent) => Point = pointerPosition,
) {
  element.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || !event.isPrimary) return;
    const onDrag = start(locate(event));
    let moved = false;
    const drag = new AbortController();
    const { signal } = drag;
    element.setPointerCapture(event.pointerId);
    element.classList.add("dragging");
    const onMove = (e: PointerEvent) => {
      moved ||= Math.hypot(e.clientX - event.clientX, e.clientY - event.clientY) >= DRAG_THRESHOLD;
      if (moved) onDrag(locate(e));
    };
    element.addEventListener("pointermove", onMove, { signal });
    element.addEventListener(
      "lostpointercapture",
      () => {
        element.classList.remove("dragging");
        drag.abort();
      },
      { signal },
    );
  });
}

export function onKeys(element: InteractiveElement, keys: Record<string, () => void>) {
  element.addEventListener("keydown", (event) => {
    const action = keys[event.key];
    if (!action) return;
    event.preventDefault();
    action();
  });
}
