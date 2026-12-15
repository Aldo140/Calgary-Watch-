/**
 * Client desk (CRM + billing) records. Admin-only Firestore collections
 * (crm_*), never readable by the public site. Money is stored in cents and
 * dates as plain Calgary calendar days (YYYY-MM-DD).
 *
 * No card numbers, bank details or passwords are ever stored here: payments
 * go through Stripe or Interac, logins stay in the private access sheet.
 */

export type CrmBrand = 'cw' | 'arctos';
export type CrmClientBrand = CrmBrand | 'both';
export type CrmClientStatus = 'lead' | 'active' | 'paused' | 'ended';
export type CrmInterval = 'month' | 'year' | 'once' | 'per-change';
export type CrmMethod = 'etransfer' | 'card' | 'bank' | 'wise' | 'other';
export type CrmPlanStatus = 'proposed' | 'trial' | 'active' | 'paused' | 'ended';
export type CrmInvoiceStatus = 'draft' | 'sent' | 'paid' | 'void';
export type CrmDocKind = 'agreement' | 'proposal' | 'invoice' | 'receipt' | 'report' | 'other';
export type CrmTouchChannel = 'email' | 'call' | 'whatsapp' | 'text' | 'meeting' | 'instagram' | 'other';

export interface CrmContact {
  name: string;
  role?: string;
  email?: string;
  phone?: string;
  /** e.g. WhatsApp, Spanish, best after 6 pm. */
  notes?: string;
}

export interface CrmAsset {
  /** Domain or hosting account, e.g. "rioalto.ca". */
  name: string;
  kind: 'domain' | 'hosting' | 'other';
  /** Registrar or host, e.g. Porkbun, Vercel, DreamHost. */
  provider?: string;
  renews?: string;
  autoRenew?: boolean;
  /** Who pays the provider: us (billed on) or the client directly. */
  paidBy?: 'us' | 'client';
}

export interface CrmClient {
  id: string;
  name: string;
  brand: CrmClientBrand;
  status: CrmClientStatus;
  /** CalgaryWatch listing id (biz-...), when the client has one. */
  listingId?: string;
  website?: string;
  /** The project thread that owns emailing this client (one thread per contact). */
  ownerThread?: string;
  contacts: CrmContact[];
  assets?: CrmAsset[];
  tags?: string[];
  notes?: string;
  createdAt: number;
  updatedAt: number;
}

export interface CrmPlan {
  id: string;
  clientId: string;
  productId?: string;
  label: string;
  amount: number;
  currency: 'CAD' | 'USD';
  interval: CrmInterval;
  method: CrmMethod;
  status: CrmPlanStatus;
  start?: string;
  /** Next date to bill. Empty for booked work with no date yet. */
  nextCharge?: string;
  ends?: string;
  notes?: string;
  updatedAt: number;
}

export interface CrmLine { label: string; qty: number; amount: number }

export interface CrmInvoice {
  id: string;
  /** CW-1001 / AR-1001; also the e-transfer message reference. */
  number: string;
  brand: CrmBrand;
  clientId: string;
  planId?: string;
  lines: CrmLine[];
  subtotal: number;
  tax: number;
  total: number;
  currency: 'CAD' | 'USD';
  status: CrmInvoiceStatus;
  issued: string;
  due: string;
  paidOn?: string;
  notes?: string;
  updatedAt: number;
}

export interface CrmPayment {
  id: string;
  clientId: string;
  invoiceId?: string;
  amount: number;
  currency: 'CAD' | 'USD';
  method: CrmMethod;
  receivedOn: string;
  /** Stripe charge id, Interac notice id or a short note. */
  proof?: string;
  note?: string;
  createdAt: number;
}

export interface CrmDocument {
  id: string;
  clientId: string;
  kind: CrmDocKind;
  title: string;
  /** DocuSign, Drive, OneDrive or artifact link. Files are not stored here. */
  url?: string;
  signedBy?: string;
  signedOn?: string;
  source?: 'docusign' | 'click-to-accept' | 'email' | 'upload' | 'link';
  note?: string;
  createdAt: number;
}

export interface CrmObligation {
  id: string;
  clientId: string;
  what: string;
  due?: string;
  owner?: string;
  doneOn?: string;
  createdAt: number;
}

export interface CrmTouch {
  id: string;
  clientId: string;
  channel: CrmTouchChannel;
  mailbox?: string;
  summary: string;
  on: string;
  by?: string;
  createdAt: number;
}

export interface CrmProduct {
  id: string;
  brand: CrmBrand;
  label: string;
  amount: number;
  interval: CrmInterval;
  note?: string;
}
