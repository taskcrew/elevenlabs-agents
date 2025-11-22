# ElevenLabs Agents MCP Server

A Model Context Protocol (MCP) server that integrates with ElevenLabs Agents API, allowing you to interact with AI agents through voice conversations. Designed to run on Vercel as a serverless function.

## Features

- **List Agents**: Retrieve all available ElevenLabs agents in your account
- **Get Agent Details**: Get detailed information about specific agents
- **Initiate Calls**: Start conversations with agents and receive complete transcripts
- **Vercel Optimized**: Built for serverless deployment with 60-second timeout handling

## Prerequisites

- [ElevenLabs API Key](https://elevenlabs.io/api)
- [Vercel Account](https://vercel.com)
- Node.js 18+ (for local development)

## Setup

### 1. Clone and Install

```bash
git clone <repository-url>
cd elevenlabs-agents-mcp
npm install
```

### 2. Configure Environment

Copy the example environment file:

```bash
cp .env.local.example .env.local
```

Edit `.env.local` with your ElevenLabs API key:

```env
ELEVENLABS_API_KEY=your_elevenlabs_api_key_here
```

### 3. Deploy to Vercel

```bash
# Install Vercel CLI if not already installed
npm i -g vercel

# Login to Vercel
vercel login

# Deploy to preview
vercel

# Deploy to production
vercel --prod
```

### 4. Configure Environment Variables in Vercel

In your Vercel project settings, add:

- `ELEVENLABS_API_KEY`: Your ElevenLabs API key

## MCP Tools

### `list_agents`

List all available ElevenLabs agents in your account.

**Parameters**: None

**Returns**: Array of agent objects with metadata

### `get_agent`

Get detailed information about a specific agent.

**Parameters**:
- `agent_id` (string, required): The unique ID of the agent

**Returns**: Agent details including name, description, voice settings

### `initiate_agent_call`

Start a conversation with an ElevenLabs agent and wait for completion.

**Parameters**:
- `agent_id` (string, required): The agent to call
- `initial_message` (string, required): The opening message to send
- `custom_variables` (object, optional): Custom variables for the agent
- `timeout` (number, optional): Max wait time in milliseconds (default: 50000)

**Returns**: Complete conversation transcript or error if timeout

**Note**: Default timeout is 50 seconds for reliability, but can be configured up to 300 seconds (5 minutes) to match Vercel's serverless function limit.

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

- API keys are stored as environment variables
- Never expose API keys in client-side code
- CORS is configured for MCP client access

## License

MIT

## Support

For issues or questions:
- ElevenLabs API: [ElevenLabs Documentation](https://docs.elevenlabs.io)
- MCP Protocol: [MCP Documentation](https://modelcontextprotocol.com)
- Vercel Deployment: [Vercel Documentation](https://vercel.com/docs)