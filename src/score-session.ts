export interface ScoreSession {
  dirty: boolean;
  save: () => Promise<boolean>;
  missing: () => string[];
}
let session: ScoreSession | null = null;

export function registerScoreSession(next: ScoreSession) {
  session = next;
  return () => {
    if (session === next) session = null;
  };
}
export function getScoreSession() {
  return session;
}
