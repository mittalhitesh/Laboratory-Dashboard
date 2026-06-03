const ORDER_REMARK_PREFIX = 'ORDER::';
const LAB_NAME = 'Ganpati Laboratory';
const DEFAULT_CURRENCY = 'INR';

const encoder = new TextEncoder();

export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

type BookingRow = {
  id: string;
  remarks: string;
  status?: string;
  created_at?: string;
};

type OrderRecord = {
  kind: string;
  bookingReference: string;
  bookingRowId?: string | null;
  patient?: Record<string, unknown>;
  cart?: Array<Record<string, unknown>>;
  totals?: Record<string, unknown>;
  payment?: Record<string, unknown>;
  [key: string]: unknown;
};

function getEnv(name: string): string {
  const value = Deno.env.get(name);
  if (!value) {
    throw new Error(`Missing environment variable: ${name}`);
  }

  return value;
}

function safeJsonParse<T>(value: string | null | undefined): T | null {
  if (!value) {
    return null;
  }

  try {
    return JSON.parse(value) as T;
  } catch (_error) {
    return null;
  }
}

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json',
    },
  });
}

export function errorResponse(message: string, status = 400): Response {
  return jsonResponse({ error: message }, status);
}

function encodeOrderRemark(order: OrderRecord): string {
  return `${ORDER_REMARK_PREFIX}${JSON.stringify(order)}`;
}

function decodeOrderRemark(value: string): OrderRecord | null {
  if (!value || !value.startsWith(ORDER_REMARK_PREFIX)) {
    return null;
  }

  const parsed = safeJsonParse<OrderRecord>(value.slice(ORDER_REMARK_PREFIX.length));
  if (!parsed || parsed.kind !== 'cart-order') {
    return null;
  }

  return parsed;
}

function buildPaymentNote(patientName: string, bookingReference: string): string {
  const safeName = patientName.trim() || 'Patient';
  const safeBookingReference = bookingReference.trim() || 'Pending';
  return `Patient ${safeName} | Booking ${safeBookingReference}`;
}

function createRazorpayPaymentRecord(order: OrderRecord): Record<string, unknown> {
  const amount = Number(order?.totals?.payable || 0) || 0;
  const patientName = String(order?.patient?.name || '').trim();
  const bookingReference = String(order?.bookingReference || '').trim();

  return {
    mode: 'razorpay',
    status: 'awaiting_payment',
    amount,
    currency: DEFAULT_CURRENCY,
    note: buildPaymentNote(patientName, bookingReference),
    receipt: bookingReference,
    razorpayOrderId: '',
    razorpayPaymentId: '',
    razorpaySignature: '',
    gatewayOrderStatus: '',
    gatewayPaymentStatus: '',
    method: '',
    createdAt: '',
    updatedAt: '',
    paidAt: '',
    lastSyncedAt: '',
    failureReason: '',
    failureCode: '',
  };
}

export function prepareOrderForPayment(nextOrder: OrderRecord): OrderRecord {
  const fallbackPayment = createRazorpayPaymentRecord(nextOrder);
  const currentPayment = (nextOrder.payment || {}) as Record<string, unknown>;

  if (currentPayment.mode === 'razorpay') {
    nextOrder.payment = {
      ...fallbackPayment,
      ...currentPayment,
    };
    return nextOrder;
  }

  if (currentPayment.status === 'paid') {
    nextOrder.payment = {
      ...fallbackPayment,
      ...currentPayment,
      mode: currentPayment.mode || 'legacy_manual',
      note: currentPayment.note || fallbackPayment.note,
    };
    return nextOrder;
  }

  if (currentPayment.status === 'verification_pending') {
    nextOrder.payment = {
      ...fallbackPayment,
      ...currentPayment,
      mode: currentPayment.mode || 'legacy_manual',
      status: 'processing',
      note: currentPayment.note || fallbackPayment.note,
      failureReason: currentPayment.verificationNote || currentPayment.failureReason || '',
    };
    return nextOrder;
  }

  nextOrder.payment = {
    ...fallbackPayment,
    status: currentPayment.status === 'payment_issue' ? 'payment_failed' : fallbackPayment.status,
    failureReason: currentPayment.verificationNote || currentPayment.failureReason || '',
    failureCode: currentPayment.failureCode || '',
    note: currentPayment.note || fallbackPayment.note,
  };

  return nextOrder;
}

function supabaseHeaders(includeContentType = false, preferRepresentation = false): Headers {
  const headers = new Headers();
  const serviceRoleKey = getEnv('SUPABASE_SERVICE_ROLE_KEY');

  headers.set('apikey', serviceRoleKey);
  headers.set('Authorization', `Bearer ${serviceRoleKey}`);

  if (includeContentType) {
    headers.set('Content-Type', 'application/json');
  }

  if (preferRepresentation) {
    headers.set('Prefer', 'return=representation');
  }

  return headers;
}

