import { verifyEdgeToken, jsonResponse, type AdminEnv } from './_auth';

/**
 * Human funnel from D1 usage_events (AI action plan B1/B3, 2026-12-16).
 *
 * Reads the last N days of beacon events, splits bot-flagged rows out, and
 * aggregates the funnel by session_id:
 *   page_view -> prompt_view -> copy_prompt -> outbound_click
 * plus conversion rates. Sessions without a session_id (pre-migration rows)
 * are counted under "legacy" as raw events only.
 */
export const onRequestGet = async (context: { request: Request; env: AdminEnv }) => {
  const session = await verifyEdgeToken(
    context.request.headers.get('Authorization'),
    context.env,
  );
  if (!session) {
    return jsonResponse({ error: 'unauthorized' }, 401);
  }

  const url = new URL(context.request.url);
  const days = Math.min(30, Math.max(1, Number(url.searchParams.get('days') || 14)));
  const db = (context.env as unknown as { DB?: { prepare: (q: string) => { bind: (...v: unknown[]) => { all: <T>() => Promise<{ results?: T[] }> } } } }).DB;
  if (!db) {
    return jsonResponse({ error: 'd1_not_bound' }, 503);
  }

  try {
    // Daily volume by event (bots excluded)
    const daily = await db
      .prepare(
        `SELECT substr(created_at, 1, 10) AS day, event_type, COUNT(*) AS n
         FROM usage_events
         WHERE created_at >= datetime('now', '-' || ? || ' days')
           AND (is_bot IS NULL OR is_bot = 0)
         GROUP BY day, event_type ORDER BY day`,
      )
      .bind(days)
      .all<{ day: string; event_type: string; n: number }>();

    // Session funnel (only rows carrying a session_id)
    const sessions = await db
      .prepare(
        `SELECT session_id AS sid, COUNT(*) AS events
         FROM usage_events
         WHERE session_id IS NOT NULL
           AND created_at >= datetime('now', '-' || ? || ' days')
           AND (is_bot IS NULL OR is_bot = 0)
         GROUP BY sid`,
      )
      .bind(days)
      .all<{ sid: string; events: number }>();

    const stageSeen = await db
      .prepare(
        `SELECT session_id AS sid, event_type
         FROM usage_events
         WHERE session_id IS NOT NULL
           AND created_at >= datetime('now', '-' || ? || ' days')
           AND (is_bot IS NULL OR is_bot = 0)`,
      )
      .bind(days)
      .all<{ sid: string; event_type: string }>();

    const bySession = new Map<string, Set<string>>();
    for (const row of stageSeen.results ?? []) {
      let s = bySession.get(row.sid);
      if (!s) {
        s = new Set();
        bySession.set(row.sid, s);
      }
      s.add(row.event_type);
    }

    const FUNNEL: Array<[string, string]> = [
      ['page_view', '访问'],
      ['prompt_view', '看详情'],
      ['copy_prompt', '复制'],
      ['outbound_click', '去生成'],
    ];
    const funnel: Array<{ stage: string; label: string; sessions: number; pctOfFirst: number }> = [];
    const sessionCount = bySession.size;
    const firstStageSessions = sessionCount
      ? Array.from(bySession.values()).filter((s) => s.has('page_view')).length
      : 0;
    for (const [stage, label] of FUNNEL) {
      const n = Array.from(bySession.values()).filter((s) => s.has(stage)).length;
      funnel.push({
        stage,
        label,
        sessions: n,
        pctOfFirst: firstStageSessions ? Math.round((n / firstStageSessions) * 1000) / 10 : 0,
      });
    }

    const totals: Record<string, number> = {};
    for (const row of daily.results ?? []) {
      totals[row.event_type] = (totals[row.event_type] || 0) + row.n;
    }

    return jsonResponse({
      days,
      sessions: sessionCount,
      sessionsWithPageView: firstStageSessions,
      funnel,
      totals,
      daily: daily.results ?? [],
    });
  } catch (err) {
    return jsonResponse({ error: 'query_failed', detail: String(err).slice(0, 200) }, 500);
  }
};
