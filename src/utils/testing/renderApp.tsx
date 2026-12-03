// Test-only render helper (issue #50): mounts a component inside the REAL
// Auth, Toast and Persistent providers plus a router, with the shell
// services recorded instead of opening dialogs. Import ./dom.js first.
import type { ReactNode } from 'react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { render } from '@testing-library/react';
import { AuthProvider } from '../../context/AuthContext';
import { ToastProvider } from '../../context/ToastContext';
import { PersistentProvider } from '../../context/PersistentContext.tsx';
import { ShellServicesProvider, type ShellServices } from '../../components/shell/shellServices.ts';

export interface ShellCalls {
  openAuth: unknown[][];
  openTrade: unknown[][];
}

export interface RenderedApp {
  shellCalls: ShellCalls;
  /** The router location after any in-app navigation. */
  location: () => string;
  unmount: () => void;
}

export function renderApp(ui: ReactNode, { path = '/coin/7' }: { path?: string } = {}): RenderedApp {
  const shellCalls: ShellCalls = { openAuth: [], openTrade: [] };
  const shell: ShellServices = {
    openAuth: (...args) => { shellCalls.openAuth.push(args); },
    openTrade: (...args) => { shellCalls.openTrade.push(args); },
    openHowToPlay: () => {},
    openAppearance: () => {},
    setTradeDock: () => {}
  };
  let current = path;
  function LocationProbe() {
    const location = useLocation();
    current = location.pathname + location.hash;
    return null;
  }
  const result = render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <ToastProvider>
          <PersistentProvider>
            <ShellServicesProvider value={shell}>
              <LocationProbe />
              <Routes>
                <Route path="*" element={ui} />
              </Routes>
            </ShellServicesProvider>
          </PersistentProvider>
        </ToastProvider>
      </AuthProvider>
    </MemoryRouter>
  );
  return { shellCalls, location: () => current, unmount: result.unmount };
}
