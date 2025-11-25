/**
 * Input validation helpers for MCP tools
 */

/**
 * Validates E.164 phone number format
 */
export function isValidE164PhoneNumber(phoneNumber: string): boolean {
  // E.164 format: +[country code][number]
  // Typically 1-15 digits after the +
  const e164Regex = /^\+[1-9]\d{1,14}$/;
  return e164Regex.test(phoneNumber);
}

/**
 * Validates that a string is a valid identifier (alphanumeric with hyphens/underscores)
 * ElevenLabs IDs are typically alphanumeric with possible hyphens, max 64 chars
 */
export function isValidId(id: string): boolean {
  if (typeof id !== 'string') {
    return false;
  }
  const trimmed = id.trim();
  if (trimmed.length === 0 || trimmed.length > 64) {
    return false;
  }
  // Allow alphanumeric, hyphens, and underscores
  const idRegex = /^[a-zA-Z0-9_-]+$/;
  return idRegex.test(trimmed);
}

/**
 * Validates timeout value (must be positive and within reasonable bounds)
 */
export function isValidTimeout(timeout: number, maxTimeout: number = 300000): boolean {
  return typeof timeout === 'number' &&
         timeout > 0 &&
         timeout <= maxTimeout &&
         !isNaN(timeout);
}

/**
 * Validates that a message is non-empty
 */
export function isValidMessage(message: string): boolean {
  return typeof message === 'string' && message.trim().length > 0;
}

/**
 * Validation error class
 */
export class ValidationError extends Error {
  constructor(field: string, message: string) {
    super(`Validation error for '${field}': ${message}`);
    this.name = 'ValidationError';
  }
}

/**
 * Validates agent call parameters
 */
export function validateAgentCallParams(params: {
  agent_id?: string;
  initial_message?: string;
  timeout?: number;
}): void {
  if (!params.agent_id || !isValidId(params.agent_id)) {
    throw new ValidationError('agent_id', 'Must be a non-empty string');
  }

  if (!params.initial_message || !isValidMessage(params.initial_message)) {
    throw new ValidationError('initial_message', 'Must be a non-empty string');
  }

  if (params.timeout !== undefined && !isValidTimeout(params.timeout)) {
    throw new ValidationError('timeout', 'Must be a positive number <= 300000ms');
  }
}

/**
 * Validates outbound call parameters
 */
export function validateOutboundCallParams(params: {
  agent_id?: string;
  to_number?: string;
  agent_phone_number_id?: string;
}): void {
  if (!params.agent_id || !isValidId(params.agent_id)) {
    throw new ValidationError('agent_id', 'Must be a non-empty string');
  }

  if (!params.to_number || !isValidE164PhoneNumber(params.to_number)) {
    throw new ValidationError(
      'to_number',
      'Must be a valid E.164 format phone number (e.g., +15551234567)'
    );
  }

  if (params.agent_phone_number_id && !isValidId(params.agent_phone_number_id)) {
    throw new ValidationError('agent_phone_number_id', 'Must be a non-empty string when provided');
  }
}

/**
 * Validates conversation ID parameter
 */
export function validateConversationId(conversationId?: string): void {
  if (!conversationId || !isValidId(conversationId)) {
    throw new ValidationError('conversation_id', 'Must be a non-empty string');
  }
}

/**
 * Validates agent ID parameter
 */
export function validateAgentId(agentId?: string): void {
  if (!agentId || !isValidId(agentId)) {
    throw new ValidationError('agent_id', 'Must be a non-empty string');
  }
}
