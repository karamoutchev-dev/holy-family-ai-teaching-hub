// Helpers for API Gateway (REST, Lambda proxy integration) events and responses.

const SECURITY_HEADERS = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
};

export function json(statusCode, body, headers = {}) {
  return {
    statusCode,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...SECURITY_HEADERS, ...headers },
    body: JSON.stringify(body),
  };
}

export function text(statusCode, body, contentType, headers = {}) {
  return { statusCode, headers: { 'content-type': contentType, ...SECURITY_HEADERS, ...headers }, body };
}

export function parseJsonBody(event) {
  if (!event.body) return null;
  const raw = event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString('utf8') : event.body;
  try { return JSON.parse(raw); } catch { return undefined; }
}

export const query = (event) => event.queryStringParameters ?? {};

/** Structured log line, one JSON object per line (CloudWatch Logs Insights friendly). */
export function log(level, msg, fields = {}) {
  console[level === 'error' ? 'error' : 'log'](JSON.stringify({ level, msg, ...fields }));
}
