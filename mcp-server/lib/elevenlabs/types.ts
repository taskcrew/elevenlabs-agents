/**
 * TypeScript types for ElevenLabs Agents API
 */

export interface Agent {
  agent_id: string;
  name: string;
  description?: string;
  greeting?: string;
  language?: string;
  voice_id?: string;
  visibility?: 'public' | 'private';
  created_at?: string;
  updated_at?: string;
  metadata?: Record<string, unknown>;
}

export interface ConversationConfig {
  agent_id: string;
  initial_message?: string;
  custom_variables?: Record<string, unknown>;
  voice_override?: string;
  language?: string;
  webhook_url?: string;
  metadata?: Record<string, unknown>;
}

/**
 * Conversation status enum - centralized status values
 */
export enum ConversationStatusEnum {
  PENDING = 'pending',
  PROCESSING = 'processing',
  IN_PROGRESS = 'in-progress',
  INITIATED = 'initiated',
  COMPLETED = 'completed',
  DONE = 'done',
  FAILED = 'failed'
}

export type ConversationStatusType = ConversationStatusEnum | string;

export interface ConversationResponse {
  conversation_id: string;
  agent_id: string;
  status: ConversationStatusType;
  created_at: string;
  updated_at?: string;
  webhook_url?: string;
}

export interface ConversationStatus {
  conversation_id: string;
  agent_id: string;
  status: ConversationStatusType;
  transcript?: ConversationTranscript;
  duration_seconds?: number;
  created_at: string;
  updated_at: string;
  error?: string;
  metadata?: Record<string, unknown>;
}

/**
 * Helper to check if conversation is completed (done or completed status)
 */
export function isConversationCompleted(status: ConversationStatusType): boolean {
  return status === ConversationStatusEnum.DONE || status === ConversationStatusEnum.COMPLETED;
}

/**
 * Helper to check if conversation failed
 */
export function isConversationFailed(status: ConversationStatusType): boolean {
  return status === ConversationStatusEnum.FAILED;
}

/**
 * Helper to check if conversation is in progress
 */
export function isConversationInProgress(status: ConversationStatusType): boolean {
  return status === ConversationStatusEnum.IN_PROGRESS ||
         status === ConversationStatusEnum.PROCESSING ||
         status === ConversationStatusEnum.PENDING;
}

/**
 * Type guard for conversation metadata with accepted_time_unix_secs field
 */
export interface ConversationMetadataWithAcceptedTime {
  accepted_time_unix_secs?: number | null;
  [key: string]: unknown;
}

/**
 * Type guard to check if metadata has accepted_time_unix_secs field
 */
export function hasAcceptedTimeField(metadata: unknown): metadata is ConversationMetadataWithAcceptedTime {
  return metadata !== null &&
         metadata !== undefined &&
         typeof metadata === 'object' &&
         'accepted_time_unix_secs' in metadata;
}

/**
 * Helper to detect "no answer" scenario
 */
export function isNoAnswerScenario(status: ConversationStatus): boolean {
  return status.status === ConversationStatusEnum.INITIATED &&
         hasAcceptedTimeField(status.metadata) &&
         status.metadata.accepted_time_unix_secs === null;
}

export interface ConversationTranscript {
  messages: TranscriptMessage[];
  summary?: string;
  total_duration_ms?: number;
}

export interface TranscriptMessage {
  role: 'user' | 'agent' | 'system';
  content: string;
  timestamp: string;
  duration_ms?: number;
  metadata?: Record<string, unknown>;
}

export interface ElevenLabsError {
  error: {
    message: string;
    type: string;
    code?: string;
    details?: Record<string, unknown>;
  };
}

export interface ListAgentsResponse {
  agents: Agent[];
  has_more?: boolean;
  next_cursor?: string;
}

export interface ApiConfig {
  apiKey: string;
  baseUrl?: string;
  timeout?: number;
  maxRetries?: number;
}

export interface PhoneNumber {
  phone_number_id: string;
  number: string;
  label?: string;
  agent_id?: string;
  created_at?: string;
}

export type ListPhoneNumbersResponse = PhoneNumber[];

export interface OutboundCallConfig {
  agent_id: string;
  agent_phone_number_id: string;
  to_number: string;
}

export interface OutboundCallResponse {
  conversation_id: string | null;
  status?: string;
  error?: {
    message: string;
    type?: string;
    code?: string;
  };
}