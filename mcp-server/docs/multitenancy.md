# Multi-Tenancy Implementation Guide

This document describes how to implement multi-tenant support for the ElevenLabs MCP server, allowing each user to provide their own ElevenLabs API key.

## Overview

**Authentication Method:** Bearer Token via HTTP Authorization header

```
Authorization: Bearer <elevenlabs_api_key>
```

Each request includes the user's ElevenLabs API key directly. No server-side key storage required.

## Architecture

```
┌──────────────────┐     ┌─────────────────────┐     ┌─────────────────┐
│ Claude Agent SDK │────▶│   Vercel Function   │────▶│  ElevenLabs API │
│                  │     │   (extracts key)    │     │                 │
│ Authorization:   │     │                     │     │  xi-api-key:    │
│ Bearer <key>     │     │                     │     │  <key>          │
└──────────────────┘     └─────────────────────┘     └─────────────────┘
```

## Implementation

### 1. Update API Handler (`api/mcp.ts`)

Replace the current `getToolHandlers` function and update the handler:

```typescript
import { VercelRequest, VercelResponse } from '@vercel/node';
import { JSONRPCRequest } from '@modelcontextprotocol/sdk/types.js';
import { TOOLS, ToolHandlers } from '../lib/mcp/tools.js';
import { MCP_PROTOCOL_VERSION, MCP_SERVER_NAME, MCP_SERVER_VERSION } from '../lib/elevenlabs/constants.js';

/**
 * Extract API key from Authorization header
 * @throws Error if header is missing or malformed
 */
function extractApiKey(req: VercelRequest): string {
  const authHeader = req.headers.authorization;

  if (!authHeader) {
    throw new AuthenticationError('Missing Authorization header');
  }

  if (!authHeader.startsWith('Bearer ')) {
    throw new AuthenticationError('Invalid Authorization header format. Expected: Bearer <api_key>');
  }

  const apiKey = authHeader.slice(7).trim();

  if (!apiKey) {
    throw new AuthenticationError('Empty API key in Authorization header');
  }

  return apiKey;
}

/**
 * Custom error for authentication failures
 */
class AuthenticationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AuthenticationError';
  }
}

/**
 * Check if a method requires authentication
 */
function requiresAuth(method: string): boolean {
  // Only tools/call needs auth (actually makes API calls)
  // initialize and tools/list are discovery methods
  return method === 'tools/call';
}

export default async function handler(
  req: VercelRequest,
  res: VercelResponse
) {
  // ... existing CORS handling ...

  // Handle preflight requests
  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const request = req.body as JSONRPCRequest;

    // Validate JSON-RPC format
    if (!request.jsonrpc || request.jsonrpc !== '2.0') {
      return res.status(400).json({
        jsonrpc: '2.0',
        error: { code: -32600, message: 'Invalid request: Not a JSON-RPC 2.0 request' },
        id: request.id || null
      });
    }

    let result;
    switch (request.method) {
      case 'initialize':
        result = {
          protocolVersion: MCP_PROTOCOL_VERSION,
          capabilities: { tools: {} },
          serverInfo: { name: MCP_SERVER_NAME, version: MCP_SERVER_VERSION }
        };
        break;

      case 'tools/list':
        result = { tools: TOOLS };
        break;

      case 'tools/call':
        // Extract API key from header for authenticated requests
        const apiKey = extractApiKey(req);
        const handlers = new ToolHandlers(apiKey);
        const params = request.params as { name: string; arguments?: Record<string, unknown> };
        result = await handlers.handleToolCall(params.name, params.arguments || {});
        break;

      default:
        return res.status(200).json({
          jsonrpc: '2.0',
          error: { code: -32601, message: `Method not found: ${request.method}` },
          id: request.id
        });
    }

    return res.status(200).json({
      jsonrpc: '2.0',
      result,
      id: request.id
    });

  } catch (error) {
    // Handle authentication errors with 401
    if (error instanceof AuthenticationError) {
      return res.status(401).json({
        jsonrpc: '2.0',
        error: { code: -32000, message: error.message },
        id: req.body?.id || null
      });
    }

    // Generic error handling
    return res.status(200).json({
      jsonrpc: '2.0',
      error: {
        code: -32603,
        message: error instanceof Error ? error.message : 'Internal error'
      },
      id: req.body?.id || null
    });
  }
}
```

### 2. Update CORS Headers

Add `Authorization` to allowed headers in the CORS configuration:

```typescript
function getAllowedOrigin(requestOrigin: string | undefined): string | null {
  // ... existing logic ...
}

// In handler, update CORS headers:
if (allowedOrigin) {
  res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (allowedOrigin !== '*') {
    res.setHeader('Access-Control-Allow-Credentials', 'true');
  }
}
```

