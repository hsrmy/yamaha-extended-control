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

/** Builds `name?key=value&…`, encoding each value. */
const toQuery = ({ name, params = {} }: Command): string => {
  const query = Object.entries(params)
    .map(([key, value]) => `${key}=${encodeURIComponent(String(value))}`)
    .join("&");
  return query ? `${name}?${query}` : name;
};

/**
 * Sends a YXC control command to `/v1/<target>/<name>?<params>` and reports
 * the result on the key (OK / Alert) and in the log.
 */
export const sendYxcCommand = async (
  feedback: CommandFeedback,
  target: ZoneId | SourceId | "system",
  command: Command,
): Promise<void> => {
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
 * command. If it throws (e.g. the device cannot be reached), shows an alert
 * on the key and logs the error under `label`.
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
