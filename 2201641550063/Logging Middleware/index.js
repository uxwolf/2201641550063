import axios from 'axios';

export function createLogger(authConfig) {
  const {
    email,
    name,
    rollNo,
    accessCode,
    clientID,
    clientSecret,
    baseUrl = 'http://20.244.56.144/evaluation-service'
  } = authConfig || {};

  const stacks = new Set(['backend', 'frontend']);
  const levels = new Set(['debug', 'info', 'warn', 'error', 'fatal']);
  const backendPackages = new Set(['cache','controller','cron_job','db','domain','handler','repository','route','service']);
  const frontendPackages = new Set(['api']);

  let token = null;
  let tokenFetchedAt = 0;
  const TOKEN_TTL_MS = 25 * 60 * 1000;

  async function fetchToken() {
    const payload = { email, name, rollNo, accessCode, clientID, clientSecret };
    const { data } = await axios.post(`${baseUrl}/auth`, payload, { timeout: 8000 });
    token = data?.access_token || data?.token || null;
    tokenFetchedAt = Date.now();
    return token;
  }

  async function getToken() {
    if (!token || Date.now() - tokenFetchedAt > TOKEN_TTL_MS) {
      try { await fetchToken(); } catch (e) {}
    }
    return token;
  }

  function validateInputs(stack, level, pkg, message) {
    if (!stacks.has(stack)) throw new Error('Invalid stack');
    if (!levels.has(level)) throw new Error('Invalid level');
    if (typeof message !== 'string' || message.length === 0) throw new Error('Invalid message');
    if (stack === 'backend' && !backendPackages.has(pkg)) throw new Error('Invalid backend package');
    if (stack === 'frontend' && !frontendPackages.has(pkg)) throw new Error('Invalid frontend package');
  }

  return async function Log(stack, level, pkg, message, meta = {}) {
    try {
      validateInputs(stack, level, pkg, message);
    } catch (e) {
      return;
    }

    const bearer = await getToken();
    const headers = bearer ? { Authorization: `Bearer ${bearer}` } : {};

    try {
      await axios.post(`${baseUrl}/logs`, {
        stack,
        level,
        package: pkg,
        message,
        meta,
        timestamp: new Date().toISOString()
      }, { headers, timeout: 5000 });
    } catch (_e) {
    }
  };
}

export default createLogger;
