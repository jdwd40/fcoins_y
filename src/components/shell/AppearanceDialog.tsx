import { Moon, Sun } from 'lucide-react';
import { Dialog } from '../ui/Dialog.tsx';
import { useTextSize } from '../../hooks/useTextSize.ts';
import { TEXT_SIZES, TEXT_SIZE_BODY_PX, TEXT_SIZE_LABEL } from '../../utils/textSize.ts';

// Issue #40: Appearance — text size and theme, for guests and signed-in
// players alike. Both settings are saved on the device. A choice applies
// immediately, so the dialog (and the page behind it) IS the preview.

interface AppearanceDialogProps {
  open: boolean;
  onClose: () => void;
  isDark: boolean;
  onThemeToggle: () => void;
}

export function AppearanceDialog({ open, onClose, isDark, onThemeToggle }: AppearanceDialogProps) {
  const { textSize, setTextSize } = useTextSize();
  return (
    <Dialog open={open} onClose={onClose} title="Appearance">
      <fieldset>
        <legend className="label mb-2">Text size</legend>
        <div className="grid gap-2" role="radiogroup" aria-label="Text size">
          {TEXT_SIZES.map((size) => {
            const selected = size === textSize;
            return (
              <button
                key={size}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => setTextSize(size)}
                className={`flex items-center justify-between gap-3 min-h-[48px] rounded-[10px] border px-4 py-2 text-left transition-colors ${
                  selected ? 'border-brand bg-accent-soft text-ink' : 'border-rule bg-surface-2 text-ink-dim hover:border-rule-strong'
                }`}
              >
                <span className="font-semibold">
                  {TEXT_SIZE_LABEL[size]}
                  {size === 'standard' && <span className="font-normal text-ink-mute"> · default</span>}
                </span>
                {/* Each option is drawn at its own size, whatever is selected. */}
                <span
                  aria-hidden="true"
                  className="font-mono tnum text-ink"
                  style={{ fontSize: `${TEXT_SIZE_BODY_PX[size] / 16}rem`, lineHeight: 1.2 }}
                >
                  £1,234.56
                </span>
                <span className="sr-only">{TEXT_SIZE_BODY_PX[size]} pixel body text{selected ? ', selected' : ''}</span>
              </button>
            );
          })}
        </div>
      </fieldset>

      <div className="mt-4 rounded-[10px] border border-rule bg-surface-2 p-4" aria-label="Preview at the selected size">
        <div className="label mb-1">Preview</div>
        <p className="text-base text-ink">Coins rise, fall and die around the clock.</p>
        <p className="text-sm text-ink-dim mt-1">
          Cash <span className="font-mono tnum text-ink">£9,876.54</span> · 12.3457 AST{' '}
          <span className="font-mono tnum text-up">▲ +3.20%</span>
        </p>
      </div>

      <div className="mt-5">
        <div className="label mb-2">Theme</div>
        <button
          type="button"
          onClick={onThemeToggle}
          aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
          className="btn-ink w-full"
        >
          {isDark ? <Sun className="w-4 h-4" aria-hidden="true" /> : <Moon className="w-4 h-4" aria-hidden="true" />}
          {isDark ? 'Use light theme' : 'Use dark theme'}
        </button>
      </div>

      <p className="text-xs text-ink-mute mt-4">Saved on this device — it stays when you sign in or out.</p>
    </Dialog>
  );
}
