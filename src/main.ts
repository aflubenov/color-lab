import "./style.css";
import { drawArrows } from "./arrows";
import {
  HARMONIES,
  angleOf,
  clampCenter,
  clampSize,
  colorAt,
  nearestPoint,
  placeNodes,
  type Harmony,
  type Placement,
  type Point,
} from "./harmony";
import { setUpPhoto } from "./photo";
import { HANDLE_RADIUS, SCALE, byId, draggable, onKeys, setPosition, svg } from "./wheel";

const harmonyButtons = byId<HTMLDivElement>("harmonies");
const hint = byId<HTMLParagraphElement>("hint");
const swatches = byId<HTMLUListElement>("swatches");
const variations = byId<HTMLButtonElement>("variations");
const diagram = byId<SVGGElement>("diagram");
const reset = byId<HTMLButtonElement>("reset");
const initialPlacement = (): Placement => ({ rotation: 0, center: { x: 0, y: 0 }, size: 0.7 });
let placement = initialPlacement();
let active: Harmony | null = null;
/** Where the selected harmony's colors are on the wheel; empty when none is selected. */
let harmonyPoints: Point[] = [];
let showVariations = false;
/** Repositions the elements of the current diagram. */
let update = () => {};

const getPhotoPoints = setUpPhoto(updateVariations);

/** Points an arrow from each photo color to the nearest color of the harmony. */
function updateVariations() {
  const photoPoints = getPhotoPoints();
  const ready = photoPoints.length > 0 && harmonyPoints.length > 0;
  showVariations &&= ready;
  variations.disabled = !ready;
  variations.setAttribute("aria-pressed", String(showVariations));
  drawArrows(
    showVariations
      ? photoPoints.map((from) => ({ from, to: nearestPoint(from, harmonyPoints) }))
      : [],
  );
}

function moveTo(center: Point) {
  placement.center = clampCenter(center, placement.size);
  update();
}

function rotateTo(rotation: number) {
  placement.rotation = ((rotation % 360) + 360) % 360;
  update();
}

function resizeTo(size: number) {
  placement.size = clampSize(size, placement.center);
  update();
}

function drawDiagram(harmony: Harmony) {
  const guide = svg("circle", { class: "guide" });
  const body = svg("g", {
    class: "body",
    tabindex: 0,
    role: "group",
    "aria-label": `${harmony.name} shape. Use the arrow keys to move it.`,
  });
  const hitArea = svg("path", { class: "hit" });
  const halo = svg("path", { class: "halo" });
  const outline = svg("path", { class: "outline" });
  const centerDot = svg("circle", { class: "center", r: 2.5 });
  body.append(hitArea, halo, outline, centerDot);

  const handles = harmony.nodes.map((_, i) =>
    svg("circle", {
      class: "handle",
      r: HANDLE_RADIUS,
      tabindex: 0,
      role: "slider",
      "aria-label": `Color ${i + 1}. Left and right rotate, up and down change saturation.`,
      "aria-valuemin": 0,
      "aria-valuemax": 360,
    }),
  );
  diagram.replaceChildren(guide, body, ...handles);

  const swatchItems = harmony.nodes.map(() => {
    const item = document.createElement("li");
    const chip = document.createElement("span");
    const label = document.createElement("code");
    chip.className = "chip";
    item.append(chip, label);
    return { item, chip, label };
  });
  swatches.replaceChildren(...swatchItems.map(({ item }) => item));

  draggable(body, (from) => {
    const { center } = placement;
    return (to) => moveTo({ x: center.x + to.x - from.x, y: center.y + to.y - from.y });
  });
  const step = (dx: number, dy: number) => () =>
    moveTo({ x: placement.center.x + dx, y: placement.center.y + dy });
  onKeys(body, {
    ArrowLeft: step(-0.02, 0),
    ArrowRight: step(0.02, 0),
    ArrowUp: step(0, -0.02),
    ArrowDown: step(0, 0.02),
  });

  handles.forEach((handle, i) => {
    const node = harmony.nodes[i];
    // The dragged dot follows the pointer; the rest of the shape turns and scales with it.
    draggable(handle, (from) => {
      const dot = placeNodes(harmony, placement)[i];
      const { center } = placement;
      return (to) => {
        const arm = { x: dot.x + to.x - from.x - center.x, y: dot.y + to.y - from.y - center.y };
        rotateTo(angleOf(arm) - node.angle);
        resizeTo(Math.hypot(arm.x, arm.y) / node.radius);
      };
    });
    const turn = (degrees: number) => () => rotateTo(placement.rotation + degrees);
    onKeys(handle, {
      ArrowLeft: turn(-2),
      ArrowRight: turn(2),
      ArrowUp: () => resizeTo(placement.size + 0.02),
      ArrowDown: () => resizeTo(placement.size - 0.02),
    });
  });

  update = () => {
    const points = placeNodes(harmony, placement);
    harmonyPoints = points;
    const corners = harmony.throughCenter ? [placement.center, ...points] : points;
    const path = `M${corners.map((p) => `${p.x * SCALE} ${p.y * SCALE}`).join("L")}Z`;
    for (const element of [hitArea, halo, outline]) element.setAttribute("d", path);
    setPosition(guide, placement.center);
    guide.setAttribute("r", String(placement.size * SCALE));
    setPosition(centerDot, placement.center);
    points.forEach((point, i) => {
      const color = colorAt(point);
      setPosition(handles[i], point);
      handles[i].style.fill = color;
      handles[i].setAttribute("aria-valuenow", String(Math.round(placement.rotation)));
      const saturation = Math.round(Math.hypot(point.x, point.y) * 100);
      handles[i].setAttribute("aria-valuetext", `${color}, saturation ${saturation}%`);
      swatchItems[i].chip.style.background = color;
      swatchItems[i].label.textContent = color;
    });
    updateVariations();
  };
  update();
}

function select(harmony: Harmony | null) {
  active = harmony;
  for (const button of harmonyButtons.querySelectorAll("button")) {
    button.setAttribute("aria-pressed", String(button.dataset.id === harmony?.id));
  }
  reset.hidden = !harmony;
  if (harmony) {
    hint.textContent = 
      "Drag a dot around the wheel to change hue, or in and out to change saturation. Drag the shape to move it.";
    drawDiagram(harmony);
  } else {
    hint.textContent = "Pick a harmony to show it on the wheel.";
    update = () => {};
    diagram.replaceChildren();
    swatches.replaceChildren();
    harmonyPoints = [];
    updateVariations();
  }
}

for (const harmony of HARMONIES) {
  const button = document.createElement("button");
  button.type = "button";
  button.dataset.id = harmony.id;
  button.textContent = harmony.name;
  button.addEventListener("click", () => select(active === harmony ? null : harmony));
  harmonyButtons.append(button);
}

reset.addEventListener("click", () => {
  placement = initialPlacement();
  update();
});

variations.addEventListener("click", () => {
  showVariations = !showVariations;
  updateVariations();
});

select(null);
