// Issue #50: behavioural tests for the trade ticket, rendered inside the
// real Auth / Toast / Persistent providers with only the network faked
// (utils/testing/fakeApi.ts). They drive the ticket the way a player does:
// type an amount, review, confirm, and read what the screen says.
import { signIn, signOut } from '../utils/testing/dom.js';
import { test, assert } from '../utils/testing/nodeTestRunner.js';
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { FAKE_COIN, installFakeApi, type FakeApi, type FakeHolding } from '../utils/testing/fakeApi.ts';
import { renderApp, type RenderedApp } from '../utils/testing/renderApp.tsx';
import { TradeTicket } from './TradeTicket.tsx';

const PLAYER = { id: 7, username: 'player', email: 'p@example.test', funds: 10000 };

function holding(quantity: number): FakeHolding {
  const value = quantity * FAKE_COIN.currentPrice;
  return {
    coinId: FAKE_COIN.coinId,
    symbol: FAKE_COIN.symbol,
    quantity,
    costBasis: value,
    averageEntryPrice: FAKE_COIN.currentPrice,
    currentPrice: FAKE_COIN.currentPrice,
    currentValue: value,
    unrealizedPnl: 0,
    unrealizedPnlPct: 0
  };
}

// One test = one signed-in (or guest) session against a fresh fake server.
async function session(
  options: { signedIn?: boolean; cash?: number; holdings?: FakeHolding[]; side?: 'BUY' | 'SELL'; onRequestAuth?: (side: 'BUY' | 'SELL') => void },
  body: (ctx: { api: FakeApi; app: RenderedApp }) => Promise<void>
): Promise<void> {
  if (options.signedIn !== false) signIn(PLAYER);
  const api = installFakeApi({ cash: options.cash, holdings: options.holdings });
  try {
    const app = renderApp(
      <TradeTicket coinId={FAKE_COIN.coinId} initialSide={options.side} onRequestAuth={options.onRequestAuth} />
    );
    await body({ api, app });
  } finally {
    cleanup();
    api.restore();
    signOut();
  }
}

async function typeQuantity(value: string): Promise<void> {
  const field = await screen.findByLabelText('Quantity');
  // Wait until the account has synced, so validation sees the real cash.
  await waitFor(() => assert.match(screen.getByTestId('trade-available').textContent ?? '', /£/));
  fireEvent.change(field, { target: { value } });
}

const reviewButton = (side: 'buy' | 'sell' = 'buy') => screen.getByRole('button', { name: `Review ${side}` });
const confirmButton = (side: 'buy' | 'sell' = 'buy') => screen.getByRole('button', { name: `Confirm ${side}` });

test('a buy goes amount → review → receipt and sends exactly { coin_id, quantity }', async () => {
  await session({}, async ({ api }) => {
    await typeQuantity('2');
    assert.equal(screen.getByTestId('trade-estimate').textContent, '£85.00');
    assert.equal((reviewButton() as HTMLButtonElement).disabled, false);

    fireEvent.click(reviewButton());
    assert.equal(screen.getByTestId('review-estimate').textContent, '£85.00');
    assert.equal(screen.getByTestId('review-cash-after').textContent, '£9,915.00');
    assert.equal(api.trades().length, 0, 'reviewing never places a trade');

    fireEvent.click(confirmButton());
    await screen.findByText('Buy complete');
    assert.equal(screen.getByTestId('receipt-total').textContent, '£85.00');
    assert.equal(screen.getByTestId('receipt-cash').textContent, '£9,915.00');

    const [request] = api.trades();
    assert.equal(api.trades().length, 1);
    assert.equal(request.method, 'POST');
    assert.equal(request.path, '/persistent/trades/buy');
    assert.deepEqual(request.body, { coin_id: 7, quantity: 2 });
    assert.match(request.authorization ?? '', /^Bearer [\w=+/-]+\.[\w=+/-]+\.sig$/);
  });
});

test('invalid amounts explain themselves and keep Review disabled', async () => {
  await session({ cash: 100 }, async ({ api }) => {
    await typeQuantity('0');
    assert.match(screen.getByTestId('trade-inline-error').textContent ?? '', /greater than 0/);
    assert.equal((reviewButton() as HTMLButtonElement).disabled, true);

    fireEvent.change(screen.getByLabelText('Quantity'), { target: { value: '3' } }); // £127.50 > £100
    assert.match(screen.getByTestId('trade-inline-error').textContent ?? '', /Not enough cash/);
    assert.equal((reviewButton() as HTMLButtonElement).disabled, true);

    fireEvent.change(screen.getByLabelText('Quantity'), { target: { value: '-1' } });
    assert.match(screen.getByTestId('trade-inline-error').textContent ?? '', /negative/);
    assert.equal(api.trades().length, 0);
  });
});

