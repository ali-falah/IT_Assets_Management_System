import { HttpContext, HttpContextToken } from '@angular/common/http';

/** Marks in-memory queue replays so the offline interceptor does not enqueue them again. */
export const OFFLINE_REPLAY_CONTEXT = new HttpContextToken<boolean>(() => false);

export function offlineReplayContext(): HttpContext {
  return new HttpContext().set(OFFLINE_REPLAY_CONTEXT, true);
}
