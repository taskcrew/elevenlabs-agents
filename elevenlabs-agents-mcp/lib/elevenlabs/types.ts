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
  metadata?: Record<string, any>;
}

export interface ConversationConfig {
  agent_id: string;
  initial_message?: string;
  custom_variables?: Record<string, any>;
  voice_override?: string;
  language?: string;
  webhook_url?: string;
  metadata?: Record<string, any>;
}

export interface ConversationResponse {
  conversation_id: string;
  agent_id: string;
  status: 'pending' | 'processing' | 'completed' | 'done' | 'failed' | 'in-progress' | 'initiated';
  created_at: string;
  updated_at?: string;
  webhook_url?: string;
}

export interface ConversationStatus {
  conversation_id: string;
  agent_id: string;
  status: 'pending' | 'processing' | 'completed' | 'done' | 'failed' | 'in-progress' | 'initiated';
  transcript?: ConversationTranscript;
  duration_seconds?: number;
  created_at: string;
  updated_at: string;
  error?: string;
  metadata?: Record<string, any>;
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
  metadata?: Record<string, any>;
}

export interface ElevenLabsError {
  error: {
    message: string;
    type: string;
    code?: string;
    details?: Record<string, any>;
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