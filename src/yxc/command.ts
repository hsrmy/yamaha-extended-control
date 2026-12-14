import streamDeck from "@elgato/streamdeck";

import type { BaseResponse, SourceId, ZoneId } from "../types/yxc";
import { yxcGet } from "./client";

/** The subset of a key action used to report the result of a command. */
export type CommandFeedback = {
  showOk: () => void;
  showAlert: () => void;
};

/** Query parameters of a command, in the order they are sent. */
export type CommandParams = Record<string, string | number | boolean>;

/** A YXC control command: its name (e.g. "setPower") and parameters. */
export type Command = {
  name: string;
  params?: CommandParams;
};

/** Where a command goes: a zone, a playback source or the system. */
export type Target = ZoneId | SourceId | "system";

/**
 * A command with one parameter, or undefined when the value is not set
 * (a key whose setting has not been chosen yet).
 */
export const withParam = (
  name: string,
  param: string,
  value: string | undefined,
): Command | undefined => (value ? { name, params: { [param]: value } } : undefined);

/** Builds `name?key=value&…`, encoding each value. */
const toQuery = ({ name, params = {} }: Command): string => {
  const query = Object.entries(params)
    .map(([key, value]) => `${key}=${encodeURIComponent(String(value))}`)
    .join("&");
  return query ? `${name}?${query}` : name;
};

/**
 * Sends a YXC control command to `/v1/<target>/<name>?<params>` and reports
 * the result on the key (OK / Alert) and in the log. Without a command (the
 * key is not set up yet), only shows an alert.
 */
export const sendYxcCommand = async (
  feedback: CommandFeedback,
  target: Target,
  command: Command | undefined,
): Promise<void> => {
  if (!command) {
    feedback.showAlert();
    return;
  }

  const { name, params } = command;
  try {
    const { response_code } = await yxcGet<BaseResponse>(`/v1/${target}/${toQuery(command)}`);
    const logContext = { target, ...params, response_code };
    streamDeck.logger.info(`${name} response`, logContext);

    if (response_code === 0) {
      feedback.showOk();
    } else {
      feedback.showAlert();
      streamDeck.logger.error(`${name} failed`, logContext);
    }
  } catch (error) {
    feedback.showAlert();
    streamDeck.logger.error(`${name} error:`, error);
  }
};

/**
 * Runs a key's work, which may read from the device before sending a
 * command. If it throws (e.g. the device cannot be reached, or does not
 * report a value the work needs), shows an alert on the key and logs the
 * error under `label`.
 */
export const alertOnError = async (
  feedback: CommandFeedback,
  label: string,
  work: () => Promise<void>,
): Promise<void> => {
  try {
    await work();
  } catch (error) {
    feedback.showAlert();
    streamDeck.logger.error(label, error);
  }
};
