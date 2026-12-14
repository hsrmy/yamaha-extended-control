import { afterEach, jest } from "@jest/globals";

afterEach(() => {
  // Undo jest.spyOn (e.g. the fake device's fetch) and fake timers.
  jest.restoreAllMocks();
  jest.useRealTimers();
});
