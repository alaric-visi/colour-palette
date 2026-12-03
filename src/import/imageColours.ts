import { t } from "../i18n";
import { extractColours, type ExtractedColour, type ExtractOptions } from "./extract";

/** Images are downscaled before analysis; this keeps extraction under ~50 ms for any photo. */
const MAX_SIDE = 160;

let worker: Worker | null = null;
let nextId = 1;
const pending = new Map<number, { resolve: (c: ExtractedColour[]) => void; reject: (e: Error) => void }>();

function getWorker(): Worker | null {
  if (worker) return worker;
  if (typeof Worker === "undefined") return null;
  try {
    worker = new Worker(new URL("./extract.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (e: MessageEvent<{ id: number; colours?: ExtractedColour[]; error?: string }>) => {
      const job = pending.get(e.data.id);
      if (!job) return;
      pending.delete(e.data.id);
      if (e.data.colours) job.resolve(e.data.colours);
      else job.reject(new Error(e.data.error ?? t("import.error.analyse")));
    };
    return worker;
  } catch {
    return null;
  }
}

function runExtraction(pixels: Uint8ClampedArray, options: ExtractOptions): Promise<ExtractedColour[]> {
  const w = getWorker();
  if (!w) return Promise.resolve(extractColours(pixels, options));
  const id = nextId++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    w.postMessage({ id, pixels, options }, [pixels.buffer]);
  });
}

export interface LoadedImage {
  readonly url: string;
  readonly colours: ExtractedColour[];
}

/** Decodes an image file, downsamples it and extracts its dominant colours. */
export async function coloursFromImage(file: Blob, options: ExtractOptions = {}): Promise<LoadedImage> {
  if (!file.type.startsWith("image/")) throw new Error(t("import.error.notImage"));
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error(t("import.error.unreadable"));
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error(t("error.canvas"));
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  const { data } = ctx.getImageData(0, 0, w, h);
  const colours = await runExtraction(data, options);
  return { url: URL.createObjectURL(file), colours };
}
