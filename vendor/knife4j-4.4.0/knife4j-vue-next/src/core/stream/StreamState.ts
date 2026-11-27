export type StreamPhase =
  | "idle"
  | "connecting"
  | "open"
  | "streaming"
  | "completed"
  | "cancelled"
  | "error"
  | "timeout";

const TRANSITIONS: Record<StreamPhase, StreamPhase[]> = {
  idle: ["connecting"],
  connecting: ["open", "cancelled", "error", "timeout"],
  open: ["streaming", "completed", "cancelled", "error", "timeout"],
  streaming: ["completed", "cancelled", "error", "timeout"],
  completed: [],
  cancelled: [],
  error: [],
  timeout: []
};

export function canTransition(from: StreamPhase, to: StreamPhase): boolean {
  return TRANSITIONS[from].includes(to);
}

export class StreamState {
  phase: StreamPhase = "idle";

  transition(to: StreamPhase): boolean {
    if (this.phase === to) {
      return true;
    }
    if (!canTransition(this.phase, to)) {
      return false;
    }
    this.phase = to;
    return true;
  }

  isTerminal(): boolean {
    return TRANSITIONS[this.phase].length === 0;
  }
}
