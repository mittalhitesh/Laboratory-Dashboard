import {
  applyGatewayState,
  errorResponse,
  fetchBookingWithOrder,
  getRazorpayOrderAndPayments,
  jsonResponse,
  prepareOrderForPayment,
  saveOrderToBooking,
  verifyRazorpaySignature,
} from '../_shared/razorpay.ts';

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') {
    return jsonResponse({ ok: true });
  }

  if (request.method !== 'POST') {
    return errorResponse('Method not allowed.', 405);
  }

  try {
    const body = await request.json().catch(() => ({}));
    const bookingRowId = String(body.bookingRowId || '').trim();
    const bookingReference = String(body.bookingReference || '').trim();
    const razorpayOrderId = String(body.razorpayOrderId || '').trim();
    const razorpayPaymentId = String(body.razorpayPaymentId || '').trim();
    const razorpaySignature = String(body.razorpaySignature || '').trim();

    if (!bookingRowId || !razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      return errorResponse('Payment verification payload is incomplete.', 400);
    }

    const { booking, order } = await fetchBookingWithOrder(bookingRowId);
    const preparedOrder = prepareOrderForPayment(order);

    if (bookingReference && preparedOrder.bookingReference !== bookingReference) {
      return errorResponse('Booking reference does not match this order.', 400);
    }

    const currentPayment = (preparedOrder.payment || {}) as Record<string, unknown>;
    const storedOrderId = String(currentPayment.razorpayOrderId || razorpayOrderId).trim();

    if (!storedOrderId || storedOrderId !== razorpayOrderId) {
      return errorResponse('Razorpay order id does not match this booking.', 400);
    }

    const isValid = await verifyRazorpaySignature(storedOrderId, razorpayPaymentId, razorpaySignature);
    if (!isValid) {
      return errorResponse('Razorpay signature verification failed.', 400);
    }

    const { gatewayOrder, gatewayPayment } = await getRazorpayOrderAndPayments(storedOrderId, razorpayPaymentId);
    const updatedOrder = applyGatewayState(preparedOrder, gatewayOrder, gatewayPayment, razorpaySignature);
    const savedOrder = await saveOrderToBooking(booking.id, updatedOrder);

    return jsonResponse({
      ok: true,
      order: savedOrder,
    });
  } catch (error) {
    console.error('razorpay-verify-payment failed:', error);
    return errorResponse(error instanceof Error ? error.message : 'Unable to verify Razorpay payment.', 500);
  }
});
