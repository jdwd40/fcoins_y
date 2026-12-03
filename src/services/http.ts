import { API_BASE_URL } from './apiConfig.ts';
import { isRecord } from './contract.ts';

// Issue #51: the one JSON request path shared by gameService,
// persistentService and monitorService. Every service gets the same order of
// checks — network failure, malformed JSON, 401, any other non-2xx, then the
// { status:'success', data } envelope is unwrapped and the service's parser
// validates the payload. Each service supplies its own error vocabulary.

export interface RequestOptions {
  /** Sent only as `Authorization: Bearer <token>`; never logged or echoed. */
  token?: string;
  method?: string;
  body?: unknown;
  signal?: AbortSignal;
}

export interface RequestErrors {
  /** Message when the server could not be reached (an abort is rethrown as-is). */
  networkFailure: string;
  /** The error for a 401 response. */
  unauthorized: () => Error;
  /** The error for any other non-2xx, from the backend's message or a fallback. */
  rejected: (message: string, status: number) => Error;
}

export async function parseJsonSafe(response: Response): Promise<unknown> {
  const text = await response.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`Server returned a malformed response (HTTP ${response.status})`);
  }
}

// The backend's user-facing message from either error envelope: domain
// rejections use { status:'error', message }; legacy/auth failures use { msg }.
export function errorMessageFrom(body: unknown, fallback: string): string {
  if (isRecord(body)) {
    if (typeof body.message === 'string' && body.message.length > 0) return body.message;
    if (typeof body.msg === 'string' && body.msg.length > 0) return body.msg;
  }
  return fallback;
}

// The APIs wrap payloads in { status:'success', data }; Core 1 /game/state
// is the bare object, so anything else passes through unchanged.
export function unwrapSuccess(payload: unknown): unknown {
  return isRecord(payload) && payload.status === 'success' && 'data' in payload
    ? payload.data
    : payload;
}

export async function requestJson<T>(
  path: string,
  { token, method = 'GET', body, signal }: RequestOptions,
  parse: (payload: unknown) => T,
  errors: RequestErrors
): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const init: RequestInit = { method, headers, signal };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(body);
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, init);
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
    throw new Error(errors.networkFailure);
  }
  const payload = await parseJsonSafe(response);

  if (response.status === 401) throw errors.unauthorized();
  if (!response.ok) {
    throw errors.rejected(errorMessageFrom(payload, `Request failed (HTTP ${response.status})`), response.status);
  }
  return parse(unwrapSuccess(payload));
}
