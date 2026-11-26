export interface ProductivityTimerState {
  running: boolean;
  accumulatedMs: number;
  startedAtMs: number | null;
}

export function createInitialTimerState(): ProductivityTimerState {
  return {
    running: false,
    accumulatedMs: 0,
    startedAtMs: null,
  };
}

export function startTimer(state: ProductivityTimerState, nowMs: number = Date.now()): ProductivityTimerState {
  if (state.running) return state;
  return {
    running: true,
    accumulatedMs: state.accumulatedMs,
    startedAtMs: nowMs,
  };
}

export function pauseTimer(state: ProductivityTimerState, nowMs: number = Date.now()): ProductivityTimerState {
  if (!state.running) return state;
  const delta = state.startedAtMs !== null ? Math.max(0, nowMs - state.startedAtMs) : 0;
  return {
    running: false,
    accumulatedMs: state.accumulatedMs + delta,
    startedAtMs: null,
  };
}

export function toggleTimer(state: ProductivityTimerState, nowMs: number = Date.now()): ProductivityTimerState {
  return state.running ? pauseTimer(state, nowMs) : startTimer(state, nowMs);
}

export function resetTimer(): ProductivityTimerState {
  return createInitialTimerState();
}

export function getElapsedSeconds(state: ProductivityTimerState, nowMs: number = Date.now()): number {
  const liveDelta =
    state.running && state.startedAtMs !== null ? Math.max(0, nowMs - state.startedAtMs) : 0;
  return Math.floor((state.accumulatedMs + liveDelta) / 1000);
}

/**
 * Opening "Produtividade & Metas" while the timer is running pauses it WITHOUT resetting accumulated time.
 * If already paused or at 0, preserves state unchanged.
 */
export function handleOpenProductivityModal(
  state: ProductivityTimerState,
  nowMs: number = Date.now()
): ProductivityTimerState {
  return state.running ? pauseTimer(state, nowMs) : state;
}

export function formatTimerClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

const TIMER_PERSIST_KEY = 'nf_productivity_timer_v1';

export function serializeTimerState(state: ProductivityTimerState): string {
  return JSON.stringify({
    running: Boolean(state.running),
    accumulatedMs: Math.max(0, Math.floor(Number(state.accumulatedMs) || 0)),
    startedAtMs: state.running && typeof state.startedAtMs === 'number' ? state.startedAtMs : null,
  });
}

export function deserializeTimerState(raw: string | null | undefined): ProductivityTimerState {
  if (!raw) return createInitialTimerState();
  try {
    const parsed = JSON.parse(raw);
    const running = Boolean(parsed?.running);
    const accumulatedMs = Math.max(0, Math.floor(Number(parsed?.accumulatedMs) || 0));
    const startedAtMs = running && typeof parsed?.startedAtMs === 'number' ? parsed.startedAtMs : null;
    return {
      running: running && startedAtMs !== null,
      accumulatedMs,
      startedAtMs,
    };
  } catch {
    return createInitialTimerState();
  }
}

export function loadPersistedTimerState(): ProductivityTimerState {
  try {
    if (typeof localStorage === 'undefined') return createInitialTimerState();
    return deserializeTimerState(localStorage.getItem(TIMER_PERSIST_KEY));
  } catch {
    return createInitialTimerState();
  }
}

export function savePersistedTimerState(state: ProductivityTimerState): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(TIMER_PERSIST_KEY, serializeTimerState(state));
  } catch {
    // Non-fatal in private browsing or restricted WebViews
  }
}

