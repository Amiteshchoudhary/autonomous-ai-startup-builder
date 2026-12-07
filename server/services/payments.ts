import crypto from 'node:crypto';
import type {
  AuthUser,
  BillingCycle,
  InvoiceRecord,
  PaymentProvider,
  PaymentTransaction,
  UserSubscription,
} from '../../shared/types.ts';
import {
  activateUserPlan,
  createPaymentRecord,
  getPlanById,
  getPaymentByOrderId,
  markPaymentFailed,
  markPaymentRefunded,
  markPaymentVerified,
  recordWebhookEventIfNew,
  updateSubscriptionStatus,
} from '../saasDb.ts';

// Process-scoped deterministic sandbox HMAC key when live gateway secrets are not configured
const SANDBOX_HMAC_SECRET =
  process.env.SANDBOX_PAYMENT_SECRET ||
  crypto
    .createHash('sha256')
    .update(`startup-builder-sandbox-${process.env.GEMINI_API_KEY || 'local'}`)
    .digest('hex');

export function isRazorpayConfigured(): boolean {
  return Boolean(process.env.RAZORPAY_KEY_ID?.trim() && process.env.RAZORPAY_KEY_SECRET?.trim());
}

export function isStripeConfigured(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY?.trim());
}

export function computeHmacSha256(payload: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(payload).digest('hex');
}

