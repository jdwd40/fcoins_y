import { useCallback, useSyncExternalStore } from 'react';
import {
  DEFAULT_TEXT_SIZE,
  TEXT_SIZE_STORAGE_KEY,
  parseTextSize,
  type TextSize
} from '../utils/textSize.ts';

// Issue #40: the text-size setting, shared by every component that needs it
// (the Appearance control and the two charts, whose canvas/SVG text cannot
// read a CSS variable for layout). The source of truth is the
// data-text-size attribute on <html>, set before first paint by index.html
// and saved on the device in localStorage — so it is the same for guests and
// signed-in players and survives routes, reloads and sign-in.

const listeners = new Set<() => void>();

function readTextSize(): TextSize {
  if (typeof document === 'undefined') return DEFAULT_TEXT_SIZE;
  return parseTextSize(document.documentElement.getAttribute('data-text-size'));
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  // Another tab changed the setting: follow it.
  const onStorage = (event: StorageEvent) => {
    if (event.key !== TEXT_SIZE_STORAGE_KEY) return;
    document.documentElement.setAttribute('data-text-size', parseTextSize(event.newValue));
    listener();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

export function applyTextSize(size: TextSize): void {
  document.documentElement.setAttribute('data-text-size', size);
  try {
    localStorage.setItem(TEXT_SIZE_STORAGE_KEY, size);
  } catch {
    // storage unavailable — the size still applies for this session
  }
  listeners.forEach((listener) => listener());
}

export function useTextSize(): { textSize: TextSize; setTextSize: (size: TextSize) => void } {
  const textSize = useSyncExternalStore(subscribe, readTextSize, () => DEFAULT_TEXT_SIZE);
  const setTextSize = useCallback((size: TextSize) => applyTextSize(parseTextSize(size)), []);
  return { textSize, setTextSize };
}