test('while the trade is in flight the sheet says "Placing trade…" and Confirm cannot be pressed twice', async () => {
  await session({}, async ({ api }) => {
    let finish!: () => void;
    const original = api.onTrade;
    api.onTrade = (side, body) => new Promise((resolve) => { finish = () => resolve(original(side, body)); });

    await typeQuantity('1');
    fireEvent.click(reviewButton());
    fireEvent.click(confirmButton());

    const placing = await screen.findByRole('button', { name: 'Placing trade…' });
    assert.equal((placing as HTMLButtonElement).disabled, true);
    assert.ok(screen.getByTestId('trade-pending'));
    fireEvent.click(placing);
    assert.equal(api.trades().length, 1, 'a second click sends nothing');

    await act(async () => { finish(); });
    await screen.findByText('Buy complete');
  });
});

test('a server rejection stays in the review with the server message, and the account resyncs', async () => {
  await session({}, async ({ api }) => {
    api.onTrade = () => ({ status: 409, body: { status: 'error', message: 'Trading is paused for this coin' } });
    await typeQuantity('1');
    fireEvent.click(reviewButton());
    const accountReadsBefore = api.count('/persistent/account');
    fireEvent.click(confirmButton());

    const rejection = await screen.findByTestId('trade-rejection');
    assert.match(rejection.textContent ?? '', /Not placed — Trading is paused for this coin/);
    assert.ok(confirmButton(), 'still on the review, so the player can retry or edit');
    assert.equal(screen.queryByText('Buy complete'), null);
    await waitFor(() => assert.ok(api.count('/persistent/account') > accountReadsBefore, 'rejection triggers a resync'));

    fireEvent.click(screen.getByRole('button', { name: 'Back to edit' }));
    assert.equal((screen.getByLabelText('Quantity') as HTMLInputElement).value, '1', 'Back to edit keeps the quantity');
  });
});

test('an expired session during a trade signs the player out and says so', async () => {
  await session({}, async ({ api }) => {
    api.onTrade = () => ({ status: 401, body: { msg: 'Token expired' } });
    await typeQuantity('1');
    fireEvent.click(reviewButton());
    fireEvent.click(confirmButton());

    await screen.findByText('Your session has expired. Please log in again.');
    await screen.findByRole('button', { name: 'Sign in to trade' });
    assert.equal(localStorage.getItem('token'), null);
  });
});

test('a guest is asked to sign in, through the sheet hand-off when one is provided', async () => {
  await session({ signedIn: false }, async ({ app }) => {
    fireEvent.click(await screen.findByRole('button', { name: 'Sign in to trade' }));
    assert.deepEqual(app.shellCalls.openAuth, [['signin']]);
  });

  const handOffs: string[] = [];
  await session({ signedIn: false, side: 'SELL', onRequestAuth: (side) => handOffs.push(side) }, async ({ app }) => {
    fireEvent.click(await screen.findByRole('button', { name: 'Sign in to trade' }));
    assert.deepEqual(handOffs, ['SELL']);
    assert.deepEqual(app.shellCalls.openAuth, [], 'the sheet hand-off replaces the direct dialog');
  });
});

test('Sell all reviews the whole holding, sells it, and the receipt links to the ledger entry', async () => {
  await session({ side: 'SELL', holdings: [holding(5)] }, async ({ api, app }) => {
    fireEvent.click(await screen.findByRole('button', { name: 'Sell all' }));
    assert.equal(screen.getByTestId('review-estimate').textContent, '£212.50');
    fireEvent.click(confirmButton('sell'));

    await screen.findByText('Sell complete');
    assert.deepEqual(api.trades()[0].body, { coin_id: 7, quantity: 5 });
    assert.equal(api.trades()[0].path, '/persistent/trades/sell');

    fireEvent.click(screen.getByRole('button', { name: /View transaction/ }));
    assert.equal(app.location(), '/portfolio#transactions');
  });
});

test('a player with nothing to sell is told so instead of being offered a form', async () => {
  await session({ side: 'SELL', holdings: [] }, async () => {
    await screen.findByText(`You hold no ${FAKE_COIN.symbol} to sell.`);
    assert.equal(screen.queryByLabelText('Quantity'), null);
  });
});
