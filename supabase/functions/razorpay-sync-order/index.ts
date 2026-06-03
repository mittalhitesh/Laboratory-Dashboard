import {
  applyGatewayState,
  errorResponse,
  fetchBookingWithOrder,
  getRazorpayOrderAndPayments,
  jsonResponse,
  prepareOrderForPayment,
  saveOrderToBooking,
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

    if (!bookingRowId) {
      return errorResponse('Booking row id is required.', 400);
    }

    const { booking, order } = await fetchBookingWithOrder(bookingRowId);
    const preparedOrder = prepareOrderForPayment(order);

    if (bookingReference && preparedOrder.bookingReference !== bookingReference) {
      return errorResponse('Booking reference does not match this order.', 400);
    }

    const currentPayment = (preparedOrder.payment || {}) as Record<string, unknown>;
    const razorpayOrderId = String(currentPayment.razorpayOrderId || '').trim();

    if (!razorpayOrderId || currentPayment.mode !== 'razorpay') {
      const savedOrder = await saveOrderToBooking(booking.id, preparedOrder);
      return jsonResponse({
        ok: true,
        order: savedOrder,
      });
    }

    const { gatewayOrder, gatewayPayment } = await getRazorpayOrderAndPayments(
      razorpayOrderId,
      String(currentPayment.razorpayPaymentId || '').trim(),
    );
    const updatedOrder = applyGatewayState(preparedOrder, gatewayOrder, gatewayPayment);
    const savedOrder = await saveOrderToBooking(booking.id, updatedOrder);

    return jsonResponse({
      ok: true,
      order: savedOrder,
    });
  } catch (error) {
    console.error('razorpay-sync-order failed:', error);
    return errorResponse(error instanceof Error ? error.message : 'Unable to sync Razorpay order.', 500);
  }
});
