export function config(override) {
  const url = new URL(override ?? (process.env.BAVRIK_API_URL || 'https://app.bavrik.ir'));
  const loopback = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
  if ((url.protocol !== 'https:' && !(loopback && url.protocol === 'http:')) ||
      !['/', '/mcp'].includes(url.pathname) || url.username || url.password || url.search || url.hash) {
    throw new Error('Use an HTTPS origin or /mcp endpoint (HTTP allowed on loopback).');
  }
  return { endpoint: new URL('/mcp', url), token: process.env.BAVRIK_TOKEN?.trim() };
}
