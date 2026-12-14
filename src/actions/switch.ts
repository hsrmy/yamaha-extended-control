import type { Command } from "../yxc/command";

/** How a key changes an on/off setting. */
export type SwitchMode = "on" | "off" | "toggle";

export const SWITCH_MODES: SwitchMode[] = ["on", "off", "toggle"];

/**
 * The `<endpoint>?enable=…` command for `mode`. A toggle reads the current
 * value with `readCurrent` (from the device, so it is not based on stale
 * state), and throws if the device does not report it.
 */
export const switchCommand = async (
  endpoint: string,
  mode: SwitchMode,
  readCurrent: () => Promise<boolean | undefined>,
): Promise<Command> => {
  if (mode !== "toggle") return { name: endpoint, params: { enable: mode === "on" } };

  const current = await readCurrent();
  if (current === undefined) {
    throw new Error(`${endpoint}: the device did not report the current value`);
  }
  return { name: endpoint, params: { enable: !current } };
};
