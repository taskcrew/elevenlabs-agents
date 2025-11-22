/**
 * Vercel API handler for MCP server
 * Handles MCP requests in a stateless manner suitable for Vercel
 */

import { VercelRequest, VercelResponse } from '@vercel/node';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  ErrorCode,
  McpError,
  Request as MCPRequest,
  RequestId,
  JSONRPCRequest
} from '@modelcontextprotocol/sdk/types.js';
import { TOOLS, ToolHandlers } from '../lib/mcp/tools.js';

// Initialize tool handlers with API key
let toolHandlers: ToolHandlers | null = null;

function getToolHandlers(): ToolHandlers {
  if (!toolHandlers) {
    const apiKey = process.env.ELEVENLABS_API_KEY;
    if (!apiKey) {
      throw new Error('ELEVENLABS_API_KEY environment variable is required');
    }
    toolHandlers = new ToolHandlers(apiKey);
  }
  return toolHandlers;
}

export default async function handler(
  req: VercelRequest,
  res: VercelResponse
) {
  // Enable CORS for MCP clients
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  // Handle preflight requests
  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  // Only accept POST requests with JSON-RPC
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const request = req.body as JSONRPCRequest;

    // Validate it's a proper JSON-RPC request
    if (!request.jsonrpc || request.jsonrpc !== '2.0') {
      return res.status(400).json({
        jsonrpc: '2.0',
        error: {
          code: -32600,
          message: 'Invalid request: Not a JSON-RPC 2.0 request'
        },
        id: request.id || null
      });
    }

    // Handle different methods
    let result;
    switch (request.method) {
      case 'initialize':
        result = {
          protocolVersion: '2024-11-05',
          capabilities: {
            tools: {}
          },
          serverInfo: {
            name: 'elevenlabs-agents',
            version: '1.0.0'
          }
        };
        break;

      case 'tools/list':
        result = {
          tools: TOOLS
        };
        break;

      case 'tools/call':
        const params = request.params as { name: string; arguments?: any };
        const handlers = getToolHandlers();
        result = await handlers.handleToolCall(params.name, params.arguments || {});
        break;

      default:
        return res.status(200).json({
          jsonrpc: '2.0',
          error: {
            code: -32601,
            message: `Method not found: ${request.method}`
          },
          id: request.id
        });
    }

    // Send success response
    return res.status(200).json({
      jsonrpc: '2.0',
      result,
      id: request.id
    });

  } catch (error) {
    console.error('MCP server error:', error);

    // Send error response
    return res.status(200).json({
      jsonrpc: '2.0',
      error: {
        code: -32603,
        message: error instanceof Error ? error.message : 'Internal error',
        data: error instanceof Error ? { stack: error.stack } : undefined
      },
      id: req.body?.id || null
    });
  }
}

// Configure the function for Vercel
export const config = {
  api: {
    bodyParser: {
      sizeLimit: '1mb',
    },
  },
};