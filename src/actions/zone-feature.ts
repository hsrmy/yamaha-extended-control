import streamDeck, { action, KeyDownEvent } from "@elgato/streamdeck";

import type { ZoneId } from "../types/yxc";
import { toItems } from "../libs/common";
import { onOff, Render } from "../libs/display";
import { sendYxcCommand } from "../yxc/command";
import { refreshZone } from "../yxc/events";
import { ZoneAction, zoneOf } from "./base";

/** On/off sound features that can be switched with a single key. */
const FEATURES = {
  direct: { label: "Direct", endpoint: "setDirect" },
  pure_direct: { label: "Pure Direct", endpoint: "setPureDirect" },
  enhancer: { label: "Enhancer", endpoint: "setEnhancer" },
  surround_3d: { label: "3D Surround", endpoint: "set3dSurround" },
  clear_voice: { label: "Clear Voice", endpoint: "setClearVoice" },
  bass_extension: { label: "Bass Extension", endpoint: "setBassExtension" },
} as const;

type FeatureId = keyof typeof FEATURES;
type FeatureMode = "on" | "off" | "toggle";

type ZoneFeatureParams = {
  zone: ZoneId;
  feature: FeatureId;
  mode: FeatureMode;
};

const FEATURE_IDS = Object.keys(FEATURES) as FeatureId[];
const MODES: FeatureMode[] = ["on", "off", "toggle"];

const featureOf = (settings?: Partial<ZoneFeatureParams>): FeatureId =>
  settings?.feature ?? "direct";

@action({ UUID: "xyz.emradc.yamaha-extended-control.zone-feature" })
export class ZoneFeatureAction extends ZoneAction<ZoneFeatureParams> {
  protected override render(settings: Partial<ZoneFeatureParams>): Render {
    const feature = featureOf(settings);
    return (state) => `${FEATURES[feature].label}\n${onOff(state[feature])}`;
  }

  protected override datasources() {
    return {
      getZoneFeatures: () => toItems(FEATURE_IDS, (feature) => FEATURES[feature].label),
      getZoneFeatureModes: () => toItems(MODES),
    };
  }

  override async onKeyDown(ev: KeyDownEvent<ZoneFeatureParams>): Promise<void> {
    const zone = zoneOf(ev.payload.settings);
    const feature = featureOf(ev.payload.settings);
    const mode = ev.payload.settings?.mode ?? "toggle";
    const { endpoint } = FEATURES[feature];

    try {
      let enable: boolean;
      if (mode === "toggle") {
        // Read the current value from the device so a toggle is not based on stale state.
        const current = (await refreshZone(zone))[feature];
        if (current === undefined) {
          streamDeck.logger.error("Feature state unavailable", { zone, feature });
          ev.action.showAlert();
          return;
        }
        enable = !current;
      } else {
        enable = mode === "on";
      }

      await sendYxcCommand(ev.action, endpoint, zone, `${endpoint}?enable=${enable}`, {
        feature,
        enable,
      });
    } catch (error) {
      ev.action.showAlert();
      streamDeck.logger.error("zone feature failed", error);
    }
  }
}
