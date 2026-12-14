/** How a key changes an on/off setting. */
export type SwitchMode = "on" | "off" | "toggle";

export const SWITCH_MODES: SwitchMode[] = ["on", "off", "toggle"];

/**
 * The value to set for `mode`. A toggle reads the current value with
 * `readCurrent` (from the device, so it is not based on stale state) and
 * returns undefined if the device does not report it.
 */
export const switchTarget = async (
  mode: SwitchMode,
  readCurrent: () => Promise<boolean | undefined>,
): Promise<boolean | undefined> => {
  if (mode !== "toggle") return mode === "on";

  const current = await readCurrent();
  return current === undefined ? undefined : !current;
};
