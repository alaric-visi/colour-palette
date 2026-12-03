/// <reference lib="webworker" />
import { extractColours, type ExtractOptions } from "./extract";

/** Runs colour extraction off the main thread so large images never freeze the UI. */
const ctx = self as unknown as DedicatedWorkerGlobalScope;

ctx.onmessage = (e: MessageEvent<{ id: number; pixels: Uint8ClampedArray; options: ExtractOptions }>) => {
  const { id, pixels, options } = e.data;
  try {
    ctx.postMessage({ id, colours: extractColours(pixels, options) });
  } catch (err) {
    ctx.postMessage({ id, error: err instanceof Error ? err.message : String(err) });
  }
};
