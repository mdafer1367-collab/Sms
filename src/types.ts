export type AppTab = 'compose' | 'contacts' | 'reports' | 'settings' | 'support';

export type SendingMode = 'batch_sim' | 'step_sim' | 'gateway_auto';

export type PhoneFormatPreference = 'local' | 'international';

export type SmsSeparatorPreference = ',' | ';';

export interface Contact {
  id: string;
  name: string;
  phone: string;
  rawPhone: string;
  group: string;
  carrier: string;
  isValid: boolean;
  note?: string;
  addedAt: string;
}

export interface SmsTemplate {
  id: string;
  title: string;
  body: string;
  updatedAt: string;
}

export type RecipientDeliveryStatus = 'pending' | 'sent' | 'skipped' | 'failed';

export interface CampaignRecipient {
  contactId: string;
  name: string;
  phone: string;
  group: string;
  renderedMessage: string;
  status: RecipientDeliveryStatus;
  errorMessage?: string;
  updatedAt?: string;
}

export interface Campaign {
  id: string;
  title: string;
  messageTemplate: string;
  mode: SendingMode;
  createdAt: string;
  completedAt?: string;
  recipients: CampaignRecipient[];
  smsPartsPerMessage: number;
}

export type GatewayPreset = 'macrodroid' | 'smsgate' | 'custom';

export interface GatewaySettings {
  phoneFormat: PhoneFormatPreference;
  batchSize: number;
  smsSeparator: SmsSeparatorPreference;
  gatewayEnabled: boolean;
  gatewayPreset: GatewayPreset;
  gatewayUrl: string;
  gatewayMethod: 'GET' | 'POST';
  gatewayAuthHeader: string;
  gatewayUsername: string;
  gatewayPassword: string;
  simNumber?: number;
  minDelaySec: number;
  maxDelaySec: number;
}

export interface ParsedSpreadsheet {
  fileName: string;
  fileType: 'excel' | 'csv' | 'txt' | 'vcf';
  hasHeaderRow: boolean;
  headers: string[];
  rows: string[][];
  suggestedPhoneCol: number;
  suggestedNameCol: number;
  suggestedGroupCol: number;
}
