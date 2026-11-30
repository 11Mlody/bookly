// Deposit payments via Stripe Checkout (test mode when using test keys).
// When STRIPE_SECRET_KEY is not configured the app runs in demo mode:
// the deposit is simulated and confirmed via /api/payments/demo-confirm.

import Stripe from 'stripe';

const secretKey = process.env.STRIPE_SECRET_KEY || '';
const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET || '';
const publicUrl = (process.env.PUBLIC_URL || 'http://localhost:3000').replace(/\/$/, '');

export const stripeEnabled = Boolean(secretKey);
const stripe = secretKey ? new Stripe(secretKey) : null;

export interface PaymentInit {
  mode: 'stripe' | 'demo';
  url?: string;
  sessionId?: string;
}

export async function createDepositCheckout(args: {
  bookingId: number;
  amountCents: number;
  customerEmail: string;
  description: string;
}): Promise<PaymentInit> {
  if (stripe) {
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      payment_method_types: ['card', 'blik', 'p24'],
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: 'pln',
            unit_amount: args.amountCents,
            product_data: {
              name: `Zaliczka — ${args.description}`,
              description: 'Zaliczka za rezerwację wizyty (Bookly, tryb testowy Stripe)',
            },
          },
        },
      ],
      customer_email: args.customerEmail,
      metadata: { bookingId: String(args.bookingId) },
      success_url: `${publicUrl}/#/success?id=${args.bookingId}&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${publicUrl}/#/`,
    });
    return { mode: 'stripe', url: session.url ?? undefined, sessionId: session.id };
  }
  return { mode: 'demo' };
}

/** Handle a raw Stripe webhook body. Returns the confirmed booking id and payment intent, if any. */
export async function handleStripeWebhook(rawBody: string, signature: string): Promise<{ bookingId: number; paymentIntent: string | null } | null> {
  if (!stripe || !webhookSecret) return null;
  const event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
  if (event.type === 'checkout.session.completed') {
    const session = event.data.object as Stripe.Checkout.Session;
    const bookingId = Number(session.metadata?.bookingId);
    if (bookingId) {
      const full = await stripe.checkout.sessions.retrieve(session.id);
      const pi = typeof full.payment_intent === 'string' ? full.payment_intent : null;
      return { bookingId, paymentIntent: pi };
    }
  }
  return null;
}

export async function refundBooking(args: {
  stripeSessionId: string | null;
  stripePaymentIntent: string | null;
}): Promise<void> {
  if (!stripe) return;
  if (args.stripePaymentIntent) {
    await stripe.refunds.create({ payment_intent: args.stripePaymentIntent });
  }
}
