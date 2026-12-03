// Test-only fake of the persistent backend (issue #50): a stateful `fetch`
// stub serving schema-valid payloads, so component tests run the REAL
// providers and services end to end and only the network is faked.
// Every request is recorded for assertions. Never imported by app code.

export const FAKE_COIN = {
  coinId: 7,
  name: 'Zeta',
  symbol: 'ZTA',
  currentPrice: 42.5,
  dead: false,
  status: 'ALIVE',
  archetype: 'DEGEN',
  recentChangePct: -1.25,
  momentum: 'DOWN'
};

export interface FakeHolding {
  coinId: number;
  symbol: string;
  quantity: number;
  costBasis: number;
  averageEntryPrice: number;
  currentPrice: number;
  currentValue: number;
  unrealizedPnl: number;
  unrealizedPnlPct: number;
}

export interface RecordedRequest {
  method: string;
  path: string;
  body: unknown;
  authorization: string | null;
}

export interface FakeReply {
  status: number;
  body: unknown;
}

type TradeHandler = (side: 'buy' | 'sell', body: { coin_id: number; quantity: number }) => FakeReply | Promise<FakeReply>;

export interface FakeApi {
  requests: RecordedRequest[];
  /** Server-side cash; holdings below. Mutated by the default trade handler. */
  state: { cash: number; holdings: FakeHolding[]; provisioned: boolean; nextTransactionId: number };
  /** Replace how trades are answered (rejections, slow responses, 401s). */
  onTrade: TradeHandler;
  /** The account payload exactly as the server would publish it now. */
  accountPayload: () => Record<string, unknown>;
  trades: () => RecordedRequest[];
  /** Count of requests whose path starts with `prefix`. */
  count: (prefix: string) => number;
  /** Hold every response for `path` until the returned release() is called. */
  hold: (path: string) => () => void;
  restore: () => void;
}

const API_PREFIX = '/api-2/api';

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

const success = (data: unknown) => ({ status: 'success', data });

export function installFakeApi(initial: { cash?: number; holdings?: FakeHolding[]; provisioned?: boolean } = {}): FakeApi {
  const original = globalThis.fetch;
  const state = {
    cash: initial.cash ?? 10000,
    holdings: initial.holdings ?? [],
    provisioned: initial.provisioned ?? true,
    nextTransactionId: 100
  };
  const price = FAKE_COIN.currentPrice;
  const held = new Map<string, Promise<void>>();

  const accountPayload = () => {
    const holdingsValue = state.holdings.reduce((sum, h) => sum + h.currentValue, 0);
    return {
      accountId: 3,
      worldId: 1,
      userId: 7,
      startingCash: 10000,
      cash: state.cash,
      debt: 0,
      provisionedAt: '2026-08-31T10:00:00.000Z',
      holdings: state.holdings,
      holdingsValue,
      wealth: state.cash + holdingsValue,
      netWealth: state.cash + holdingsValue
    };
  };

  const defaultTrade: TradeHandler = (side, body) => {
    const total = Math.round(body.quantity * price * 100) / 100;
    const held = state.holdings.find((h) => h.coinId === body.coin_id)?.quantity ?? 0;
    const quantity = side === 'buy' ? held + body.quantity : held - body.quantity;
    state.cash = Math.round((side === 'buy' ? state.cash - total : state.cash + total) * 100) / 100;
    state.holdings = quantity > 0
      ? [{
          coinId: body.coin_id,
          symbol: FAKE_COIN.symbol,
          quantity,
          costBasis: quantity * price,
          averageEntryPrice: price,
          currentPrice: price,
          currentValue: quantity * price,
          unrealizedPnl: 0,
          unrealizedPnlPct: 0
        }]
      : [];
    state.provisioned = true;
    return {
      status: 200,
      body: success({
        transaction: {
          persistentTransactionId: state.nextTransactionId++,
          type: side === 'buy' ? 'BUY' : 'SELL',
          coinId: body.coin_id,
          quantity: body.quantity,
          price,
          totalAmount: total
        },
        account: accountPayload()
      })
    };
  };

  const api: FakeApi = {
    requests: [],
    state,
    onTrade: defaultTrade,
    accountPayload,
    trades: () => api.requests.filter((r) => r.path.startsWith('/persistent/trades/')),
    count: (prefix) => api.requests.filter((r) => r.path.startsWith(prefix)).length,
    hold: (heldPath) => {
      let release!: () => void;
      held.set(heldPath, new Promise<void>((resolve) => { release = resolve; }));
      return () => { held.delete(heldPath); release(); };
    },
    restore: () => { globalThis.fetch = original; }
  };

  globalThis.fetch = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = new URL(String(input));
    const path = url.pathname.replace(API_PREFIX, '') + url.search;
    const headers = (init.headers ?? {}) as Record<string, string>;
    const body = typeof init.body === 'string' ? JSON.parse(init.body) : undefined;
    const method = init.method ?? 'GET';
    api.requests.push({ method, path, body, authorization: headers.Authorization ?? null });
    const pending = held.get(path);
    if (pending) await pending;

    if (path === '/persistent/signals') {
      return json(success({ serverTime: '2026-09-05T10:00:00.000Z', worldId: 1, director: null, coins: [FAKE_COIN] }));
    }
    if (path === '/persistent/runtime') {
      return json(success({ serverTime: '2026-09-05T10:00:00.000Z', worldId: null, director: null, coins: [] }));
    }
    if (path === '/persistent/leaderboard') {
      return json(success({ worldId: 1, serverTime: '2026-09-05T10:00:00.000Z', entries: [] }));
    }
    if (path === '/persistent/account') {
      return json(success(state.provisioned ? { provisioned: true, ...accountPayload() } : { provisioned: false }));
    }
    const trade = /^\/persistent\/trades\/(buy|sell)$/.exec(path);
    if (trade && method === 'POST') {
      const reply = await api.onTrade(trade[1] as 'buy' | 'sell', body as { coin_id: number; quantity: number });
      return json(reply.body, reply.status);
    }
    return json({ status: 'error', message: `fake API: no route for ${method} ${path}` }, 404);
  }) as typeof fetch;

  return api;
}
