// Issue #50: the trade path of PersistentContext, run inside the real Auth /
// Toast / Persistent providers with only the network faked. A probe
// component exposes the live context value to the test.
import { signIn, signOut } from '../utils/testing/dom.js';
import { test, assert } from '../utils/testing/nodeTestRunner.js';
import { act, cleanup, waitFor } from '@testing-library/react';
import { FAKE_COIN, installFakeApi, type FakeApi } from '../utils/testing/fakeApi.ts';
import { renderApp } from '../utils/testing/renderApp.tsx';
import { usePersistent } from './PersistentContext.tsx';
import { useAuth } from './AuthContext';
import { SessionExpiredError } from '../services/transactionService.ts';
import { GameApiError } from '../services/gameService.ts';

const PLAYER = { id: 7, username: 'player', email: 'p@example.test', funds: 10000 };

type Persistent = ReturnType<typeof usePersistent>;
type Auth = ReturnType<typeof useAuth>;

async function session(
  options: { signedIn?: boolean },
  body: (ctx: { api: FakeApi; persistent: () => Persistent; auth: () => Auth }) => Promise<void>
): Promise<void> {
  if (options.signedIn !== false) signIn(PLAYER);
  const api = installFakeApi();
  let persistent!: Persistent;
  let auth!: Auth;
  function Probe() {
    persistent = usePersistent();
    auth = useAuth();
    return null;
  }
  try {
    renderApp(<Probe />);
    await body({ api, persistent: () => persistent, auth: () => auth });
  } finally {
    cleanup();
    api.restore();
    signOut();
  }
}

const synced = (persistent: () => Persistent) =>
  waitFor(() => assert.equal(persistent().synced, true));

test('a trade adopts the server post-trade account straight away', async () => {
  await session({}, async ({ api, persistent }) => {
    await synced(persistent);
    assert.equal(persistent().account?.cash, 10000);

    const result = await act(() => persistent().trade('BUY', FAKE_COIN.coinId, 2));
    assert.equal(result.transaction.totalAmount, 85);
    assert.equal(persistent().account?.cash, 9915);
    assert.equal(persistent().account?.holdings[0]?.quantity, 2);
    assert.deepEqual(api.trades()[0].body, { coin_id: FAKE_COIN.coinId, quantity: 2 });
  });
});

test('a trade resolves without waiting for the slow public feeds to resync (issue #39)', async () => {
  await session({}, async ({ api, persistent }) => {
    await synced(persistent);
    const releaseSignals = api.hold('/persistent/signals');
    try {
      const outcome = await act(() => Promise.race([
        persistent().trade('BUY', FAKE_COIN.coinId, 1).then(() => 'resolved'),
        new Promise((resolve) => setTimeout(() => resolve('timed out'), 1000))
      ]));
      assert.equal(outcome, 'resolved');
      assert.equal(persistent().account?.cash, 9957.5);
    } finally {
      await act(async () => { releaseSignals(); });
    }
  });
});

test('a trade that answers after sign-out never restores the old account', async () => {
  await session({}, async ({ api, persistent, auth }) => {
    await synced(persistent);
    const releaseTrade = api.hold('/persistent/trades/buy');
    const pending = persistent().trade('BUY', FAKE_COIN.coinId, 1);

    await act(async () => { auth().logout(); });
    await waitFor(() => assert.equal(persistent().account, null));

    await act(async () => { releaseTrade(); await pending; });
    assert.equal(persistent().account, null, 'the late response is not applied to the signed-out state');
    assert.equal(persistent().synced, false);
  });
});

test('a domain rejection is rethrown as GameApiError and triggers a resync', async () => {
  await session({}, async ({ api, persistent }) => {
    await synced(persistent);
    api.onTrade = () => ({ status: 409, body: { status: 'error', message: 'Market closed' } });
    const readsBefore = api.count('/persistent/account');

    await act(async () => {
      await assert.rejects(persistent().trade('BUY', FAKE_COIN.coinId, 1), (err: unknown) => {
        assert.ok(err instanceof GameApiError);
        assert.equal(err.message, 'Market closed');
        assert.equal(err.status, 409);
        return true;
      });
    });
    await waitFor(() => assert.ok(api.count('/persistent/account') > readsBefore));
    assert.equal(persistent().account?.cash, 10000, 'nothing changed');
  });
});

test('without a session a trade is refused before any request is sent', async () => {
  await session({ signedIn: false }, async ({ api, persistent }) => {
    await waitFor(() => assert.ok(persistent().signals));
    await assert.rejects(persistent().trade('BUY', FAKE_COIN.coinId, 1), SessionExpiredError);
    assert.equal(api.trades().length, 0);
    assert.equal(persistent().account, null);
  });
});

test('an account read that answers 401 signs the player out', async () => {
  await session({}, async ({ api, persistent, auth }) => {
    await synced(persistent);
    const original = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).endsWith('/persistent/account')) {
        return new Response(JSON.stringify({ msg: 'Token expired' }), { status: 401 });
      }
      return original(input, init);
    }) as typeof fetch;
    try {
      await act(() => persistent().syncNow());
      await waitFor(() => assert.equal(auth().user, null));
      assert.equal(localStorage.getItem('token'), null);
      assert.equal(persistent().account, null);
    } finally {
      globalThis.fetch = original;
    }
    assert.ok(api.count('/persistent/account') >= 1);
  });
});
