const { format } = require('winston');

const REDACTED = '[REDACTED]';
const MAX_DEPTH = 15;

// Keys are compared lowercased and without separators: "api_key", "apiKey" and "x-api-key" all match.
const SENSITIVE_KEYS = new Set([
  'authorization',
  'proxyauthorization',
  'cookie',
  'setcookie',
  'token',
  'jwt',
  'gptkey',
  'llmkey'
]);
const SENSITIVE_KEY_SUFFIXES = ['apikey', 'secret', 'password', 'accesstoken', 'refreshtoken', 'privatekey', 'credential', 'credentials', 'chatbottoken'];

const STRING_PATTERNS = [
  [/\b(JWT|Bearer|Basic)\s+[A-Za-z0-9\-._~+/]+=*/gi, `$1 ${REDACTED}`],
  [/("[^"]*(?:api_?key|secret|password|authorization|token)[^"]*"\s*:\s*)"[^"]+"/gi, `$1"${REDACTED}"`],
  [/([?&](?:[a-z_]*token|api_?key|key|secret|password|jwt)=)[^&#\s"']+/gi, `$1${REDACTED}`],
  [/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, REDACTED],
  [/\bsk-[A-Za-z0-9_-]{16,}/g, REDACTED],
  [/\bAIza[0-9A-Za-z_-]{30,}/g, REDACTED]
];

function isSensitiveKey(key) {
  const normalized = key.toLowerCase().replace(/[^a-z0-9]/g, '');
  return SENSITIVE_KEYS.has(normalized) || SENSITIVE_KEY_SUFFIXES.some((suffix) => normalized.endsWith(suffix));
}

function redactString(value) {
  return STRING_PATTERNS.reduce((result, [pattern, replacement]) => result.replace(pattern, replacement), value);
}

// Always returns a copy: the logged objects are live application data (request bodies, headers) and must not be mutated.
function redact(value, depth = 0, ancestors = new WeakSet()) {
  if (typeof value === 'string') {
    return redactString(value);
  }
  if (value === null || typeof value !== 'object') {
    return value;
  }
  if (depth >= MAX_DEPTH) {
    return '[Truncated]';
  }
  if (ancestors.has(value)) {
    return '[Circular]';
  }

  if (typeof value.toJSON === 'function') {
    let json;
    try {
      json = value.toJSON();
    } catch (err) {
      return '[Unserializable]';
    }
    if (json !== value) {
      return redact(json, depth, ancestors);
    }
  }

  ancestors.add(value);
  let result;
  if (Array.isArray(value)) {
    result = value.map((item) => redact(item, depth + 1, ancestors));
  } else {
    result = {};
    if (value instanceof Error) {
      result.name = value.name;
      result.message = redactString(String(value.message));
      if (value.stack) {
        result.stack = redactString(value.stack);
      }
    }
    for (const key of Object.keys(value)) {
      const item = value[key];
      if (isSensitiveKey(key) && item !== undefined && item !== null && item !== '') {
        result[key] = REDACTED;
      } else {
        result[key] = redact(item, depth + 1, ancestors);
      }
    }
  }
  ancestors.delete(value);
  return result;
}

// Winston passes a shallow copy of info to each transport format, so top-level keys can be reassigned safely.
const redactFormat = format((info) => {
  for (const key of Object.keys(info)) {
    if (key === 'level') {
      continue;
    }
    if (key !== 'message' && isSensitiveKey(key) && info[key] !== undefined && info[key] !== null && info[key] !== '') {
      info[key] = REDACTED;
    } else {
      info[key] = redact(info[key]);
    }
  }
  return info;
});

module.exports = { redact, redactFormat };
