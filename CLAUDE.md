# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This repository contains two components for integrating ElevenLabs Conversational AI agents:

1. **Claude Code Skill** (`skill/`) - Pre-built skill definition with usage examples and API reference
2. **MCP Server** (`mcp-server/`) - Model Context Protocol server that runs as a Vercel serverless function

The MCP server integrates with the ElevenLabs Agents API, allowing AI assistants to interact with voice agents through conversations and outbound phone calls.

**Key constraint**: Operations are limited by Vercel's 300-second (5 minute) serverless timeout. Conversations default to 50-second timeout but can be configured up to 300 seconds.

## Development Commands

**Important**: All development commands should be run from the `mcp-server/` directory.

### Local Development
```bash
cd mcp-server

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
cd mcp-server

# Deploy to Vercel preview
vercel

# Deploy to production
npm run deploy  # or: vercel --prod
```

### Environment Setup

**Critical**: For production, set `ELEVENLABS_API_KEY` as a Vercel environment variable in your project settings, not in `.env` files.

For local development only:
```bash
cd mcp-server

# Copy example environment file
cp .env.local.example .env.local

# Required environment variable (local dev only)
ELEVENLABS_API_KEY=your_elevenlabs_api_key_here
```

## Architecture

### Core Components

**Three-Layer Architecture (in `mcp-server/`):**

1. **API Layer** (`mcp-server/api/mcp.ts`)
   - Vercel serverless function handler
   - Handles JSON-RPC 2.0 requests over HTTP
   - Stateless design with no persistent connections
   - CORS enabled for MCP client access
   - Supports methods: `initialize`, `tools/list`, `tools/call`
   - URL routing: `/api/mcp` or `/mcp` (via vercel.json rewrite)

2. **MCP Layer** (`mcp-server/lib/mcp/`)
   - `server.ts`: MCP server implementation for stdio transport (local testing)
   - `tools.ts`: Tool definitions and handlers for seven MCP tools:
     - `list_agents`: Returns all agents in the account
     - `get_agent`: Returns details for a specific agent
     - `initiate_agent_call`: Starts conversation and waits for completion
     - `list_phone_numbers`: Lists available phone numbers for outbound calls
     - `initiate_outbound_call`: Initiates a phone call to any number using an agent
     - `get_call_status`: Gets current status of a conversation/call
     - `get_call_transcript`: Retrieves full transcript of completed call
   - Each tool returns content in MCP format: `{ content: [{ type: 'text', text: '...' }] }`

3. **ElevenLabs Client Layer** (`mcp-server/lib/elevenlabs/`)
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
- Exponential backoff (1.5x multiplier) up to 10 seconds max
- Default timeout: 300 seconds for `waitForConversation` (configurable)
- `initiate_agent_call` tool defaults to 50 seconds for Vercel compatibility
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
- `maxDuration: 300` - Maximum function execution time (5 minutes)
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
- Timeout is reached (default 300s, configurable)
- Returns full transcript and duration on success

### Outbound Calling
The `initiateOutboundCall` method:
- Requires at least one phone number configured in ElevenLabs account
- Auto-selects first available phone number if not specified
- Returns `conversation_id` for tracking call status
- Uses Twilio integration via ElevenLabs API endpoint `/convai/twilio/outbound-call`
- Phone numbers must be in E.164 format (e.g., +15551234567)

## Common Workflows

### Adding a New MCP Tool

1. Add tool schema to `TOOLS` array in `mcp-server/lib/mcp/tools.ts`
2. Implement handler method in `ToolHandlers` class
3. Add case to `handleToolCall` switch statement
4. Update API layer if needed (usually auto-handled)

### Testing Changes Locally

1. Set `ELEVENLABS_API_KEY` environment variable
2. Run `cd mcp-server && npm run dev` to start Vercel dev server
3. Make POST requests to `http://localhost:3000/api/mcp` with JSON-RPC payload
4. Or run `cd mcp-server && node lib/mcp/server.ts` for stdio transport testing

### Debugging Conversation Timeouts

- Check ElevenLabs API key validity in environment variables
- Verify agent exists and is properly configured in ElevenLabs dashboard
- Review Vercel function logs for errors
- Default `initiate_agent_call` timeout is 50s for reliability
- Can configure timeout up to 300s but may hit Vercel limits
- For very long conversations, consider using `initiate_outbound_call` + `get_call_transcript` pattern

### Testing Outbound Calls

1. Ensure you have at least one phone number in your ElevenLabs account
2. Use `list_phone_numbers` to verify available numbers
3. Test with `initiate_outbound_call` providing `agent_id` and `to_number`
4. Poll with `get_call_status` to monitor progress
5. Retrieve results with `get_call_transcript` when status is `completed`

## Project Structure

```
elevenlabs-agents/
├── README.md               # Main repository documentation
├── CLAUDE.md               # This file - project instructions for Claude Code
├── .gitignore              # Git ignore configuration
├── skill/                  # Claude Code skill files
│   ├── SKILL.md            # Skill definition and usage guide
│   ├── examples.md         # Comprehensive usage examples
│   └── reference.md        # API reference documentation
└── mcp-server/             # MCP server implementation
    ├── README.md           # MCP-specific documentation
    ├── api/
    │   └── mcp.ts          # Vercel serverless handler (HTTP transport)
    ├── lib/
    │   ├── elevenlabs/
    │   │   ├── client.ts   # ElevenLabs API client with retry logic
    │   │   └── types.ts    # TypeScript type definitions
    │   └── mcp/
    │       ├── server.ts   # MCP server (stdio transport)
    │       └── tools.ts    # MCP tool definitions and handlers
    ├── test/
    │   └── test-mcp.ts     # Test script
    ├── vercel.json         # Vercel configuration (timeout, rewrites)
    ├── tsconfig.json       # TypeScript configuration
    └── package.json        # Dependencies and scripts
```

**Note**: All development commands should be run from the `mcp-server/` directory.

## Security Notes

- **API keys stored as Vercel environment variables** (never in code or `.env` files in production)
- For production: Set `ELEVENLABS_API_KEY` in Vercel project settings under Environment Variables
- For local development only: Use `.env.local` file (never commit this file)
- CORS configured in API handler for MCP client access
- All requests validated as JSON-RPC 2.0 format
- Error messages sanitized to avoid leaking sensitive data
