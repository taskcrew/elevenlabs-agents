/**
 * Vercel API handler for MCP server
 * Handles MCP requests in a stateless manner suitable for Vercel
 */

import { VercelRequest, VercelResponse } from '@vercel/node';
import { JSONRPCRequest } from '@modelcontextprotocol/sdk/types.js';
import { TOOLS, ToolHandlers } from '../lib/mcp/tools.js';
import { MCP_PROTOCOL_VERSION, MCP_SERVER_NAME, MCP_SERVER_VERSION } from '../lib/elevenlabs/constants.js';

/**
 * Get allowed CORS origin based on request and environment configuration
 *
 * CORS is a browser security mechanism. Server-to-server requests (like MCP clients)
 * don't send Origin headers and don't need CORS protection - they're secured by API keys.
 *
 * @param requestOrigin - The Origin header from the request
 * @returns The allowed origin for CORS header, or null if no CORS headers needed
 */
function getAllowedOrigin(requestOrigin: string | undefined): string | null {
  // No Origin header = server-to-server request (MCP clients, curl, etc.)
  // These don't need CORS headers and should be allowed (secured by API key)
  if (!requestOrigin) {
    return null;
  }

  // Browser request with Origin header - apply CORS rules
  const allowedOrigins = process.env.ALLOWED_ORIGINS?.split(',').map((o: string) => o.trim()) || [];

  // In development, allow all browser origins if none specified
  if (process.env.NODE_ENV !== 'production' && allowedOrigins.length === 0) {
    return '*';
  }

  // Check if browser origin is in allowed list
  if (allowedOrigins.includes(requestOrigin)) {
    return requestOrigin;
  }

  // Browser origin not in allowed list - will be blocked
  return 'blocked';
}

/**
 * Get tool handlers with API key
 * Note: No caching to avoid state issues in serverless environment
 */
function getToolHandlers(): ToolHandlers {
  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) {
    throw new Error('ELEVENLABS_API_KEY environment variable is required');
  }
  return new ToolHandlers(apiKey);
}

export default async function handler(
  req: VercelRequest,
  res: VercelResponse
) {
  // Configure CORS based on allowed origins
  const requestOrigin = req.headers.origin as string | undefined;
  const allowedOrigin = getAllowedOrigin(requestOrigin);

  // Block browser requests from non-allowed origins
  if (allowedOrigin === 'blocked') {
    return res.status(403).json({ error: 'CORS policy: Origin not allowed' });
  }

  // Set CORS headers for browser requests (allowedOrigin is set)
  // Server-to-server requests (allowedOrigin is null) don't need CORS headers
  if (allowedOrigin) {
    res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    // Only add credentials header if we're returning a specific origin (not wildcard)
    if (allowedOrigin !== '*') {
      res.setHeader('Access-Control-Allow-Credentials', 'true');
    }
  }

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
          protocolVersion: MCP_PROTOCOL_VERSION,
          capabilities: {
            tools: {}
          },
          serverInfo: {
            name: MCP_SERVER_NAME,
            version: MCP_SERVER_VERSION
          }
        };
        break;

      case 'tools/list':
        result = {
          tools: TOOLS
        };
        break;

      case 'tools/call':
        const params = request.params as { name: string; arguments?: Record<string, unknown> };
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

    // Send error response (without stack trace to prevent information disclosure)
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

// Configure the function for Vercel
export const config = {
  api: {
    bodyParser: {
      sizeLimit: '1mb',
    },
  },
};