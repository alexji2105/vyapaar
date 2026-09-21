import type { LeadStatus, Priority, QuotationStatus } from '../api/types';

/** Visual language for statuses — consistent across tables, cards and details. */

export const LEAD_STATUS_LABEL: Record<LeadStatus, string> = {
  NEW: 'New',
  CONTACTED: 'Contacted',
  QUOTATION_SENT: 'Quotation Sent',
  FOLLOW_UP_DUE: 'Follow-up Due',
  WON: 'Won',
  LOST: 'Lost',
};

export const LEAD_STATUS_TONE: Record<LeadStatus, 'blue' | 'violet' | 'cyan' | 'amber' | 'emerald' | 'slate'> = {
  NEW: 'blue',
  CONTACTED: 'violet',
  QUOTATION_SENT: 'cyan',
  FOLLOW_UP_DUE: 'amber',
  WON: 'emerald',
  LOST: 'slate',
};

export const PRIORITY_TONE: Record<Priority, 'red' | 'amber' | 'slate'> = {
  HOT: 'red',
  WARM: 'amber',
  COLD: 'slate',
};

export const QUOTATION_STATUS_LABEL: Record<QuotationStatus, string> = {
  DRAFT: 'Draft',
  SENT: 'Sent',
  ACCEPTED: 'Accepted',
  REJECTED: 'Rejected',
  EXPIRED: 'Expired',
};

export const QUOTATION_STATUS_TONE: Record<QuotationStatus, 'slate' | 'blue' | 'emerald' | 'red' | 'amber'> = {
  DRAFT: 'slate',
  SENT: 'blue',
  ACCEPTED: 'emerald',
  REJECTED: 'red',
  EXPIRED: 'amber',
};
