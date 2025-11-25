/**
 * MCP Tool Definitions for ElevenLabs Agents
 */

import { Tool } from '@modelcontextprotocol/sdk/types.js';
import { ElevenLabsClient } from '../elevenlabs/client.js';
import { isConversationCompleted, isConversationFailed, isNoAnswerScenario } from '../elevenlabs/types.js';
import { DEFAULT_TOOL_TIMEOUT_MS } from '../elevenlabs/constants.js';
import {
  validateAgentCallParams,
  validateOutboundCallParams,
  validateConversationId,
  validateAgentId,
  ValidationError
} from './validation.js';
import { logger } from '../elevenlabs/logger.js';

/**
 * Response structure for call transcript
 */
interface CallTranscriptResponse {
  conversation_id: string;
  status: string;
  duration_seconds?: number;
  transcript?: unknown;
  metadata?: Record<string, unknown>;
  call_outcome?: string;
  message?: string;
  error?: string;
}

/**
 * Sanitizes error messages to prevent injection and limit length
 */
function sanitizeErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : 'Unknown error';
  // Truncate long messages and remove potential control characters
  return message.slice(0, 500).replace(/[\x00-\x1F\x7F]/g, '');
}

// Tool schemas
export const TOOLS: Tool[] = [
  {
    name: 'list_agents',
    description: 'List all available ElevenLabs agents in your account',
    inputSchema: {
      type: 'object',
      properties: {},
      required: []
    }
  },
  {
    name: 'get_agent',
    description: 'Get detailed information about a specific agent',
    inputSchema: {
      type: 'object',
      properties: {
        agent_id: {
          type: 'string',
          description: 'The unique ID of the agent'
        }
      },
      required: ['agent_id']
    }
  },
  {
    name: 'initiate_agent_call',
    description: 'Start a conversation with an ElevenLabs agent and wait for completion (up to 50 seconds)',
    inputSchema: {
      type: 'object',
      properties: {
        agent_id: {
          type: 'string',
          description: 'The unique ID of the agent to call'
        },
        initial_message: {
          type: 'string',
          description: 'The initial message to send to the agent'
        },
        custom_variables: {
          type: 'object',
          description: 'Optional custom variables to pass to the agent',
          properties: {},
          additionalProperties: true
        },
        timeout: {
          type: 'number',
          description: 'Maximum time to wait for completion in milliseconds (default: 50000)',
          default: 50000
        }
      },
      required: ['agent_id', 'initial_message']
    }
  },
  {
    name: 'list_phone_numbers',
    description: 'List all available phone numbers for making outbound calls',
    inputSchema: {
      type: 'object',
      properties: {},
      required: []
    }
  },
  {
    name: 'initiate_outbound_call',
    description: 'Initiate an outbound phone call to any phone number using an ElevenLabs agent',
    inputSchema: {
      type: 'object',
      properties: {
        agent_id: {
          type: 'string',
          description: 'The unique ID of the agent to use for the call'
        },
        to_number: {
          type: 'string',
          description: 'The phone number to call (E.164 format, e.g., +15551234567)'
        },
        agent_phone_number_id: {
          type: 'string',
          description: 'Optional: The phone number ID to use for the call. If not provided, will use the first available phone number.'
        }
      },
      required: ['agent_id', 'to_number']
    }
  },
  {
    name: 'get_call_status',
    description: 'Get the current status of a conversation/call',
    inputSchema: {
      type: 'object',
      properties: {
        conversation_id: {
          type: 'string',
          description: 'The conversation ID returned from initiate_outbound_call'
        }
      },
      required: ['conversation_id']
    }
  },
  {
    name: 'get_call_transcript',
    description: 'Get the full transcript and details of a call. Works for completed calls, failed calls, and no-answer scenarios',
    inputSchema: {
      type: 'object',
      properties: {
        conversation_id: {
          type: 'string',
          description: 'The conversation ID to retrieve the transcript for'
        }
      },
      required: ['conversation_id']
    }
  }
];

/**
 * Tool handlers
 */
export class ToolHandlers {
  private client: ElevenLabsClient;

