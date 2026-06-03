import {
  applyGatewayState,
  buildCheckoutPayload,
  errorResponse,
  fetchBookingWithOrder,
  getRazorpayOrderAndPayments,
  jsonResponse,
  prepareOrderForPayment,
  razorpayRequest,
  saveOrderToBooking,
  toSubunits,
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
    if (currentPayment.mode !== 'razorpay' && currentPayment.status === 'processing') {
      const savedLegacyOrder = await saveOrderToBooking(booking.id, preparedOrder);
      return jsonResponse({
        ok: true,
        order: savedLegacyOrder,
        checkout: null,
      });
    }

    if (currentPayment.status === 'paid') {
      const savedPaidOrder = await saveOrderToBooking(booking.id, preparedOrder);
      return jsonResponse({
        ok: true,
        order: savedPaidOrder,
        checkout: null,
      });
    }

    let gatewayOrder: Record<string, unknown> | null = null;
    let gatewayPayment: Record<string, unknown> | null = null;
    const existingRazorpayOrderId = String(currentPayment.razorpayOrderId || '').trim();

    if (existingRazorpayOrderId) {
      try {
        const gatewayData = await getRazorpayOrderAndPayments(existingRazorpayOrderId);
        gatewayOrder = gatewayData.gatewayOrder;
        gatewayPayment = gatewayData.gatewayPayment;
      } catch (_error) {
        gatewayOrder = null;
        gatewayPayment = null;
      }
    }

    if (!gatewayOrder?.id) {
      gatewayOrder = await razorpayRequest('/v1/orders', {
        method: 'POST',
        body: JSON.stringify({
          amount: toSubunits(preparedOrder?.totals?.payable || 0),
          currency: 'INR',
          receipt: preparedOrder.bookingReference,
          notes: {
            booking_reference: preparedOrder.bookingReference,
            patient_name: String(preparedOrder?.patient?.name || ''),
            booking_row_id: booking.id,
          },
        }),
      });
      gatewayPayment = null;
    }

    const updatedOrder = applyGatewayState(preparedOrder, gatewayOrder, gatewayPayment);
    const savedOrder = await saveOrderToBooking(booking.id, updatedOrder);

    return jsonResponse({
      ok: true,
      order: savedOrder,
      checkout: buildCheckoutPayload(savedOrder),
    });
  } catch (error) {
    console.error('razorpay-create-order failed:', error);
    return errorResponse(error instanceof Error ? error.message : 'Unable to create Razorpay order.', 500);
  }
});
