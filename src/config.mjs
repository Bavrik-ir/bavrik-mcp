const DEFAULT_TIMEOUT_SECONDS = 900;

function timeout() {
  const value = process.env.BAVRIK_TIMEOUT_SECONDS?.trim();
  const seconds = value ? Number(value) : DEFAULT_TIMEOUT_SECONDS;
  if (!Number.isInteger(seconds) || seconds < 1 || seconds > 3600) {
    throw new Error('BAVRIK_TIMEOUT_SECONDS must be an integer from 1 to 3600.');
  }
  return seconds * 1000;
}

export function config(override) {
  const url = new URL(override ?? (process.env.BAVRIK_API_URL || 'https://app.bavrik.ir'));
  const loopback = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
  if ((url.protocol !== 'https:' && !(loopback && url.protocol === 'http:')) ||
      !['/', '/mcp'].includes(url.pathname) || url.username || url.password || url.search || url.hash) {
    throw new Error('Use an HTTPS origin or /mcp endpoint (HTTP allowed on loopback).');
  }
  return { endpoint: new URL('/mcp', url), token: process.env.BAVRIK_TOKEN?.trim(), timeout: timeout() };
}
