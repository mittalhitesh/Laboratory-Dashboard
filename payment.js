document.addEventListener('DOMContentLoaded', () => {
  if (!window.GANPATI_CONFIG) {
    console.error('Site configuration failed to load.');
    return;
  }

  const { createSupabaseClient, paymentConfig, labProfile, utils } = window.GANPATI_CONFIG;
  const {
    createRazorpayPaymentRecord,
    decodeOrderRemark,
    escapeHtml,
    formatCurrency,
    formatDate,
    getPaymentStatusLabel,
    loadStoredOrder,
    normalizePhone,
    saveStoredOrder,
  } = utils;

  const supabase = createSupabaseClient();
  const searchParams = new URLSearchParams(window.location.search);
  const bookingReference = searchParams.get('booking');
  const bookingRowId = searchParams.get('row');

  const paymentShell = document.getElementById('paymentShell');
  const paymentEmptyState = document.getElementById('paymentEmptyState');
  const paymentEmptyLead = document.getElementById('paymentEmptyLead');
  const paymentActionBtn = document.getElementById('paymentActionBtn');
  const paymentRefreshBtn = document.getElementById('paymentRefreshBtn');
  const paymentHelperText = document.getElementById('paymentHelperText');
  const paymentLeadText = document.getElementById('paymentLeadText');
  const paymentSubmitStatus = document.getElementById('paymentSubmitStatus');
  const copyGatewayOrderBtn = document.getElementById('copyGatewayOrderBtn');
  const copyGatewayPaymentBtn = document.getElementById('copyGatewayPaymentBtn');

  let order = prepareOrderForUi(loadStoredOrder(bookingReference));
  let checkoutSession = null;
  let checkoutPromise = null;

  function showEmptyState(message) {
    if (message && paymentEmptyLead) {
      paymentEmptyLead.textContent = message;
    }

    paymentEmptyState.hidden = false;
    paymentShell.hidden = true;
  }

  function getRowId() {
    return order?.bookingRowId || bookingRowId || '';
  }

  function setSubmitStatus(message, state) {
    if (!paymentSubmitStatus) {
      return;
    }

    paymentSubmitStatus.textContent = message || '';
    paymentSubmitStatus.dataset.state = state || '';
  }

  function setButtonState(button, options) {
    if (!button) {
      return;
    }

    const { label, disabled } = options || {};

    if (!button.dataset.originalLabel) {
      button.dataset.originalLabel = button.textContent;
    }

    button.disabled = Boolean(disabled);

    if (label) {
      button.textContent = label;
    } else if (!disabled) {
      button.textContent = button.dataset.originalLabel;
    }
  }

  function getPaymentRecord(targetOrder) {
    return targetOrder?.payment || createRazorpayPaymentRecord({
      amount: targetOrder?.totals?.payable || 0,
      patientName: targetOrder?.patient?.name || '',
      bookingReference: targetOrder?.bookingReference || bookingReference || '',
    });
  }

  function prepareOrderForUi(nextOrder) {
    if (!nextOrder?.bookingReference || !Array.isArray(nextOrder.cart) || !nextOrder.cart.length) {
      return nextOrder || null;
    }

    const fallbackPayment = createRazorpayPaymentRecord({
      amount: nextOrder.totals?.payable || 0,
      patientName: nextOrder.patient?.name || '',
      bookingReference: nextOrder.bookingReference || bookingReference || '',
    });
    const currentPayment = nextOrder.payment || {};

    if (currentPayment.mode === paymentConfig.provider) {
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

  function getStatusMeta(payment) {
    const currentPayment = payment || getPaymentRecord(order);

    switch (currentPayment.status) {
      case 'processing':
        return {
          pillClass: 'is-warning',
          title: currentPayment.mode === paymentConfig.provider ? 'Payment is being processed' : 'Legacy payment is under review',
          text:
            currentPayment.mode === paymentConfig.provider
              ? 'We have received a payment signal from Razorpay. Refresh this page to fetch the latest capture status.'
              : 'This booking used the older payment flow and is already under review. Please wait for the lab to confirm it.',
        };
      case 'paid':
        return {
          pillClass: 'is-success',
          title: 'Payment completed',
          text: 'Your payment has been confirmed. The lab can now move ahead with collection and report processing.',
        };
      case 'payment_failed':
        return {
          pillClass: 'is-danger',
          title: 'Payment not completed',
          text: currentPayment.failureReason || 'The checkout did not complete successfully. You can retry the Razorpay payment safely.',
        };
      default:
        return {
          pillClass: 'is-pending',
          title: 'Ready for checkout',
          text: 'Click the button on the right to open Razorpay Checkout and complete the payment.',
        };
    }
  }

  function renderStatus() {
    const payment = getPaymentRecord(order);
    const statusMeta = getStatusMeta(payment);
    const pill = document.getElementById('paymentStatusPill');
    const title = document.getElementById('paymentStatusTitle');
    const text = document.getElementById('paymentStatusText');
    const banner = document.getElementById('paymentStatusBanner');

    pill.textContent = getPaymentStatusLabel(payment.status);
    pill.className = `payment-status-pill ${statusMeta.pillClass}`;
    title.textContent = statusMeta.title;
    text.textContent = statusMeta.text;
    banner.dataset.state = payment.status;
  }

  function renderGatewaySummary() {
    const payment = getPaymentRecord(order);
    const orderIdField = document.getElementById('paymentGatewayOrderId');
    const paymentIdField = document.getElementById('paymentGatewayPaymentId');
    const gatewayOrderId = payment.razorpayOrderId || 'Will be generated automatically';
    const gatewayPaymentId = payment.razorpayPaymentId || 'Available after payment';

    orderIdField.textContent = gatewayOrderId;
    orderIdField.title = gatewayOrderId;
    paymentIdField.textContent = gatewayPaymentId;
    paymentIdField.title = gatewayPaymentId;
  }

  function renderActionState() {
    const payment = getPaymentRecord(order);
    const isGatewayPayment = payment.mode === paymentConfig.provider;

    if (payment.status === 'paid') {
      setButtonState(paymentActionBtn, { label: 'Payment Completed', disabled: true });
      paymentHelperText.textContent = 'Payment is already complete. You can keep this booking ID for any follow-up with the lab.';
      return;
    }

    if (!isGatewayPayment) {
      setButtonState(paymentActionBtn, { label: 'Legacy Payment Session', disabled: true });
      paymentHelperText.textContent =
        'This booking was created before Razorpay was enabled. Please refresh the page or contact the lab if you need an updated payment session.';
      return;
    }

    if (checkoutPromise) {
      setButtonState(paymentActionBtn, { label: 'Preparing Checkout...', disabled: true });
      paymentHelperText.textContent = 'We are generating a secure Razorpay order for this booking.';
      return;
    }

    if (payment.status === 'processing') {
      setButtonState(paymentActionBtn, { label: 'Payment Received', disabled: true });
      paymentHelperText.textContent =
        'Razorpay has already returned a payment response for this booking. Refresh the status to fetch the latest capture result.';
      return;
    }

    setButtonState(paymentActionBtn, {
      label: payment.status === 'payment_failed' ? 'Try Razorpay Again' : 'Pay Securely with Razorpay',
      disabled: !checkoutSession,
    });

    paymentHelperText.textContent = checkoutSession
      ? 'Razorpay works on desktop and mobile web. If payment finishes in another tab or app, come back here and refresh the status.'
      : 'Preparing your secure Razorpay session. If this takes too long, refresh the status once.';
  }

  function renderOrder() {
    if (!order?.bookingReference || !Array.isArray(order.cart) || !order.cart.length) {
      showEmptyState();
      return;
    }

    paymentShell.hidden = false;
    renderStatus();
    renderGatewaySummary();
    renderActionState();

    document.getElementById('paymentBookingReference').textContent = order.bookingReference;
    document.getElementById('paymentPatientName').textContent = order.patient?.name || '-';
    document.getElementById('paymentPatientPhone').textContent = order.patient?.phone || '-';
    document.getElementById('paymentCollectionType').textContent = order.patient?.collectionType || '-';
    document.getElementById('paymentAge').textContent = order.patient?.age || '-';
    document.getElementById('paymentGender').textContent = order.patient?.gender || '-';
    document.getElementById('paymentFastingStatus').textContent = order.patient?.fastingStatus || '-';
    document.getElementById('paymentPreferredSlot').textContent = order.patient?.preferredSlot || '-';
    document.getElementById('paymentPreferredDate').textContent =
      formatDate(order.patient?.preferredDate) || order.patient?.preferredDate || '-';
    document.getElementById('paymentPatientNotes').textContent =
      order.patient?.notes || 'No extra notes shared for this booking.';
    document.getElementById('paymentAmount').textContent = `Rs. ${formatCurrency(order.totals?.payable || 0)}`;
    document.getElementById('paymentNote').textContent = getPaymentRecord(order).note || '-';

    document.getElementById('paymentTestList').innerHTML = order.cart
      .map(
        (item) => `
          <div class="payment-list-item">
            <span>${escapeHtml(item.testName)}</span>
            <strong>Rs. ${formatCurrency(item.payableAmount)}</strong>
          </div>
        `
      )
      .join('');
  }

  function normalizeCheckoutPhone() {
    const digits = normalizePhone(order?.patient?.phone || '');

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

  function extractErrorMessage(error) {
    if (!error) {
      return 'Something went wrong.';
    }

    const rawMessage =
      (typeof error === 'string' && error) ||
      (typeof error.message === 'string' && error.message) ||
      (typeof error.error === 'string' && error.error) ||
      '';

    if (rawMessage.includes('Failed to send a request to the Edge Function')) {
      return 'The Razorpay backend is not deployed in Supabase yet. Deploy the three Edge Functions and then refresh this page.';
    }

    if (rawMessage.includes('FunctionsHttpError')) {
      return 'The Razorpay backend returned an error. Please confirm the Supabase function secrets and deployment.';
    }

    if (typeof error === 'string') {
      return error;
    }

    if (typeof error.message === 'string' && error.message.trim()) {
      return error.message.trim();
    }

    if (typeof error.error === 'string' && error.error.trim()) {
      return error.error.trim();
    }

    return 'Something went wrong.';
  }

  async function copyText(button, value, successLabel) {
    if (!value) {
      return;
    }

    const originalText = button.textContent;

    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
      } else {
        const helperInput = document.createElement('textarea');
        helperInput.value = value;
        document.body.appendChild(helperInput);
        helperInput.select();
        document.execCommand('copy');
        helperInput.remove();
      }

      button.textContent = successLabel;
    } catch (error) {
      console.error('Copy failed:', error);
      button.textContent = 'Copy failed';
    }

    window.setTimeout(() => {
      button.textContent = originalText;
    }, 1800);
  }

  async function fetchRemoteOrder() {
    const rowId = getRowId();

    if (!rowId) {
      return null;
    }

    const { data, error } = await supabase
      .from('bookings')
      .select('id, remarks, status, created_at')
      .eq('id', rowId)
      .maybeSingle();

    if (error || !data?.remarks) {
      return null;
    }

    const remoteOrder = prepareOrderForUi(decodeOrderRemark(data.remarks));
    if (!remoteOrder) {
      return null;
    }

    remoteOrder.bookingRowId = data.id;
    return remoteOrder;
  }

  function applyServerOrder(nextOrder) {
    const preparedOrder = prepareOrderForUi(nextOrder);

    if (!preparedOrder?.bookingReference) {
      return;
    }

    order = preparedOrder;
    saveStoredOrder(order);
    renderOrder();
  }

  async function invokePaymentFunction(functionName, payload) {
    const { data, error } = await supabase.functions.invoke(functionName, {
      body: payload,
    });

    if (error) {
      throw error;
    }

    if (data?.error) {
      throw new Error(String(data.error));
    }

    return data || {};
  }

  async function ensureCheckoutSession() {
    if (checkoutPromise) {
      return checkoutPromise;
    }

    if (!getRowId() || getPaymentRecord(order).status === 'paid') {
      return null;
    }

    checkoutPromise = (async () => {
      const response = await invokePaymentFunction(paymentConfig.createOrderFunction, {
        bookingRowId: getRowId(),
        bookingReference: order.bookingReference,
      });

      if (response.order) {
        applyServerOrder(response.order);
      }

      checkoutSession = response.checkout || null;
      return checkoutSession;
    })();

    renderActionState();

    try {
      return await checkoutPromise;
    } finally {
      checkoutPromise = null;
      renderActionState();
    }
  }

  async function syncPaymentStatus(options) {
    if (!getRowId()) {
      return false;
    }

    try {
      const response = await invokePaymentFunction(paymentConfig.syncOrderFunction, {
        bookingRowId: getRowId(),
        bookingReference: order.bookingReference,
      });

      if (response.order) {
        applyServerOrder(response.order);
      } else {
        const remoteOrder = await fetchRemoteOrder();
        if (remoteOrder) {
          applyServerOrder(remoteOrder);
        }
      }

      if (options?.showFeedback) {
        setSubmitStatus(`Latest status: ${getPaymentStatusLabel(getPaymentRecord(order).status)}.`, 'info');
      }

      return true;
    } catch (error) {
      console.error('Failed to sync payment status:', error);

      if (options?.showFeedback) {
        setSubmitStatus(`Could not refresh the latest payment status. ${extractErrorMessage(error)}`, 'error');
      }

      return false;
    }
  }

  async function handlePaymentSuccess(response) {
    setButtonState(paymentActionBtn, { label: 'Verifying Payment...', disabled: true });
    setSubmitStatus('Payment received. Verifying it securely with Razorpay...', 'info');

    try {
      const verification = await invokePaymentFunction(paymentConfig.verifyPaymentFunction, {
        bookingRowId: getRowId(),
        bookingReference: order.bookingReference,
        razorpayOrderId: response.razorpay_order_id,
        razorpayPaymentId: response.razorpay_payment_id,
        razorpaySignature: response.razorpay_signature,
      });

      if (verification.order) {
        applyServerOrder(verification.order);
      } else {
        await syncPaymentStatus({ showFeedback: false });
      }

      if (getPaymentRecord(order).status === 'paid') {
        setSubmitStatus('Payment verified successfully. Your booking is confirmed for processing.', 'success');
      } else {
        setSubmitStatus(
          'Payment response received. We are waiting for the latest capture status from Razorpay. Refresh once if needed.',
          'info'
        );
      }
    } catch (error) {
      console.error('Failed to verify Razorpay payment:', error);
      setSubmitStatus(
        `Payment was completed, but online verification is still pending. Please refresh the status in a few seconds. ${extractErrorMessage(
          error
        )}`,
        'error'
      );
      await syncPaymentStatus({ showFeedback: false });
    } finally {
      renderActionState();
    }
  }

  async function openCheckout() {
    if (!window.Razorpay) {
      setSubmitStatus('Razorpay Checkout could not load on this device right now. Please refresh the page and retry.', 'error');
      return;
    }

    try {
      const session = (await ensureCheckoutSession()) || checkoutSession;

      if (!session?.key || !session?.orderId) {
        setSubmitStatus('Secure checkout is not ready yet. Please refresh the page and retry.', 'error');
        return;
      }

      const checkout = new window.Razorpay({
        key: session.key,
        amount: session.amount,
        currency: session.currency || 'INR',
        name: session.name || labProfile?.name || 'Ganpati Laboratory',
        description: session.description || `Lab test booking ${order.bookingReference}`,
        order_id: session.orderId,
        notes: session.notes || {},
        prefill: {
          name: order.patient?.name || '',
          contact: normalizeCheckoutPhone(),
          email: session.prefill?.email || labProfile?.email || '',
          ...(session.prefill || {}),
        },
        readonly: {
          contact: Boolean(normalizeCheckoutPhone()),
        },
        retry: {
          enabled: true,
        },
        modal: {
          confirm_close: true,
          ondismiss: () => {
            setSubmitStatus('Checkout closed. If you completed the payment, use Refresh Payment Status once.', 'info');
          },
        },
        theme: {
          color: paymentConfig.checkoutThemeColor || '#0054A6',
        },
        handler: handlePaymentSuccess,
      });

      checkout.on('payment.failed', async (event) => {
        const gatewayError = event?.error || {};
        const failureMessage =
          gatewayError.description || gatewayError.reason || gatewayError.step || 'Razorpay reported that the payment did not complete.';

        const currentPayment = getPaymentRecord(order);
        order.payment = {
          ...currentPayment,
          status: 'payment_failed',
          failureReason: failureMessage,
          failureCode: gatewayError.code || currentPayment.failureCode || '',
          updatedAt: new Date().toISOString(),
        };
        saveStoredOrder(order);
        renderOrder();
        setSubmitStatus(failureMessage, 'error');
      });

      setSubmitStatus('Razorpay Checkout opened. Complete the payment and return here if you want to refresh the status manually.', 'info');
      checkout.open();
    } catch (error) {
      console.error('Failed to open Razorpay checkout:', error);
      setSubmitStatus(`We could not start Razorpay checkout right now. ${extractErrorMessage(error)}`, 'error');
    } finally {
      renderActionState();
    }
  }

  paymentActionBtn?.addEventListener('click', () => {
    openCheckout();
  });

  paymentRefreshBtn?.addEventListener('click', async () => {
    setButtonState(paymentRefreshBtn, { label: 'Refreshing...', disabled: true });

    if (!checkoutSession && getPaymentRecord(order).mode === paymentConfig.provider && getPaymentRecord(order).status !== 'paid') {
      try {
        await ensureCheckoutSession();
      } catch (error) {
        console.error('Failed to rebuild checkout session:', error);
      }
    }

    await syncPaymentStatus({ showFeedback: true });
    setButtonState(paymentRefreshBtn, { disabled: false });
  });

  copyGatewayOrderBtn?.addEventListener('click', () => {
    copyText(copyGatewayOrderBtn, getPaymentRecord(order).razorpayOrderId || '', 'Copied');
  });

  copyGatewayPaymentBtn?.addEventListener('click', () => {
    copyText(copyGatewayPaymentBtn, getPaymentRecord(order).razorpayPaymentId || '', 'Copied');
  });

  (async function init() {
    if ((!order?.bookingReference || !Array.isArray(order.cart) || !order.cart.length) && bookingRowId) {
      const remoteOrder = await fetchRemoteOrder();
      if (remoteOrder) {
        applyServerOrder(remoteOrder);
      }
    }

    if (!order?.bookingReference || !Array.isArray(order.cart) || !order.cart.length) {
      showEmptyState();
      return;
    }

    renderOrder();

    if (!getRowId()) {
      showEmptyState('This booking is missing its online reference. Please return to the cart page and create a fresh booking.');
      return;
    }

    const payment = getPaymentRecord(order);
      if (payment.mode === paymentConfig.provider && payment.status !== 'paid') {
        try {
          await ensureCheckoutSession();
        } catch (error) {
          console.error('Failed to prepare checkout session:', error);
          setSubmitStatus(
            `Razorpay checkout is not ready yet. ${extractErrorMessage(error)}`,
            'error'
          );
        }
      }

    if (getRowId()) {
      window.setInterval(() => {
        syncPaymentStatus({ showFeedback: false });
      }, 25000);
    }
  })();
});
