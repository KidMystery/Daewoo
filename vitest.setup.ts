import '@testing-library/jest-dom/vitest';

// jsdom does not implement crypto.randomUUID in older versions; ensure it exists.
if (!globalThis.crypto?.randomUUID) {
  Object.defineProperty(globalThis.crypto, 'randomUUID', {
    value: () => `test-${Math.random().toString(36).slice(2, 10)}`,
    configurable: true,
  });
}
