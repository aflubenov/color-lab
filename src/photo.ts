import { colorAt, locateColor, type Point, type Rgb } from "./harmony";
import { PHOTO_DOT_RADIUS, SCALE, byId, draggable, onKeys, overlay, svg } from "./wheel";

const COLOR_COUNT = 6;
/** Photos are shrunk to this before sampling, which also averages out noise. */
const SAMPLE_SIZE = 200;
/** Longer labels are shortened next to the dots; the list shows them in full. */
const MAX_DOT_LABEL = 18;

/** The photo's color at a spot (0-1 across and down), or null where the photo is transparent. */
function sample({ data, width, height }: ImageData, spot: Point): Rgb | null {
  const x = Math.min(width - 1, Math.floor(spot.x * width));
  const y = Math.min(height - 1, Math.floor(spot.y * height));
  const i = (y * width + x) * 4;
  return data[i + 3] > 127 ? [data[i], data[i + 1], data[i + 2]] : null;
}

/** Random spots, preferring ones whose colors differ from those already picked. */
function pickSpots(photo: ImageData, count: number): { spot: Point; rgb: Rgb }[] {
  const { width, height } = photo;
  const candidates: { spot: Point; rgb: Rgb }[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const spot = { x: (x + 0.5) / width, y: (y + 0.5) / height };
      const rgb = sample(photo, spot);
      if (rgb) candidates.push({ spot, rgb });
    }
  }
  if (candidates.length === 0) return [];

  const picked: typeof candidates = [];
  let minDistance = 80;
  while (picked.length < count) {
    const candidate = candidates[Math.floor(Math.random() * candidates.length)];
    const distinct = picked.every(
      ({ rgb }) => Math.hypot(...rgb.map((channel, i) => channel - candidate.rgb[i])) >= minDistance,
    );
    if (distinct) picked.push(candidate);
    else minDistance -= 0.25; // Photos with few colors eventually accept similar ones.
  }
  return picked;
}

