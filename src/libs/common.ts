import type { Item } from "../types/sdpi";
import type { FrequencyBand } from "../types/yxc";

export const toPascalCase = (str: string): string =>
  str
    .split("_")
    .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
    .join("");

/**
 * Turns ids into dropdown items labelled with the names set on the device,
 * e.g. "hdmi1" → "BD Player". Ids without a name get the PascalCase label.
 */
export const toNamedItems = (
  ids: readonly string[],
  names: Partial<Record<string, string>> = {},
): Item[] => toItems(ids, (id) => names[id] || toPascalCase(id));

/** The keys of a table of definitions, typed as its ids. */
export const keysOf = <T extends object>(table: T): (keyof T & string)[] =>
  Object.keys(table) as (keyof T & string)[];

/**
 * `value` when it is a key of `table`, otherwise undefined: a stored choice
 * that is not in the table (e.g. one a later version removed) is treated as
 * not set, rather than looked up and failing.
 */
export const keyIn = <T extends object>(
  table: T,
  value: unknown,
): (keyof T & string) | undefined =>
  typeof value === "string" && Object.hasOwn(table, value)
    ? (value as keyof T & string)
    : undefined;

/** A tuner frequency (in kHz, as the device reports it), e.g. "FM 87.50" or "AM 594". */
export const frequencyLabel = (band: FrequencyBand, kHz: number): string =>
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
