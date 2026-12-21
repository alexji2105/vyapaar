// ── API payload types shared across the frontend ──────────────────────────

export type LeadStatus = 'NEW' | 'CONTACTED' | 'QUOTATION_SENT' | 'FOLLOW_UP_DUE' | 'WON' | 'LOST';
export type Priority = 'HOT' | 'WARM' | 'COLD';
export type QuotationStatus = 'DRAFT' | 'SENT' | 'ACCEPTED' | 'REJECTED' | 'EXPIRED';
export type Language = 'hindi' | 'english' | 'hinglish';

export interface User {
  id: string;
  email: string;
  name: string;
}

export interface Business {
  id: string;
  name: string;
  owner_name: string;
  phone: string;
  email: string;
  address: string;
  gstin: string;
  logo: string;
  industry: string;
  contact_channels: string[];
  onboarded: boolean;
  default_tax_rate: number;
  payment_terms: string;
  quotation_validity_days: number;
  terms_text: string;
  ai_language: Language;
}

export interface FollowupMessages {
  hindi: string;
  english: string;
  hinglish: string;
}

export interface Lead {
  id: string;
  customer_id: string;
  customer_name: string;
  customer_phone: string;
  customer_company: string;
  product: string;
  quantity: string;
  estimated_value: number;
  source: string;
  notes: string;
  status: LeadStatus;
  priority: Priority | null;
  ai_score: number | null;
  ai_reason: string;
  ai_recommended_action: string;
  ai_followup_days: number | null;
  ai_messages: FollowupMessages | null;
  ai_analyzed_at: string | null;
  ai_is_demo: boolean;
  followup_date: string | null;
  last_contacted_at: string | null;
  archived: boolean;
  created_at: string;
  updated_at: string;
}

export interface FollowUp {
  id: string;
  lead_id: string;
  due_date: string;
  status: 'pending' | 'done';
  note: string;
  customer_name: string;
  customer_phone: string;
  product: string;
  estimated_value: number;
  priority: Priority | null;
  lead_status: LeadStatus;
  ai_recommended_action: string;
  overdue_days: number;
  is_today: boolean;
}

export interface QuotationItem {
  id?: string;
  position?: number;
  name: string;
  description: string;
  quantity: number;
  unit_price: number;
  discount_pct: number;
  tax_rate: number;
  line_total: number;
}

export interface Quotation {
  id: string;
  lead_id: string | null;
  customer_id: string | null;
  number: string;
  date: string;
  valid_until: string;
  status: QuotationStatus;
  subtotal: number;
  discount_total: number;
  tax_total: number;
  grand_total: number;
  terms: string;
  payment_details: string;
  notes: string;
  created_at: string;
  customer_name?: string;
  customer_phone?: string;
  customer_email?: string;
  customer_company?: string;
  item_count?: number;
  items?: QuotationItem[];
  lead?: { id: string; product: string; status: string } | null;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  email: string;
  company: string;
  notes: string;
  total_leads?: number;
  won_deals?: number;
  won_value?: number;
  pipeline_value?: number;
  last_interaction?: string | null;
  last_lead_at?: string | null;
  created_at: string;
}

export interface Activity {
  id: string;
  type: string;
  message: string;
  created_at: string;
  lead_id?: string | null;
  customer_id?: string | null;
  customer_name?: string;
}

export interface Paginated<T> {
  data: T[];
  page: number;
  per_page: number;
  total: number;
  total_pages: number;
}

export interface DashboardData {
  kpis: {
    total_leads: number;
    hot_leads: number;
    followups_due: number;
    open_quotations: number;
    pipeline_value: number;
    won_value: number;
  };
  today_followups: Array<{
    id: string;
    lead_id: string;
    due_date: string;
    overdue_days: number;
    customer_name: string;
    product: string;
    estimated_value: number;
    priority: Priority | null;
    ai_recommended_action: string;
  }>;
  hot_leads: Array<{
    id: string;
    customer_name: string;
    product: string;
    estimated_value: number;
    ai_recommended_action: string;
    status: LeadStatus;
    followup_date: string | null;
  }>;
  recent_activity: Activity[];
}

export interface AnalyticsData {
  conversion_rate: number;
  won_deals: number;
  lost_deals: number;
  pipeline_value: number;
  avg_deal_value: number;
  followup_completion_rate: number;
  leads_by_status: Array<{ status: string; count: number; value: number }>;
  leads_by_source: Array<{ source: string; count: number; value: number }>;
  monthly_won: Array<{ month: string; count: number; value: number }>;
}

export interface SearchResult {
  leads: Array<{ id: string; product: string; status: LeadStatus; priority: Priority | null; estimated_value: number; customer_name: string }>;
  customers: Array<{ id: string; name: string; phone: string; company: string }>;
  quotations: Array<{ id: string; number: string; status: QuotationStatus; grand_total: number; customer_name: string | null }>;
}

export const LEAD_SOURCES = [
  'WhatsApp',
  'Phone',
  'IndiaMART',
  'Website',
  'Instagram',
  'Facebook',
  'Referral',
  'Walk-in',
  'Other',
] as const;

export const LEAD_STATUSES: LeadStatus[] = ['NEW', 'CONTACTED', 'QUOTATION_SENT', 'FOLLOW_UP_DUE', 'WON', 'LOST'];
