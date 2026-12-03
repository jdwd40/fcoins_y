import { NavLink } from 'react-router-dom';
import { Globe, LineChart, Trophy, Wallet } from 'lucide-react';
import { Button } from '../ui/Button.tsx';

// Bottom tab bar on phones (<768px). 56px tall + safe-area inset; content
// gets matching bottom padding in AppShell so nothing hides behind it.
//
// Issue #31: the coin page used to float a second fixed Buy/Sell bar above
// this one (~120px of fixed chrome). The trade dock now lives INSIDE this
// bar: while a coin page asks for it, the tabs collapse to icons and Buy/Sell
// share the same 56px row. From 768px to 1023px (no tab bar) the dock is a
// small floating bar instead; from 1024px the coin page shows its inline
// ticket and no dock exists.

const TABS = [
  { to: '/', label: 'Market', icon: LineChart, end: true },
  { to: '/portfolio', label: 'Portfolio', icon: Wallet, end: false },
  { to: '/leaderboard', label: 'Ranks', icon: Trophy, end: false },
  { to: '/world', label: 'World', icon: Globe, end: false }
] as const;

interface BottomTabBarProps {
  /** Coin whose Buy/Sell dock is showing, or null. */
  dockCoinId?: number | null;
  onTrade?: (coinId: number, side: 'BUY' | 'SELL') => void;
}

export function BottomTabBar({ dockCoinId = null, onTrade }: BottomTabBarProps) {
  const docked = dockCoinId !== null && onTrade !== undefined;
  return (
    <>
      <nav
        className="tabbar md:hidden fixed bottom-0 inset-x-0 z-40 bg-surface/95 backdrop-blur-md border-t border-rule"
        aria-label="Primary"
      >
        {docked ? (
          <div className="flex items-center gap-1 px-2 min-h-[56px]">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              return (
                <NavLink key={tab.to} to={tab.to} end={tab.end} className="tabbar-tab tabbar-tab-compact" aria-label={tab.label}>
                  <Icon className="w-5 h-5" aria-hidden="true" />
                </NavLink>
              );
            })}
            <div className="flex flex-1 gap-1.5 min-w-0 pl-1" role="group" aria-label="Trade this coin">
              <Button variant="buy" className="flex-1 min-w-0 !px-2" onClick={() => onTrade(dockCoinId, 'BUY')}>Buy</Button>
              <Button variant="sell" className="flex-1 min-w-0 !px-2" onClick={() => onTrade(dockCoinId, 'SELL')}>Sell</Button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-4">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              return (
                <NavLink key={tab.to} to={tab.to} end={tab.end} className="tabbar-tab">
                  <Icon className="w-5 h-5" aria-hidden="true" />
                  <span>{tab.label}</span>
                </NavLink>
              );
            })}
          </div>
        )}
      </nav>
      {docked && (
        <div className="hidden md:block lg:hidden fixed bottom-4 right-4 z-30">
          <div className="flex gap-2 rounded-xl border border-rule bg-surface-3/95 backdrop-blur-md p-2 shadow-overlay" role="group" aria-label="Trade this coin">
            <Button variant="buy" className="min-w-[6rem]" onClick={() => onTrade(dockCoinId, 'BUY')}>Buy</Button>
            <Button variant="sell" className="min-w-[6rem]" onClick={() => onTrade(dockCoinId, 'SELL')}>Sell</Button>
          </div>
        </div>
      )}
    </>
  );
}
