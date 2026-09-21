export type Priority = 'HOT' | 'WARM' | 'COLD';
export type MessageLanguage = 'hindi' | 'english' | 'hinglish';

/** Information the user actually entered about the enquiry. AI must use ONLY this. */
export interface LeadInput {
  customerName: string;
  phone?: string;
  product: string;
  quantity?: string;
  estimatedValue?: number;
  source?: string;
  notes?: string;
}

export interface FollowupMessages {
  hindi: string;
  english: string;
  hinglish: string;
}

export interface LeadAnalysis {
  priority: Priority;
  score: number;
  reason: string;
  recommended_action: string;
  recommended_followup_days: number;
  messages: FollowupMessages;
  /** True when produced by the built-in deterministic demo provider. */
  isDemo: boolean;
}

export interface AIProvider {
  readonly name: string;
  analyzeLead(input: LeadInput): Promise<LeadAnalysis>;
}
