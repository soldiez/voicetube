import { describe, expect, it, vi } from 'vitest';
import {
  createStateMachine,
  LISTENING_MAX_MS,
  LISTENING_TIMEOUT_MS,
  SILENCE_DEBOUNCE_MS,
  STATES
} from '../../src/core/state-machine.js';

describe('createStateMachine (ТЗ-9)', () => {
  it('starts in IDLE and exposes 3.5s silence debounce and 25s max listening cap', () => {
    const sm = createStateMachine();
    expect(sm.getState()).toBe(STATES.IDLE);
    expect(SILENCE_DEBOUNCE_MS).toBe(3500);
    expect(LISTENING_MAX_MS).toBe(25000);
    expect(LISTENING_TIMEOUT_MS).toBe(25000);
  });

  it('executes full search -> results -> playing -> paused -> endVideo flow', () => {
    const sm = createStateMachine();
    expect(sm.transition(STATES.LISTENING).ok).toBe(true);
    expect(sm.transition(STATES.PROCESSING).ok).toBe(true);
    expect(sm.transition(STATES.SEARCHING).ok).toBe(true);
    expect(sm.transition(STATES.RESULTS).ok).toBe(true);
    expect(sm.transition(STATES.PLAYING).ok).toBe(true);
    expect(sm.transition(STATES.PAUSED).ok).toBe(true);
    expect(sm.transition(STATES.PLAYING).ok).toBe(true);

    const end = sm.endVideo();
    expect(end.ok).toBe(true);
    expect(end.state).toBe(STATES.RESULTS);
    expect(end.suggestNext).toBe(true);
  });

  it('interrupts speaking flag when entering LISTENING', () => {
    const sm = createStateMachine();
    sm.setSpeaking(true);
    expect(sm.getSnapshot().speaking).toBe(true);

    sm.transition(STATES.LISTENING);
    expect(sm.getSnapshot().speaking).toBe(false);
  });

  it('restores previous state after SETTINGS', () => {
    const sm = createStateMachine(STATES.PLAYING);
    sm.transition(STATES.SETTINGS);
    expect(sm.getState()).toBe(STATES.SETTINGS);

    const restored = sm.restoreAfterSettings();
    expect(restored.ok).toBe(true);
    expect(restored.state).toBe(STATES.PLAYING);
  });

  it('rejects invalid transitions without mutating state', () => {
    const sm = createStateMachine(STATES.IDLE);
    const res = sm.transition(STATES.PLAYING);
    expect(res.ok).toBe(false);
    expect(sm.getState()).toBe(STATES.IDLE);
  });

  it('notifies subscribers on state and speaking changes', () => {
    const sm = createStateMachine();
    const listener = vi.fn();
    const unsubscribe = sm.subscribe(listener);

    sm.setSpeaking(true);
    sm.transition(STATES.LISTENING);
    unsubscribe();
    sm.transition(STATES.IDLE);

    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('supports CONFIRMING with pendingQuery and ERROR -> IDLE', () => {
    const sm = createStateMachine();
    sm.transition(STATES.PROCESSING);
    const confirm = sm.transition(STATES.CONFIRMING, { pendingQuery: 'новини Києва' });
    expect(confirm.pendingQuery).toBe('новини Києва');

    sm.transition(STATES.ERROR, { error: 'network' });
    expect(sm.getSnapshot().lastError).toBe('network');
    sm.transition(STATES.IDLE);
    expect(sm.getSnapshot().lastError).toBeNull();
  });
});
