// Deposit payments via Stripe Payment Element (PaymentIntent, test mode).
// When STRIPE_SECRET_KEY is not configured the app runs in demo mode:
// the deposit is simulated and confirmed via /api/payments/demo-confirm.

import Stripe from 'stripe';

const secretKey = process.env.STRIPE_SECRET_KEY || '';
const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET || '';
export const publishableKey = process.env.STRIPE_PUBLISHABLE_KEY || '';

export const stripeEnabled = Boolean(secretKey);
const stripe = secretKey ? new Stripe(secretKey) : null;

export interface PaymentInit {
  mode: 'stripe' | 'demo';
  clientSecret?: string;
}

export async function createDepositPaymentIntent(args: {
  bookingId: number;
  code: string;
  amountCents: number;
  customerEmail: string;
  description: string;
}): Promise<PaymentInit> {
  if (stripe) {
    const intent = await stripe.paymentIntents.create({
      amount: args.amountCents,
      currency: 'pln',
      automatic_payment_methods: { enabled: true },
      ...(args.customerEmail ? { receipt_email: args.customerEmail } : {}),
      description: `Zaliczka — ${args.description} (${args.code})`,
      metadata: { bookingId: String(args.bookingId), code: args.code },
    });
    return { mode: 'stripe', clientSecret: intent.client_secret ?? undefined };
  }
  return { mode: 'demo' };
}

/** Handle a raw Stripe webhook body. Returns the confirmed booking id, if any. */
export async function handleStripeWebhook(rawBody: string, signature: string): Promise<{ bookingId: number; paymentIntent: string } | null> {
  if (!stripe || !webhookSecret) return null;
  const event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
  if (event.type === 'payment_intent.succeeded') {
    const intent = event.data.object as Stripe.PaymentIntent;
    const bookingId = Number(intent.metadata?.bookingId);
    if (bookingId) {
      return { bookingId, paymentIntent: intent.id };
    }
  }
  return null;
}

export async function refundBooking(args: { stripePaymentIntent: string | null }): Promise<void> {
  if (!stripe) return;
  if (args.stripePaymentIntent) {
    await stripe.refunds.create({ payment_intent: args.stripePaymentIntent });
  }
}
