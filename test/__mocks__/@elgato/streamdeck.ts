// Stand-in for @elgato/streamdeck, used automatically by every test.
// Only the parts the plugin touches are provided.
import { jest } from "@jest/globals";

/** The plugin only extends this class; Stream Deck events are called directly in tests. */
export class SingletonAction {}

/** The `@action` class decorator; registering with Stream Deck is not needed in tests. */
export const action =
  () =>
  <T>(target: T): T =>
    target;

export const streamDeck = {
  logger: { info: jest.fn(), error: jest.fn(), setLevel: jest.fn() },
  settings: {
    getGlobalSettings: jest.fn(async () => ({ ipAddress: "192.0.2.1", port: "80" })),
    onDidReceiveGlobalSettings: jest.fn(),
  },
  ui: {
    /** The action whose Property Inspector is open. */
    action: undefined as { id: string } | undefined,
    sendToPropertyInspector: jest.fn(async (_payload: unknown) => undefined),
  },
  actions: { registerAction: jest.fn() },
  connect: jest.fn(async () => undefined),
};

export default streamDeck;
