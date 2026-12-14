import type { Item } from "../types/sdpi";

export const toPascalCase = (str: string): string =>
  str
    .split("_")
    .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
    .join("");

/** A tuner frequency (in kHz, as the device reports it), e.g. "FM 87.50" or "AM 594". */
export const frequencyLabel = (band: "am" | "fm", kHz: number): string =>
  band === "fm" ? `FM ${(kHz / 1000).toFixed(2)}` : `AM ${kHz}`;

/** The `event` name of a Property Inspector message, if it has one. */
export const eventOf = (payload: unknown): string | undefined => {
  if (!(payload instanceof Object) || !("event" in payload)) return undefined;
  const { event } = payload as { event: unknown };
  return typeof event === "string" ? event : undefined;
};

/**
 * Turns values into dropdown items. Labels default to the PascalCase form of
 * the value, e.g. "pure_direct" → "PureDirect".
 */
export const toItems = <V extends string | number | boolean>(
  values: readonly V[],
  label: (value: V) => string = (value) => toPascalCase(String(value)),
): Item[] => values.map((value) => ({ label: label(value), value: String(value) }));
