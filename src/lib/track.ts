/**
 * Lightweight, privacy-safe client telemetry beacon.
 * Fires non-blocking POST /api/t via navigator.sendBeacon (falls back to keepalive fetch).
 * Never collects raw PII or blocks UI interaction.
 */

export type TrackEventName =
  | 'page_view'
  | 'copy_prompt'
  | 'search'
  | 'share'
  | 'subscribe_submit'
  | 'broken_image'
  | 'pricing_cta'
  | 'export_prompts';

const reportedBrokenUrls = new Set<string>();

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
