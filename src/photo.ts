import { colorAt, locateColor, type Point, type Rgb } from "./harmony";
import { SCALE, byId, draggable, onKeys, overlay, svg } from "./wheel";

const COLOR_COUNT = 6;
/** Photos are shrunk to this before sampling, which also averages out noise. */
const SAMPLE_SIZE = 200;
/** Longer labels are shortened on the wheel; the list shows them in full. */
const MAX_WHEEL_LABEL = 18;
const DOT_RADIUS = 5.5;

/** Random pixels, preferring ones that differ from those already picked. */
function pickColors(pixels: Rgb[], count: number): Rgb[] {
  const picked: Rgb[] = [];
  let minDistance = 80;
  while (picked.length < count) {
    const color = pixels[Math.floor(Math.random() * pixels.length)];
    const distinct = picked.every(
      (other) => Math.hypot(...color.map((channel, i) => channel - other[i])) >= minDistance,
    );
    if (distinct) picked.push(color);
    else minDistance -= 0.25; // Photos with few colors eventually accept similar ones.
  }
  return picked;
}

function readPixels(image: HTMLImageElement): Rgb[] {
  const { naturalWidth, naturalHeight } = image;
  const scale = Math.min(1, SAMPLE_SIZE / Math.max(naturalWidth, naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(naturalHeight * scale));
  const context = canvas.getContext("2d")!;
  context.imageSmoothingQuality = "high";
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  const pixels: Rgb[] = [];
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] > 127) pixels.push([data[i], data[i + 1], data[i + 2]]);
  }
  return pixels;
}

function textColorOn(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return 0.299 * r + 0.587 * g + 0.114 * b > 140 ? "#111" : "#fff";
}

/** One photo color: its dot on the wheel and its row in the list. */
function createColor(rgb: Rgb, number: number) {
  // Dragging the dot changes the point (hue and saturation); the slider changes the value (brightness).
  let { point, value } = locateColor(rgb);

  const dot = svg("g", { class: "photo-dot", tabindex: 0, role: "group" });
  const fill = svg("circle", { r: DOT_RADIUS });
  const dotNumber = svg("text", { class: "dot-number" });
  const dotLabel = svg("text", { class: "dot-label" });
  dotNumber.textContent = String(number);
  dot.append(svg("circle", { class: "rim", r: DOT_RADIUS }), fill, dotNumber, dotLabel);

  const row = document.createElement("li");
  const chip = document.createElement("span");
  chip.className = "number";
  chip.textContent = String(number);
  const label = document.createElement("input");
  label.type = "text";
  label.placeholder = "Add a label";
  label.setAttribute("aria-label", `Label for color ${number}`);
  const code = document.createElement("code");
  const brightness = document.createElement("input");
  brightness.type = "range";
  brightness.max = "255"; // Same steps as a color channel, so the photo's brightness fits exactly.
  brightness.value = String(Math.round(value * 255));
  brightness.setAttribute("aria-label", `Brightness of color ${number}`);
  row.append(chip, label, code, brightness);

  const update = () => {
    const color = colorAt(point, value);
    const textColor = textColorOn(color);
    dot.setAttribute("transform", `translate(${point.x * SCALE} ${point.y * SCALE})`);
    dot.setAttribute(
      "aria-label",
      `Color ${number}, ${label.value || "no label"}, ${color}. Use the arrow keys to move it.`,
    );
    const name = label.value.trim();
    dotLabel.textContent =
      name.length > MAX_WHEEL_LABEL ? `${name.slice(0, MAX_WHEEL_LABEL - 1).trimEnd()}…` : name;
    // On the side facing the wheel's center, so the text doesn't run off the edge.
    const side = point.x > 0 ? -1 : 1;
    dotLabel.setAttribute("x", String(side * (DOT_RADIUS + 3)));
    dotLabel.setAttribute("text-anchor", side > 0 ? "start" : "end");
    fill.style.fill = color;
    dotNumber.style.fill = textColor;
    chip.style.background = color;
    chip.style.color = textColor;
    code.textContent = color;
    brightness.style.setProperty("--brightest", colorAt(point));
    brightness.setAttribute("aria-valuetext", `${Math.round(value * 100)}%`);
  };
  const moveTo = ({ x, y }: Point) => {
    const overshoot = Math.max(1, Math.hypot(x, y));
    point = { x: x / overshoot, y: y / overshoot };
    update();
  };

  draggable(dot, (from) => {
    const start = point;
    return (to) => moveTo({ x: start.x + to.x - from.x, y: start.y + to.y - from.y });
  });
  const step = (dx: number, dy: number) => () => moveTo({ x: point.x + dx, y: point.y + dy });
  onKeys(dot, {
    ArrowLeft: step(-0.02, 0),
    ArrowRight: step(0.02, 0),
    ArrowUp: step(0, -0.02),
    ArrowDown: step(0, 0.02),
  });
  label.addEventListener("input", update);
  brightness.addEventListener("input", () => {
    value = brightness.valueAsNumber / 255;
    update();
  });

  update();
  return { dot, row };
}

export function setUpPhoto() {
  const button = byId<HTMLButtonElement>("photo-button");
  const input = byId<HTMLInputElement>("photo-input");
  const hint = byId<HTMLParagraphElement>("photo-hint");
  const list = byId<HTMLOListElement>("photo-colors");
  const dots = byId<SVGGElement>("photo-dots");
  let latestFile: File | undefined;

  async function load(file: File) {
    latestFile = file;
    const image = new Image();
    image.src = URL.createObjectURL(file);
    let pixels: Rgb[] = [];
    try {
      await image.decode();
      pixels = readPixels(image);
    } catch {
      // Not an image this browser can read; reported below.
    }
    if (file !== latestFile || pixels.length === 0) {
      URL.revokeObjectURL(image.src);
      if (file === latestFile) {
        hint.textContent = "That file couldn't be opened. Try a JPG, PNG or WebP photo.";
      }
      return;
    }

    const preview = byId<HTMLImageElement>("photo-preview");
    URL.revokeObjectURL(preview.src);
    preview.src = image.src;
    preview.hidden = false;

    const colors = pickColors(pixels, COLOR_COUNT).map((rgb, i) => createColor(rgb, i + 1));
    dots.replaceChildren(...colors.map(({ dot }) => dot));
    list.replaceChildren(...colors.map(({ row }) => row));
    button.textContent = "Change photo";
    hint.textContent = 
      "Drag a numbered dot to change its hue and saturation. Use its slider to change the brightness.";
  }

  new ResizeObserver(([{ contentRect }]) => {
    overlay.style.setProperty("--unit", String((2 * SCALE) / contentRect.width));
  }).observe(overlay);

  button.addEventListener("click", () => input.click());
  input.addEventListener("change", () => {
    const file = input.files?.[0];
    input.value = ""; // So choosing the same photo again picks new colors.
    if (file) void load(file);
  });
}
