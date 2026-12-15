import { action, KeyDownEvent } from "@elgato/streamdeck";

import type { ZoneId } from "../types/yxc";
import { toItems } from "../libs/common";
import { IsOn, onOff, Render } from "../libs/display";
import type { ZoneState } from "../yxc/state";
import { alertOnError, CommandFeedback, sendYxcCommand } from "../yxc/command";
import { refreshZone } from "../yxc/events";
import { supportedOnly, ZoneAction, zoneOf } from "./base";
import { SWITCH_MODES, SwitchMode, switchCommand } from "./switch";

/** On/off sound features that can be switched with a single key. */
const FEATURES = {
  direct: { label: "Direct", endpoint: "setDirect" },
  pure_direct: { label: "Pure Direct", endpoint: "setPureDirect" },
  enhancer: { label: "Enhancer", endpoint: "setEnhancer" },
  surround_3d: { label: "3D Surround", endpoint: "set3dSurround" },
  clear_voice: { label: "Clear Voice", endpoint: "setClearVoice" },
  bass_extension: { label: "Bass Extension", endpoint: "setBassExtension" },
  extra_bass: { label: "Extra Bass", endpoint: "setExtraBass" },
  adaptive_drc: { label: "Adaptive DRC", endpoint: "setAdaptiveDrc" },
  contents_display: { label: "Screen Display", endpoint: "setContentsDisplay" },
} as const;

type FeatureId = keyof typeof FEATURES;

type ZoneFeatureParams = {
  zone: ZoneId;
  feature: FeatureId;
  mode: SwitchMode;
};

const FEATURE_IDS = Object.keys(FEATURES) as FeatureId[];

const featureOf = (settings?: Partial<ZoneFeatureParams>): FeatureId =>
  settings?.feature ?? "direct";

const setFeature = async (
  feedback: CommandFeedback,
  zone: ZoneId,
  feature: FeatureId,
  mode: SwitchMode,
): Promise<void> => {
  const readCurrent = async () => (await refreshZone(zone))[feature];
  const command = await switchCommand(FEATURES[feature].endpoint, mode, readCurrent);
  await sendYxcCommand(feedback, zone, command);
};

@action({ UUID: "xyz.emradc.yamaha-extended-control.zone-feature" })
export class ZoneFeatureAction extends ZoneAction<ZoneFeatureParams> {
  protected override render(settings: Partial<ZoneFeatureParams>): Render {
    const feature = featureOf(settings);
    return (state) => `${FEATURES[feature].label}\n${onOff(state[feature])}`;
  }

  protected override isOn(settings: Partial<ZoneFeatureParams>): IsOn<ZoneState> {
    const feature = featureOf(settings);
    return (state) => state[feature];
  }

  protected override datasources() {
    return {
      getZoneFeatures: async (settings: Partial<ZoneFeatureParams>) =>
        toItems(
          await supportedOnly(zoneOf(settings), FEATURE_IDS),
          (feature) => FEATURES[feature].label,
        ),
      getZoneFeatureModes: () => toItems(SWITCH_MODES),
    };
  }

  override async onKeyDown(ev: KeyDownEvent<ZoneFeatureParams>): Promise<void> {
    const zone = zoneOf(ev.payload.settings);
    const feature = featureOf(ev.payload.settings);
    const mode = ev.payload.settings?.mode ?? "toggle";

    await alertOnError(ev.action, "zone feature failed", () =>
      setFeature(ev.action, zone, feature, mode),
    );
  }
}
