/**
 * MCP Server implementation for ElevenLabs Agents
 *
 * Architecture Note: This uses the low-level Server API rather than McpServer because:
 * 1. The primary production deployment is via HTTP (api/mcp.ts), which handles raw JSON-RPC
 * 2. This stdio server is only for local testing
 * 3. Tool schemas are defined as plain JSON Schema (not Zod) to share with HTTP handler
 * 4. McpServer would require Zod schemas and duplicate the tool definitions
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
import { MCP_SERVER_NAME, MCP_SERVER_VERSION } from '../elevenlabs/constants.js';

/**
 * Create and configure the MCP server
 */
export function createMCPServer(apiKey: string): Server {
  const server = new Server(
    {
      name: MCP_SERVER_NAME,
      version: MCP_SERVER_VERSION,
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