import { t } from "../i18n";
import { CARD, cardLayout, type ExportInput } from "./formats";

const FONT = `"Instrument Sans Variable", "Instrument Sans", Helvetica, Arial, sans-serif`;

/** Draws the share card (same layout as the SVG export) and returns a PNG blob. Browser only. */
export async function renderPng(input: ExportInput, scale = 2): Promise<Blob> {
  // Make sure the web font is ready, or the canvas silently falls back to a system face.
  try {
    await Promise.all([document.fonts.load(`600 44px ${FONT}`), document.fonts.load(`400 16px ${FONT}`)]);
  } catch {
    // Fall back to whatever is available.
  }

  const canvas = document.createElement("canvas");
  canvas.width = CARD.width * scale;
  canvas.height = CARD.height * scale;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error(t("error.canvas"));
  ctx.scale(scale, scale);

  ctx.fillStyle = "#e9e9e9";
  ctx.fillRect(0, 0, CARD.width, CARD.height);

  const condensed = (size: number, weight: number): string => `${weight} ${size}px ${FONT}`;
  ctx.fillStyle = "#1a1a1a";
  if ("fontStretch" in ctx) (ctx as CanvasRenderingContext2D & { fontStretch: string }).fontStretch = "condensed";
  ctx.font = condensed(44, 600);
  ctx.fillText(input.name, CARD.margin, 92, CARD.width - CARD.margin * 2);
  if ("fontStretch" in ctx) (ctx as CanvasRenderingContext2D & { fontStretch: string }).fontStretch = "normal";
  if (input.subtitle) {
    ctx.fillStyle = "#555555";
    ctx.font = `400 18px ${FONT}`;
    ctx.fillText(input.subtitle, CARD.margin, 128);
  }

  const stripW = CARD.width - CARD.margin * 2;
  const stripH = CARD.height - CARD.margin + 12 - CARD.top;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(CARD.margin, CARD.top, stripW, stripH, CARD.radius);
  ctx.clip();
  ctx.fillStyle = "#d6d6d6";
  ctx.fillRect(CARD.margin, CARD.top, stripW, stripH);

  const labelTop = CARD.top + CARD.blockHeight;
  for (const chip of cardLayout(input)) {
    ctx.fillStyle = chip.colour;
    ctx.fillRect(chip.x, CARD.top, chip.width, CARD.blockHeight);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(chip.x, labelTop, chip.width, stripH - CARD.blockHeight);

    const maxW = chip.width - 32;
    ctx.fillStyle = "#555555";
    ctx.font = `400 16px ${FONT}`;
    ctx.fillText(chip.role, chip.x + 18, labelTop + 32, maxW);
    ctx.fillStyle = "#1a1a1a";
    if ("fontStretch" in ctx) (ctx as CanvasRenderingContext2D & { fontStretch: string }).fontStretch = "condensed";
    ctx.font = condensed(24, 600);
    ctx.fillText(chip.name, chip.x + 18, labelTop + 64, maxW);
    if ("fontStretch" in ctx) (ctx as CanvasRenderingContext2D & { fontStretch: string }).fontStretch = "normal";
    ctx.font = `400 17px ${FONT}`;
    ctx.fillText(input.valueFormat === "hex" ? chip.value.toUpperCase() : chip.value, chip.x + 18, labelTop + 96, maxW);
  }
  ctx.restore();

  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error(t("error.image")))), "image/png"),
  );
}
