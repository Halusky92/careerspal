export type JobsNavWait = {
  pending: boolean;
  seconds: 2 | 1;
  startedAt: number;
};

const IDLE: JobsNavWait = { pending: false, seconds: 2, startedAt: 0 };

let state: JobsNavWait = IDLE;
let tick: number | null = null;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

export function subscribeJobsNavWait(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function jobsNavWait(): JobsNavWait {
  return state;
}

/** The Jobs control was clicked and the board is not on screen yet. */
export function beginJobsNavigation() {
  if (typeof window === "undefined") return;
  if (window.location.pathname === "/jobs") return;
  if (state.pending) return;
  state = { pending: true, seconds: 2, startedAt: Date.now() };
  if (tick != null) window.clearTimeout(tick);
  tick = window.setTimeout(() => {
    tick = null;
    if (!state.pending) return;
    state = { ...state, seconds: 1 };
    emit();
  }, 1000);
  emit();
}

/** The board has painted, or the click went somewhere else. */
export function finishJobsNavigation() {
  if (!state.pending && tick == null) return;
  if (tick != null) {
    window.clearTimeout(tick);
    tick = null;
  }
  if (!state.pending) return;
  state = IDLE;
  emit();
}
