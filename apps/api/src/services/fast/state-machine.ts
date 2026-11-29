import { ExecState } from './types.js';

export class InvalidTransitionError extends Error {}

export const TRANSITIONS: Record<ExecState, ExecState[]> = {
  DRAFT: ['VALIDATING', 'CANCELLED'],
  VALIDATING: ['READY', 'REJECTED', 'FAILED'],
  REJECTED: [],
  READY: ['CONFIRMED', 'VALIDATING', 'CANCELLED'],
  CONFIRMED: ['EXECUTING', 'REJECTED', 'CANCELLED', 'FAILED'],
  EXECUTING: ['PARTIALLY_FILLED', 'HEDGED', 'UNHEDGED', 'FAILED'],
  PARTIALLY_FILLED: ['HEDGED', 'UNHEDGED', 'RECOVERY', 'FAILED'],
  HEDGED: ['RECONCILING'],
  RECONCILING: ['COMPLETED', 'UNHEDGED', 'FAILED'],
  COMPLETED: [],
  FAILED: [],
  CANCELLED: [],
  UNHEDGED: ['RECOVERY', 'RECONCILING'],
  RECOVERY: ['RECONCILING', 'UNHEDGED', 'FAILED'],
};

export const TERMINAL: ExecState[] = ['REJECTED', 'COMPLETED', 'FAILED', 'CANCELLED'];

export function canTransition(from: ExecState, to: ExecState): boolean {
  return TRANSITIONS[from]?.includes(to) ?? false;
}

export function assertTransition(from: ExecState, to: ExecState): void {
  if (!canTransition(from, to)) throw new InvalidTransitionError(`Invalid state change ${from} -> ${to}`);
}
