import type { GrowthContext } from './_growthShared';

const ALLOWED_EVENTS = new Set([
  'page_view',
  'prompt_view',
  'copy_prompt',
  'outbound_click',
  'generate_cta_view',
  'search',
  'share',
  'subscribe_submit',
  'broken_image',
  'pricing_cta',
  'export_prompts',
]);

/**
 * Cheap edge-side bot classifier.
 *
 * Grounds (2026-12-16 zone analytics): AhrefsBot alone produced ~574k sampled
 * requests in 24h against this endpoint (mostly 204s, still origin CPU), plus
 * HeadlessChrome renderers and "early hints" probes. Human browser share was
 * < 0.1%. Real users on real browsers carry either a Bot detection header
 * (set by CF managed rules) or a normal UA without crawler tokens.
 */
function looksLikeBot(request: Request): boolean {
  const cf = (request as Request & { cf?: Record<string, unknown> }).cf;
  if (cf && typeof cf.botManagement === 'object' && cf.botManagement !== null) {
    const score = (cf.botManagement as { score?: number }).score;
    // Cloudflare bot score: >= 30 is likely human, < 30 likely automated.
    if (typeof score === 'number' && score < 30) return true;
  }
  const ua = (request.headers.get('user-agent') || '').toLowerCase();
  if (!ua) return true;
  return /bot|crawl|spider|slurp|headless|curl|wget|python-requests|axios\/|node-fetch|censys|paloalto|bytespider|okhttp|dalvik|scrapy|phantomjs|playwright|lighthouse|early hints|previewgenerator|whatsapp|facebookexternalhit|skypeuripreview|discordapp|telegrambot|twitterbot|embedly|quora link preview|showyoubot|outbrain|w3c_Validator|fiddler|postman|insomnia|go-http-client/.test(
    ua,
  );
}

export async function onRequestPost(context: GrowthContext): Promise<Response> {
  try {
    // Bot traffic: answer 204 at the edge, never touch D1.
    if (looksLikeBot(context.request)) {
      return new Response(null, {
        status: 204,
        headers: { 'Cache-Control': 'no-store' },
      });
    }

    const raw = (await context.request.json()) as {
      event?: unknown;
      path?: unknown;
      props?: unknown;
      sid?: unknown;
      ts?: unknown;
    };
    const event = typeof raw.event === 'string' ? raw.event.slice(0, 40) : '';
    if (ALLOWED_EVENTS.has(event) && context.env.DB) {
      const pathStr = typeof raw.path === 'string' ? raw.path.slice(0, 160) : '/';
      const propsJson = JSON.stringify(raw.props || {}).slice(0, 512);
      const sid = typeof raw.sid === 'string' ? raw.sid.slice(0, 40) : null;

      // usage_events migrated columns (0002): is_bot INTEGER DEFAULT 0,
      // session_id TEXT. Older column set stays functional if ALTER failed.
      try {
        await context.env.DB.prepare(
          'INSERT INTO usage_events (event_type, path, props_json, session_id) VALUES (?, ?, ?, ?)',
        )
          .bind(event, pathStr, propsJson, sid)
          .run();
      } catch {
        await context.env.DB.prepare(
          'INSERT INTO usage_events (event_type, path, props_json) VALUES (?, ?, ?)',
        )
          .bind(event, pathStr, propsJson)
          .run();
      }
    }
  } catch {
    // Always return 204 cleanly for beacon requests
  }

  return new Response(null, {
    status: 204,
    headers: { 'Cache-Control': 'no-store' },
  });
}