function readPhoto(image: HTMLImageElement): ImageData {
  const { naturalWidth, naturalHeight } = image;
  const scale = Math.min(1, SAMPLE_SIZE / Math.max(naturalWidth, naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(naturalHeight * scale));
  const context = canvas.getContext("2d")!;
  context.imageSmoothingQuality = "high";
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return context.getImageData(0, 0, canvas.width, canvas.height);
}

function textColorOn(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return 0.299 * r + 0.587 * g + 0.114 * b > 140 ? "#111" : "#fff";
}

/** Mouse position on the photo, in the same 0-1 coordinates as spots. */
function photoPosition(event: MouseEvent): Point {
  const box = byId<HTMLDivElement>("photo-spots").getBoundingClientRect();
  return { x: (event.clientX - box.left) / box.width, y: (event.clientY - box.top) / box.height };
}

type PhotoColor = ReturnType<typeof createColor>;

/** One photo color: its dot on the wheel, its marker on the photo and its row in the list. */
function createColor(
  photo: ImageData,
  spot: Point,
  rgb: Rgb,
  number: number,
  onChange: () => void,
) {
  // Dragging the dot changes the point (hue and saturation); the slider changes the value (brightness).
  let { point, value } = locateColor(rgb);

  const dot = svg("g", { class: "photo-dot", tabindex: 0, role: "group" });
  const fill = svg("circle", { r: PHOTO_DOT_RADIUS });
  const dotNumber = svg("text", { class: "dot-number" });
  const dotLabel = svg("text", { class: "dot-label" });
  dotNumber.textContent = String(number);
  dot.append(svg("circle", { class: "rim", r: PHOTO_DOT_RADIUS }), fill, dotNumber, dotLabel);

  const marker = document.createElement("div");
  marker.className = "marker";
  marker.tabIndex = 0;
  marker.setAttribute("role", "group");
  const markerNumber = document.createElement("span");
  markerNumber.className = "marker-number";
  markerNumber.textContent = String(number);
  const markerLabel = document.createElement("span");
  markerLabel.className = "marker-label";
  marker.append(markerNumber, markerLabel);

  const row = document.createElement("li");
  const chip = document.createElement("button");
  chip.type = "button";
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
    const shortName =
      name.length > MAX_DOT_LABEL ? `${name.slice(0, MAX_DOT_LABEL - 1).trimEnd()}…` : name;
    dotLabel.textContent = shortName;
    // On the side facing the wheel's center, so the text doesn't run off the edge.
    const side = point.x > 0 ? -1 : 1;
    dotLabel.setAttribute("x", String(side * (PHOTO_DOT_RADIUS + 3)));
    dotLabel.setAttribute("text-anchor", side > 0 ? "start" : "end");
    fill.style.fill = color;
    marker.style.left = `${spot.x * 100}%`;
    marker.style.top = `${spot.y * 100}%`;
    marker.setAttribute(
      "aria-label",
      `Color ${number} on the photo, ${label.value || "no label"}, ${color}. Use the arrow keys to move it.`,
    );
    markerNumber.style.background = color;
    markerNumber.style.color = textColor;
    markerLabel.textContent = shortName;
    markerLabel.classList.toggle("before", spot.x > 0.5);
    dotNumber.style.fill = textColor;
    chip.style.background = color;
    chip.style.color = textColor;
    chip.setAttribute(
      "aria-label",
      `Color ${number}, ${label.value || "no label"}. Select it, then click the photo to pick a new color.`,
    );
    code.textContent = color;
    brightness.value = String(Math.round(value * 255));
    brightness.style.setProperty("--brightest", colorAt(point));
    brightness.setAttribute("aria-valuetext", `${Math.round(value * 100)}%`);
    onChange();
  };
  const moveTo = ({ x, y }: Point) => {
    const overshoot = Math.max(1, Math.hypot(x, y));
    point = { x: x / overshoot, y: y / overshoot };
    marker.remove(); // The color no longer comes from the photo.
    update();
  };
  /** Takes the color at a spot on the photo. Returns false if the photo is transparent there. */
  const moveMarkerTo = ({ x, y }: Point): boolean => {
    const target = { x: Math.max(0, Math.min(x, 1)), y: Math.max(0, Math.min(y, 1)) };
    const picked = sample(photo, target);
    if (!picked) return false;
    spot = target;
    ({ point, value } = locateColor(picked));
    update();
    return true;
  };

  draggable(dot, (from) => {
    const start = point;
    return (to) => moveTo({ x: start.x + to.x - from.x, y: start.y + to.y - from.y });
  });
  draggable(
    marker,
    (from) => {
      const start = spot;
      return (to) => moveMarkerTo({ x: start.x + to.x - from.x, y: start.y + to.y - from.y });
    },
    photoPosition,
  );
  const markerStep = (dx: number, dy: number) => () =>
    moveMarkerTo({ x: spot.x + dx, y: spot.y + dy });
  onKeys(marker, {
    ArrowLeft: markerStep(-0.01, 0),
    ArrowRight: markerStep(0.01, 0),
    ArrowUp: markerStep(0, -0.01),
    ArrowDown: markerStep(0, 0.01),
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

  const setSelected = (selected: boolean) => {
    chip.setAttribute("aria-pressed", String(selected));
    dot.classList.toggle("selected", selected);
    marker.classList.toggle("selected", selected);
  };

  setSelected(false);
  update();
  return { dot, marker, row, chip, moveMarkerTo, setSelected, getPoint: () => point };
}

/** Returns a function that gives the current wheel positions of the photo colors, if any. */
export function setUpPhoto(onChange: () => void): () => Point[] {
  const button = byId<HTMLButtonElement>("photo-button");
  const input = byId<HTMLInputElement>("photo-input");
  const hint = byId<HTMLParagraphElement>("photo-hint");
  const list = byId<HTMLOListElement>("photo-colors");
  const dots = byId<SVGGElement>("photo-dots");
  const markers = byId<HTMLDivElement>("photo-spots");
  const frame = byId<HTMLDivElement>("photo-frame");
  let latestFile: File | undefined;
  let colors: PhotoColor[] = [];
  /** The color whose square was clicked; the next click on the photo replaces it. */
  let selected: PhotoColor | null = null;

  function select(color: PhotoColor | null) {
    selected?.setSelected(false);
    selected = color;
    selected?.setSelected(true);
    frame.classList.toggle("picking", selected !== null);
    if (selected) {
      const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
      frame.scrollIntoView({ block: "nearest", behavior: calm ? "auto" : "smooth" });
    }
  }

  async function load(file: File) {
    latestFile = file;
    const image = new Image();
    image.src = URL.createObjectURL(file);
    let photo: ImageData | undefined;
    try {
      await image.decode();
      photo = readPhoto(image);
    } catch {
      // Not an image this browser can read; reported below.
    }
    const picks = photo ? pickSpots(photo, COLOR_COUNT) : [];
    if (file !== latestFile || !photo || picks.length === 0) {
      URL.revokeObjectURL(image.src);
      if (file === latestFile) {
        hint.textContent = "That file couldn't be opened. Try a JPG, PNG or WebP photo.";
      }
      return;
    }

    const preview = byId<HTMLImageElement>("photo-preview");
    URL.revokeObjectURL(preview.src);
    preview.src = image.src;
    frame.hidden = false;
    select(null);

    const source = photo;
    colors = picks.map(({ spot, rgb }, i) =>
      createColor(source, spot, rgb, i + 1, onChange),
    );
    for (const color of colors) {
      color.chip.addEventListener("click", () => select(selected === color ? null : color));
    }
    markers.replaceChildren(...colors.map(({ marker }) => marker));
    dots.replaceChildren(...colors.map(({ dot }) => dot));
    list.replaceChildren(...colors.map(({ row }) => row));
    button.textContent = "Change photo";
    hint.textContent =
      "To pick a color again, click its numbered square and then the photo, or drag its dot on the photo. Moving a dot on the wheel removes it from the photo.";
    onChange();
  }

  frame.addEventListener("click", (event) => {
    if (!selected?.moveMarkerTo(photoPosition(event))) return;
    markers.append(selected.marker); // Back on the photo if it had been removed, and on top.
    select(null);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") select(null);
  });

  new ResizeObserver(([{ contentRect }]) => {
    overlay.style.setProperty("--unit", String((2 * SCALE) / contentRect.width));
  }).observe(overlay);

  button.addEventListener("click", () => input.click());
  input.addEventListener("change", () => {
    const file = input.files?.[0];
    input.value = ""; // So choosing the same photo again picks new colors.
    if (file) void load(file);
  });

  return () => colors.map((color) => color.getPoint());
}
