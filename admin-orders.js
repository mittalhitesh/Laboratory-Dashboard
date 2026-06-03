const { paymentConfig, utils } = window.GANPATI_CONFIG;
const { createRazorpayPaymentRecord, getPaymentStatusLabel } = utils;

let allOrders = [];
let activeOrderModalRowId = '';

function getPaymentRecord(order) {
    return order?.payment || createRazorpayPaymentRecord({
        amount: order?.totals?.payable || 0,
        patientName: order?.patient?.name || '',
        bookingReference: order?.bookingReference || '',
    });
}

function prepareOrderForUi(nextOrder) {
    if (!nextOrder?.bookingReference || !Array.isArray(nextOrder.cart) || !nextOrder.cart.length) {
        return nextOrder || null;
    }

    const fallbackPayment = createRazorpayPaymentRecord({
        amount: nextOrder.totals?.payable || 0,
        patientName: nextOrder.patient?.name || '',
        bookingReference: nextOrder.bookingReference || '',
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

function getPaymentStatusMeta(payment) {
    const currentPayment = payment || {};
    const isLegacy = currentPayment.mode && currentPayment.mode !== paymentConfig.provider;

    switch (currentPayment.status) {
        case 'processing':
            return {
                label: isLegacy ? 'Legacy Review' : 'Payment Processing',
                className: 'status-confirmed',
                detail: isLegacy
                    ? 'Older manual payment awaiting review'
                    : `Gateway: ${currentPayment.gatewayPaymentStatus || currentPayment.gatewayOrderStatus || 'checking'}`,
            };
        case 'paid':
            return {
                label: 'Paid',
                className: 'status-completed',
                detail: currentPayment.method
                    ? `Method: ${currentPayment.method}`
                    : isLegacy
                        ? 'Legacy manual payment'
                        : 'Razorpay verified',
            };
        case 'payment_failed':
            return {
                label: 'Payment Failed',
                className: 'status-cancelled',
                detail: currentPayment.failureReason || 'Checkout was not completed',
            };
        default:
            return {
                label: isLegacy ? 'Legacy Pending' : 'Awaiting Payment',
                className: 'status-pending',
                detail: isLegacy
                    ? 'Older booking before Razorpay'
                    : currentPayment.razorpayOrderId
                        ? `Order: ${currentPayment.gatewayOrderStatus || 'created'}`
                        : 'Razorpay order will be created on checkout',
            };
    }
}

function getTestsPreview(cart) {
    const items = Array.isArray(cart) ? cart : [];
    if (!items.length) {
        return '&mdash;';
    }

    const preview = items.slice(0, 2).map((item) => window.esc(item.testName)).join(', ');
    return items.length > 2 ? `${preview} +${items.length - 2} more` : preview;
}

function truncateId(value) {
    const text = String(value || '').trim();
    if (!text) {
        return '';
    }

    if (text.length <= 22) {
        return text;
    }

    return `${text.slice(0, 10)}...${text.slice(-8)}`;
}

function createLegacyCart(testType) {
    return String(testType || '')
        .split(',')
        .map((item) => String(item || '').trim())
        .filter(Boolean)
        .map((item, index) => ({
            itemKey: `legacy-${index}-${item.toLowerCase().replace(/\s+/g, '-')}`,
            testName: item,
            payableAmount: 0,
        }));
}

function mapLegacyBookingStatusToPaymentStatus(status) {
    switch (String(status || '').toLowerCase()) {
        case 'completed':
            return 'paid';
        case 'cancelled':
            return 'payment_failed';
        case 'confirmed':
            return 'processing';
        default:
            return 'awaiting_payment';
    }
}

function createLegacyOrderFromBooking(booking) {
    const bookingId = String(booking.id || '').trim();
    const bookingStatus = String(booking.status || 'pending').trim();
    const cart = createLegacyCart(booking.test_type);
    const fallbackReference = bookingId ? `BOOK-${bookingId.slice(0, 8).toUpperCase()}` : 'LEGACY-BOOKING';
    const payment = createRazorpayPaymentRecord({
        amount: 0,
        patientName: booking.name || '',
        bookingReference: fallbackReference,
    });

    payment.mode = 'legacy_manual';
    payment.status = mapLegacyBookingStatusToPaymentStatus(bookingStatus);
    payment.note = 'Legacy booking migrated into the orders dashboard.';
    payment.failureReason =
        payment.status === 'payment_failed'
            ? 'Legacy booking marked as cancelled.'
            : '';

    return {
        kind: 'legacy-booking',
        version: 1,
        source: 'legacy-booking',
        bookingReference: fallbackReference,
        bookingRowId: bookingId || null,
        createdAt: booking.created_at || '',
        patient: {
            name: String(booking.name || '').trim(),
            phone: String(booking.phone || '').trim(),
            age: '',
            gender: '',
            collectionType: '',
            fastingStatus: '',
            preferredDate: '',
            preferredSlot: '',
            notes: String(booking.remarks || '').trim(),
        },
        cart,
        totals: {
            itemCount: cart.length,
            payable: 0,
        },
        payment,
    };
}

function mapOrderRow(booking) {
    const decodedOrder = prepareOrderForUi(window.decodeOrderRemark?.(booking.remarks));
    const order = decodedOrder || createLegacyOrderFromBooking(booking);

    return {
        rowId: booking.id,
        createdAt: booking.created_at,
        status: booking.status || 'pending',
        order,
    };
}

async function loadOrders() {
    const { data, error } = await window.sb
        .from('bookings')
        .select('*')
        .order('created_at', { ascending: false });

    if (error) {
        console.error('Error loading orders:', error);
        document.getElementById('ordersBody').innerHTML =
            '<tr><td colspan="9" class="loading-row">Unable to load orders right now.</td></tr>';
        return;
    }

    allOrders = (data || []).map(mapOrderRow).filter(Boolean);
    renderOrders();
    updateOrderStats();
}

function getGatewayCell(entry) {
    const payment = getPaymentRecord(entry.order);

    if (payment.mode !== paymentConfig.provider) {
        return `
            <strong>Legacy Manual</strong><br />
            <small style="color:var(--clr-text-muted)">${window.esc(payment.referenceId || payment.verificationNote || 'Older record')}</small>
        `;
    }

    return `
        <strong>${window.esc(truncateId(payment.razorpayOrderId) || 'Pending')}</strong><br />
        <small style="color:var(--clr-text-muted)">${window.esc(truncateId(payment.razorpayPaymentId) || 'No payment yet')}</small>
    `;
}

function renderOrders() {
    const tbody = document.getElementById('ordersBody');

    if (!allOrders.length) {
        tbody.innerHTML = '<tr><td colspan="9" class="loading-row">No cart orders yet</td></tr>';
        return;
    }

    tbody.innerHTML = allOrders
        .map((entry) => {
            const payment = getPaymentRecord(entry.order);
            const paymentMeta = getPaymentStatusMeta(payment);
            const totalAmount = Number(entry.order.totals?.payable) || 0;
            const gatewaySyncButton =
                payment.mode === paymentConfig.provider
                    ? `<button class="btn-action" type="button" data-sync-order="${entry.rowId}">Sync Razorpay</button>`
                    : '';

            return `
                <tr>
                    <td>
                        <strong>${window.esc(entry.order.bookingReference)}</strong>
                    </td>
                    <td>
                        <strong>${window.esc(entry.order.patient?.name || '')}</strong><br />
                        <small style="color:var(--clr-text-muted)">${window.esc(entry.order.patient?.phone || '')}</small>
                    </td>
                    <td>${getTestsPreview(entry.order.cart)}</td>
                    <td>Rs. ${window.formatCurrency(totalAmount)}</td>
                    <td>
                        <span class="status-badge ${paymentMeta.className}" style="margin-bottom:0.45rem;">${paymentMeta.label}</span><br />
                        <small style="color:var(--clr-text-muted)">${window.esc(paymentMeta.detail)}</small>
                    </td>
                    <td>
                        <select class="status-select" data-order-id="${entry.rowId}" onchange="updateOrderStatus(this)">
                            ${['pending', 'confirmed', 'completed', 'cancelled']
                                .map(
                                    (status) => `
                                        <option value="${status}" ${entry.status === status ? 'selected' : ''}>
                                            ${status.charAt(0).toUpperCase() + status.slice(1)}
                                        </option>
                                    `
                                )
                                .join('')}
                        </select>
                    </td>
                    <td>${getGatewayCell(entry)}</td>
                    <td>${window.formatDate(entry.createdAt)}</td>
                    <td>
                        <div class="table-actions">
                            <button class="btn-action" type="button" data-open-order="${entry.rowId}">View Details</button>
                            ${gatewaySyncButton}
                        </div>
                    </td>
                </tr>
            `;
        })
        .join('');

    tbody.querySelectorAll('[data-open-order]').forEach((button) => {
        button.addEventListener('click', () => {
            openOrderDetails(button.dataset.openOrder);
        });
    });

    tbody.querySelectorAll('[data-sync-order]').forEach((button) => {
        button.addEventListener('click', () => {
            syncOrderPayment(button.dataset.syncOrder, button);
        });
    });
}

function updateOrderStats() {
    const totalOrders = allOrders.length;
    const awaitingCount = allOrders.filter((entry) => getPaymentRecord(entry.order).status === 'awaiting_payment').length;
    const processingCount = allOrders.filter((entry) => getPaymentRecord(entry.order).status === 'processing').length;
    const paidRevenue = allOrders
        .filter((entry) => getPaymentRecord(entry.order).status === 'paid')
        .reduce((total, entry) => total + (Number(entry.order.totals?.payable) || 0), 0);

    document.getElementById('orderStatTotal').textContent = String(totalOrders);
    document.getElementById('orderStatAwaiting').textContent = String(awaitingCount);
    document.getElementById('orderStatPendingVerify').textContent = String(processingCount);
    document.getElementById('orderStatRevenue').textContent = `Rs. ${window.formatCurrency(paidRevenue)}`;
}

function getOrderEntry(rowId) {
    return allOrders.find((entry) => entry.rowId === rowId) || null;
}

window.updateOrderStatus = async function updateOrderStatus(select) {
    const rowId = select.dataset.orderId;
    const status = select.value;

    const { error } = await window.sb.from('bookings').update({ status }).eq('id', rowId);

    if (error) {
        alert(`Failed to update order status: ${error.message}`);
        renderOrders();
        return;
    }

    const orderEntry = getOrderEntry(rowId);
    if (orderEntry) {
        orderEntry.status = status;
    }
};

async function syncOrderPayment(rowId, button) {
    const orderEntry = getOrderEntry(rowId);
    if (!orderEntry || getPaymentRecord(orderEntry.order).mode !== paymentConfig.provider) {
        return;
    }

    const originalText = button?.textContent || 'Sync Razorpay';

    if (button) {
        button.disabled = true;
        button.textContent = 'Syncing...';
    }

    try {
        const { data, error } = await window.sb.functions.invoke(paymentConfig.syncOrderFunction, {
            body: {
                bookingRowId: rowId,
                bookingReference: orderEntry.order.bookingReference,
            },
        });

        if (error) {
            throw error;
        }

        if (data?.error) {
            throw new Error(String(data.error));
        }

        if (data?.order) {
            orderEntry.order = prepareOrderForUi(data.order);
            renderOrders();
            updateOrderStats();

            if (activeOrderModalRowId === rowId) {
                openOrderDetails(rowId);
            }
        }
    } catch (error) {
        console.error('Failed to sync Razorpay order:', error);
        alert(`Failed to sync Razorpay payment: ${error.message || 'Unknown error'}`);
    } finally {
        if (button) {
            button.disabled = false;
            button.textContent = originalText;
        }
    }
}

function renderDetailList(items) {
    return items
        .map(
            (item) => `
                <div class="order-detail-row">
                    <span>${window.esc(item.label)}</span>
                    <strong>${window.esc(item.value || '-')}</strong>
                </div>
            `
        )
        .join('');
}

function openOrderDetails(rowId) {
    const entry = getOrderEntry(rowId);
    if (!entry) {
        return;
    }

    activeOrderModalRowId = rowId;

    const payment = getPaymentRecord(entry.order);
    const paymentMeta = getPaymentStatusMeta(payment);
    const testsMarkup = (entry.order.cart || [])
        .map(
            (item) => `
                <div class="order-test-item">
                    <span>${window.esc(item.testName)}</span>
                    <strong>Rs. ${window.formatCurrency(item.payableAmount)}</strong>
                </div>
            `
        )
        .join('');

    const paymentDetails = payment.mode === paymentConfig.provider
        ? [
            { label: 'Provider', value: 'Razorpay' },
            { label: 'Payment Status', value: paymentMeta.label },
            { label: 'Amount', value: `Rs. ${window.formatCurrency(entry.order.totals?.payable || 0)}` },
            { label: 'Currency', value: payment.currency || 'INR' },
            { label: 'Razorpay Order ID', value: payment.razorpayOrderId || 'Not created yet' },
            { label: 'Razorpay Payment ID', value: payment.razorpayPaymentId || 'Not received yet' },
            { label: 'Gateway Order Status', value: payment.gatewayOrderStatus || 'Not available' },
            { label: 'Gateway Payment Status', value: payment.gatewayPaymentStatus || 'Not available' },
            { label: 'Method', value: payment.method || 'Not available' },
            { label: 'Paid At', value: window.formatDate(payment.paidAt) || payment.paidAt || 'Not paid yet' },
            { label: 'Last Synced', value: window.formatDate(payment.lastSyncedAt) || payment.lastSyncedAt || 'Not synced yet' },
        ]
        : [
            { label: 'Provider', value: 'Legacy Manual' },
            { label: 'Payment Status', value: paymentMeta.label },
            { label: 'Amount', value: `Rs. ${window.formatCurrency(entry.order.totals?.payable || 0)}` },
            { label: 'Legacy Reference', value: payment.referenceId || 'Not available' },
            { label: 'Submitted At', value: window.formatDate(payment.submittedAt) || payment.submittedAt || 'Not available' },
            { label: 'Verified At', value: window.formatDate(payment.verifiedAt) || payment.verifiedAt || 'Not available' },
        ];

    document.getElementById('orderDetailsContent').innerHTML = `
        <div class="order-detail-grid">
            <section class="order-detail-card">
                <h4>Booking Summary</h4>
                ${renderDetailList([
                    { label: 'Booking ID', value: entry.order.bookingReference },
                    { label: 'Order Status', value: entry.status },
                    { label: 'Payment Status', value: getPaymentStatusLabel(payment.status) },
                    { label: 'Created', value: window.formatDate(entry.createdAt) },
                ])}
            </section>

            <section class="order-detail-card">
                <h4>Patient Details</h4>
                ${renderDetailList([
                    { label: 'Name', value: entry.order.patient?.name },
                    { label: 'Phone', value: entry.order.patient?.phone },
                    { label: 'Age', value: entry.order.patient?.age },
                    { label: 'Gender', value: entry.order.patient?.gender },
                    { label: 'Collection', value: entry.order.patient?.collectionType },
                    { label: 'Fasting', value: entry.order.patient?.fastingStatus },
                    { label: 'Preferred Date', value: window.formatDate(entry.order.patient?.preferredDate) || entry.order.patient?.preferredDate },
                    { label: 'Preferred Slot', value: entry.order.patient?.preferredSlot },
                ])}
            </section>
        </div>

        <section class="order-detail-card order-detail-card-full">
            <h4>Tests</h4>
            <div class="order-test-list">${testsMarkup}</div>
        </section>

        <section class="order-detail-card order-detail-card-full">
            <h4>Payment Details</h4>
            <div class="order-note-box">${window.esc(payment.note || '-')}</div>
            ${renderDetailList(paymentDetails)}
        </section>

        <section class="order-detail-card order-detail-card-full">
            <h4>Gateway Notes</h4>
            <p class="order-detail-note">${window.esc(payment.failureReason || 'No payment issue or extra gateway note is stored for this order.')}</p>
        </section>

        <section class="order-detail-card order-detail-card-full">
            <h4>Patient Notes</h4>
            <p class="order-detail-note">${window.esc(entry.order.patient?.notes || 'No extra notes were shared.')}</p>
        </section>
    `;

    document.getElementById('orderDetailsModal').style.display = 'flex';
}

document.getElementById('orderDetailsClose').addEventListener('click', () => {
    activeOrderModalRowId = '';
    document.getElementById('orderDetailsModal').style.display = 'none';
});

document.querySelectorAll('.modal-overlay').forEach((overlay) => {
    overlay.addEventListener('click', (event) => {
        if (event.target === overlay) {
            activeOrderModalRowId = '';
            overlay.style.display = 'none';
        }
    });
});

document.addEventListener('DOMContentLoaded', () => {
    loadOrders();
});