async function supabaseRequest(path: string, init: RequestInit = {}, preferRepresentation = false): Promise<unknown> {
  const response = await fetch(`${getEnv('SUPABASE_URL')}${path}`, {
    ...init,
    headers: supabaseHeaders(Boolean(init.body), preferRepresentation),
  });
  const text = await response.text();
  const data = text ? safeJsonParse<unknown>(text) ?? text : null;

  if (!response.ok) {
    const message =
      typeof data === 'string'
        ? data
        : (data as Record<string, unknown> | null)?.message || `Supabase request failed with status ${response.status}`;
    throw new Error(String(message));
  }

  return data;
}

export async function fetchBookingWithOrder(bookingRowId: string): Promise<{ booking: BookingRow; order: OrderRecord }> {
  const encodedId = encodeURIComponent(bookingRowId);
  const data = await supabaseRequest(`/rest/v1/bookings?id=eq.${encodedId}&select=id,remarks,status,created_at`);
  const rows = Array.isArray(data) ? (data as BookingRow[]) : [];
  const booking = rows[0];

  if (!booking?.remarks) {
    throw new Error('Booking not found.');
  }

  const order = decodeOrderRemark(booking.remarks);
  if (!order) {
    throw new Error('Booking is missing a supported cart order payload.');
  }

  order.bookingRowId = booking.id;
  return { booking, order };
}

export async function saveOrderToBooking(bookingRowId: string, order: OrderRecord): Promise<OrderRecord> {
  const encodedId = encodeURIComponent(bookingRowId);
  const data = await supabaseRequest(
    `/rest/v1/bookings?id=eq.${encodedId}&select=id,remarks,status,created_at`,
    {
      method: 'PATCH',
      body: JSON.stringify({
        remarks: encodeOrderRemark(order),
      }),
    },
    true
  );
  const rows = Array.isArray(data) ? (data as BookingRow[]) : [];
  const booking = rows[0];
  const savedOrder = booking?.remarks ? decodeOrderRemark(booking.remarks) : order;

  if (savedOrder) {
    savedOrder.bookingRowId = booking?.id || bookingRowId;
  }

  return savedOrder || order;
}

export function normalizeCheckoutPhone(value: unknown): string {
  const digits = String(value || '').replace(/\D/g, '');

  if (!digits) {
    return '';
  }

  if (digits.length === 10) {
    return `+91${digits}`;
  }

  if (digits.length === 12 && digits.startsWith('91')) {
    return `+${digits}`;
  }

  return `+${digits}`;
}

export function toSubunits(amount: unknown): number {
  const numericAmount = Number(amount);
  if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
    return 0;
  }

  return Math.round(numericAmount * 100);
}

function razorpayHeaders(includeContentType = false): Headers {
  const headers = new Headers();
  const authToken = btoa(`${getEnv('RAZORPAY_KEY_ID')}:${getEnv('RAZORPAY_KEY_SECRET')}`);

  headers.set('Authorization', `Basic ${authToken}`);

  if (includeContentType) {
    headers.set('Content-Type', 'application/json');
  }

  return headers;
}

export async function razorpayRequest(path: string, init: RequestInit = {}): Promise<Record<string, unknown>> {
  const response = await fetch(`https://api.razorpay.com${path}`, {
    ...init,
    headers: razorpayHeaders(Boolean(init.body)),
  });
  const text = await response.text();
  const data = text ? safeJsonParse<Record<string, unknown>>(text) ?? { raw: text } : {};

  if (!response.ok) {
    const errorPayload =
      data && typeof data.error === 'object' && data.error !== null ? (data.error as Record<string, unknown>) : null;
    const message =
      errorPayload?.description || errorPayload?.reason || data.message || `Razorpay request failed with status ${response.status}`;
    throw new Error(String(message));
  }

  return data;
}

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

function safeCompare(left: string, right: string): boolean {
  if (left.length !== right.length) {
    return false;
  }

  let mismatch = 0;
  for (let index = 0; index < left.length; index += 1) {
    mismatch |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }

  return mismatch === 0;
}

export async function verifyRazorpaySignature(orderId: string, paymentId: string, signature: string): Promise<boolean> {
  const secret = getEnv('RAZORPAY_KEY_SECRET');
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const digest = await crypto.subtle.sign('HMAC', key, encoder.encode(`${orderId}|${paymentId}`));
  return safeCompare(toHex(digest), signature);
}

function getStatusWeight(status: string): number {
  switch (status) {
    case 'captured':
      return 5;
    case 'authorized':
      return 4;
    case 'created':
      return 3;
    case 'refunded':
      return 2;
    case 'failed':
      return 1;
    default:
      return 0;
  }
}

export function pickBestPayment(items: unknown[], preferredPaymentId = ''): Record<string, unknown> | null {
  const payments = (Array.isArray(items) ? items : [])
    .filter((item) => item && typeof item === 'object')
    .map((item) => item as Record<string, unknown>);

  if (preferredPaymentId) {
    const matchedPayment = payments.find((item) => item.id === preferredPaymentId);
    if (matchedPayment) {
      return matchedPayment;
    }
  }

  if (!payments.length) {
    return null;
  }

  return payments
    .slice()
    .sort((left, right) => {
      const statusDiff = getStatusWeight(String(right.status || '')) - getStatusWeight(String(left.status || ''));
      if (statusDiff !== 0) {
        return statusDiff;
      }

      return Number(right.created_at || 0) - Number(left.created_at || 0);
    })[0];
}

