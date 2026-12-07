#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { config } from '../src/config.mjs';
import { runBridge } from '../src/bridge.mjs';

try {
  const { values } = parseArgs({
    options: {
      url: { type: 'string' },
      help: { type: 'boolean', short: 'h' },
      version: { type: 'boolean', short: 'v' },
    },
  });
  if (values.help) console.log('Usage: bavrik-mcp [--url <origin>] [--help] [--version]\nSet BAVRIK_TOKEN to a workspace API token. The default API origin is https://app.bavrik.ir.');
  else if (values.version) console.log(JSON.parse(readFileSync(new URL('../package.json', import.meta.url))).version);
  else {
    const settings = config(values.url);
    const stop = new AbortController();
    const shutdown = () => stop.abort();
    process.once('SIGINT', shutdown);
    process.once('SIGTERM', shutdown);
    try {
      await runBridge({ ...settings, signal: stop.signal }, {
        input: process.stdin, output: process.stdout, diagnostics: process.stderr,
      });
    } finally {
      process.stdin.pause();
      process.removeListener('SIGINT', shutdown);
      process.removeListener('SIGTERM', shutdown);
    }
  }
} catch (error) {
  console.error('bavrik-mcp: ' + (error.code?.startsWith('ERR_PARSE_ARGS') || error.code === 'ERR_INVALID_URL'
    ? 'Invalid arguments. See bavrik-mcp --help.' : error.message));
  process.exitCode = 1;
}
