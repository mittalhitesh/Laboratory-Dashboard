(function initGanpatiSiteConfig(window) {
  const SUPABASE_URL = 'https://ltkzbnbflwqjjxmeugiv.supabase.co';
  const SUPABASE_ANON_KEY =
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imx0a3pibmJmbHdxamp4bWV1Z2l2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzI2MDY3OTIsImV4cCI6MjA4ODE4Mjc5Mn0.21lS7wD110M4Ckt-Q7TjbiV4VnNUdeqlTDFI-0Zp_jM';
  const ORDER_REMARK_PREFIX = 'ORDER::';
  const ORDER_STORAGE_PREFIX = 'ganpati-order:';
  const LAST_ORDER_KEY = 'ganpati-last-order';
  const CART_STORAGE_KEY = 'ganpati-cart';
  const PAYMENT_CONFIG = {
    provider: 'razorpay',
    currency: 'INR',
    createOrderFunction: 'razorpay-create-order',
    verifyPaymentFunction: 'razorpay-verify-payment',
    syncOrderFunction: 'razorpay-sync-order',
    checkoutThemeColor: '#0054A6',
  };
  const LAB_PROFILE = {
    name: 'Ganpati Laboratory',
    address: '42, Health Avenue, Sector 17',
    phone: '+91 98765 43210',
    website: 'https://ganpatilab.in',
    email: 'starterhm@gmail.com',
  };

  function createSupabaseClient() {
    if (!window.supabase || typeof window.supabase.createClient !== 'function') {
      throw new Error('Supabase client library is not loaded.');
    }

    return window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  }

  function escapeHtml(value) {
    if (value === null || value === undefined) {
      return '';
    }

    const element = document.createElement('div');
    element.textContent = String(value);
    return element.innerHTML;
  }

  function formatDate(value, options) {
    if (!value) {
      return '';
    }

    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      return '';
    }

    return date.toLocaleDateString(
      'en-IN',
      Object.assign(
        {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        },
        options || {}
      )
    );
  }

  function normalizePhone(value) {
    return String(value || '').replace(/\D/g, '');
  }

  function formatCurrency(value) {
    const amount = Number(value);
    if (!Number.isFinite(amount)) {
      return '';
    }

    const maximumFractionDigits = Number.isInteger(amount) ? 0 : 2;
    return new Intl.NumberFormat('en-IN', { maximumFractionDigits }).format(amount);
  }

  function getReportFileUrl(filePath) {
    if (!filePath) {
      return '#';
    }

    const safePath = String(filePath)
      .split('/')
      .map((segment) => encodeURIComponent(segment))
      .join('/');

    return `${SUPABASE_URL}/storage/v1/object/public/reports/${safePath}`;
  }

  function getReportShareUrl(reportId) {
    if (!reportId) {
      return '#';
    }

    return new URL(`reports.html?report=${encodeURIComponent(reportId)}`, window.location.href).toString();
  }

  function safeJsonParse(value, fallback) {
    if (!value) {
      return fallback ?? null;
    }

    try {
      return JSON.parse(value);
    } catch (error) {
      return fallback ?? null;
    }
  }

  function normalizeTestKey(value) {
    return String(value || '')
      .trim()
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .replace(/[^\w]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }

  function getPayableAmount(test) {
    const originalPrice = Number(test?.price);
    const discountedPrice = Number(test?.discounted_price);

    if (
      Number.isFinite(discountedPrice) &&
      discountedPrice > 0 &&
      (!Number.isFinite(originalPrice) || discountedPrice < originalPrice)
    ) {
      return discountedPrice;
    }

    return Number.isFinite(originalPrice) ? originalPrice : 0;
  }

  function createBookingReference(dateValue) {
    const now = dateValue instanceof Date ? dateValue : new Date();
    const datePart = [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, '0'),
      String(now.getDate()).padStart(2, '0'),
    ].join('');
    const randomPart = Math.random().toString(36).slice(2, 8).toUpperCase();
    return `GL-${datePart}-${randomPart}`;
  }

  function buildPaymentNote(patientName, bookingReference) {
    const trimmedName = String(patientName || '').trim() || 'Patient';
    const trimmedBookingReference = String(bookingReference || '').trim() || 'Pending';
    return `Patient ${trimmedName} | Booking ${trimmedBookingReference}`;
  }

  function mapTestToCartItem(test) {
    const testName = String(test?.test_name || test?.testName || '').trim();
    const testCode = String(test?.test_code || test?.testCode || '').trim();
    const itemKey = String(test?.itemKey || test?.id || testCode || normalizeTestKey(testName)).trim();

    return {
      itemKey,
      test_code: testCode,
      test_name: testName,
      category: String(test?.category || '').trim(),
      price: Number(test?.price) || 0,
      discounted_price:
        test?.discounted_price === null || test?.discounted_price === undefined || test?.discounted_price === ''
          ? null
          : Number(test.discounted_price),
    };
  }

  function normalizeStoredCartItems(items) {
    return (Array.isArray(items) ? items : [])
      .map(mapTestToCartItem)
      .filter((item) => item.itemKey && item.test_name);
  }

  function saveStoredCart(items) {
    if (!window.localStorage) {
      return [];
    }

    const normalizedItems = normalizeStoredCartItems(items);

    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(normalizedItems));
    } catch (error) {
      console.warn('Unable to save cart locally.', error);
    }

    return normalizedItems;
  }

  function loadStoredCart() {
    if (!window.localStorage) {
      return [];
    }

    try {
      return normalizeStoredCartItems(safeJsonParse(window.localStorage.getItem(CART_STORAGE_KEY), []));
    } catch (error) {
      return [];
    }
  }

  function clearStoredCart() {
    if (!window.localStorage) {
      return;
    }

    try {
      window.localStorage.removeItem(CART_STORAGE_KEY);
    } catch (error) {
      console.warn('Unable to clear cart locally.', error);
    }
  }

  function addStoredCartItem(test) {
    const currentCart = loadStoredCart();
    const nextItem = mapTestToCartItem(test);

    if (!nextItem.itemKey) {
      return currentCart;
    }

    const alreadyExists = currentCart.some((item) => item.itemKey === nextItem.itemKey);
    return saveStoredCart(alreadyExists ? currentCart : [...currentCart, nextItem]);
  }

  function removeStoredCartItem(itemKey) {
    const currentCart = loadStoredCart();
    return saveStoredCart(currentCart.filter((item) => item.itemKey !== itemKey));
  }

  function encodeOrderRemark(order) {
    return `${ORDER_REMARK_PREFIX}${JSON.stringify(order)}`;
  }

  function decodeOrderRemark(value) {
    const rawValue = String(value || '');

    if (!rawValue.startsWith(ORDER_REMARK_PREFIX)) {
      return null;
    }

    const parsed = safeJsonParse(rawValue.slice(ORDER_REMARK_PREFIX.length), null);
    if (!parsed || parsed.kind !== 'cart-order') {
      return null;
    }

    return parsed;
  }

  function summarizeCart(cart) {
    return (Array.isArray(cart) ? cart : [])
      .map((item) => String(item?.testName || item?.test_name || '').trim())
      .filter(Boolean)
      .join(', ');
  }

  function createRazorpayPaymentRecord(input) {
    const amount = Number(input?.amount) || 0;
    const patientName = String(input?.patientName || '').trim();
    const bookingReference = String(input?.bookingReference || '').trim();

    return {
      mode: PAYMENT_CONFIG.provider,
      status: 'awaiting_payment',
      amount,
      currency: PAYMENT_CONFIG.currency,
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

  function buildOrderPayload(input) {
    const patient = input?.patient || {};
    const cartItems = normalizeStoredCartItems(input?.cart).map((item) => ({
      itemKey: item.itemKey,
      testCode: item.test_code,
      testName: item.test_name,
      category: item.category,
      originalPrice: Number(item.price) || 0,
      discountedPrice: item.discounted_price === null ? null : Number(item.discounted_price),
      payableAmount: getPayableAmount(item),
    }));

    const payableTotal = cartItems.reduce((total, item) => total + (Number(item.payableAmount) || 0), 0);
    const bookingReference = String(input?.bookingReference || createBookingReference()).trim();
    const patientName = String(patient?.name || '').trim();
    return {
      kind: 'cart-order',
      version: 3,
      source: 'website',
      bookingReference,
      bookingRowId: input?.bookingRowId || null,
      createdAt: new Date().toISOString(),
      patient: {
        name: patientName,
        phone: String(patient?.phone || '').trim(),
        age: String(patient?.age || '').trim(),
        gender: String(patient?.gender || '').trim(),
        collectionType: String(patient?.collectionType || '').trim(),
        fastingStatus: String(patient?.fastingStatus || '').trim(),
        preferredDate: String(patient?.preferredDate || '').trim(),
        preferredSlot: String(patient?.preferredSlot || '').trim(),
        notes: String(patient?.notes || '').trim(),
      },
      cart: cartItems,
      totals: {
        itemCount: cartItems.length,
        payable: payableTotal,
      },
      payment: createRazorpayPaymentRecord({
        amount: payableTotal,
        patientName,
        bookingReference,
      }),
    };
  }

  function getOrderStorageKey(bookingReference) {
    return `${ORDER_STORAGE_PREFIX}${String(bookingReference || '').trim()}`;
  }

  function saveStoredOrder(order) {
    if (!window.localStorage || !order?.bookingReference) {
      return;
    }

    try {
      window.localStorage.setItem(getOrderStorageKey(order.bookingReference), JSON.stringify(order));
      window.localStorage.setItem(LAST_ORDER_KEY, String(order.bookingReference));
    } catch (error) {
      console.warn('Unable to cache the latest order locally.', error);
    }
  }

  function loadStoredOrder(bookingReference) {
    if (!window.localStorage) {
      return null;
    }

    let reference = '';

    try {
      reference = String(bookingReference || window.localStorage.getItem(LAST_ORDER_KEY) || '').trim();
    } catch (error) {
      return null;
    }

    if (!reference) {
      return null;
    }

    try {
      return safeJsonParse(window.localStorage.getItem(getOrderStorageKey(reference)), null);
    } catch (error) {
      return null;
    }
  }

  function getPaymentStatusLabel(status) {
    switch (status) {
      case 'processing':
      case 'verification_pending':
        return 'Payment Processing';
      case 'paid':
        return 'Paid';
      case 'payment_failed':
      case 'payment_issue':
        return 'Payment Failed';
      default:
        return 'Awaiting Payment';
    }
  }

  window.GANPATI_CONFIG = {
    supabaseUrl: SUPABASE_URL,
    orderRemarkPrefix: ORDER_REMARK_PREFIX,
    paymentConfig: PAYMENT_CONFIG,
    labProfile: LAB_PROFILE,
    createSupabaseClient,
    utils: {
      addStoredCartItem,
      buildOrderPayload,
      clearStoredCart,
      createBookingReference,
      createRazorpayPaymentRecord,
      decodeOrderRemark,
      encodeOrderRemark,
      escapeHtml,
      formatCurrency,
      formatDate,
      getPayableAmount,
      getPaymentStatusLabel,
      getReportFileUrl,
      getReportShareUrl,
      loadStoredCart,
      loadStoredOrder,
      mapTestToCartItem,
      normalizePhone,
      normalizeStoredCartItems,
      normalizeTestKey,
      removeStoredCartItem,
      safeJsonParse,
      saveStoredCart,
      saveStoredOrder,
      summarizeCart,
    },
  };
})(window);
