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
  OutboundCallResponse
} from './types.js';

export class ElevenLabsClient {
  private client: AxiosInstance;
  private apiKey: string;
  private maxRetries: number;

  constructor(config: ApiConfig) {
    this.apiKey = config.apiKey;
    this.maxRetries = config.maxRetries || 3;

    this.client = axios.create({
      baseURL: config.baseUrl || 'https://api.elevenlabs.io/v1',
      timeout: config.timeout || 30000,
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
        const retryCount = (config as any)._retryCount || 0;

        // Check if we should retry
        if (
          retryCount < this.maxRetries &&
          config &&
          error.response &&
          [429, 500, 502, 503, 504].includes(error.response.status)
        ) {
          (config as any)._retryCount = retryCount + 1;

          // Exponential backoff
          const delay = Math.min(1000 * Math.pow(2, retryCount), 10000);
          await new Promise((resolve) => setTimeout(resolve, delay));

          return this.client.request(config);
        }

        return Promise.reject(this.formatError(error));
      }
    );
  }

  private formatError(error: AxiosError): Error {
    if (error.response?.data) {
      const elevenLabsError = error.response.data as ElevenLabsError;
      return new Error(
        `ElevenLabs API Error: ${elevenLabsError.error?.message || 'Unknown error'} (${error.response.status})`
      );
    }
    return new Error(`Network error: ${error.message}`);
  }

  /**
   * List all agents available in the account
   */
  async listAgents(): Promise<ListAgentsResponse> {
    try {
      const response = await this.client.get<ListAgentsResponse>('/convai/agents');
      return response.data;
    } catch (error) {
      console.error('Error listing agents:', error);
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
      console.error(`Error getting agent ${agentId}:`, error);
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
      console.error('Error initiating conversation:', error);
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
      console.error(`Error getting conversation status ${conversationId}:`, error);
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
      timeout = 300000, // 5 minutes default
      pollInterval = 2000, // 2 seconds default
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

        if (status.status === 'completed' || status.status === 'failed') {
          return status;
        }

        // Exponential backoff for polling
        await new Promise(resolve => setTimeout(resolve, currentPollInterval));
        currentPollInterval = Math.min(currentPollInterval * 1.5, 10000); // Cap at 10 seconds
      } catch (error) {
        console.error('Error polling conversation status:', error);
        // Continue polling even if there's an error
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
      console.error('Error listing phone numbers:', error);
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

      // Log the full response for debugging
      console.log('Outbound call response:', JSON.stringify(response.data, null, 2));

      return response.data;
    } catch (error) {
      console.error('Error initiating outbound call:', error);
      throw error;
    }
  }
}