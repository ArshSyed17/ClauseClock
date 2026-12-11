/**
 * Temporary browser persistence used by the prototype services.
 * REPLACE with REST calls to the Node.js + Express + MongoDB backend later.
 * Nothing outside src/services should import this module.
 */

const PREFIX = 'clauseclock:v1:';

export function readStore<T>(key: string, fallback: () => T): T {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    if (raw) return JSON.parse(raw) as T;
  } catch {
    /* storage unavailable or corrupt: fall through to seed */
  }
  const seeded = fallback();
  writeStore(key, seeded);
  return seeded;
}

export function writeStore<T>(key: string, value: T): void {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    /* ignore quota / privacy-mode errors in the prototype */
  }
}

export function clearStore(): void {
  try {
    Object.keys(localStorage)
      .filter((k) => k.startsWith(PREFIX))
      .forEach((k) => localStorage.removeItem(PREFIX + k.slice(PREFIX.length)));
  } catch {
    /* ignore */
  }
}

/** Simulates network latency so loading states are exercised. */
export function latency<T>(value: T, ms = 350): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(value), ms));
}

export function newId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}