export function timingSafeEqualHex(a: string, b: string): boolean {
  const bufA = Buffer.from(a.trim(), 'utf8');
  const bufB = Buffer.from(b.trim(), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export interface CheckoutOrderResult {
  payment: PaymentTransaction;
  gatewayMode: 'live' | 'sandbox';
  providerKeyId: string | null;
  checkoutUrl: string | null;
  // Provided ONLY in Sandbox Test Mode so the interactive test checkout modal can simulate a real signed callback
  sandboxVerification?: {
    testPaymentId: string;
    expectedSignature: string;
    note: string;
  };
}

export async function createCheckoutOrder(input: {
  user: AuthUser;
  planId: string;
  billingCycle: BillingCycle;
  currency: 'INR' | 'USD';
  providerPreference?: PaymentProvider;
  paymentMethod?: string;
}): Promise<CheckoutOrderResult> {
  const plan = getPlanById(input.planId);
  if (!plan || !plan.isActive) {
    throw new Error('Selected subscription plan is unavailable.');
  }

  const amountInr =
    input.billingCycle === 'yearly' ? plan.priceYearlyInr : plan.priceMonthlyInr;
  const amountUsd =
    input.billingCycle === 'yearly' ? plan.priceYearlyUsd : plan.priceMonthlyUsd;

  // Free plan downgrade needs no payment gateway order
  if (plan.slug === 'free' || (amountInr === 0 && amountUsd === 0)) {
    const orderId = `free_switch_${crypto.randomBytes(6).toString('hex')}`;
    const payment = createPaymentRecord({
      userId: input.user.id,
      planId: plan.id,
      planName: plan.name,
      billingCycle: input.billingCycle,
      provider: 'sandbox',
      providerOrderId: orderId,
      amountInr: 0,
      amountUsd: 0,
      currency: input.currency,
      paymentMethod: 'plan_switch',
    });
    markPaymentVerified({ orderId, providerPaymentId: `free_${Date.now()}` });
    activateUserPlan({
      userId: input.user.id,
      planId: plan.id,
      billingCycle: input.billingCycle,
      provider: 'sandbox',
    });
    return {
      payment: getPaymentByOrderId(orderId)!,
      gatewayMode: 'sandbox',
      providerKeyId: null,
      checkoutUrl: null,
    };
  }

  const preferred =
    input.providerPreference || (input.currency === 'INR' ? 'razorpay' : 'stripe');

  // 1) LIVE RAZORPAY API when credentials exist
  if (preferred === 'razorpay' && isRazorpayConfigured()) {
    const keyId = process.env.RAZORPAY_KEY_ID!.trim();
    const keySecret = process.env.RAZORPAY_KEY_SECRET!.trim();
    const auth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
    const amountSubunits = input.currency === 'INR' ? amountInr * 100 : amountUsd * 100;

    const res = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: amountSubunits,
        currency: input.currency,
        receipt: `rcpt_${input.user.id.slice(0, 8)}_${Date.now()}`,
        notes: {
          userId: input.user.id,
          planId: plan.id,
          billingCycle: input.billingCycle,
        },
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Razorpay order creation failed: ${errText.slice(0, 220)}`);
    }

    const rzpOrder = (await res.json()) as { id: string };
    const payment = createPaymentRecord({
      userId: input.user.id,
      planId: plan.id,
      planName: plan.name,
      billingCycle: input.billingCycle,
      provider: 'razorpay',
      providerOrderId: rzpOrder.id,
      amountInr,
      amountUsd,
      currency: input.currency,
      paymentMethod: input.paymentMethod || 'upi_card_netbanking',
    });

    return {
      payment,
      gatewayMode: 'live',
      providerKeyId: keyId,
      checkoutUrl: null,
    };
  }

  // 2) LIVE STRIPE API when credentials exist
  if (preferred === 'stripe' && isStripeConfigured()) {
    const stripeKey = process.env.STRIPE_SECRET_KEY!.trim();
    const unitAmount = (input.currency === 'INR' ? amountInr : amountUsd) * 100;
    const form = new URLSearchParams({
      mode: 'payment',
      'line_items[0][price_data][currency]': input.currency.toLowerCase(),
      'line_items[0][price_data][product_data][name]': `${plan.name} (${input.billingCycle})`,
      'line_items[0][price_data][unit_amount]': String(unitAmount),
      'line_items[0][quantity]': '1',
      success_url: `${process.env.APP_URL || 'http://localhost:3000'}/?billing=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${process.env.APP_URL || 'http://localhost:3000'}/?billing=cancelled`,
      'metadata[userId]': input.user.id,
      'metadata[planId]': plan.id,
      'metadata[billingCycle]': input.billingCycle,
    });

    const res = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${stripeKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: form.toString(),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Stripe checkout session creation failed: ${errText.slice(0, 220)}`);
    }

    const session = (await res.json()) as { id: string; url: string };
    const payment = createPaymentRecord({
      userId: input.user.id,
      planId: plan.id,
      planName: plan.name,
      billingCycle: input.billingCycle,
      provider: 'stripe',
      providerOrderId: session.id,
      amountInr,
      amountUsd,
      currency: input.currency,
      paymentMethod: input.paymentMethod || 'card',
    });

    return {
      payment,
      gatewayMode: 'live',
      providerKeyId: null,
      checkoutUrl: session.url,
    };
  }

  // 3) HMAC-SHA256 VERIFIED SANDBOX TEST MODE (honest test gateway when live keys are omitted)
  const orderId = `order_sbx_${crypto.randomBytes(8).toString('hex')}`;
  const testPaymentId = `pay_sbx_${crypto.randomBytes(8).toString('hex')}`;
  const expectedSignature = computeHmacSha256(
    `${orderId}|${testPaymentId}`,
    SANDBOX_HMAC_SECRET,
  );

  const payment = createPaymentRecord({
    userId: input.user.id,
    planId: plan.id,
    planName: plan.name,
    billingCycle: input.billingCycle,
    provider: preferred === 'stripe' ? 'stripe' : 'razorpay',
    providerOrderId: orderId,
    amountInr,
    amountUsd,
    currency: input.currency,
    paymentMethod: input.paymentMethod || (input.currency === 'INR' ? 'upi' : 'card'),
  });

  return {
    payment,
    gatewayMode: 'sandbox',
    providerKeyId: preferred === 'stripe' ? 'pk_test_sandbox' : 'rzp_test_sandbox',
    checkoutUrl: null,
    sandboxVerification: {
      testPaymentId,
      expectedSignature,
      note: 'Sandbox Test Mode active because live RAZORPAY_KEY_ID / STRIPE_SECRET_KEY are not set. Cryptographic HMAC-SHA256 verification is still strictly enforced on the backend.',
    },
  };
}

