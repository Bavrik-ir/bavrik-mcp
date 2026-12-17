import { createInterface } from 'node:readline';

const rpcError = (id, code, message) => ({ jsonrpc: '2.0', id, error: { code, message } });

/**
 * @param {{endpoint: URL, token?: string, timeout?: number, signal?: AbortSignal}} settings
 */
export function createBridge({ endpoint, token, timeout = 900_000, signal }) {
  let sessionId;
  let protocolVersion;

  return async function handle(line, diagnose = () => {}) {
    let message;
    try {
      message = JSON.parse(line);
    } catch {
      return rpcError(null, -32700, 'Parse error');
    }
    if (message?.jsonrpc !== '2.0' || typeof message.method !== 'string' ||
        (Object.hasOwn(message, 'id') && message.id !== null &&
          !['string', 'number'].includes(typeof message.id))) {
      return rpcError(null, -32600, 'Invalid Request');
    }
    const notification = !Object.hasOwn(message, 'id');
    const fail = (code, reason) => {
      if (!notification) return rpcError(message.id, code, reason);
      diagnose(reason);
    };
    if (!token) return fail(-32001, 'Set BAVRIK_TOKEN to a Bavrik workspace API token.');

    const headers = {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + token,
    };
    if (sessionId) headers['Mcp-Session-Id'] = sessionId;
    if (protocolVersion) headers['Mcp-Protocol-Version'] = protocolVersion;
    const deadline = AbortSignal.timeout(timeout);
    try {
      const response = await fetch(endpoint, {
        method: 'POST', headers, body: line, redirect: 'error',
        signal: signal ? AbortSignal.any([deadline, signal]) : deadline,
      });
      if (notification) {
        await response.body?.cancel();
        if (!response.ok) diagnose('Bavrik returned HTTP ' + response.status + ' for a notification.');
        return;
      }

      const type = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
      if (type !== 'application/json') {
        await response.body?.cancel();
        return fail(-32002, 'Unexpected Bavrik response (HTTP ' + response.status + ').');
      }
      const result = await response.json();
      if (result?.jsonrpc !== '2.0' || result.id !== message.id ||
          (Object.hasOwn(result, 'result') === Object.hasOwn(result, 'error')) ||
          (!response.ok && !result.error)) {
        return fail(response.status === 401 ? -32001 : -32002,
          'Invalid Bavrik JSON-RPC response (HTTP ' + response.status + ').');
      }
      if (message.method === 'initialize' && response.ok && result.result) {
        sessionId = response.headers.get('mcp-session-id');
        protocolVersion = result.result.protocolVersion;
      }
      return result;
    } catch {
      if (signal?.aborted) return;
      return fail(-32002, deadline.aborted ? 'Bavrik request timed out.' : 'Could not read the Bavrik response.');
    }
  };
}

/** `initialize` sets the session and notifications are ordered; every other request may run beside a slow one. */
function isConcurrent(line) {
  try {
    const { id, method } = JSON.parse(line);
    return id !== undefined && method !== 'initialize';
  } catch {
    return false;
  }
}

export async function runBridge(settings, { input, output, diagnostics }) {
  const handle = createBridge(settings);
  const lines = createInterface({ input, crlfDelay: Infinity });
  const close = () => lines.close();
  const running = new Set();
  const respond = async line => {
    const result = await handle(line, message => diagnostics.write('bavrik-mcp: ' + message + '\n'));
    if (!result || settings.signal?.aborted) return;
    await new Promise((resolve, reject) => {
      output.write(JSON.stringify(result) + '\n', error => error ? reject(error) : resolve());
    });
  };
  settings.signal?.addEventListener('abort', close, { once: true });
  try {
    for await (const line of lines) {
      if (settings.signal?.aborted) break;
      if (!line.trim()) continue;
      const task = respond(line);
      if (!isConcurrent(line)) {
        await task;
        continue;
      }
      running.add(task);
      task.catch(close).finally(() => running.delete(task));
    }
    await Promise.all(running);
  } finally {
    lines.close();
    settings.signal?.removeEventListener('abort', close);
  }
}
