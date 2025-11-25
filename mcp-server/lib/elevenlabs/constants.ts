/**
 * Constants for ElevenLabs API client configuration
 */

// HTTP Client Configuration

/** Default timeout for HTTP requests (30 seconds) */
export const DEFAULT_TIMEOUT_MS = 30000;

/** Base URL for ElevenLabs API v1 */
export const DEFAULT_BASE_URL = 'https://api.elevenlabs.io/v1';

/** Maximum number of retry attempts for failed requests */
export const DEFAULT_MAX_RETRIES = 3;

// Retry Configuration

/** HTTP status codes that should trigger automatic retry */
export const RETRY_STATUS_CODES = [429, 500, 502, 503, 504];

/** Initial delay before first retry attempt (1 second) */
export const INITIAL_RETRY_DELAY_MS = 1000;

/** Multiplier for exponential backoff between retries */
export const RETRY_BACKOFF_MULTIPLIER = 2;

/** Maximum delay between retry attempts (10 seconds) */
export const MAX_RETRY_DELAY_MS = 10000;

// Polling Configuration

/** Initial interval between status polling requests (2 seconds) */
export const DEFAULT_POLL_INTERVAL_MS = 2000;

/** Multiplier for exponential backoff in polling */
export const POLL_BACKOFF_MULTIPLIER = 1.5;

/** Maximum interval between polling requests (10 seconds) */
export const MAX_POLL_INTERVAL_MS = 10000;

/** Default timeout for waiting on conversation completion (5 minutes) */
export const DEFAULT_CONVERSATION_TIMEOUT_MS = 300000;

/** Default timeout for MCP tool calls (50 seconds for Vercel compatibility) */
export const DEFAULT_TOOL_TIMEOUT_MS = 50000;

// MCP Protocol Configuration

/** MCP protocol version */
export const MCP_PROTOCOL_VERSION = '2024-11-05';

/** MCP server name */
export const MCP_SERVER_NAME = 'elevenlabs-agents';

/** MCP server version */
export const MCP_SERVER_VERSION = '1.0.0';
