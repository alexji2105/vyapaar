import type { AIProvider, LeadAnalysis, LeadInput, Priority } from './types.js';

/**
 * Deterministic demo AI — scores explicit signals in the enquiry and uses
 * message templates built ONLY from user-provided fields. This keeps the
 * product fully functional with no AI API key, and makes behaviour
 * reproducible in tests and demos.
 */

interface Signal {
  add: number;
  why?: string;
}

function explicitSignals(input: LeadInput): { score: number; reasons: string[] } {
  let score = 30;
  const reasons: string[] = [];

  const note = (input.notes || '').toLowerCase();
  const hit = (re: RegExp): boolean => re.test(note);

  // Stated budget is the strongest explicit buying signal.
  const value = input.estimatedValue || 0;
  let budget: Signal = { add: 0 };
  if (value >= 200_000) budget = { add: 30, why: 'a large stated budget' };
  else if (value >= 50_000) budget = { add: 22, why: 'a substantial stated budget' };
  else if (value >= 10_000) budget = { add: 12, why: 'a clear stated budget' };
  else if (value > 0) budget = { add: 6 };
  score += budget.add;
  if (budget.why) reasons.push(budget.why);

  // Concrete quantity means a specific requirement, not window-shopping.
  const qtyNum = parseFloat((input.quantity || '').replace(/[^0-9.]/g, ''));
  if (Number.isFinite(qtyNum) && qtyNum > 0) {
    score += 10;
    reasons.push('a specific quantity was mentioned');
  }

  // Explicit intent words the owner typed, weighted by strength.
  // Strong = actively moving toward a purchase; weak = browsing/informational.
  const strong = (input.notes || '').match(/final price|best price|quotation|quote|gst|price list|discount|deliver|dispatch|stock|available|urgent|asap|immediately|today|tomorrow|jaldi|turant|confirm|deal/gi) ?? [];
  const weak = (input.notes || '').match(/\brate\b|order|purchase|buy|sample|catalogue|catalog/gi) ?? [];
  score += Math.min(strong.length * 12 + weak.length * 6, 36);
  if (strong.length > 0) reasons.push('the enquiry asks for pricing/delivery details');

  // Marketplace and referral sources imply active buying intent.
  const src = (input.source || '').toLowerCase();
  if (src === 'indiamart') {
    score += 8;
    reasons.push('the lead came from IndiaMART');
  } else if (src === 'referral') {
    score += 8;
    reasons.push('the lead came via a referral');
  } else if (src === 'whatsapp' || src === 'phone') {
    score += 5;
  }

  // Phone present and reachable.
  if ((input.phone || '').replace(/\D/g, '').length >= 10) score += 5;

  // Deliberate negative signals the owner may have written down.
  if (hit(/just checking|only asking|not interested|later|next year|busy now/)) {
    score -= 25;
    reasons.push('the note suggests the customer is not ready yet');
  }

  return { score: Math.max(0, Math.min(100, Math.round(score))), reasons };
}

function classify(score: number): Priority {
  if (score >= 70) return 'HOT';
  if (score >= 45) return 'WARM';
  return 'COLD';
}

function daysFor(priority: Priority): number {
  if (priority === 'HOT') return 1;
  if (priority === 'WARM') return 3;
  return 7;
}

function actionFor(input: LeadInput, priority: Priority): string {
  const product = input.product.trim();
  if (priority === 'HOT') {
    return `Call ${input.customerName.trim()} today about the ${product} enquiry and send the final quotation.`;
  }
  if (priority === 'WARM') {
    return `WhatsApp ${input.customerName.trim()} the ${product} details and fix a time to discuss.`;
  }
  return `Send ${input.customerName.trim()} the ${product} price list and follow up next week.`;
}

function reasonFor(priority: Priority, reasons: string[], input: LeadInput): string {
  const base = reasons.length ? reasons : ['initial enquiry details'];
  const head =
    priority === 'HOT' ? 'Strong buying signals: ' : priority === 'WARM' ? 'Moderate interest: ' : 'Limited signals: ';
  const extras: string[] = [];
  if (input.quantity) extras.push(`quantity ${input.quantity}`);
  if (input.estimatedValue) extras.push('stated budget');
  const tail = extras.length ? ` (${extras.join(', ')})` : '';
  return `${head}${base.slice(0, 2).join(' and ')}${tail}.`;
}

function messages(input: LeadInput): { hindi: string; english: string; hinglish: string } {
  const name = input.customerName.trim();
  const product = input.product.trim();
  const qty = input.quantity?.trim() || '';

  const prod = qty ? `${qty} ${product}` : product;

  return {
    english: `Hello ${name}, thank you for your enquiry about ${prod}. We can share the pricing and availability details with you. May I send you the quotation?`,
    hindi: `नमस्ते ${name} जी, ${prod} के लिए आपकी जानकारी के लिए धन्यवाद। मैं आपको कीमत और उपलब्धता का विवरण भेज सकता हूँ। क्या मैं कोटेशन भेज दूँ?`,
    hinglish: `Namaste ${name} ji, aapne ${prod} ke regarding enquiry ki thi. Main aapke liye pricing aur availability details share kar sakta hoon. Kya main quotation bhej doon?`,
  };
}

/** Synchronous core so seeding and async providers can share the logic. */
export function analyzeLeadSync(input: LeadInput): LeadAnalysis {
  const { score, reasons } = explicitSignals(input);
  const priority = classify(score);
  return {
    priority,
    score,
    reason: reasonFor(priority, reasons, input),
    recommended_action: actionFor(input, priority),
    recommended_followup_days: daysFor(priority),
    messages: messages(input),
    isDemo: true,
  };
}

export const demoProvider: AIProvider = {
  name: 'demo',
  async analyzeLead(input: LeadInput): Promise<LeadAnalysis> {
    return analyzeLeadSync(input);
  },
};
