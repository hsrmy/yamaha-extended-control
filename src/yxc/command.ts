import streamDeck from "@elgato/streamdeck";

import type { BaseResponse, SourceId, ZoneId } from "../types/yxc";
import { yxcGet } from "./client";

/** The subset of a key action used to report the result of a command. */
export type CommandFeedback = {
  showOk: () => void;
  showAlert: () => void;
};

/**
 * Sends a YXC control command to `/v1/<target>/<query>` and reports the
 * result on the key (OK / Alert) and in the log.
 *
 * @param name     Command name used in log messages, e.g. "setPower".
 * @param target   Zone or playback source the command is for.
 * @param query    Command path and query string, e.g. "setPower?power=on".
 * @param context  Extra values included in log messages.
 */
export const sendYxcCommand = async (
  feedback: CommandFeedback,
  name: string,
  target: ZoneId | SourceId,
  query: string,
  context: Record<string, unknown> = {},
): Promise<void> => {
  try {
    const { response_code } = await yxcGet<BaseResponse>(`/v1/${target}/${query}`);
    const logContext = { target, ...context, response_code };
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
