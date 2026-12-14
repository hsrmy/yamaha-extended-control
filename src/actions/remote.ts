import { action, KeyDownEvent } from "@elgato/streamdeck";

import type { ZoneId } from "../types/yxc";
import { toPascalCase } from "../libs/common";
import type { Item } from "../types/sdpi";
import { getZoneFeatures } from "../yxc/client";
import { Command, sendYxcCommand } from "../yxc/command";
import { ZoneAction, zoneOf } from "./base";

type RemoteParams = {
  zone: ZoneId;
  /** "cursor:<key>" or "menu:<key>", e.g. "cursor:up", "menu:top_menu". */
  key: string;
};

type KeyKind = "cursor" | "menu";

const KINDS: Record<KeyKind, { endpoint: string; param: string; label: string }> = {
  cursor: { endpoint: "controlCursor", param: "cursor", label: "Cursor" },
  menu: { endpoint: "controlMenu", param: "menu", label: "Menu" },
};

/** The command for a stored key, or undefined if it is not set or not valid. */
const commandFor = (key: string | undefined): Command | undefined => {
  const [kind, value] = key?.split(":") ?? [];
  if (!kind || !(kind in KINDS) || !value) return undefined;

  const { endpoint, param } = KINDS[kind as KeyKind];
  return { name: endpoint, params: { [param]: value } };
};

/** The cursor and menu keys the zone has, as dropdown items. */
const keyItems = async (zone: ZoneId): Promise<Item[]> => {
  const features = await getZoneFeatures(zone);
  const items = (kind: KeyKind, keys: string[] = []): Item[] =>
    keys.map((key) => ({
      label: `${KINDS[kind].label}: ${toPascalCase(key)}`,
      value: `${kind}:${key}`,
    }));

  return [...items("cursor", features?.cursor_list), ...items("menu", features?.menu_list)];
};

/**
 * Presses a cursor or menu key of the remote control (e.g. up, enter,
 * return, top menu), for navigating the on-screen menus.
 */
@action({ UUID: "xyz.emradc.yamaha-extended-control.remote" })
export class RemoteKeyAction extends ZoneAction<RemoteParams> {
  protected override datasources() {
    return {
      // The keys differ by zone.
      getRemoteKeys: (settings: Partial<RemoteParams>) => keyItems(zoneOf(settings)),
    };
  }

  override async onKeyDown(ev: KeyDownEvent<RemoteParams>): Promise<void> {
    const command = commandFor(ev.payload.settings?.key);
    if (!command) {
      ev.action.showAlert();
      return;
    }

    await sendYxcCommand(ev.action, zoneOf(ev.payload.settings), command);
  }
}
