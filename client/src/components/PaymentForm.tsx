import { useState } from 'react';
import { Elements, PaymentElement, useElements, useStripe } from '@stripe/react-stripe-js';
import { loadStripe } from '@stripe/stripe-js';
import { formatPln } from '../api';

// Stripe appearance — matches the design tokens (§9 of the plan).
const appearance = {
  theme: 'night' as const,
  variables: {
    colorPrimary: '#C9A227',
    colorBackground: '#1D1913',
    colorText: '#F4EFE7',
    colorTextSecondary: '#A79C8C',
    colorDanger: '#E08578',
    fontFamily: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif',
    borderRadius: '8px',
    spacingUnit: '4px',
  },
  rules: {
    '.Input': { border: '1px solid #2A241B', boxShadow: 'none' },
    '.Input:focus': { border: '1px solid #C9A227', boxShadow: '0 0 0 3px rgba(201,162,39,.18)' },
    '.Label': { fontSize: '11px', letterSpacing: '.08em', textTransform: 'uppercase' as const, color: '#8B8175' },
  },
};

let stripePromise: ReturnType<typeof loadStripe> | null = null;
function getStripe(publishableKey: string) {
  if (!stripePromise) stripePromise = loadStripe(publishableKey);
  return stripePromise;
}

interface Props {
  publishableKey: string;
  clientSecret: string;
  amountCents: number;
  onSuccess: () => void;
  onError: (message: string) => void;
}

export default function PaymentForm({ publishableKey, clientSecret, amountCents, onSuccess, onError }: Props) {
  return (
    <Elements stripe={getStripe(publishableKey)} options={{ clientSecret, appearance }}>
      <Inner amountCents={amountCents} onSuccess={onSuccess} onError={onError} />
    </Elements>
  );
}

function Inner({ amountCents, onSuccess, onError }: { amountCents: number; onSuccess: () => void; onError: (m: string) => void }) {
  const stripe = useStripe();
  const elements = useElements();
  const [busy, setBusy] = useState(false);

  async function pay() {
    if (!stripe || !elements) return;
    setBusy(true);
    onError('');
    const { error } = await stripe.confirmPayment({
      elements,
      confirmParams: { return_url: `${window.location.origin}/rezerwacja/potwierdzenie` },
      redirect: 'if_required',
    });
    if (error) {
      onError(error.message || 'Płatność nie powiodła się.');
      setBusy(false);
      return;
    }
    onSuccess();
  }

  return (
    <div className="demo-pay">
      <PaymentElement options={{ layout: 'tabs' }} />
      <button className="btn btn-primary btn-block" onClick={pay} disabled={busy || !stripe}>
        {busy ? 'Przetwarzam…' : `Zapłać ${formatPln(amountCents)} i zarezerwuj`}
      </button>
    </div>
  );
}
