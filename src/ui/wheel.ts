import { hslToRgb, normaliseHue, rgbToHsl } from "../colour/convert";
import { oklchToRgb, rgbToOklch } from "../colour/oklch";
import { t, type MessageKey } from "../i18n";
import type { ColourModel, Palette, RGB } from "../types";

const SVG_NS = "http://www.w3.org/2000/svg";
const SIZE = 200;
const C = SIZE / 2;
/** Markers sit between the hub and the ring; distance from the centre shows chroma/saturation. */
const MIN_R = 18;
const MAX_R = 70;

export interface WheelHandlers {
  onPreview(base: RGB): void;
  onCommit(base: RGB): void;
}

export interface Wheel {
  render(palette: Palette, model: ColourModel, display: (rgb: RGB) => RGB): void;
}

interface Polar {
  readonly hue: number;
  /** 0–1: how colourful, used for the marker's distance from the centre. */
  readonly strength: number;
}

function toPolar(rgb: RGB, model: ColourModel): Polar {
  if (model === "hsl") {
    const { h, s } = rgbToHsl(rgb);
    return { hue: h, strength: s };
  }
  const { h, c } = rgbToOklch(rgb);
  return { hue: h, strength: Math.min(1, c / 0.26) };
}

/** Rotates a colour's hue in the given model, keeping its other coordinates. */
function rotateHue(start: RGB, model: ColourModel, hue: number): RGB {
  if (model === "hsl") {
    const { s, l } = rgbToHsl(start);
    // A grey has no hue to rotate; give it enough saturation for the wheel to mean something.
    return hslToRgb({ h: hue, s: Math.max(s, 0.5), l: Math.min(Math.max(l, 0.25), 0.75) });
  }
  const { l, c } = rgbToOklch(start);
  return oklchToRgb({ h: hue, c: Math.max(c, 0.1), l: Math.min(Math.max(l, 0.3), 0.9) });
}

function ringGradient(model: ColourModel, display: (rgb: RGB) => RGB): string {
  const stops: string[] = [];
  for (let h = 0; h <= 360; h += 15) {
    const rgb = display(model === "hsl" ? hslToRgb({ h, s: 0.85, l: 0.55 }) : oklchToRgb({ l: 0.72, c: 0.16, h }));
    stops.push(`rgb(${rgb[0]} ${rgb[1]} ${rgb[2]}) ${h}deg`);
  }
  return `conic-gradient(${stops.join(", ")})`;
}

const point = (hue: number, r: number): [number, number] => {
  const rad = (hue * Math.PI) / 180;
  return [C + r * Math.sin(rad), C - r * Math.cos(rad)];
};

const svgEl = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>): SVGElementTagNameMap[K] => {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
};

const HUE_NAMES: readonly [number, MessageKey][] = [
  [15, "hue.red"], [45, "hue.orange"], [70, "hue.yellow"], [100, "hue.yellowGreen"], [150, "hue.green"],
  [190, "hue.teal"], [230, "hue.cyanBlue"], [270, "hue.blue"], [300, "hue.violet"], [335, "hue.magenta"], [360, "hue.red"],
];
const hueName = (h: number): string => t(HUE_NAMES.find(([max]) => h < max)?.[1] ?? "hue.red");

/**
 * A hue wheel showing where each palette colour sits. Drag anywhere (or use the arrow
 * keys when focused) to rotate the base colour's hue; the harmony follows.
 */
