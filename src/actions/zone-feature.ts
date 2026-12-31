import { action, KeyDownEvent } from "@elgato/streamdeck";

import type { ZoneId } from "../types/yxc";
import { keyIn, keysOf, toItems } from "../libs/common";
import { IsOn, keyTitle, onOff, Render } from "../libs/display";
import type { ZoneState } from "../yxc/state";
import { alertOnError } from "../yxc/command";
import { refreshZone } from "../yxc/refresh";
import { supportedOnly, ZoneAction, zoneOf } from "./base";
import { sendSwitch, SWITCH_MODES, SwitchMode } from "./switch";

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

const FEATURE_IDS = keysOf(FEATURES);

/** The key's feature; undefined (not set up) when the stored one is not in FEATURES. */
const featureOf = (settings?: Partial<ZoneFeatureParams>): FeatureId | undefined =>
  keyIn(FEATURES, settings?.feature ?? "direct");

@action({ UUID: "xyz.emradc.yamaha-extended-control.zone-feature" })
export class ZoneFeatureAction extends ZoneAction<ZoneFeatureParams> {
  protected override render(settings: Partial<ZoneFeatureParams>): Render | undefined {
    const feature = featureOf(settings);
    if (!feature) return undefined;
    return (state) => keyTitle(FEATURES[feature].label, onOff(state[feature]));
  }

  protected override isOn(settings: Partial<ZoneFeatureParams>): IsOn<ZoneState> {
    const feature = featureOf(settings);
    return (state) => feature && state[feature];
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

  protected override dependentDatasources() {
    return { getZoneFeatures: ["zone"] } as const;
  }

  override async onKeyDown(ev: KeyDownEvent<ZoneFeatureParams>): Promise<void> {
    const zone = zoneOf(ev.payload.settings);
    const feature = featureOf(ev.payload.settings);
    if (!feature) {
      await ev.action.showAlert();
      return;
    }
    const mode = ev.payload.settings?.mode ?? "toggle";

    const readCurrent = async () => (await refreshZone(zone))[feature];
    await alertOnError(ev.action, "zone feature failed", () =>
      sendSwitch(ev.action, zone, FEATURES[feature].endpoint, mode, readCurrent),
    );
  }
}
