import streamDeck, {
  DidReceiveSettingsEvent,
  SendToPluginEvent,
  SingletonAction,
  WillAppearEvent,
  WillDisappearEvent,
} from "@elgato/streamdeck";
import type { JsonObject, JsonValue } from "@elgato/utils";

import type { Item } from "../types/sdpi";
import type { SourceId, ZoneFeatures, ZoneId } from "../types/yxc";
import { eventOf, toNamedItems } from "../libs/common";
import { Binder, ImageState, IsOn, Render, show, unbindDisplay } from "../libs/display";
import { getSourceIds, getZoneFeatures, getZoneIds } from "../yxc/client";
import { refreshNames } from "../yxc/refresh";
import { getState } from "../yxc/state";
import type { ZoneState } from "../yxc/state";

/** Settings shared by zone actions: the zone the key controls. */
type ZoneSettings = JsonObject & { zone: ZoneId };

/** Builds the options of one Property Inspector dropdown from the key's settings. */
type Datasource<T> = (settings: Partial<T>) => Item[] | Promise<Item[]>;

/**
 * Shown, and not selectable, in a dropdown the device has nothing for (e.g.
 * a dimmer on a model without one), so it does not look like a failed load.
 */
export const NOT_AVAILABLE: Item = {
  label: "Not available on this device",
  value: "",
  disabled: true,
};

/** Shown like NOT_AVAILABLE when a list cannot be loaded, so the dropdown stops waiting for it. */
export const UNREACHABLE: Item = {
  label: "Could not reach the device",
  value: "",
  disabled: true,
};

/** The last request for each datasource; answers to earlier ones are out of date. */
const latestRequests = new Map<string, symbol>();

/**
 * The image a key keeps when it is set not to show the device state, or
 * undefined when it shows the state. Keys set up before the image could be
 * chosen have no `fixedImage` and keep the "on" one.
 */
const fixedImageOf = (settings: Partial<JsonObject>): ImageState | undefined => {
  if (settings.hideState !== true) return undefined;
  return settings.fixedImage === "off" ? 0 : 1;
};

/** The zone a key controls; "main" until one is chosen. */
export const zoneOf = (settings?: { zone?: ZoneId }): ZoneId => settings?.zone ?? "main";

/**
 * The names set on the device, loaded now so lists show the current ones;
 * the last known names if they cannot be loaded.
 */
export const currentNames = () => refreshNames().catch(() => getState("names"));

const inFuncList = (features: ZoneFeatures, id: string): boolean =>
  (features.func_list as readonly string[] | undefined)?.includes(id) ?? true;

/**
 * The `ids` the zone supports, by default those in its func_list, so a list
 * does not offer what the model rejects. All of them when the device cannot
 * be asked or does not describe the zone, so a key can still be set up.
 */
export const supportedOnly = async <I extends string>(
  zone: ZoneId,
  ids: readonly I[],
  supports: (features: ZoneFeatures, id: I) => boolean = inFuncList,
): Promise<I[]> => {
  const features = await getZoneFeatures(zone).catch(() => undefined);
  return features ? ids.filter((id) => supports(features, id)) : [...ids];
};

/** The `ids` the device has, or all of them when it cannot be asked. */
export const availableSources = async <S extends SourceId>(ids: readonly S[]): Promise<S[]> => {
  const sources = await getSourceIds().catch(() => undefined);
  return sources ? ids.filter((id) => sources.includes(id)) : [...ids];
};

/** Zones labelled with their room names, e.g. "Living Room". */
const zoneItems = async (): Promise<Item[]> =>
  toNamedItems(await getZoneIds(), (await currentNames()).zone);

