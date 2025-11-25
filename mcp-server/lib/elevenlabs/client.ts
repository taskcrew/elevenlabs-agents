/**
 * ElevenLabs Agents API Client
 */

import axios, { AxiosInstance, AxiosError } from 'axios';
import {
  Agent,
  ConversationConfig,
  ConversationResponse,
  ConversationStatus,
  ListAgentsResponse,
  ApiConfig,
  ElevenLabsError,
  ListPhoneNumbersResponse,
  OutboundCallConfig,
  OutboundCallResponse,
  isConversationCompleted,
  isConversationFailed
} from './types.js';
import {
  DEFAULT_TIMEOUT_MS,
  DEFAULT_BASE_URL,
  DEFAULT_MAX_RETRIES,
  RETRY_STATUS_CODES,
  INITIAL_RETRY_DELAY_MS,
  RETRY_BACKOFF_MULTIPLIER,
  MAX_RETRY_DELAY_MS,
  DEFAULT_POLL_INTERVAL_MS,
  POLL_BACKOFF_MULTIPLIER,
  MAX_POLL_INTERVAL_MS,
  DEFAULT_CONVERSATION_TIMEOUT_MS
} from './constants.js';
import { logger } from './logger.js';

/**
 * Extended Axios config with retry tracking
 */
interface ConfigWithRetry {
  _retryCount?: number;
}

export class ElevenLabsClient {
  private client: AxiosInstance;
  private apiKey: string;
  private maxRetries: number;

  constructor(config: ApiConfig) {
    this.apiKey = config.apiKey;
    this.maxRetries = config.maxRetries || DEFAULT_MAX_RETRIES;

    this.client = axios.create({
      baseURL: config.baseUrl || DEFAULT_BASE_URL,
      timeout: config.timeout || DEFAULT_TIMEOUT_MS,
      headers: {
        'xi-api-key': this.apiKey,
        'Content-Type': 'application/json',
      },
    });

    // Add response interceptor for retry logic
    this.setupInterceptors();
  }

  private setupInterceptors(): void {
    this.client.interceptors.response.use(
      (response) => response,
      async (error: AxiosError) => {
        const config = error.config;
        // Track retry count on config object
        const retryCount = (config as ConfigWithRetry)?._retryCount || 0;

        // Check if we should retry
        if (
          retryCount < this.maxRetries &&
          config &&
          error.response &&
          RETRY_STATUS_CODES.includes(error.response.status)
        ) {
          (config as ConfigWithRetry)._retryCount = retryCount + 1;

          // Exponential backoff
          const delay = Math.min(
            INITIAL_RETRY_DELAY_MS * Math.pow(RETRY_BACKOFF_MULTIPLIER, retryCount),
            MAX_RETRY_DELAY_MS
          );
          await new Promise((resolve) => setTimeout(resolve, delay));

          return this.client.request(config);
        }

        return Promise.reject(this.formatError(error));
      }
    );
  }

  /**
   * Categorize error as retryable or non-retryable
   */
  private isRetryableError(error: AxiosError): boolean {
    if (!error.response) {
      // Network errors are retryable
      return true;
    }

    const status = error.response.status;
    // Retryable: rate limit, server errors
    // Non-retryable: client errors (400, 401, 403, 404)
    return RETRY_STATUS_CODES.includes(status);
  }

  private formatError(error: AxiosError): Error {
    const retryable = this.isRetryableError(error);
    const retryableMsg = retryable ? '(retryable)' : '(non-retryable)';

    if (error.response?.data) {
      const elevenLabsError = error.response.data as ElevenLabsError;
      return new Error(
        `ElevenLabs API Error ${retryableMsg}: ${elevenLabsError.error?.message || 'Unknown error'} (${error.response.status})`
      );
    }
    return new Error(`Network error ${retryableMsg}: ${error.message}`);
  }

  /**
   * List all agents available in the account
   */
  async listAgents(): Promise<ListAgentsResponse> {
    try {
      const response = await this.client.get<ListAgentsResponse>('/convai/agents');
      return response.data;
    } catch (error) {
      logger.error('Error listing agents:', error);
      throw error;
    }
  }

