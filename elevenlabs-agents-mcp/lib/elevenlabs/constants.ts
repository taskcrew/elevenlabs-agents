/**
 * Constants for ElevenLabs API client configuration
 */

// HTTP Client Configuration
export const DEFAULT_TIMEOUT_MS = 30000; // 30 seconds
export const DEFAULT_BASE_URL = 'https://api.elevenlabs.io/v1';
export const DEFAULT_MAX_RETRIES = 3;

// Retry Configuration
export const RETRY_STATUS_CODES = [429, 500, 502, 503, 504];
export const INITIAL_RETRY_DELAY_MS = 1000;
export const RETRY_BACKOFF_MULTIPLIER = 2;
export const MAX_RETRY_DELAY_MS = 10000;

// Polling Configuration
export const DEFAULT_POLL_INTERVAL_MS = 2000;
export const POLL_BACKOFF_MULTIPLIER = 1.5;
export const MAX_POLL_INTERVAL_MS = 10000;
export const DEFAULT_CONVERSATION_TIMEOUT_MS = 300000; // 5 minutes
export const DEFAULT_TOOL_TIMEOUT_MS = 50000; // 50 seconds for Vercel compatibility