/** Items to show for a list, also when it is empty or cannot be loaded. */
const loadItems = async (event: string, load: () => Item[] | Promise<Item[]>): Promise<Item[]> => {
  try {
    const items = await load();
    return items.length > 0 ? items : [NOT_AVAILABLE];
  } catch (error) {
    streamDeck.logger.error(`${event} failed`, error);
    return [UNREACHABLE];
  }
};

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

  /**
   * Datasources whose items depend on other settings of the key, each with
   * the settings it depends on. An open dropdown does not ask again when
   * those change, so their items are sent again.
   */
  protected dependentDatasources(): Partial<Record<string, readonly (keyof T & string)[]>> {
    return {};
  }

  /** The settings each key had last, to tell which of them changed. */
  private readonly lastSettings = new Map<string, Partial<T>>();

  override onWillAppear(ev: WillAppearEvent<T>): void {
    this.lastSettings.set(ev.action.id, ev.payload.settings);
    this.bind(ev.action, ev.payload.settings);
  }

  override async onDidReceiveSettings(ev: DidReceiveSettingsEvent<T>): Promise<void> {
    const { settings } = ev.payload;
    this.bind(ev.action, settings);

    const previous: Partial<T> = this.lastSettings.get(ev.action.id) ?? {};
    this.lastSettings.set(ev.action.id, settings);

    const stale = Object.entries(this.dependentDatasources())
      .filter(([, keys]) => keys?.some((key) => previous[key] !== settings[key]))
      .map(([event]) => event);
    await Promise.all(stale.map((event) => this.sendItems(event, settings)));
  }

  override onWillDisappear(ev: WillDisappearEvent<T>): void {
    this.lastSettings.delete(ev.action.id);
    unbindDisplay(ev.action.id);
  }

  override async onSendToPlugin(ev: SendToPluginEvent<JsonValue, T>): Promise<void> {
    const event = eventOf(ev.payload);
    if (!event) return;

    // Some lists depend on choices made on this key (e.g. its zone).
    await this.sendItems(event, await ev.action.getSettings());
  }

  /**
   * Sends every list again when the open Property Inspector is for one of
   * this action's keys, because the device address changed.
   */
  async resendItems(): Promise<void> {
    const id = streamDeck.ui.action?.id;
    const settings = id === undefined ? undefined : this.lastSettings.get(id);
    if (!settings) return;

    const events = ["getZones", ...Object.keys(this.datasources())];
    await Promise.all(events.map((event) => this.sendItems(event, settings)));
  }

  /**
   * Sends the items of the datasource `event` to the Property Inspector.
   * Dropdowns with `hot-reload` replace their items with them, so call this
   * when a choice the list depends on changes.
   */
  protected async sendItems(event: string, settings: Partial<T>): Promise<void> {
    const source = event === "getZones" ? zoneItems : this.datasources()[event];
    if (!source) return;

    // A wrong address takes seconds to fail, and must not replace the list
    // loaded from the right one in the meantime.
    const request = Symbol(event);
    latestRequests.set(event, request);

    try {
      const items = await loadItems(event, () => source(settings));
      if (latestRequests.get(event) !== request) return;
      await streamDeck.ui.sendToPropertyInspector({ event, items });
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
    if (!binder) {
      unbindDisplay(action.id);
      return;
    }

    const fixedImage = fixedImageOf(settings);
    binder(action.id, action, fixedImage);
    if (fixedImage === undefined) return;

    // Clearing the title brings back the one from the manifest, and Stream
    // Deck keeps a custom title the user typed over either one.
    // Dials have no manifest title to go back to, so theirs is emptied.
    const cleared = action.isKey() ? action.setTitle(undefined) : action.setTitle("");
    cleared.catch((error: unknown) => {
      streamDeck.logger.error("setTitle failed", error);
    });
  }
}

/**
 * Base for actions that control one zone. Override `render` to show the
 * zone's state on the key, and `isOn` to also show its on / off image.
 */
export abstract class ZoneAction<T extends ZoneSettings> extends DeviceAction<T> {
  /** Returns how to draw the key title from the zone state, for these settings, or nothing. */
  protected render?(settings: Partial<T>): Render | undefined;

  /** Returns whether the key shows its "on" image, for these settings. */
  protected isOn?(settings: Partial<T>): IsOn<ZoneState>;

  protected override display(settings: Partial<T>): Binder | undefined {
    const render = this.render?.(settings);
    if (!render) return undefined;
    return show(zoneOf(settings), render, this.isOn?.(settings));
  }
}