### 3. Remove Environment Variable Dependency

Remove `ELEVENLABS_API_KEY` from:
- Vercel environment variables (optional, can keep for testing)
- `.env.local.example`
- Documentation references

## Claude Agent SDK Integration

### MCP Server Configuration

Configure the MCP server in your Claude Agent SDK application:

```typescript
import Anthropic from "@anthropic-ai/sdk";

const client = new Anthropic();

// User's ElevenLabs API key (from user input, database, etc.)
const userElevenLabsApiKey = "xi_...";

const response = await client.messages.create({
  model: "claude-sonnet-4-20250514",
  max_tokens: 1024,
  messages: [{ role: "user", content: "List my ElevenLabs agents" }],
  mcp_servers: [
    {
      type: "url",
      url: "https://your-deployment.vercel.app/api/mcp",
      name: "elevenlabs",
      authorization_token: userElevenLabsApiKey,  // Sent as Bearer token
    }
  ]
});
```

### Key Points

1. **`authorization_token`** - The SDK automatically sends this as `Authorization: Bearer <token>`
2. **Per-user configuration** - Each user session uses their own API key
3. **No server storage** - Keys are passed through, never stored

## Request Flow

### Unauthenticated Methods

`initialize` and `tools/list` work without authentication:

```bash
curl -X POST https://your-deployment.vercel.app/api/mcp \
  -H "Content-Type: application/json" \
  -d '{
    "jsonrpc": "2.0",
    "method": "tools/list",
    "id": 1
  }'
```

### Authenticated Methods

`tools/call` requires the Bearer token:

```bash
curl -X POST https://your-deployment.vercel.app/api/mcp \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer xi_your_api_key_here" \
  -d '{
    "jsonrpc": "2.0",
    "method": "tools/call",
    "params": {
      "name": "list_agents",
      "arguments": {}
    },
    "id": 1
  }'
```

## Error Responses

### Missing Authorization Header

```json
{
  "jsonrpc": "2.0",
  "error": {
    "code": -32000,
    "message": "Missing Authorization header"
  },
  "id": 1
}
```

HTTP Status: `401 Unauthorized`

### Invalid API Key (from ElevenLabs)

```json
{
  "jsonrpc": "2.0",
  "error": {
    "code": -32603,
    "message": "ElevenLabs API Error (non-retryable): Invalid API key (401)"
  },
  "id": 1
}
```

HTTP Status: `200 OK` (JSON-RPC error in body)

## Security Considerations

| Aspect | Implementation |
|--------|----------------|
| **Transport Security** | Vercel enforces HTTPS |
| **Key Storage** | None - keys passed per-request |
| **Key Logging** | Never log Authorization headers |
| **Key Validation** | Delegated to ElevenLabs API |
| **Rate Limiting** | Handled by ElevenLabs per API key |

## Testing

### Unit Test for Auth Extraction

```typescript
import { extractApiKey, AuthenticationError } from '../api/mcp';

describe('extractApiKey', () => {
  it('extracts valid bearer token', () => {
    const req = { headers: { authorization: 'Bearer xi_test_key' } };
    expect(extractApiKey(req)).toBe('xi_test_key');
  });

  it('throws on missing header', () => {
    const req = { headers: {} };
    expect(() => extractApiKey(req)).toThrow(AuthenticationError);
  });

  it('throws on invalid format', () => {
    const req = { headers: { authorization: 'Basic abc123' } };
    expect(() => extractApiKey(req)).toThrow(AuthenticationError);
  });
});
```

### Integration Test

```bash
# Should fail without auth
curl -X POST https://your-deployment.vercel.app/api/mcp \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","method":"tools/call","params":{"name":"list_agents","arguments":{}},"id":1}'
# Expected: 401 with "Missing Authorization header"

# Should succeed with valid key
curl -X POST https://your-deployment.vercel.app/api/mcp \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer xi_your_valid_key" \
  -d '{"jsonrpc":"2.0","method":"tools/call","params":{"name":"list_agents","arguments":{}},"id":1}'
# Expected: 200 with list of agents
```

## Migration Checklist

- [ ] Update `api/mcp.ts` with auth extraction logic
- [ ] Add `Authorization` to CORS allowed headers
- [ ] Update error handling for 401 responses
- [ ] Remove `ELEVENLABS_API_KEY` from required env vars in docs
- [ ] Update README with new authentication method
- [ ] Update skill documentation with Bearer token usage
- [ ] Deploy and test with Claude Agent SDK
