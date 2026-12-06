import { NextResponse } from 'next/server';
import { Webhook } from 'svix';
import { SubscriberModel } from '@/lib/db/models';
import { credential, readEnabledIntegration } from '@/lib/integrations/store';

interface ResendOpenedEvent {
  type: 'email.opened';
  created_at: string;
  data?: { email_id?: string; to?: string[] };
}

export async function POST(req: Request) {
  const svixId = req.headers.get('svix-id');
  const svixTimestamp = req.headers.get('svix-timestamp');
  const svixSignature = req.headers.get('svix-signature');
  if (!svixId || !svixTimestamp || !svixSignature) {
    return NextResponse.json({ error: 'Missing webhook signature' }, { status: 400 });
  }

  let secret: string;
  try {
    const config = await readEnabledIntegration('resend', true);
    if (!config?.config.webhookOrigin) return NextResponse.json({ received: true });
    secret = credential(config, 'webhookSecret');
    if (!secret) return NextResponse.json({ error: 'Webhook is not configured' }, { status: 503 });
  } catch {
    return NextResponse.json({ error: 'Webhook configuration unavailable' }, { status: 503 });
  }

  let event: ResendOpenedEvent;
  try {
    event = new Webhook(secret).verify(await req.text(), {
      'svix-id': svixId, 'svix-timestamp': svixTimestamp, 'svix-signature': svixSignature,
    }) as ResendOpenedEvent;
  } catch {
    return NextResponse.json({ error: 'Invalid webhook' }, { status: 400 });
  }
  if (event?.type !== 'email.opened') return NextResponse.json({ received: true });

  const recipient = event.data?.to?.[0];
  const emailId = event.data?.email_id;
  const openedAt = new Date(event.created_at);
  if (typeof recipient !== 'string' || typeof emailId !== 'string' || !emailId || !Number.isFinite(openedAt.getTime())) {
    return NextResponse.json({ error: 'Invalid email event' }, { status: 400 });
  }

  try {
    // Only the first open for a subscriber's latest email changes state.
    await SubscriberModel.updateOne(
      { email: recipient.trim().toLowerCase(), last_email_id: emailId, email_status: { $ne: 'opened' } },
      { $set: { email_status: 'opened', opened_at: openedAt } },
    ).exec();
    return NextResponse.json({ received: true });
  } catch {
    return NextResponse.json({ error: 'Email event could not be saved' }, { status: 503 });
  }
}
