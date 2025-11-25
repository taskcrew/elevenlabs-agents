/**
 * MCP Server implementation for ElevenLabs Agents
 */

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  ErrorCode,
  McpError
} from '@modelcontextprotocol/sdk/types.js';
import { TOOLS, ToolHandlers } from './tools.js';

/**
 * Create and configure the MCP server
 */
export function createMCPServer(apiKey: string): Server {
  const server = new Server(
    {
      name: 'elevenlabs-agents',
      version: '1.0.0',
    },
    {
      capabilities: {
        tools: {},
      },
    }
  );

  const toolHandlers = new ToolHandlers(apiKey);

  // Handle list tools request
  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: TOOLS,
  }));

  // Handle tool call requests
  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    try {
      const { name, arguments: args } = request.params;

      // Validate tool exists
      const toolExists = TOOLS.some((tool) => tool.name === name);
      if (!toolExists) {
        throw new McpError(
          ErrorCode.MethodNotFound,
          `Tool "${name}" not found`
        );
      }

      // Call the appropriate handler
      const result = await toolHandlers.handleToolCall(name, args || {});
      return result;
    } catch (error) {
      // Handle errors appropriately
      if (error instanceof McpError) {
        throw error;
      }

      throw new McpError(
        ErrorCode.InternalError,
        error instanceof Error ? error.message : 'Unknown error occurred'
      );
    }
  });

  return server;
}

/**
 * Run the MCP server with stdio transport (for local testing)
 */
export async function runStdioServer() {
  const apiKey = process.env.ELEVENLABS_API_KEY;

  if (!apiKey) {
    console.error('Error: ELEVENLABS_API_KEY environment variable is required');
    process.exit(1);
  }

  const server = createMCPServer(apiKey);
  const transport = new StdioServerTransport();

  await server.connect(transport);
  console.error('ElevenLabs Agents MCP server running on stdio');
}

// If running directly, start the stdio server
if (import.meta.url === `file://${process.argv[1]}`) {
  runStdioServer().catch((error) => {
    console.error('Fatal error:', error);
    process.exit(1);
  });
}