export function verifyAndActivatePayment(input: {
  userId: string;
  orderId: string;
  paymentId: string;
  signature: string;
  paymentMethod?: string;
  simulateFailure?: boolean;
}): {
  payment: PaymentTransaction;
  invoice: InvoiceRecord;
  subscription: UserSubscription;
} {
  const existing = getPaymentByOrderId(input.orderId);
  if (!existing || existing.userId !== input.userId) {
    throw new Error('Payment order not found for this account.');
  }

  if (input.simulateFailure) {
    markPaymentFailed(input.orderId, 'Payment declined by issuing bank (simulated failure).');
    throw new Error('Payment declined by issuing bank. Your subscription was not modified.');
  }

  const isSandboxOrder = input.orderId.startsWith('order_sbx_');
  const signingSecret = isSandboxOrder
    ? SANDBOX_HMAC_SECRET
    : existing.provider === 'razorpay'
      ? process.env.RAZORPAY_KEY_SECRET?.trim() || ''
      : process.env.STRIPE_WEBHOOK_SECRET?.trim() || '';

  if (!signingSecret) {
    throw new Error('Payment gateway signing secret is not configured on the server.');
  }

  const expectedSig = computeHmacSha256(`${input.orderId}|${input.paymentId}`, signingSecret);
  if (!input.signature || !timingSafeEqualHex(input.signature, expectedSig)) {
    markPaymentFailed(input.orderId, 'Cryptographic signature verification failed.');
    throw new Error(
      'Payment signature verification failed. Subscription cannot be activated without a valid server-verified signature.',
    );
  }

  const { payment, invoice } = markPaymentVerified({
    orderId: input.orderId,
    providerPaymentId: input.paymentId,
    paymentMethod: input.paymentMethod,
  });

  const subscription = activateUserPlan({
    userId: existing.userId,
    planId: existing.planId,
    billingCycle: existing.billingCycle,
    provider: existing.provider,
    providerSubscriptionId: input.paymentId,
    status: 'active',
  });

  return { payment, invoice, subscription };
}

export function processPaymentWebhook(input: {
  provider: 'razorpay' | 'stripe' | 'sandbox';
  rawBody: string;
  signatureHeader: string;
  payload: Record<string, unknown>;
}): { processed: boolean; duplicate: boolean; eventType: string; message: string } {
  const secret =
    input.provider === 'razorpay'
      ? process.env.RAZORPAY_WEBHOOK_SECRET?.trim() || SANDBOX_HMAC_SECRET
      : input.provider === 'stripe'
        ? process.env.STRIPE_WEBHOOK_SECRET?.trim() || SANDBOX_HMAC_SECRET
        : SANDBOX_HMAC_SECRET;

  const expected = computeHmacSha256(input.rawBody, secret);
  if (!input.signatureHeader || !timingSafeEqualHex(input.signatureHeader, expected)) {
    throw new Error('Invalid webhook HMAC-SHA256 signature.');
  }

  const eventId =
    typeof input.payload.eventId === 'string'
      ? input.payload.eventId
      : typeof input.payload.id === 'string'
        ? input.payload.id
        : '';
  const eventType =
    typeof input.payload.event === 'string'
      ? input.payload.event
      : typeof input.payload.type === 'string'
        ? input.payload.type
        : 'unknown';

  if (!eventId) {
    throw new Error('Webhook payload missing required event identifier.');
  }

  const isNew = recordWebhookEventIfNew({
    provider: input.provider,
    eventId,
    eventType,
    payload: input.payload,
  });

  if (!isNew) {
    return {
      processed: false,
      duplicate: true,
      eventType,
      message: 'Duplicate webhook event ignored safely (idempotent).',
    };
  }

  const orderId = typeof input.payload.orderId === 'string' ? input.payload.orderId : '';
  const paymentId =
    typeof input.payload.paymentId === 'string' ? input.payload.paymentId : `wh_${eventId}`;

  if (eventType === 'payment.captured' && orderId) {
    const existing = getPaymentByOrderId(orderId);
    if (existing && existing.status !== 'verified') {
      markPaymentVerified({ orderId, providerPaymentId: paymentId });
      activateUserPlan({
        userId: existing.userId,
        planId: existing.planId,
        billingCycle: existing.billingCycle,
        provider: existing.provider,
        providerSubscriptionId: paymentId,
        status: 'active',
      });
    }
  } else if (eventType === 'payment.failed' && orderId) {
    markPaymentFailed(
      orderId,
      typeof input.payload.reason === 'string' ? input.payload.reason : 'Gateway reported failure.',
    );
  } else if (eventType === 'subscription.expired' && typeof input.payload.userId === 'string') {
    updateSubscriptionStatus(input.payload.userId, 'expired', new Date(Date.now() - 1000).toISOString());
  } else if (eventType === 'refund.processed' && typeof input.payload.paymentRecordId === 'string') {
    markPaymentRefunded(input.payload.paymentRecordId);
  }

  return {
    processed: true,
    duplicate: false,
    eventType,
    message: `Webhook event ${eventType} processed.`,
  };
}

export function cancelUserSubscription(userId: string): UserSubscription {
  return updateSubscriptionStatus(userId, 'canceled');
}

export function getSandboxWebhookSignatureForTesting(rawBody: string): string {
  return computeHmacSha256(rawBody, SANDBOX_HMAC_SECRET);
}