function derivePaymentStatus(
  gatewayOrderStatus: string,
  gatewayPaymentStatus: string,
  amountPaid: number,
): 'awaiting_payment' | 'processing' | 'paid' | 'payment_failed' {
  if (gatewayPaymentStatus === 'captured') {
    return 'paid';
  }

  if (gatewayPaymentStatus === 'authorized' || gatewayPaymentStatus === 'created') {
    return 'processing';
  }

  if (gatewayPaymentStatus === 'failed' || gatewayPaymentStatus === 'refunded') {
    return 'payment_failed';
  }

  if (gatewayOrderStatus === 'paid' || amountPaid > 0) {
    return 'processing';
  }

  if (gatewayOrderStatus === 'attempted') {
    return 'processing';
  }

  return 'awaiting_payment';
}

export function applyGatewayState(
  order: OrderRecord,
  gatewayOrder: Record<string, unknown> | null,
  gatewayPayment: Record<string, unknown> | null,
  signature = '',
): OrderRecord {
  const nowIso = new Date().toISOString();
  const existingPayment = createRazorpayPaymentRecord(order);
  const currentPayment = {
    ...existingPayment,
    ...(order.payment || {}),
  } as Record<string, unknown>;
  const gatewayOrderStatus = String(gatewayOrder?.status || currentPayment.gatewayOrderStatus || '');
  const gatewayPaymentStatus = String(gatewayPayment?.status || currentPayment.gatewayPaymentStatus || '');
  const nextStatus = derivePaymentStatus(
    gatewayOrderStatus,
    gatewayPaymentStatus,
    Number(gatewayOrder?.amount_paid || 0),
  );
  const paidAtUnix = Number(gatewayPayment?.created_at || 0);
  const failureReason =
    String(gatewayPayment?.error_description || gatewayPayment?.error_reason || currentPayment.failureReason || '').trim();
  const failureCode = String(gatewayPayment?.error_code || currentPayment.failureCode || '').trim();

  order.payment = {
    ...existingPayment,
    ...currentPayment,
    mode: 'razorpay',
    status: nextStatus,
    amount: Number(order?.totals?.payable || currentPayment.amount || 0) || 0,
    currency: String(gatewayOrder?.currency || currentPayment.currency || DEFAULT_CURRENCY),
    note: String(currentPayment.note || existingPayment.note),
    receipt: String(gatewayOrder?.receipt || currentPayment.receipt || order.bookingReference || ''),
    razorpayOrderId: String(gatewayOrder?.id || currentPayment.razorpayOrderId || ''),
    razorpayPaymentId: String(gatewayPayment?.id || currentPayment.razorpayPaymentId || ''),
    razorpaySignature: signature || String(currentPayment.razorpaySignature || ''),
    gatewayOrderStatus,
    gatewayPaymentStatus,
    method: String(gatewayPayment?.method || currentPayment.method || ''),
    createdAt: String(currentPayment.createdAt || nowIso),
    updatedAt: nowIso,
    paidAt: nextStatus === 'paid' && paidAtUnix > 0 ? new Date(paidAtUnix * 1000).toISOString() : String(currentPayment.paidAt || ''),
    lastSyncedAt: nowIso,
    failureReason: nextStatus === 'payment_failed' ? failureReason : '',
    failureCode: nextStatus === 'payment_failed' ? failureCode : '',
  };

  return order;
}

export async function getRazorpayOrderAndPayments(
  razorpayOrderId: string,
  preferredPaymentId = '',
): Promise<{ gatewayOrder: Record<string, unknown>; gatewayPayment: Record<string, unknown> | null }> {
  const gatewayOrder = await razorpayRequest(`/v1/orders/${encodeURIComponent(razorpayOrderId)}`, {
    method: 'GET',
  });
  const paymentCollection = await razorpayRequest(`/v1/orders/${encodeURIComponent(razorpayOrderId)}/payments`, {
    method: 'GET',
  });
  const payments = Array.isArray(paymentCollection.items) ? paymentCollection.items : [];

  return {
    gatewayOrder,
    gatewayPayment: pickBestPayment(payments, preferredPaymentId),
  };
}

export function buildCheckoutPayload(order: OrderRecord): Record<string, unknown> {
  const payment = (order.payment || {}) as Record<string, unknown>;

  return {
    key: getEnv('RAZORPAY_KEY_ID'),
    amount: toSubunits(order?.totals?.payable || payment.amount || 0),
    currency: String(payment.currency || DEFAULT_CURRENCY),
    orderId: String(payment.razorpayOrderId || ''),
    name: LAB_NAME,
    description: `Lab test booking ${String(order.bookingReference || '').trim()}`,
    prefill: {
      name: String(order?.patient?.name || '').trim(),
      contact: normalizeCheckoutPhone(order?.patient?.phone || ''),
      email: '',
    },
    notes: {
      booking_reference: String(order.bookingReference || ''),
      patient_name: String(order?.patient?.name || ''),
    },
  };
}
