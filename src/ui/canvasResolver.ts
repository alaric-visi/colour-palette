import type { ColourResolver } from "../colour/parse";

/**
 * Uses the browser's own CSS colour parser (via a 2D canvas) to resolve named colours
 * and syntaxes we don't parse ourselves, e.g. `rebeccapurple` or `oklch(70% 0.1 200)`.
 * Returns undefined where canvas isn't available (e.g. some test environments).
 */
export function createCanvasResolver(): ColourResolver | undefined {
  let ctx: CanvasRenderingContext2D | null = null;
  try {
    ctx = document.createElement("canvas").getContext("2d");
  } catch {
    return undefined;
  }
  if (!ctx) return undefined;
  const c = ctx;

  return (input) => {
    if (typeof CSS !== "undefined" && !CSS.supports("color", input)) return null;
    // An invalid assignment leaves fillStyle unchanged, so try from two different starting
    // values: a real colour resolves to the same result both times.
    c.fillStyle = "#000000";
    c.fillStyle = input;
    const first = String(c.fillStyle);
    c.fillStyle = "#ffffff";
    c.fillStyle = input;
    const second = String(c.fillStyle);
    return first === second ? first : null;
  };
}
