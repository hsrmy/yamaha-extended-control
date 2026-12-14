import streamDeck, {
  DidReceiveSettingsEvent,
  SendToPluginEvent,
  SingletonAction,
  WillAppearEvent,
  WillDisappearEvent,
} from "@elgato/streamdeck";
import type { JsonObject, JsonValue } from "@elgato/utils";

import type { Item } from "../types/sdpi";
import type { ZoneId } from "../types/yxc";
import { eventOf, toNamedItems } from "../libs/common";
import { Binder, IsOn, Render, show, unbindDisplay } from "../libs/display";
import { getZoneIds } from "../yxc/client";
import { refreshNames } from "../yxc/events";
import { getState } from "../yxc/state";
import type { ZoneState } from "../yxc/state";

/** Settings shared by zone actions: the zone the key controls. */
export type ZoneSettings = JsonObject & { zone: ZoneId };

/** Builds the options of one Property Inspector dropdown from the key's settings. */
export type Datasource<T> = (settings: Partial<T>) => Item[] | Promise<Item[]>;

/** The zone a key controls; "main" until one is chosen. */
export const zoneOf = (settings?: { zone?: ZoneId }): ZoneId => settings?.zone ?? "main";

/**
 * The names set on the device, loaded now so lists show the current ones;
 * the last known names if they cannot be loaded.
 */
export const currentNames = () => refreshNames().catch(() => getState("names"));

/** Zones labelled with their room names, e.g. "Living Room". */
const zoneItems = async (): Promise<Item[]> =>
  toNamedItems(await getZoneIds(), (await currentNames()).zone);

/**
 * Base for all actions.
 *
 * - Override `display` to show device state as the key title; it is kept
 *   up to date as the device reports changes.
 * - Override `datasources` to fill Property Inspector dropdowns. Each key is
 *   the `datasource` name used in the HTML. "getZones" is always provided.
 */
export abstract class DeviceAction<T extends JsonObject> extends SingletonAction<T> {
  /** Returns what to show on the key for these settings, or nothing. */
  protected display?(settings: Partial<T>): Binder | undefined;

  protected datasources(): Record<string, Datasource<T>> {
    return {};
  }

  override onWillAppear(ev: WillAppearEvent<T>): void {
    this.bind(ev.action, ev.payload.settings);
  }

  override onDidReceiveSettings(ev: DidReceiveSettingsEvent<T>): void {
    this.bind(ev.action, ev.payload.settings);
  }

  override onWillDisappear(ev: WillDisappearEvent<T>): void {
    unbindDisplay(ev.action.id);
  }

  override async onSendToPlugin(ev: SendToPluginEvent<JsonValue, T>): Promise<void> {
    const event = eventOf(ev.payload);
    if (!event) return;

    const source = event === "getZones" ? zoneItems : this.datasources()[event];
    if (!source) return;

    try {
      // Some lists depend on choices made on this key (e.g. its zone).
      const settings = await ev.action.getSettings();
      streamDeck.ui.sendToPropertyInspector({ event, items: await source(settings) });
    } catch (error) {
      streamDeck.logger.error(`${event} failed`, error);
    }
  }

  private bind(action: WillAppearEvent<T>["action"], settings: Partial<T>): void {
    // Only keys and dials have a title (Neo Infobar actions do not).
    if (!action.isKey() && !action.isDial()) {
      unbindDisplay(action.id);
      return;
    }

    const binder = this.display?.(settings);
    if (binder) {
      binder(action.id, action);
    } else {
      unbindDisplay(action.id);
    }
  }
}

/**
 * Base for actions that control one zone. Override `render` to show the
 * zone's state on the key, and `isOn` to also show its on / off image.
 */
export abstract class ZoneAction<T extends ZoneSettings> extends DeviceAction<T> {
  /** Returns how to draw the key title from the zone state, for these settings. */
  protected render?(settings: Partial<T>): Render;

  /** Returns whether the key shows its "on" image, for these settings. */
  protected isOn?(settings: Partial<T>): IsOn<ZoneState>;

  protected override display(settings: Partial<T>): Binder | undefined {
    if (!this.render) return undefined;
    return show(zoneOf(settings), this.render(settings), this.isOn?.(settings));
  }
}
