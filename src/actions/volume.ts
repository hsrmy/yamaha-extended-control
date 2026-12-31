import { action, KeyDownEvent } from "@elgato/streamdeck";

import type { VolumeAction, ZoneId } from "../types/yxc";
import { keysOf, toItems } from "../libs/common";
import { IsOn, keyTitle, onOff, Render } from "../libs/display";
import { getVolumeSteps } from "../yxc/client";
import { alertOnError, sendYxcCommand } from "../yxc/command";
import { refreshZone } from "../yxc/refresh";
import type { ZoneState } from "../yxc/state";
import { ZoneAction, zoneOf } from "./base";
import { sendSwitch, SwitchMode } from "./switch";

const VOLUME_ACTIONS: VolumeAction[] = ["up", "down"];

type VolumeActionParams = {
  zone: ZoneId;
  action: VolumeAction;
  /** How far one press moves the volume. Unset: the device's smallest step. */
  step?: string;
};

/** Mute choices as the Property Inspector stores them ("true" = mute), in dropdown order. */
const MUTE_ACTIONS = {
  true: { label: "Mute", mode: "on" },
  false: { label: "Unmute", mode: "off" },
  toggle: { label: "Toggle", mode: "toggle" },
} satisfies Record<string, { label: string; mode: SwitchMode }>;

type MuteAction = keyof typeof MUTE_ACTIONS;

type MuteActionParams = {
  zone: ZoneId;
  action: MuteAction;
};

@action({ UUID: "xyz.emradc.yamaha-extended-control.volume" })
export class SetVolumeAction extends ZoneAction<VolumeActionParams> {
  protected override render(): Render {
    return (state) => keyTitle("Volume", state.volume);
  }

  protected override datasources() {
    return {
      getVolumeActions: () => toItems(VOLUME_ACTIONS),
      // The steps depend on the zone chosen on this key.
      getVolumeSteps: async (settings: Partial<VolumeActionParams>) =>
        toItems(await getVolumeSteps(zoneOf(settings)), String),
    };
  }

  protected override dependentDatasources() {
    return { getVolumeSteps: ["zone"] } as const;
  }

  override async onKeyDown(ev: KeyDownEvent<VolumeActionParams>): Promise<void> {
    const zone = zoneOf(ev.payload.settings);
    const volume = ev.payload.settings?.action ?? "up";
    const step = ev.payload.settings?.step;

    await sendYxcCommand(ev.action, zone, {
      name: "setVolume",
      params: step ? { volume, step } : { volume },
    });
  }
}

@action({ UUID: "xyz.emradc.yamaha-extended-control.mute" })
export class SetMuteAction extends ZoneAction<MuteActionParams> {
  protected override render(): Render {
    return (state) => keyTitle("Mute", onOff(state.mute));
  }

  /** The "on" image means muted. */
  protected override isOn(): IsOn<ZoneState> {
    return (state) => state.mute;
  }

  protected override datasources() {
    return {
      getMuteActions: () => toItems(keysOf(MUTE_ACTIONS), (action) => MUTE_ACTIONS[action].label),
    };
  }

  override async onKeyDown(ev: KeyDownEvent<MuteActionParams>): Promise<void> {
    const zone = zoneOf(ev.payload.settings);
    // An unexpected stored value unmutes rather than failing the press.
    const { mode } = MUTE_ACTIONS[ev.payload.settings?.action ?? "true"] ?? MUTE_ACTIONS.false;

    const readCurrent = async () => (await refreshZone(zone)).mute;
    await alertOnError(ev.action, "mute failed", () =>
      sendSwitch(ev.action, zone, "setMute", mode, readCurrent),
    );
  }
}
