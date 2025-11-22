# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is an ElevenLabs Agents MCP (Model Context Protocol) server that integrates with the ElevenLabs Agents API. It's designed to run as a serverless function on Vercel, allowing AI assistants to interact with ElevenLabs voice agents through three main operations: listing agents, getting agent details, and initiating voice conversations.

**Key constraint**: Conversations must complete within 50 seconds due to Vercel's 60-second serverless timeout limit.

## Development Commands

### Local Development
```bash
# Install dependencies
npm install

# Run local development server (Vercel dev environment)
npm run dev

# Run MCP server locally with stdio transport
export ELEVENLABS_API_KEY=your_api_key
node lib/mcp/server.ts

# Run tests
npm run test
```

### Deployment
```bash
# Deploy to Vercel preview
vercel

# Deploy to production
npm run deploy  # or: vercel --prod
```

### Environment Setup
```bash
# Copy example environment file
cp .env.local.example .env.local

# Required environment variable
ELEVENLABS_API_KEY=your_elevenlabs_api_key_here
```

## Architecture

### Core Components

**Three-Layer Architecture:**

1. **API Layer** (`api/mcp.ts`)
   - Vercel serverless function handler
   - Handles JSON-RPC 2.0 requests over HTTP
   - Stateless design with no persistent connections
   - CORS enabled for MCP client access
   - Supports methods: `initialize`, `tools/list`, `tools/call`
   - URL routing: `/api/mcp` or `/mcp` (via vercel.json rewrite)

2. **MCP Layer** (`lib/mcp/`)
   - `server.ts`: MCP server implementation for stdio transport (local testing)
   - `tools.ts`: Tool definitions and handlers for three MCP tools:
     - `list_agents`: Returns all agents in the account
     - `get_agent`: Returns details for a specific agent
     - `initiate_agent_call`: Starts conversation and waits for completion
   - Each tool returns content in MCP format: `{ content: [{ type: 'text', text: '...' }] }`

3. **ElevenLabs Client Layer** (`lib/elevenlabs/`)
   - `client.ts`: HTTP client for ElevenLabs API
     - Implements retry logic with exponential backoff
     - Handles rate limiting (429) and server errors (500+)
     - Polling mechanism with adaptive intervals for conversation completion
   - `types.ts`: TypeScript interfaces for API contracts

### Key Architectural Patterns

**Dual Transport Support:**
- HTTP transport for Vercel deployment (production)
- stdio transport for local testing and debugging

**Polling Strategy:**
- Starts at 2-second intervals
- Exponential backoff up to 10 seconds max
- Default timeout: 50 seconds (configurable)
- Continues polling even on transient errors

**Error Handling:**
- Network errors retry up to 3 times with exponential backoff
- API errors formatted with status code and message
- Tool errors wrapped in MCP error format with `isError: true`

**Stateless Design:**
- No persistent state between requests
- No WebSocket connections (incompatible with Vercel serverless)
- All operations complete within single request lifecycle

## Important Implementation Details

### Vercel Configuration (`vercel.json`)
- `maxDuration: 60` - Maximum function execution time
- Rewrite `/mcp` → `/api/mcp` for cleaner URLs

### TypeScript Configuration
- ES2022 target with ESNext modules
- Path alias: `@/*` → `./lib/*`
- Output to `dist/` directory

### API Client Retry Logic
Retries on status codes: 429, 500, 502, 503, 504
- Attempt 1: Wait 1 second
- Attempt 2: Wait 2 seconds
- Attempt 3: Wait 4 seconds
- Max delay capped at 10 seconds

### Conversation Polling
The `waitForConversation` method polls until:
- Status becomes `completed` or `failed`
- Timeout is reached (default 50s, max 300s)
- Returns full transcript and duration on success

## Common Workflows

### Adding a New MCP Tool

1. Add tool schema to `TOOLS` array in `lib/mcp/tools.ts`
2. Implement handler method in `ToolHandlers` class
3. Add case to `handleToolCall` switch statement
4. Update API layer if needed (usually auto-handled)

### Testing Changes Locally

1. Set `ELEVENLABS_API_KEY` environment variable
2. Run `npm run dev` to start Vercel dev server
3. Make POST requests to `http://localhost:3000/api/mcp` with JSON-RPC payload
4. Or run `node lib/mcp/server.ts` for stdio transport testing

### Debugging Conversation Timeouts

- Check ElevenLabs API key validity in environment variables
- Verify agent exists and is properly configured in ElevenLabs dashboard
- Review Vercel function logs for errors
- Consider that 50-second timeout is hard limit on free tier
- For longer conversations, need Vercel Pro or async job processing

## Project Structure

```
elevenlabs-agents-mcp/
├── api/
│   └── mcp.ts              # Vercel serverless handler (HTTP transport)
├── lib/
│   ├── elevenlabs/
│   │   ├── client.ts       # ElevenLabs API client with retry logic
│   │   └── types.ts        # TypeScript type definitions
│   └── mcp/
│       ├── server.ts       # MCP server (stdio transport)
│       └── tools.ts        # MCP tool definitions and handlers
├── test/
│   └── test-mcp.ts         # Test script
├── vercel.json             # Vercel configuration (timeout, rewrites)
├── tsconfig.json           # TypeScript configuration
└── package.json            # Dependencies and scripts
```

## Security Notes

- API keys stored as environment variables (never in code)
- CORS configured in API handler for MCP client access
- All requests validated as JSON-RPC 2.0 format
- Error messages sanitized to avoid leaking sensitive data
