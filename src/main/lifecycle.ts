/** Hooks that main.ts fills in, so other modules can flush or restart without importing main. */
export const lifecycle = {
  flushAll: (): void => {},
};
