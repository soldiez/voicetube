export const STATES = Object.freeze({
  IDLE: 'IDLE',
  LISTENING: 'LISTENING',
  PROCESSING: 'PROCESSING',
  SEARCHING: 'SEARCHING',
  EXECUTING: 'EXECUTING',
  CONFIRMING: 'CONFIRMING',
  RESULTS: 'RESULTS',
  PLAYING: 'PLAYING',
  PAUSED: 'PAUSED',
  SETTINGS: 'SETTINGS',
  ERROR: 'ERROR'
});

export const SILENCE_DEBOUNCE_MS = 3500;
export const LISTENING_MAX_MS = 25000;
export const LISTENING_TIMEOUT_MS = LISTENING_MAX_MS;

const ALLOWED_TRANSITIONS = Object.freeze({
  [STATES.IDLE]: [STATES.LISTENING, STATES.PROCESSING, STATES.SEARCHING, STATES.RESULTS, STATES.PAUSED, STATES.SETTINGS, STATES.ERROR],
  [STATES.LISTENING]: [STATES.PROCESSING, STATES.IDLE, STATES.ERROR],
  [STATES.PROCESSING]: [
    STATES.SEARCHING,
    STATES.EXECUTING,
    STATES.CONFIRMING,
    STATES.SETTINGS,
    STATES.ERROR,
    STATES.IDLE
  ],
  [STATES.SEARCHING]: [STATES.RESULTS, STATES.ERROR, STATES.IDLE],
  [STATES.EXECUTING]: [STATES.IDLE, STATES.RESULTS, STATES.PLAYING, STATES.PAUSED, STATES.SETTINGS, STATES.ERROR],
  [STATES.CONFIRMING]: [STATES.SEARCHING, STATES.EXECUTING, STATES.RESULTS, STATES.IDLE, STATES.ERROR, STATES.LISTENING],
  [STATES.RESULTS]: [STATES.PLAYING, STATES.PAUSED, STATES.LISTENING, STATES.PROCESSING, STATES.SEARCHING, STATES.SETTINGS, STATES.IDLE, STATES.ERROR],
  [STATES.PLAYING]: [STATES.PAUSED, STATES.RESULTS, STATES.LISTENING, STATES.PROCESSING, STATES.SETTINGS, STATES.IDLE, STATES.ERROR],
  [STATES.PAUSED]: [STATES.PLAYING, STATES.RESULTS, STATES.LISTENING, STATES.PROCESSING, STATES.SETTINGS, STATES.IDLE, STATES.ERROR],
  [STATES.SETTINGS]: [STATES.IDLE, STATES.RESULTS, STATES.PLAYING, STATES.PAUSED, STATES.LISTENING, STATES.ERROR],
  [STATES.ERROR]: [STATES.IDLE, STATES.LISTENING, STATES.RESULTS, STATES.PLAYING, STATES.PAUSED]
});

/**
 * Скінченний автомат діалогу VoiceTube UA (ТЗ-9).
 * Прапорець `speaking` діє паралельно: будь-яка активація перериває мовлення.
 */
export function createStateMachine(initialState = STATES.IDLE) {
  if (!ALLOWED_TRANSITIONS[initialState]) {
    throw new Error(`Unknown initial state: ${initialState}`);
  }

  let state = initialState;
  let previousState = initialState;
  let speaking = false;
  let suggestNext = false;
  let pendingQuery = null;
  let lastError = null;
  const listeners = new Set();

  function snapshot() {
    return {
      state,
      previousState,
      speaking,
      suggestNext,
      pendingQuery,
      lastError
    };
  }

  function emit() {
    const snap = snapshot();
    for (const listener of listeners) {
      listener(snap);
    }
  }

  function transition(nextState, meta = {}) {
    const allowed = ALLOWED_TRANSITIONS[state] || [];
    if (!allowed.includes(nextState)) {
      return { ok: false, reason: `Invalid transition: ${state} -> ${nextState}`, ...snapshot() };
    }

    if (nextState === STATES.LISTENING) {
      speaking = false;
    }

    if (nextState === STATES.SETTINGS && state !== STATES.SETTINGS) {
      previousState = state;
    } else if (nextState !== STATES.LISTENING && nextState !== STATES.PROCESSING && state !== STATES.SETTINGS) {
      previousState = state;
    }

    state = nextState;
    suggestNext = Boolean(meta.suggestNext);
    pendingQuery = meta.pendingQuery !== undefined ? meta.pendingQuery : nextState === STATES.CONFIRMING ? pendingQuery : null;
    lastError = nextState === STATES.ERROR ? meta.error || 'unknown' : null;

    emit();
    return { ok: true, ...snapshot() };
  }

  function restoreAfterSettings() {
    if (state !== STATES.SETTINGS) {
      return { ok: false, reason: 'Not in SETTINGS state', ...snapshot() };
    }
    const target = ALLOWED_TRANSITIONS[STATES.SETTINGS].includes(previousState)
      ? previousState
      : STATES.IDLE;
    return transition(target);
  }

  function endVideo() {
    return transition(STATES.RESULTS, { suggestNext: true });
  }

  function setSpeaking(value) {
    const next = Boolean(value);
    if (speaking !== next) {
      speaking = next;
      emit();
    }
  }

  function subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  return {
    getState: () => state,
    getSnapshot: snapshot,
    canTransition: (nextState) => Boolean(ALLOWED_TRANSITIONS[state]?.includes(nextState)),
    transition,
    restoreAfterSettings,
    endVideo,
    setSpeaking,
    subscribe
  };
}
