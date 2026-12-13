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
import { eventOf, toItems } from "../libs/common";
import { bindDisplay, Render, TitleTarget, unbindDisplay } from "../libs/display";
import { getZoneIds } from "../yxc/client";

/** Settings shared by every action: the zone it controls. */
export type ZoneSettings = JsonObject & { zone: ZoneId };

/** Builds the options of one Property Inspector dropdown from the key's settings. */
export type Datasource<T> = (settings: Partial<T>) => Item[] | Promise<Item[]>;

/** The zone a key controls; "main" until one is chosen. */
export const zoneOf = (settings?: { zone?: ZoneId }): ZoneId => settings?.zone ?? "main";

const zoneItems = async (): Promise<Item[]> => toItems(await getZoneIds());

/**
 * Base for actions that control one zone.
 *
 * - Override `render` to show the zone state as the key title; it is kept
 *   up to date as the device reports changes.
 * - Override `datasources` to fill Property Inspector dropdowns. Each key is
 *   the `datasource` name used in the HTML. "getZones" is always provided.
 */
export abstract class ZoneAction<T extends ZoneSettings> extends SingletonAction<T> {
  /** Returns how to draw the key title for these settings. */
  protected render?(settings: Partial<T>): Render;

  protected datasources(): Record<string, Datasource<T>> {
    return {};
  }

  override onWillAppear(ev: WillAppearEvent<T>): void {
    this.bind(ev.action.id, ev.action, ev.payload.settings);
  }

  override onDidReceiveSettings(ev: DidReceiveSettingsEvent<T>): void {
    this.bind(ev.action.id, ev.action, ev.payload.settings);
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

  private bind(id: string, target: TitleTarget, settings: Partial<T>): void {
    if (!this.render) return;
    bindDisplay(id, target, zoneOf(settings), this.render(settings));
  }
}
