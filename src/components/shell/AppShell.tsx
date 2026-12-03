import { useCallback, useEffect, useMemo, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { TopBar } from './TopBar.tsx';
import { WorldStrip } from './WorldStrip.tsx';
import { BottomTabBar } from './BottomTabBar.tsx';
import { AuthDialog } from './AuthDialog.tsx';
import { TradeSheet } from './TradeSheet.tsx';
import { HowToPlayDialog } from './HowToPlayDialog.tsx';
import { AppearanceDialog } from './AppearanceDialog.tsx';
import { ShellServicesProvider, type AuthTab, type ShellServices, type TradeIntent } from './shellServices.ts';
import { useToast } from '../../context/ToastContext';
import { useTheme } from '../../hooks/usePageTitle.ts';

// The player app shell: sticky top bar, world strip, page outlet, bottom tab
// bar on phones, footer. Mounted ONCE for all player routes so the auth /
// toast / persistent providers (in PlayerShell) never remount on navigation.
export function AppShell() {
  const { isDark, toggleTheme } = useTheme();
  const location = useLocation();

  const [authOpen, setAuthOpen] = useState(false);
  const [authTab, setAuthTab] = useState<AuthTab>('signin');
  const [tradeCoinId, setTradeCoinId] = useState<number | null>(null);
  const [tradeSide, setTradeSide] = useState<'BUY' | 'SELL'>('BUY');
  const [howToPlayOpen, setHowToPlayOpen] = useState(false);
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const [dockCoinId, setDockCoinId] = useState<number | null>(null);
  // Issue #38: the trade a guest was starting when they were sent to sign in.
  const [resumeTrade, setResumeTrade] = useState<TradeIntent | null>(null);
  const { showToast } = useToast();

  // Scroll to top on every route change.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  const services = useMemo<ShellServices>(
    () => ({
      openAuth: (tab = 'signin') => {
        setResumeTrade(null);
        setAuthTab(tab);
        setAuthOpen(true);
      },
      openTrade: (coinId, side = 'BUY') => {
        setTradeCoinId(coinId);
        setTradeSide(side);
      },
      openHowToPlay: () => setHowToPlayOpen(true),
      openAppearance: () => setAppearanceOpen(true),
      setTradeDock: setDockCoinId
    }),
    []
  );

  // Issue #38: a guest tapping "Sign in to trade" inside the trade sheet used
  // to get the sign-in dialog BEHIND the sheet. The sheet now hands off: it
  // closes, the intended coin and side are remembered, and sign-in is the one
  // active dialog. Success reopens that ticket at amount entry; cancelling
  // drops the intent and places nothing. Focus follows the Dialog primitive:
  // the sheet's opener (the Buy/Sell/Trade control) becomes the auth dialog's
  // opener, so cancel returns focus to the original trade control.
  const handOffTradeToAuth = useCallback((intent: TradeIntent) => {
    setTradeCoinId(null);
    setResumeTrade(intent);
    setAuthTab('signin');
    setAuthOpen(true);
  }, []);
  const closeTrade = useCallback(() => setTradeCoinId(null), []);
  const cancelAuth = useCallback(() => {
    setAuthOpen(false);
    if (resumeTrade !== null) {
      setResumeTrade(null);
      showToast('Sign-in cancelled — no order was placed. Sign in any time to trade.', 'info');
    }
  }, [resumeTrade, showToast]);
  const completeAuth = useCallback(() => {
    setAuthOpen(false);
    if (resumeTrade !== null) {
      setTradeSide(resumeTrade.side);
      setTradeCoinId(resumeTrade.coinId);
      setResumeTrade(null);
    }
  }, [resumeTrade]);

  return (
    <ShellServicesProvider value={services}>
      <div className="min-h-screen flex flex-col bg-paper text-ink">
        <TopBar isDark={isDark} onThemeToggle={toggleTheme} />
        <WorldStrip />
        {/* Bottom padding clears the fixed phone tab bar. */}
        <main className="flex-1 pb-24 md:pb-10">
          <Outlet />
        </main>
        <footer className="border-t border-rule py-6 pb-24 md:pb-6">
          <div className="game-shell flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <p className="text-sm text-ink-dim">
              Crypto Chaos — a fantasy market for friends and family.
            </p>
            <p className="text-xs text-ink-mute">
              Virtual GBP only · No real cryptocurrency, deposits, withdrawals or financial services
            </p>
          </div>
        </footer>
        <BottomTabBar dockCoinId={dockCoinId} onTrade={services.openTrade} />
      </div>

      <AuthDialog
        open={authOpen}
        tab={authTab}
        onTabChange={setAuthTab}
        onClose={cancelAuth}
        onSuccess={completeAuth}
        resumeTrade={resumeTrade}
      />
      <TradeSheet coinId={tradeCoinId} side={tradeSide} onClose={closeTrade} onRequestAuth={handOffTradeToAuth} />
      <HowToPlayDialog open={howToPlayOpen} onClose={() => setHowToPlayOpen(false)} />
      <AppearanceDialog
        open={appearanceOpen}
        onClose={() => setAppearanceOpen(false)}
        isDark={isDark}
        onThemeToggle={toggleTheme}
      />
    </ShellServicesProvider>
  );
}
