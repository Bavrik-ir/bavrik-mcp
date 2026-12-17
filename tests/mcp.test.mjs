import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { after, before, test } from 'node:test';
import { createBridge } from '../src/bridge.mjs';

const seen = [];
const bin = fileURLToPath(new URL('../bin/bavrik-mcp.mjs', import.meta.url));
let origin;
const server = createServer(async (req, res) => {
  let body = '';
  for await (const chunk of req) body += chunk;
  const message = JSON.parse(body);
  seen.push({ message, url: req.url, method: req.method, headers: req.headers });
  if (message.method === 'hang') return;
  if (!Object.hasOwn(message, 'id')) {
    res.writeHead(202).end();
    return;
  }
  if (message.method === 'bad') {
    res.writeHead(502, { 'Content-Type': 'text/plain' }).end('unavailable');
    return;
  }
  if (message.method === 'redirect') {
    res.writeHead(307, { Location: '/redirected' }).end();
    return;
  }
  const headers = { 'Content-Type': 'application/json' };
  let reply;
  if (message.method === 'initialize') {
    headers['Mcp-Session-Id'] = 'test-session';
    reply = { result: { protocolVersion: '2025-03-26', capabilities: { tools: {} }, serverInfo: { name: 'Bavrik', version: '1' } } };
  } else if (message.method === 'tools/list') {
    reply = { result: { tools: [{ name: 'projects_list', inputSchema: { type: 'object' } }] } };
  } else if (message.method === 'tools/call') {
    reply = { result: { content: [{ type: 'text', text: 'done' }] } };
  } else {
    reply = { error: { code: -32601, message: 'Method not found' } };
  }
  res.writeHead(200, headers).end(JSON.stringify({ jsonrpc: '2.0', id: message.id, ...reply }));
});

before(async () => {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  origin = 'http://127.0.0.1:' + server.address().port;
});
after(() => new Promise(resolve => server.close(resolve)));

const rpc = (method, id, params) => JSON.stringify({ jsonrpc: '2.0', id, method, params });

/** Requests run concurrently, so replies are compared by ID, not by arrival. */
const byId = (a, b) => String(a.id).localeCompare(String(b.id));

async function stdio(args, messages, token = 'example', env = {}) {
  const child = spawn(process.execPath, [bin, ...args], {
    env: { ...process.env, BAVRIK_API_URL: origin, BAVRIK_TOKEN: token, ...env },
  });
  let stdout = '';
  let stderr = '';
  child.stdout.setEncoding('utf8').on('data', chunk => { stdout += chunk; });
  child.stderr.setEncoding('utf8').on('data', chunk => { stderr += chunk; });
  child.stdin.end(messages.join('\n') + '\n');
  const [code] = await once(child, 'close');
  return { code, stdout, stderr };
}

test('stdio forwards initialize, notifications and tools with auth and session headers', async () => {
  const start = seen.length;
  const messages = [
    rpc('initialize', 0, { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'test', version: '1' } }),
    rpc('notifications/initialized'),
    rpc('tools/list', 'list'),
    rpc('tools/call', 3, { name: 'projects_list', arguments: {} }),
  ];
  const { code, stdout, stderr } = await stdio(['--url', origin + '/mcp'], messages);
  assert.equal(code, 0, stderr);
  assert.equal(stderr, '');
  const results = stdout.trim().split('\n').map(JSON.parse).sort(byId);
  assert.deepEqual(results.map(result => result.id), [0, 3, 'list']);
  assert.equal(results[0].result.protocolVersion, '2025-03-26');
  assert.equal(results[1].result.content[0].text, 'done');
  assert.equal(results[2].result.tools[0].name, 'projects_list');
  const calls = seen.slice(start);
  assert.deepEqual(calls.slice(0, 2).map(call => call.message), messages.slice(0, 2).map(JSON.parse));
  assert.deepEqual(calls.map(call => call.message).sort(byId), messages.map(JSON.parse).sort(byId));
  for (const call of calls) {
    assert.equal(call.url, '/mcp');
    assert.equal(call.method, 'POST');
    assert.equal(call.headers.authorization, 'Bearer example');
    assert.equal(call.headers.accept, 'application/json');
  }
  assert.equal(calls[0].headers['mcp-session-id'], undefined);
  assert.equal(calls[1].headers['mcp-session-id'], 'test-session');
  assert.equal(calls[3].headers['mcp-protocol-version'], '2025-03-26');
});

test('missing token, invalid JSON and invalid requests return JSON-RPC errors', async () => {
  const start = seen.length;
  const { code, stdout, stderr } = await stdio([], ['{', 'null', rpc('tools/list', 'a'), rpc('notifications/initialized')], '');
  assert.equal(code, 0);
  assert.match(stderr, /BAVRIK_TOKEN/);
  const results = stdout.trim().split('\n').map(JSON.parse);
  assert.deepEqual(results.map(result => [result.id, result.error.code]), [[null, -32700], [null, -32600], ['a', -32001]]);
  assert.equal(seen.length, start);
});

test('preserves upstream RPC errors and converts HTTP failures and redirects', async () => {
  const { stdout, stderr } = await stdio([], [rpc('unknown', 0), rpc('bad', 1), rpc('redirect', 2)]);
  assert.equal(stderr, '');
  assert.deepEqual(stdout.trim().split('\n').map(JSON.parse).sort(byId).map(reply => reply.error.code), [-32601, -32002, -32002]);
  assert.ok(seen.every(call => call.url !== '/redirected'));
});

test('times out an unresponsive request with the original ID', async () => {
  const handle = createBridge({ endpoint: new URL('/mcp', origin), token: 'example', timeout: 30 });
  const reply = await handle(rpc('hang', 'slow'));
  assert.equal(reply.id, 'slow');
  assert.equal(reply.error.message, 'Bavrik request timed out.');
});

test('help and version work without credentials', async () => {
  assert.match((await stdio(['--help'], [], '')).stdout, /Usage: bavrik-mcp/);
  assert.equal((await stdio(['--version'], [], '')).stdout.trim(), '0.2.0');
});

test('invalid endpoint fails on stderr before handling requests', async () => {
  const result = await stdio(['--url', 'http://example.com'], []);
  assert.equal(result.code, 1);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, /HTTPS/);
});

test('a slow call does not hold up other requests', async () => {
  const { stdout } = await stdio([], [rpc('hang', 'slow'), rpc('tools/list', 'fast')], 'example', { BAVRIK_TIMEOUT_SECONDS: '1' });
  const replies = stdout.trim().split('\n').map(JSON.parse);
  assert.deepEqual(replies.map(reply => reply.id), ['fast', 'slow']);
  assert.equal(replies[1].error.message, 'Bavrik request timed out.');
});

test('rejects an invalid timeout', async () => {
  const result = await stdio([], [], 'example', { BAVRIK_TIMEOUT_SECONDS: '0' });
  assert.equal(result.code, 1);
  assert.match(result.stderr, /BAVRIK_TIMEOUT_SECONDS/);
});
