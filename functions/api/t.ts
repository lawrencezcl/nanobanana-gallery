import type { GrowthContext } from './_growthShared';

const ALLOWED_EVENTS = new Set([
  'page_view',
  'copy_prompt',
  'search',
  'share',
  'subscribe_submit',
  'broken_image',
  'pricing_cta',
  'export_prompts',
]);

export async function onRequestPost(context: GrowthContext): Promise<Response> {
  try {
    const raw = (await context.request.json()) as {
      event?: unknown;
      path?: unknown;
      props?: unknown;
    };
    const event = typeof raw.event === 'string' ? raw.event.slice(0, 40) : '';
    if (ALLOWED_EVENTS.has(event) && context.env.DB) {
      const pathStr = typeof raw.path === 'string' ? raw.path.slice(0, 160) : '/';
      const propsJson = JSON.stringify(raw.props || {}).slice(0, 512);
      await context.env.DB.prepare(
        'INSERT INTO usage_events (event_type, path, props_json) VALUES (?, ?, ?)',
      )
        .bind(event, pathStr, propsJson)
        .run();
    }
  } catch {
    // Always return 204 cleanly for beacon requests
  }

  return new Response(null, {
    status: 204,
    headers: { 'Cache-Control': 'no-store' },
  });
}
