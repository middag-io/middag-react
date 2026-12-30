/**
 * Hand-written declarations for check-layers.mjs (plain-JS CLI), so the vitest
 * suite (tests/scripts/) can import the check with real types.
 */
export interface LayerFinding {
  file: string;
  line: number;
  why: string;
}

/** A file of src/; null for a package or an asset; undefined when there is no such file. */
export type LayerResolver = (specifier: string, file: string) => string | null | undefined;

/** Every specifier a source imports from. */
export function importsOf(source: string, file?: string): { specifier: string; line: number }[];

export const LAYERS: { name: string; paths: string[] }[];

/** Position of a file of src/ in LAYERS, or -1. */
export function layerOf(file: string): number;

/** Findings of one source; `file` is relative to src/. */
export function scanLayers(source: string, file: string, resolve: LayerResolver): LayerFinding[];

export function resolveIn(src: string): LayerResolver;

export function scanTree(src: string): LayerFinding[];

/** The packages of a connector that a manifest asks its consumer to install. */
export function connectorsAsked(manifest: Record<string, unknown>): string[];
