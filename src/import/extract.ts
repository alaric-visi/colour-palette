import { linearToRgb, oklabToLinear, rgbToOklab, type OKLab } from "../colour/oklch";
import type { RGB } from "../types";

export interface ExtractedColour {
  readonly rgb: RGB;
  /** Share of the image's (opaque) pixels in this cluster, 0–1. */
  readonly weight: number;
}

export interface ExtractOptions {
  /** Number of clusters to look for before merging near-duplicates. */
  readonly k?: number;
  readonly maxIterations?: number;
  /** Seed for k-means++ so the same image always gives the same palette. */
  readonly seed?: number;
  /** Clusters closer than this (OKLab ΔE) are merged. */
  readonly mergeDistance?: number;
  /** Clusters smaller than this share of pixels are dropped… */
  readonly minWeight?: number;
  /** …unless they are this vivid (OKLCH chroma): small, saturated accents are often the point. */
  readonly vividChroma?: number;
  /** Smallest share kept for a vivid cluster. */
  readonly vividMinWeight?: number;
}

/** Small, fast seeded PRNG (mulberry32). */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Vec = [number, number, number];

const dist2 = (a: Vec, b: Vec): number => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

/**
 * Finds the dominant colours in RGBA pixel data with k-means clustering in OKLab,
 * so clusters group colours the way people perceive them. Identical pixels are
 * counted once with a weight, which keeps large flat areas fast.
 */
export function extractColours(pixels: Uint8ClampedArray | Uint8Array, options: ExtractOptions = {}): ExtractedColour[] {
  const {
    k = 10,
    maxIterations = 24,
    seed = 1,
    mergeDistance = 0.045,
    minWeight = 0.015,
    vividChroma = 0.12,
    vividMinWeight = 0.003,
  } = options;

  // Bucket identical (5-bit quantised) colours; store mean OKLab and count per bucket.
  const buckets = new Map<number, { sum: Vec; n: number }>();
  let opaque = 0;
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    if (pixels[i + 3]! < 128) continue;
    const r = pixels[i]!;
    const g = pixels[i + 1]!;
    const b = pixels[i + 2]!;
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    let bucket = buckets.get(key);
    if (!bucket) {
      const lab = rgbToOklab([r, g, b]);
      bucket = { sum: [0, 0, 0], n: 0 };
      buckets.set(key, bucket);
      // Store the first sample's Lab; later identical-bucket pixels share it (close enough at 5 bits).
      bucket.sum = [lab.l, lab.a, lab.b];
    }
    bucket.n++;
    opaque++;
  }
  if (opaque === 0) return [];

  const points: Vec[] = [];
  const counts: number[] = [];
  for (const { sum, n } of buckets.values()) {
    points.push(sum);
    counts.push(n);
  }

  const clusters = Math.min(k, points.length);
  const rng = mulberry32(seed);

  // k-means++ initialisation, weighted by pixel count.
  const centres: Vec[] = [];
  const pickWeighted = (weights: number[]): number => {
    const total = weights.reduce((s, w) => s + w, 0);
    let r = rng() * total;
    for (let i = 0; i < weights.length; i++) {
      r -= weights[i]!;
      if (r <= 0) return i;
    }
    return weights.length - 1;
  };
  centres.push([...points[pickWeighted(counts)]!] as Vec);
  const nearest = points.map((p) => dist2(p, centres[0]!));
  while (centres.length < clusters) {
    const idx = pickWeighted(nearest.map((d, i) => d * counts[i]!));
    const c = [...points[idx]!] as Vec;
    centres.push(c);
    points.forEach((p, i) => {
      nearest[i] = Math.min(nearest[i]!, dist2(p, c));
    });
  }

  // Lloyd iterations.
  const assignment = new Int32Array(points.length);
  for (let iter = 0; iter < maxIterations; iter++) {
    let moved = false;
    points.forEach((p, i) => {
      let best = 0;
      let bestD = Infinity;
      centres.forEach((c, j) => {
        const d = dist2(p, c);
        if (d < bestD) {
          bestD = d;
          best = j;
        }
      });
      if (assignment[i] !== best) moved = true;
      assignment[i] = best;
    });
    const sums = centres.map(() => [0, 0, 0, 0]);
    points.forEach((p, i) => {
      const s = sums[assignment[i]!]!;
      const w = counts[i]!;
      s[0]! += p[0] * w;
      s[1]! += p[1] * w;
      s[2]! += p[2] * w;
      s[3]! += w;
    });
    sums.forEach((s, j) => {
      if (s[3]! > 0) centres[j] = [s[0]! / s[3]!, s[1]! / s[3]!, s[2]! / s[3]!];
    });
    if (!moved && iter > 0) break;
  }

  let result = centres.map((c, j) => ({
    lab: c,
    weight: counts.reduce((s, w, i) => (assignment[i] === j ? s + w : s), 0) / opaque,
  }));

  // Merge clusters that are perceptually near-identical.
  result.sort((a, b) => b.weight - a.weight);
  const merged: { lab: Vec; weight: number }[] = [];
  for (const c of result) {
    const twin = merged.find((m) => Math.sqrt(dist2(m.lab, c.lab)) < mergeDistance);
    if (twin) {
      const w = twin.weight + c.weight;
      twin.lab = twin.lab.map((v, i) => (v * twin.weight + c.lab[i]! * c.weight) / w) as Vec;
      twin.weight = w;
    } else {
      merged.push({ lab: [...c.lab] as Vec, weight: c.weight });
    }
  }
  const chroma = (lab: Vec): number => Math.hypot(lab[1], lab[2]);
  result = merged
    .filter((c) => c.weight >= minWeight || (c.weight >= vividMinWeight && chroma(c.lab) >= vividChroma))
    .sort((a, b) => b.weight - a.weight);

  return result.map(({ lab, weight }) => {
    const oklab: OKLab = { l: lab[0], a: lab[1], b: lab[2] };
    return { rgb: linearToRgb(oklabToLinear(oklab)), weight };
  });
}
