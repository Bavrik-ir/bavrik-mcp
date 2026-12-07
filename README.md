<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/bavrik-wordmark-en-alpha.png">
  <source media="(prefers-color-scheme: light)" srcset=".github/assets/bavrik-wordmark-dark.png">
  <img alt="Bavrik" src=".github/assets/bavrik-wordmark-dark.png" height="36">
</picture>

# Bavrik MCP

Connect a local Model Context Protocol client to Bavrik, a Cloud PaaS. The bridge forwards client messages to Bavrik's HTTPS MCP endpoint using a workspace API token. It requires Node.js 24 or newer.

## Install

```sh
git clone --branch v0.1.0 https://github.com/Bavrik-ir/bavrik-mcp.git
cd bavrik-mcp
node bin/bavrik-mcp.mjs --version
```

Create a workspace API token in Bavrik. In the examples below, replace the script path with the absolute path to the checkout and set `BAVRIK_TOKEN`. On Windows, forward slashes work in the JSON path, for example `C:/tools/bavrik-mcp/bin/bavrik-mcp.mjs`. Keep the token in user-level client settings or your client's secret store.

You can also run the GitHub release with `npx --yes --package=github:Bavrik-ir/bavrik-mcp#v0.1.0 bavrik-mcp`.

## Claude Desktop, Cursor, Windsurf, and Antigravity

Use the same JSON in each client's settings:

| Client | Where to add it |
| --- | --- |
| Claude Desktop | **Settings → Developer → Edit Config** (`claude_desktop_config.json`) |
| Cursor | User config at `~/.cursor/mcp.json` |
| Windsurf | User config at `~/.codeium/windsurf/mcp_config.json` |
| Antigravity | Open the raw config from the MCP Servers panel |

```json
{
  "mcpServers": {
    "bavrik": {
      "command": "node",
      "args": [
        "/absolute/path/to/bavrik-mcp/bin/bavrik-mcp.mjs"
      ],
      "env": {
        "BAVRIK_TOKEN": "REPLACE_WITH_WORKSPACE_API_TOKEN"
      }
    }
  }
}
```

If your file already has an `mcpServers` object, add only its `bavrik` entry. Reload the MCP configuration or restart the client. If the client cannot find `node`, use the absolute path to the Node.js executable.

## VS Code Copilot

Run **MCP: Open User Configuration** and add:

```json
{
  "servers": {
    "bavrik": {
      "type": "stdio",
      "command": "node",
      "args": [
        "/absolute/path/to/bavrik-mcp/bin/bavrik-mcp.mjs"
      ],
      "env": {
        "BAVRIK_TOKEN": "REPLACE_WITH_WORKSPACE_API_TOKEN"
      }
    }
  }
}
```

See the [VS Code MCP configuration reference](https://code.visualstudio.com/docs/agents/reference/mcp-configuration) for managing user settings and using secure inputs.

## Generic stdio clients

Choose the stdio transport and use this launch configuration:

```json
{
  "type": "stdio",
  "command": "node",
  "args": [
    "/absolute/path/to/bavrik-mcp/bin/bavrik-mcp.mjs"
  ],
  "env": {
    "BAVRIK_TOKEN": "REPLACE_WITH_WORKSPACE_API_TOKEN"
  }
}
```

The default endpoint is `https://app.bavrik.ir/mcp`. Set `BAVRIK_API_URL` or pass `--url` in `args` after the script path to select another origin. Each stdin line carries one JSON-RPC message. The bridge uses stdout for JSON-RPC and stderr for diagnostics. Requests time out after 30 seconds.

Run `npm run lint` and `npm test` from the checkout. Tests use a local HTTP server.

<div dir="rtl">

## Bavrik MCP

با Bavrik MCP می‌تونید کلاینت MCP رو به باوریک وصل کنید. پیام‌ها با توکن API ورک‌اسپیس‌تون به باوریک فرستاده می‌شن. برای اجرا به Node.js ۲۴ یا جدیدتر نیاز دارید.

ریپو رو clone کنید و مسیر کامل <code dir="ltr">bin/bavrik-mcp.mjs</code> رو توی تنظیمات کلاینت بذارید. توکن API ورک‌اسپیس رو توی <code dir="ltr">BAVRIK_TOKEN</code> تنظیم کنید و تنظیمات MCP رو دوباره لود کنید. برای نگه داشتن توکن از تنظیمات شخصی کلاینت یا secret store استفاده کنید.

آدرس پیش‌فرض <code dir="ltr">https://app.bavrik.ir/mcp</code> هست. اگه می‌خواید آدرس دیگه‌ای استفاده کنید، <code dir="ltr">BAVRIK_API_URL</code> رو تنظیم کنید یا گزینهٔ <code dir="ltr">--url</code> رو به args اضافه کنید.

</div>
