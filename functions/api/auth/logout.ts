import {
  buildClearSessionCookieHeader,
  jsonResponse,
  type GrowthContext,
} from '../_growthShared';

export async function onRequestPost(context: GrowthContext): Promise<Response> {
  return jsonResponse(
    { ok: true },
    200,
    { 'Set-Cookie': buildClearSessionCookieHeader(context.request) },
  );
}
