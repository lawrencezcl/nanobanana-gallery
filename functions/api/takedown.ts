import {
  checkEdgeRateLimit,
  createTakedownTicket,
  generateRequestId,
  getClientIp,
  isSafePublicHttpsUrl,
  jsonResponse,
  validateEmailAddress,
  type GrowthContext,
  type StoredTakedownTicket,
} from './_growthShared';

export async function onRequestPost(context: GrowthContext): Promise<Response> {
  const requestId = generateRequestId();
  const ip = getClientIp(context.request);
  if (!checkEdgeRateLimit(`takedown:${ip}`, 8, 60 * 60 * 1000)) {
    return jsonResponse(
      { error: 'Too many requests. Please wait before submitting another notice.', code: 'RATE_LIMITED', requestId },
      429,
    );
  }

  let body: {
    caseId?: unknown;
    reporterName?: unknown;
    reporterEmail?: unknown;
    sourceUrl?: unknown;
    reason?: unknown;
  };
  try {
    body = (await context.request.json()) as typeof body;
  } catch {
    return jsonResponse({ error: 'Invalid JSON payload.', code: 'INVALID_BODY', requestId }, 400);
  }

  const emailCheck = validateEmailAddress(body.reporterEmail);
  if (!emailCheck.valid) {
    return jsonResponse({ error: emailCheck.error, code: 'INVALID_EMAIL', requestId }, 400);
  }

  const sourceUrl = typeof body.sourceUrl === 'string' ? body.sourceUrl.trim().slice(0, 500) : '';
  if (!isSafePublicHttpsUrl(sourceUrl)) {
    return jsonResponse(
      { error: 'Please provide a valid public https:// URL for the affected work.', code: 'INVALID_URL', requestId },
      400,
    );
  }

  const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 1500) : '';
  if (reason.length < 6) {
    return jsonResponse(
      { error: 'Please describe your rights claim or attribution concern (min 6 characters).', code: 'INVALID_REASON', requestId },
      400,
    );
  }

  const now = Date.now();
  const ticket: StoredTakedownTicket = {
    id: `TD-${new Date(now).toISOString().slice(0, 10).replace(/-/g, '')}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`,
    caseId: typeof body.caseId === 'string' && body.caseId.trim() ? body.caseId.trim().slice(0, 80) : 'unspecified',
    reporterName:
      typeof body.reporterName === 'string' && body.reporterName.trim()
        ? body.reporterName.trim().slice(0, 80)
        : 'Rights Holder',
    reporterEmail: emailCheck.email,
    sourceUrl,
    reason,
    status: 'received',
    submittedAt: new Date(now).toISOString(),
    slaDeadlineAt: new Date(now + 24 * 3600 * 1000).toISOString(),
  };

  await createTakedownTicket(ticket, context.env);

  return jsonResponse(
    {
      ok: true,
      requestId,
      ticket: {
        id: ticket.id,
        caseId: ticket.caseId,
        status: ticket.status,
        submittedAt: ticket.submittedAt,
        slaDeadlineAt: ticket.slaDeadlineAt,
      },
    },
    201,
  );
}
