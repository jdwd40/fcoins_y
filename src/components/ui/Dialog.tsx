import React, { useEffect, useId, useRef, useState } from 'react';
import { X } from 'lucide-react';

// Accessible Dialog/Sheet primitive — the ONE overlay implementation for
// auth, the trade sheet, How to play and confirms.
//
// Contract:
//   - role="dialog" + aria-modal + aria-labelledby
//   - Escape and backdrop click close
//   - Tab is trapped inside while open
//   - focus moves into the dialog on open and returns to the opener on close
//     (guarded by isConnected so unmounted openers never throw)
//   - ONE dialog at a time: flows that move between dialogs hand off (close
//     one, open the next) rather than stacking — see AppShell (issue #38)
//   - body scroll is locked while open
//   - bottom sheet on phones, centred panel from sm up
//   - adaptive height (issue #39): the overlay tracks the VISUAL viewport, so
//     with the on-screen keyboard up the sheet ends above the keyboard and its
//     sticky action row stays reachable; on short screens or with large text
//     the sheet may fill the visible viewport and its body scrolls. The
//     bottom edge respects the phone's safe area.

interface DialogProps {
  open: boolean;
  onClose: () => void;
  /** Visible title content (rendered as the labelled heading). */
  title: React.ReactNode;
  children: React.ReactNode;
  /** Extra classes for the panel (width etc.). */
  panelClassName?: string;
  /** Hide the built-in close button (custom chrome). */
  hideCloseButton?: boolean;
}

export function Dialog({ open, onClose, title, children, panelClassName = '', hideCloseButton = false }: DialogProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const openerRef = useRef<Element | null>(null);
  const titleId = useId();
  // The latest onClose without re-running the focus effect: a parent
  // re-render with a new callback identity must not bounce focus out to the
  // opener and back (issue #38).
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  // Focus management: in on open, back to the opener on close.
  useEffect(() => {
    if (!open) return;
    openerRef.current = document.activeElement;
    const panel = panelRef.current;
    panel?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab' || !panel) return;
      const focusables = Array.from(
        panel.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      );
      if (focusables.length === 0) {
        event.preventDefault();
        panel.focus();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || active === panel)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
      const opener = openerRef.current;
      if (opener instanceof HTMLElement && opener.isConnected) {
        opener.focus();
      }
    };
  }, [open]);

  // Visual viewport tracking (issue #39). iOS Safari does not resize the
  // layout viewport for the keyboard, so a bottom sheet sized in vh/dvh would
  // sit underneath it. Skipped while pinch-zoomed (the layout is the truth).
  const [visual, setVisual] = useState<{ height: number; top: number } | null>(null);
  useEffect(() => {
    if (!open) return;
    const viewport = typeof window !== 'undefined' ? window.visualViewport : null;
    if (!viewport) return;
    const update = () => {
      if (Math.abs(viewport.scale - 1) > 0.01) {
        setVisual(null);
        return;
      }
      setVisual({ height: viewport.height, top: viewport.offsetTop });
      // Keep the field being typed in on screen once the sheet has resized.
      const active = document.activeElement;
      if (active instanceof HTMLElement && panelRef.current?.contains(active) && active.tagName === 'INPUT') {
        window.requestAnimationFrame(() => active.scrollIntoView({ block: 'nearest' }));
      }
    };
    update();
    viewport.addEventListener('resize', update);
    viewport.addEventListener('scroll', update);
    return () => {
      viewport.removeEventListener('resize', update);
      viewport.removeEventListener('scroll', update);
      setVisual(null);
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-x-0 top-0 h-[100dvh] z-50"
      style={visual ? { height: `${visual.height}px`, top: `${visual.top}px` } : undefined}
    >
      <div className="flex h-full items-end sm:items-center justify-center p-0 sm:p-6">
        <div
          className="fixed inset-0 bg-black/70 backdrop-blur-sm"
          onClick={onClose}
          aria-hidden="true"
        />
        <div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          tabIndex={-1}
          className={`dialog-panel relative w-full max-w-lg bg-card border border-rule rounded-t-2xl sm:rounded-2xl shadow-overlay max-h-full flex flex-col outline-none ${panelClassName}`.trim()}
        >
          <div className="flex-none flex items-start justify-between gap-3 px-5 sm:px-6 pt-5 sm:pt-6 pb-3 border-b border-rule">
            <h2 id={titleId} className="font-display text-xl sm:text-2xl font-bold text-ink leading-tight pr-8">
              {title}
            </h2>
            {!hideCloseButton && (
              <button
                type="button"
                onClick={onClose}
                className="absolute right-4 top-4 p-2 rounded-lg bg-surface-2 border border-rule text-ink-mute hover:text-ink hover:border-rule-strong transition-colors"
                aria-label="Close dialog"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            )}
          </div>
          <div className="dialog-body flex-1 min-h-0 overflow-y-auto px-5 sm:px-6 pt-5">{children}</div>
        </div>
      </div>
    </div>
  );
}
