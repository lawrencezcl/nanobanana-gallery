/**
 * Lightweight, privacy-safe client telemetry beacon.
 * Fires non-blocking POST /api/t via navigator.sendBeacon (falls back to keepalive fetch).
 * Never collects raw PII or blocks UI interaction.
 *
 * 2026-12-16: adds a per-day random session id (sid) so the D1 funnel
 * (page_view -> prompt_view -> copy_prompt -> outbound_click) can be grouped
 * into sessions, plus new funnel event names from the AI action plan.
 */

export type TrackEventName =
  | 'page_view'
  | 'prompt_view'
  | 'copy_prompt'
  | 'outbound_click'
  | 'generate_cta_view'
  | 'search'
  | 'share'
  | 'subscribe_submit'
  | 'broken_image'
  | 'pricing_cta'
  | 'export_prompts';

const reportedBrokenUrls = new Set<string>();

let cachedSid: string | null = null;

/** Per-day random session id: groups events of one visit without cookies/PII. */
function sessionId(): string {
  if (cachedSid) return cachedSid;
  try {
    const day = new Date().toISOString().slice(0, 10);
    const key = 'bg_sid_' + day;
    let sid: string | null = null;
    try {
      sid = window.localStorage.getItem(key);
    } catch {
      sid = null;
    }
    if (!sid) {
      sid = day + '-' + Math.random().toString(36).slice(2, 10);
      try {
        window.localStorage.setItem(key, sid);
      } catch {
        /* private mode: keep in-memory only */
      }
    }
    cachedSid = sid;
    return sid;
  } catch {
    return 'anon';
  }
}

export function track(event: TrackEventName, props?: Record<string, string | number | boolean>): void {
  if (typeof window === 'undefined') return;
  try {
    if (event === 'broken_image' && typeof props?.url === 'string') {
      if (reportedBrokenUrls.has(props.url)) return;
      reportedBrokenUrls.add(props.url);
    }

    const payload = JSON.stringify({
      event,
      path: window.location.pathname,
      props: props || {},
      sid: sessionId(),
      ts: Date.now(),
    });

    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      const blob = new Blob([payload], { type: 'application/json' });
      navigator.sendBeacon('/api/t', blob);
      return;
    }

    fetch('/api/t', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload,
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Telemetry must never break user interaction
  }
}
