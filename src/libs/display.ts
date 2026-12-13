import streamDeck from "@elgato/streamdeck";

import type { ZoneId } from "../types/yxc";
import { getZoneState, onZoneStateChange, ZoneState } from "../yxc/state";

/** Builds a key title from the zone state. */
export type Render = (state: ZoneState) => string;

/** The part of a key action that status display needs. */
export type TitleTarget = {
  setTitle: (title: string) => Promise<void>;
};

type Binding = {
  action: TitleTarget;
  zone: ZoneId;
  render: Render;
};

const bindings = new Map<string, Binding>();

const draw = ({ action, zone, render }: Binding): void => {
  action
    .setTitle(render(getZoneState(zone)))
    .catch((error) => streamDeck.logger.error("setTitle failed", error));
};

/**
 * Shows the zone state on the key `id` and keeps it updated.
 * Binding the same `id` again replaces the previous binding (use this when
 * the key's settings change).
 */
export const bindDisplay = (
  id: string,
  action: TitleTarget,
  zone: ZoneId,
  render: Render,
): void => {
  const binding = { action, zone, render };
  bindings.set(id, binding);
  draw(binding);
};

export const unbindDisplay = (id: string): void => {
  bindings.delete(id);
};

onZoneStateChange((changed) => {
  for (const binding of bindings.values()) {
    if (binding.zone === changed) draw(binding);
  }
});

/** Formats an on/off state, or "-" when it is not known yet. */
export const onOff = (value: boolean | undefined): string =>
  value === undefined ? "-" : value ? "ON" : "OFF";
