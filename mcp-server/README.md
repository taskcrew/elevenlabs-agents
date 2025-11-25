# ElevenLabs Agents MCP Server

A Model Context Protocol (MCP) server that integrates with ElevenLabs Agents API, allowing you to interact with AI agents through voice conversations and outbound phone calls. Designed to run on Vercel as a serverless function.

> **Part of the ElevenLabs Agents Integration** - See the [main repository](https://github.com/taskcrew/elevenlabs-agents) for the Claude Code skill and full documentation.

## Features

- **Agent Management**: List and get details of ElevenLabs agents
- **Conversation Initiation**: Start conversations and receive complete transcripts
- **Outbound Calling**: Make phone calls to any number using AI agents
- **Status Tracking**: Monitor call progress and outcomes (completed, failed, no-answer)
- **Transcript Retrieval**: Get full conversation transcripts with metadata and costs
- **Vercel Optimized**: Built for serverless deployment (up to 300-second timeout)

## Prerequisites

- [ElevenLabs API Key](https://elevenlabs.io/api)
- [Vercel Account](https://vercel.com)
- Node.js 18+ (for local development)

## Quick Start

### 1. Clone and Install

```bash
# Clone the repository
git clone https://github.com/taskcrew/elevenlabs-agents.git
cd elevenlabs-agents/mcp-server

# Install dependencies
npm install
```

### 2. Deploy to Vercel

```bash
# Install Vercel CLI if not already installed
npm i -g vercel

# Login to Vercel
vercel login

# Deploy to production
vercel --prod
```

### 3. Configure Environment Variables in Vercel (CRITICAL)

**Important**: Set your environment variables in Vercel, not in `.env` files.

1. Go to your Vercel project dashboard
2. Navigate to **Settings** → **Environment Variables**
3. Add required variables:
   - `ELEVENLABS_API_KEY` = `your_elevenlabs_api_key_here`
4. Add optional configuration variables:
   - `ALLOWED_ORIGINS` = `https://app1.example.com,https://app2.example.com` (comma-separated list of allowed CORS origins)
   - `LOG_LEVEL` = `info` (optional: `debug`, `info`, `warn`, `error` - defaults to `info`)
5. Apply to: Production, Preview, and Development

**Why Vercel Environment Variables?**
- Secure: Never committed to version control
- Automatic: Available to all serverless functions
- Standard: Vercel's recommended approach

**CORS Security**:
- Server-to-server requests (MCP clients, curl, etc.) work without CORS configuration - they're secured by the API key
- Browser-based requests require `ALLOWED_ORIGINS` to be set in production
- In development (`NODE_ENV !== 'production'`), all browser origins are allowed if `ALLOWED_ORIGINS` is not set

### 4. Configure Claude Code

Add to your Claude Code MCP config (`~/.claude.json` or project config):

```json
{
  "mcpServers": {
    "elevenlabs-agents": {
      "url": "https://your-app.vercel.app/mcp",
      "transport": "http"
    }
  }
}
```

### Local Development Only

For local testing, you can use a `.env.local` file (never commit this):

```bash
cp .env.local.example .env.local
# Edit .env.local with your API key
```

## MCP Tools

### Agent Management

#### `list_agents`
List all available ElevenLabs agents in your account.

**Parameters**: None

**Returns**: Array of agent objects with metadata

#### `get_agent`
Get detailed information about a specific agent.

**Parameters**:
- `agent_id` (string, required): The unique ID of the agent

**Returns**: Agent details including name, description, voice settings

### Conversation Initiation

#### `initiate_agent_call`
Start a conversation with an ElevenLabs agent and wait for completion.

**Parameters**:
- `agent_id` (string, required): The agent to call
- `initial_message` (string, required): The opening message to send
- `custom_variables` (object, optional): Custom variables for the agent
- `timeout` (number, optional): Max wait time in milliseconds (default: 50000)

**Returns**: Complete conversation transcript or error if timeout

**Note**: Default timeout is 50 seconds for reliability, but can be configured up to 300 seconds.

### Outbound Calling

#### `list_phone_numbers`
List all available phone numbers for making outbound calls.

**Parameters**: None

**Returns**: Array of phone number objects with IDs and labels

#### `initiate_outbound_call`
Initiate an outbound phone call to any phone number using an ElevenLabs agent.

**Parameters**:
- `agent_id` (string, required): The agent to use for the call
- `to_number` (string, required): Phone number in E.164 format (e.g., +15551234567)
- `agent_phone_number_id` (string, optional): Specific phone number ID to call from

**Returns**: Conversation ID for tracking the call

### Status & Transcripts

#### `get_call_status`
Get the current status of a conversation/call.

**Parameters**:
- `conversation_id` (string, required): The conversation ID to check

**Returns**: Status (initiated, in-progress, processing, done, failed) and call_outcome (completed, failed, no_answer, in_progress)

#### `get_call_transcript`
Get the full transcript and details of a call. Works for completed, failed, and no-answer scenarios.

**Parameters**:
- `conversation_id` (string, required): The conversation ID to retrieve

**Returns**: Full transcript with conversation turns, metadata, costs, and call_outcome

## Usage with Claude Agent SDK

### Configuration

Add to your Claude agent's MCP configuration:

```json
{
  "mcpServers": {
    "elevenlabs-agents": {
      "url": "https://your-app.vercel.app/mcp",
      "transport": "http"
    }
  }
}
```

### Example Usage

```typescript
// List available agents
const agents = await useMCP('elevenlabs-agents', 'list_agents');

// Get agent details
const agent = await useMCP('elevenlabs-agents', 'get_agent', {
  agent_id: 'agent_123'
});

// Start a conversation
const result = await useMCP('elevenlabs-agents', 'initiate_agent_call', {
  agent_id: 'agent_123',
  initial_message: 'Hello, I need help with my order'
});
```

## Local Development

### Run MCP Server Locally

For testing with stdio transport:

```bash
# Set environment variable
export ELEVENLABS_API_KEY=your_api_key

# Run the server
node lib/mcp/server.ts
```

### Test with Vercel CLI

```bash
vercel dev
```

Then make requests to `http://localhost:3000/api/mcp`

## API Endpoints

- `POST /api/mcp`: Main MCP endpoint for tool calls
- `POST /mcp`: Alias for `/api/mcp` (configured via rewrites)

## Troubleshooting

### Conversation Timeouts

If conversations consistently timeout:
1. Verify your ElevenLabs API key is valid
2. Check that the agent exists and is configured correctly
3. Default timeout is 50 seconds but can be increased up to 300 seconds via the timeout parameter
4. Check Vercel function logs for errors

### API Key Issues

If you see authentication errors:
1. Verify `ELEVENLABS_API_KEY` is set in Vercel environment variables
2. Check the key is valid in your ElevenLabs dashboard
3. Ensure the key has proper permissions

## Architecture

This is a simplified serverless MCP server that:

1. **Receives MCP requests** via HTTP (JSON-RPC)
2. **Calls ElevenLabs API** to interact with agents
3. **Waits for completion** with polling (up to 50 seconds)
4. **Returns transcript** or timeout error

All operations are synchronous and complete within a single request.

## Limitations

- Conversations default to 50-second timeout but can be configured up to 300 seconds
- All operations must complete within Vercel's 300-second (5 minute) serverless timeout
- No background job processing
- No persistent state storage

For conversations longer than 5 minutes, consider using the outbound calling feature with status polling.

## Contributing

Contributions are welcome! Please ensure:

1. TypeScript types are properly defined
2. Error handling is comprehensive
3. Documentation is updated for new features

## Security Considerations

- **API Keys**: Stored as environment variables, never committed to version control
- **CORS Protection**: For browser-based access, configure `ALLOWED_ORIGINS` environment variable
  - Server-to-server requests (MCP clients): No CORS needed, secured by API key
  - Browser requests: Origins checked against `ALLOWED_ORIGINS` whitelist
  - Development: All browser origins allowed if `ALLOWED_ORIGINS` not set
- **Error Messages**: Stack traces are logged server-side but never exposed in API responses
- **Request Validation**: All requests validated as JSON-RPC 2.0 format

## License

MIT

## Related Documentation

- **Claude Code Skill**: See the `skill/` directory for usage examples and API reference
- **Main Repository**: [github.com/taskcrew/elevenlabs-agents](https://github.com/taskcrew/elevenlabs-agents)

## Support

For issues or questions:
- **GitHub Issues**: [Report a bug or request a feature](https://github.com/taskcrew/elevenlabs-agents/issues)
- **ElevenLabs API**: [ElevenLabs Documentation](https://docs.elevenlabs.io)
- **MCP Protocol**: [MCP Documentation](https://modelcontextprotocol.com)
- **Vercel Deployment**: [Vercel Documentation](https://vercel.com/docs)