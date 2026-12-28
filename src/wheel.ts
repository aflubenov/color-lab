import type { Point } from "./harmony";

export const byId = <T extends Element>(id: string) => document.getElementById(id) as unknown as T;

export const overlay = byId<SVGSVGElement>("overlay");

/** SVG units per wheel radius; matches the overlay's viewBox. */
export const SCALE = 100;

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

function pointerPosition(event: PointerEvent): Point {
  const box = overlay.getBoundingClientRect();
  return {
    x: ((event.clientX - box.left) / box.width) * 2 - 1,
    y: ((event.clientY - box.top) / box.height) * 2 - 1,
  };
}

/** `start` receives the grab point and returns the handler for later pointer positions. */
export function draggable(element: SVGElement, start: (from: Point) => (to: Point) => void) {
  element.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || !event.isPrimary) return;
    const onDrag = start(pointerPosition(event));
    const drag = new AbortController();
    const { signal } = drag;
    element.setPointerCapture(event.pointerId);
    element.classList.add("dragging");
    element.addEventListener("pointermove", (e) => onDrag(pointerPosition(e)), { signal });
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

export function onKeys(element: SVGElement, keys: Record<string, () => void>) {
  element.addEventListener("keydown", (event) => {
    const action = keys[event.key];
    if (!action) return;
    event.preventDefault();
    action();
  });
}
