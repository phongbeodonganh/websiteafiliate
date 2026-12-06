import { Resend } from 'resend';

import { credential, readEnabledIntegration } from '@/lib/integrations/store';

export interface SendEmailInput {
  to: string;
  subject: string;
  html: string;
  text: string;
  headers?: Record<string, string>;
  idempotencyKey?: string;
}

export type BatchEmailInput = Omit<SendEmailInput, 'idempotencyKey'>;

export const RESEND_BATCH_SIZE = 100;

export class EmailConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'EmailConfigurationError';
  }
}

async function getEmailConfig() {
  const record = await readEnabledIntegration('resend', true);
  const apiKey = record && credential(record, 'apiKey');
  if (!apiKey || !record?.config.from) throw new EmailConfigurationError('Email service is not configured');

  return { apiKey, from: record.config.from, replyTo: record.config.replyTo || undefined };
}

export async function isResendConfigured() {
  const record = await readEnabledIntegration('resend', true);
  return Boolean(record?.config.from && credential(record, 'apiKey'));
}

export async function getEmailSiteName() {
  const record = await readEnabledIntegration('resend');
  return record?.config.siteName || 'AIDEALSUK';
}

export async function sendEmailWithResend(input: SendEmailInput) {
  const { apiKey, from, replyTo } = await getEmailConfig();
  const resend = new Resend(apiKey);
  const { data, error } = await resend.emails.send(
    {
      from,
      to: input.to,
      subject: input.subject,
      html: input.html,
      text: input.text,
      replyTo,
      headers: input.headers,
    },
    input.idempotencyKey ? { idempotencyKey: input.idempotencyKey } : undefined,
  );

  if (error || !data?.id) {
    throw new Error('Resend rejected the email');
  }

  return { id: data.id };
}

export async function sendEmailBatchWithResend(inputs: BatchEmailInput[], idempotencyKey: string) {
  if (inputs.length === 0 || inputs.length > RESEND_BATCH_SIZE) {
    throw new Error(`Resend batch must contain between 1 and ${RESEND_BATCH_SIZE} emails`);
  }

  const { apiKey, from, replyTo } = await getEmailConfig();
  const resend = new Resend(apiKey);
  const { data, error } = await resend.batch.send(
    inputs.map((input) => ({
      from,
      to: input.to,
      subject: input.subject,
      html: input.html,
      text: input.text,
      replyTo,
      headers: input.headers,
    })),
    { idempotencyKey, batchValidation: 'strict' },
  );

  if (error || !data?.data) {
    throw new Error('Resend rejected the email batch');
  }

  return { ids: data.data.map((item) => item.id) };
}