export function createWheel(root: HTMLElement, handlers: WheelHandlers): Wheel {
  const ring = document.createElement("div");
  ring.className = "wheel-ring";
  const svg = svgEl("svg", { viewBox: `0 0 ${SIZE} ${SIZE}`, class: "wheel-overlay", "aria-hidden": "true" });
  root.replaceChildren(ring, svg);

  root.tabIndex = 0;
  root.setAttribute("role", "slider");
  root.setAttribute("aria-label", t("wheel.label"));
  root.setAttribute("aria-valuemin", "0");
  root.setAttribute("aria-valuemax", "359");

  let base: RGB = [0, 0, 0];
  let model: ColourModel = "oklch";
  let dragStart: RGB | null = null;
  let keyStart: RGB | null = null;
  let lastPreview: RGB | null = null;
  let currentHue = 0;

  const hueFromPointer = (e: PointerEvent): number => {
    const rect = root.getBoundingClientRect();
    const dx = e.clientX - (rect.left + rect.width / 2);
    const dy = e.clientY - (rect.top + rect.height / 2);
    return normaliseHue((Math.atan2(dx, -dy) * 180) / Math.PI);
  };

  const previewHue = (start: RGB, hue: number): void => {
    lastPreview = rotateHue(start, model, hue);
    handlers.onPreview(lastPreview);
  };

  root.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    root.focus();
    root.setPointerCapture(e.pointerId);
    root.classList.add("is-dragging");
    dragStart = base;
    previewHue(dragStart, hueFromPointer(e));
  });
  root.addEventListener("pointermove", (e) => {
    if (dragStart) previewHue(dragStart, hueFromPointer(e));
  });
  const endDrag = (): void => {
    if (!dragStart) return;
    dragStart = null;
    root.classList.remove("is-dragging");
    if (lastPreview) handlers.onCommit(lastPreview);
    lastPreview = null;
  };
  root.addEventListener("pointerup", endDrag);
  root.addEventListener("pointercancel", endDrag);

  root.addEventListener("keydown", (e) => {
    const step = e.shiftKey ? 30 : 5;
    const delta = { ArrowRight: step, ArrowUp: step, ArrowLeft: -step, ArrowDown: -step, PageUp: 30, PageDown: -30 }[e.key];
    if (delta === undefined) return;
    e.preventDefault();
    keyStart ??= base;
    previewHue(keyStart, normaliseHue(currentHue + delta));
  });
  root.addEventListener("keyup", (e) => {
    if (!keyStart || !(e.key.startsWith("Arrow") || e.key.startsWith("Page"))) return;
    keyStart = null;
    if (lastPreview) handlers.onCommit(lastPreview);
    lastPreview = null;
  });

  return {
    render(palette, nextModel, display) {
      model = nextModel;
      const primary = palette[0];
      if (!primary) return;
      base = primary.rgb;
      ring.style.background = ringGradient(model, display);

      const polar = palette.map((c) => toPolar(c.rgb, model));
      currentHue = polar[0]!.hue;
      root.setAttribute("aria-valuenow", String(Math.round(currentHue)));
      root.setAttribute("aria-valuetext", t("wheel.value", { degrees: Math.round(currentHue), name: hueName(currentHue) }));

      const nodes: SVGElement[] = [];
      // Spokes first so markers draw over them.
      polar.forEach((p) => {
        const [x, y] = point(p.hue, MIN_R + (MAX_R - MIN_R) * p.strength);
        nodes.push(svgEl("line", { x1: C, y1: C, x2: x, y2: y, class: "wheel-spoke" }));
      });
      nodes.push(svgEl("circle", { cx: C, cy: C, r: 3, class: "wheel-hub" }));
      // Draw the primary last so it sits on top.
      [...palette.keys()].reverse().forEach((i) => {
        const p = polar[i]!;
        const seen = display(palette[i]!.rgb);
        const [x, y] = point(p.hue, MIN_R + (MAX_R - MIN_R) * p.strength);
        const marker = svgEl("circle", {
          cx: x,
          cy: y,
          r: i === 0 ? 10 : 6.5,
          class: i === 0 ? "wheel-marker is-base" : "wheel-marker",
          fill: `rgb(${seen[0]} ${seen[1]} ${seen[2]})`,
        });
        const title = svgEl("title", {});
        title.textContent = `${palette[i]!.role}: ${palette[i]!.hex}`;
        marker.append(title);
        nodes.push(marker);
      });
      svg.replaceChildren(...nodes);
    },
  };
}