  /**
   * Get details of a specific agent
   */
  async getAgent(agentId: string): Promise<Agent> {
    try {
      const response = await this.client.get<Agent>(`/convai/agents/${agentId}`);
      return response.data;
    } catch (error) {
      logger.error(`Error getting agent ${agentId}:`, error);
      throw error;
    }
  }

  /**
   * Initiate a conversation with an agent
   */
  async initiateConversation(config: ConversationConfig): Promise<ConversationResponse> {
    try {
      const response = await this.client.post<ConversationResponse>(
        `/convai/agents/${config.agent_id}/conversations`,
        {
          initial_message: config.initial_message,
          custom_variables: config.custom_variables,
          voice_override: config.voice_override,
          language: config.language,
          webhook_url: config.webhook_url,
          metadata: config.metadata,
        }
      );
      return response.data;
    } catch (error) {
      logger.error('Error initiating conversation:', error);
      throw error;
    }
  }

  /**
   * Get the status of a conversation
   */
  async getConversationStatus(conversationId: string): Promise<ConversationStatus> {
    try {
      const response = await this.client.get<ConversationStatus>(
        `/convai/conversations/${conversationId}`
      );
      return response.data;
    } catch (error) {
      logger.error(`Error getting conversation status ${conversationId}:`, error);
      throw error;
    }
  }

  /**
   * Wait for a conversation to complete with polling
   */
  async waitForConversation(
    conversationId: string,
    options: {
      timeout?: number;
      pollInterval?: number;
      onProgress?: (status: string) => void;
    } = {}
  ): Promise<ConversationStatus> {
    const {
      timeout = DEFAULT_CONVERSATION_TIMEOUT_MS,
      pollInterval = DEFAULT_POLL_INTERVAL_MS,
      onProgress
    } = options;

    const startTime = Date.now();
    let currentPollInterval = pollInterval;

    while (Date.now() - startTime < timeout) {
      try {
        const status = await this.getConversationStatus(conversationId);

        if (onProgress) {
          onProgress(status.status);
        }

        if (isConversationCompleted(status.status) || isConversationFailed(status.status)) {
          return status;
        }

        // Exponential backoff for polling
        await new Promise(resolve => setTimeout(resolve, currentPollInterval));
        currentPollInterval = Math.min(
          currentPollInterval * POLL_BACKOFF_MULTIPLIER,
          MAX_POLL_INTERVAL_MS
        );
      } catch (error) {
        // Distinguish between retryable and non-retryable errors
        if (error instanceof Error && error.message.includes('(non-retryable)')) {
          // Don't continue polling on non-retryable errors (404, 403, etc.)
          throw error;
        }
        // Continue polling for transient/retryable errors
        logger.error('Transient error polling conversation status, retrying:', error);
        await new Promise(resolve => setTimeout(resolve, currentPollInterval));
      }
    }

    throw new Error(`Conversation ${conversationId} timed out after ${timeout}ms`);
  }

  /**
   * List all available phone numbers
   */
  async listPhoneNumbers(): Promise<ListPhoneNumbersResponse> {
    try {
      const response = await this.client.get<ListPhoneNumbersResponse>('/convai/phone-numbers/');
      return response.data;
    } catch (error) {
      logger.error('Error listing phone numbers:', error);
      throw error;
    }
  }

  /**
   * Initiate an outbound call via Twilio
   */
  async initiateOutboundCall(config: OutboundCallConfig): Promise<OutboundCallResponse> {
    try {
      const response = await this.client.post<OutboundCallResponse>(
        '/convai/twilio/outbound-call',
        {
          agent_id: config.agent_id,
          agent_phone_number_id: config.agent_phone_number_id,
          to_number: config.to_number,
        }
      );

      return response.data;
    } catch (error) {
      logger.error('Error initiating outbound call:', error);
      throw error;
    }
  }
}