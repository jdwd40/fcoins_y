import { createContext, useContext } from 'react';

// Shell-level services provided by AppShell: one auth dialog, one trade
// sheet, one How-to-play dialog — opened from anywhere in the player tree.

export type AuthTab = 'signin' | 'register';

/** A trade the player was starting when sign-in was requested (issue #38). */
export interface TradeIntent {
  coinId: number;
  side: 'BUY' | 'SELL';
}

export interface ShellServices {
  openAuth: (tab?: AuthTab) => void;
  openTrade: (coinId: number, side?: 'BUY' | 'SELL') => void;
  openHowToPlay: () => void;
  /** Issue #40: Appearance (text size + theme), for guests and players. */
  openAppearance: () => void;
  /** Issue #31: the coin page asks for the Buy/Sell dock once its inline
   *  trade buttons have scrolled out of view (null hides it again). */
  setTradeDock: (coinId: number | null) => void;
}

const ShellServicesContext = createContext<ShellServices | undefined>(undefined);

export const ShellServicesProvider = ShellServicesContext.Provider;

export function useShellServices(): ShellServices {
  const context = useContext(ShellServicesContext);
  if (context === undefined) {
    throw new Error('useShellServices must be used within AppShell');
  }
  return context;
}