  constructor(apiKey: string) {
    this.client = new ElevenLabsClient({ apiKey });
  }

  /**
   * List all agents
   */
  async listAgents() {
    try {
      const response = await this.client.listAgents();
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(response, null, 2)
          }
        ]
      };
    } catch (error) {
      return {
        content: [
          {
            type: 'text',
            text: `Error listing agents: ${sanitizeErrorMessage(error)}`
          }
        ],
        isError: true
      };
    }
  }

  /**
   * Get agent details
   */
  async getAgent(params: { agent_id: string }) {
    try {
      validateAgentId(params.agent_id);

      const agent = await this.client.getAgent(params.agent_id);
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(agent, null, 2)
          }
        ]
      };
    } catch (error) {
      return {
        content: [
          {
            type: 'text',
            text: `Error getting agent: ${sanitizeErrorMessage(error)}`
          }
        ],
        isError: true
      };
    }
  }

  /**
   * Initiate an agent call and wait for completion
   */
  async initiateAgentCall(params: {
    agent_id: string;
    initial_message: string;
    custom_variables?: Record<string, unknown>;
    timeout?: number;
  }) {
    try {
      validateAgentCallParams(params);

      const timeout = params.timeout || DEFAULT_TOOL_TIMEOUT_MS;

      // Initiate conversation
      const conversation = await this.client.initiateConversation({
        agent_id: params.agent_id,
        initial_message: params.initial_message,
        custom_variables: params.custom_variables
      });

      // Wait for completion
      const result = await this.client.waitForConversation(
        conversation.conversation_id,
        {
          timeout,
          onProgress: (status) => {
            logger.debug(`Conversation status: ${status}`);
          }
        }
      );

      if (isConversationCompleted(result.status)) {
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify({
                status: 'completed',
                conversation_id: conversation.conversation_id,
                transcript: result.transcript,
                duration: result.duration_seconds
              }, null, 2)
            }
          ]
        };
      } else if (isConversationFailed(result.status)) {
        throw new Error(result.error || 'Conversation failed');
      } else {
        throw new Error('Conversation did not complete in time');
      }
    } catch (error) {
      return {
        content: [
          {
            type: 'text',
            text: `Error initiating call: ${sanitizeErrorMessage(error)}`
          }
        ],
        isError: true
      };
    }
  }

  /**
   * List available phone numbers
   */
  async listPhoneNumbers() {
    try {
      const response = await this.client.listPhoneNumbers();
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(response, null, 2)
          }
        ]
      };
    } catch (error) {
      return {
        content: [
          {
            type: 'text',
            text: `Error listing phone numbers: ${sanitizeErrorMessage(error)}`
          }
        ],
        isError: true
      };
    }
  }

  /**
   * Initiate an outbound call
   */
  async initiateOutboundCall(params: {
    agent_id: string;
    to_number: string;
    agent_phone_number_id?: string;
  }) {
    try {
      validateOutboundCallParams(params);

      // If no phone number ID provided, get the first available one
      let phoneNumberId = params.agent_phone_number_id;

      if (!phoneNumberId) {
        const phoneNumbers = await this.client.listPhoneNumbers();
        if (!phoneNumbers || phoneNumbers.length === 0) {
          throw new Error('No phone numbers available. Please add a phone number in your ElevenLabs account.');
        }
        phoneNumberId = phoneNumbers[0].phone_number_id;
        logger.debug(`Auto-selected phone number: ${phoneNumbers[0].number} (ID: ${phoneNumberId})`);
      }

      const response = await this.client.initiateOutboundCall({
        agent_id: params.agent_id,
        agent_phone_number_id: phoneNumberId,
        to_number: params.to_number
      });

      // Check if the call actually succeeded
      if (response.error) {
        throw new Error(response.error.message || 'Call initiation failed');
      }

      if (!response.conversation_id) {
        throw new Error('Call initiation failed: No conversation ID returned. This may indicate a permissions issue or invalid phone number.');
      }

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              message: 'Outbound call initiated successfully',
              conversation_id: response.conversation_id,
              status: response.status || 'initiated',
              next_steps: 'Use get_call_status to check the call status, or get_call_transcript once completed'
            }, null, 2)
          }
        ]
      };
    } catch (error) {
      return {
        content: [
          {
            type: 'text',
            text: `Error initiating outbound call: ${sanitizeErrorMessage(error)}`
          }
        ],
        isError: true
      };
    }
  }

  /**
   * Get call status
   */
  async getCallStatus(params: { conversation_id: string }) {
    try {
      validateConversationId(params.conversation_id);

      const status = await this.client.getConversationStatus(params.conversation_id);

      // Determine call outcome using centralized helpers
      let callOutcome = 'in_progress';

      if (isConversationCompleted(status.status)) {
        callOutcome = 'completed';
      } else if (isConversationFailed(status.status)) {
        callOutcome = 'failed';
      } else if (isNoAnswerScenario(status)) {
        callOutcome = 'no_answer';
      }

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              conversation_id: status.conversation_id,
              status: status.status,
              call_outcome: callOutcome,
              duration_seconds: status.duration_seconds,
              created_at: status.created_at,
              updated_at: status.updated_at,
              error: status.error,
              has_transcript: !!status.transcript
            }, null, 2)
          }
        ]
      };
    } catch (error) {
      return {
        content: [
          {
            type: 'text',
            text: `Error getting call status: ${sanitizeErrorMessage(error)}`
          }
        ],
        isError: true
      };
    }
  }

  /**
   * Get call transcript
   */
  async getCallTranscript(params: { conversation_id: string }) {
    try {
      validateConversationId(params.conversation_id);

      const status = await this.client.getConversationStatus(params.conversation_id);

      // Check if this is a completed, failed, or no-answer call using centralized helpers
      const isCompleted = isConversationCompleted(status.status);
      const isFailed = isConversationFailed(status.status);
      const isNoAnswer = isNoAnswerScenario(status);

      // For completed, failed, or no-answer calls, return available data
      if (isCompleted || isFailed || isNoAnswer) {
        const response: CallTranscriptResponse = {
          conversation_id: status.conversation_id,
          status: status.status,
          duration_seconds: status.duration_seconds,
          transcript: status.transcript,
          metadata: status.metadata
        };

        // Add specific messages for different scenarios
        if (isNoAnswer) {
          response.call_outcome = 'no_answer';
          response.message = 'Call was initiated but not answered';
        } else if (isFailed) {
          response.call_outcome = 'failed';
          response.error = status.error;
        } else {
          response.call_outcome = 'completed';
        }

        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(response, null, 2)
            }
          ]
        };
      }

      // Call is still in progress
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              message: `Call is still in progress. Current status: ${status.status}`,
              conversation_id: status.conversation_id,
              status: status.status
            }, null, 2)
          }
        ]
      };
    } catch (error) {
      return {
        content: [
          {
            type: 'text',
            text: `Error getting call transcript: ${sanitizeErrorMessage(error)}`
          }
        ],
        isError: true
      };
    }
  }

  /**
   * Handle tool calls
   */
  async handleToolCall(name: string, args: Record<string, unknown>) {
    switch (name) {
      case 'list_agents':
        return await this.listAgents();
      case 'get_agent':
        return await this.getAgent(args as { agent_id: string });
      case 'initiate_agent_call':
        return await this.initiateAgentCall(args as {
          agent_id: string;
          initial_message: string;
          custom_variables?: Record<string, unknown>;
          timeout?: number;
        });
      case 'list_phone_numbers':
        return await this.listPhoneNumbers();
      case 'initiate_outbound_call':
        return await this.initiateOutboundCall(args as {
          agent_id: string;
          to_number: string;
          agent_phone_number_id?: string;
        });
      case 'get_call_status':
        return await this.getCallStatus(args as { conversation_id: string });
      case 'get_call_transcript':
        return await this.getCallTranscript(args as { conversation_id: string });
      default:
        return {
          content: [
            {
              type: 'text',
              text: `Unknown tool: ${name}`
            }
          ],
          isError: true
        };
    }
  }
}