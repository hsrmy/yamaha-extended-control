import { action, KeyDownEvent } from "@elgato/streamdeck";

import type { ZoneId } from "../types/yxc";
import { toItems } from "../libs/common";
import { getSceneNumbers } from "../yxc/client";
import { sendYxcCommand } from "../yxc/command";
import { ZoneAction, zoneOf } from "./base";

type SceneParams = {
  zone: ZoneId;
  scene: string;
};

@action({ UUID: "xyz.emradc.yamaha-extended-control.scene" })
export class RecallSceneAction extends ZoneAction<SceneParams> {
  protected override datasources() {
    return {
      // The scene count depends on the zone chosen on this key.
      getScenes: async (settings: Partial<SceneParams>) =>
        toItems(await getSceneNumbers(zoneOf(settings)), (num) => `Scene ${num}`),
    };
  }

  override async onKeyDown(ev: KeyDownEvent<SceneParams>): Promise<void> {
    const zone = zoneOf(ev.payload.settings);
    const scene = ev.payload.settings?.scene;

    if (!scene) {
      ev.action.showAlert();
      return;
    }

    await sendYxcCommand(ev.action, "recallScene", zone, `recallScene?num=${scene}`, {
      scene,
    });
  }
}
