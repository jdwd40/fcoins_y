// Issue #40: the player's text-size setting. Pure and DOM-free (unit-tested);
// the DOM side lives in hooks/useTextSize.ts and the pre-paint script in
// index.html, which must stay in step with the values here.
//
// Every typography token in the app (Tailwind text-* sizes, the shared
// label/button/chip/input styles and both chart types) is multiplied by a
// single CSS variable, --text-scale, so one setting resizes all text while
// spacing and breakpoints stay put. Sizes are rem-based, so the browser's
// own text zoom still stacks on top.

export type TextSize = 'small' | 'standard' | 'large';

export const TEXT_SIZES: readonly TextSize[] = ['small', 'standard', 'large'];
export const DEFAULT_TEXT_SIZE: TextSize = 'standard';
export const TEXT_SIZE_STORAGE_KEY = 'textSize';

/** Body text in CSS px at the default browser font size (16px). */
export const TEXT_SIZE_BODY_PX: Readonly<Record<TextSize, number>> = {
  small: 16,
  standard: 18,
  large: 21
};

/** The --text-scale multiplier for each setting (body px / 16). */
export const TEXT_SIZE_SCALE: Readonly<Record<TextSize, number>> = {
  small: TEXT_SIZE_BODY_PX.small / 16,
  standard: TEXT_SIZE_BODY_PX.standard / 16,
  large: TEXT_SIZE_BODY_PX.large / 16
};

export const TEXT_SIZE_LABEL: Readonly<Record<TextSize, string>> = {
  small: 'Small',
  standard: 'Standard',
  large: 'Large'
};

/** Anything that is not a known setting (absent, old, tampered) is Standard. */
export function parseTextSize(value: unknown): TextSize {
  return typeof value === 'string' && (TEXT_SIZES as readonly string[]).includes(value)
    ? (value as TextSize)
    : DEFAULT_TEXT_SIZE;
}

// Display sizes (xl and up: page titles, hero prices, balances) grow at a
// damped rate, so a long GBP figure that already fills a phone row at
// Standard still fits at Large.
export const DISPLAY_SCALE_DAMPING = 0.4;

export function displayScale(scale: number): number {
  return Math.round((1 + (scale - 1) * DISPLAY_SCALE_DAMPING) * 10000) / 10000;
}

/** Scale a base px size for canvas/SVG text that CSS variables cannot reach. */
export function scaledPx(basePx: number, size: TextSize): number {
  return Math.round(basePx * TEXT_SIZE_SCALE[size] * 100) / 100;
}
