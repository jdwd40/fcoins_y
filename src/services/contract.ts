// Issue #51: the wire-contract validators shared by gameService,
// persistentService and monitorService. Each throws
// `Invalid <contract> response: <field> …` so a malformed or
// non-conforming payload fails loudly at the service boundary.
// Validators whose rules differ between services (ISO timestamps, monitor's
// "null or any string") stay local to that service.

export type CycleStatus = 'ACTIVE' | 'SETTLING' | 'COMPLETED';

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function invalid(contract: string, detail: string): Error {
  return new Error(`Invalid ${contract} response: ${detail}`);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

export function requireString(payload: Record<string, unknown>, field: string, contract: string): void {
  if (!isNonEmptyString(payload[field])) throw invalid(contract, `${field} must be a non-empty string`);
}

export function requireNullableString(payload: Record<string, unknown>, field: string, contract: string): void {
  if (payload[field] !== null && !isNonEmptyString(payload[field])) {
    throw invalid(contract, `${field} must be null or a non-empty string`);
  }
}

export function requireFiniteNumber(payload: Record<string, unknown>, field: string, contract: string): void {
  if (!isFiniteNumber(payload[field])) throw invalid(contract, `${field} must be a finite number`);
}

export function requireNullableFiniteNumber(payload: Record<string, unknown>, field: string, contract: string): void {
  if (payload[field] !== null && !isFiniteNumber(payload[field])) {
    throw invalid(contract, `${field} must be null or a finite number`);
  }
}

export function requireFiniteInteger(payload: Record<string, unknown>, field: string, contract: string): void {
  if (!Number.isInteger(payload[field])) throw invalid(contract, `${field} must be a finite integer`);
}

export function requireNullableFiniteInteger(payload: Record<string, unknown>, field: string, contract: string): void {
  if (payload[field] !== null && !Number.isInteger(payload[field])) {
    throw invalid(contract, `${field} must be null or a finite integer`);
  }
}

export function requireBoolean(payload: Record<string, unknown>, field: string, contract: string): void {
  if (typeof payload[field] !== 'boolean') throw invalid(contract, `${field} must be a boolean`);
}

// One of a closed vocabulary: `unknown <prefix><field> "<value>"` otherwise.
export function requireOneOf<T extends string>(
  payload: Record<string, unknown>,
  field: string,
  allowed: readonly T[],
  contract: string,
  pathPrefix = ''
): T {
  const value = payload[field];
  if (!allowed.includes(value as T)) {
    throw invalid(contract, `unknown ${pathPrefix}${field} ${JSON.stringify(value)}`);
  }
  return value as T;
}

const CYCLE_STATUSES: readonly CycleStatus[] = ['ACTIVE', 'SETTLING', 'COMPLETED'];

// The Apocalypse cycle status shared by the game and monitor contracts.
export function requireCycleStatus(payload: Record<string, unknown>, contract: string): CycleStatus {
  return requireOneOf(payload, 'status', CYCLE_STATUSES, contract);
}
