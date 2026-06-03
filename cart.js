document.addEventListener('DOMContentLoaded', () => {
  if (!window.GANPATI_CONFIG) {
    console.error('Site configuration failed to load.');
    return;
  }

  const { createSupabaseClient, utils } = window.GANPATI_CONFIG;
  const {
    buildOrderPayload,
    clearStoredCart,
    encodeOrderRemark,
    escapeHtml,
    formatCurrency,
    getPayableAmount,
    loadStoredCart,
    mapTestToCartItem,
    normalizePhone,
    removeStoredCartItem,
    saveStoredCart,
    saveStoredOrder,
    summarizeCart,
  } = utils;

  const supabase = createSupabaseClient();

  const navToggle = document.getElementById('navToggle');
  const navLinks = document.getElementById('navLinks');
  const pricingGrid = document.getElementById('pricingGrid');
  const pricingFilters = document.getElementById('pricingFilters');
  const testSearchInput = document.getElementById('testSearchInput');
  const catalogResultCount = document.getElementById('catalogResultCount');
  const contactForm = document.getElementById('contactForm');
  const bookingSubmitBtn = document.getElementById('bookingSubmitBtn');
  const bookingStatus = document.getElementById('bookingStatus');
  const bookingCartItems = document.getElementById('bookingCartItems');
  const bookingCartTotal = document.getElementById('bookingCartTotal');
  const heroCartTotal = document.getElementById('heroCartTotal');
  const cartCountBadge = document.getElementById('cartCountBadge');
  const clearCartBtn = document.getElementById('clearCartBtn');
  const preferredDateInput = document.getElementById('preferredDate');

  let allPrices = [];
  let activeFilter = 'all';
  let searchTerm = '';
  let cart = loadStoredCart();

  function setNavOpen(isOpen) {
    if (!navLinks || !navToggle) {
      return;
    }

    navLinks.classList.toggle('open', isOpen);
    navToggle.classList.toggle('active', isOpen);
    navToggle.setAttribute('aria-expanded', String(isOpen));
  }

  function setBookingStatus(message, state) {
    if (!bookingStatus) {
      return;
    }

    bookingStatus.textContent = message || '';
    bookingStatus.dataset.state = state || '';
  }

  function setButtonState(button, options) {
    if (!button) {
      return;
    }

    const { label, disabled } = options;

    if (!button.dataset.originalLabel) {
      button.dataset.originalLabel = button.innerHTML;
    }

    button.disabled = Boolean(disabled);
    button.setAttribute('aria-busy', String(Boolean(disabled)));

    if (label) {
      button.innerHTML = label;
    } else if (!disabled) {
      button.innerHTML = button.dataset.originalLabel;
    }
  }

  function normalizeText(value) {
    return String(value || '').trim().toLowerCase();
  }

  function formatBookingPhone(value) {
    const digits = normalizePhone(value);

    if (digits.length === 10) {
      return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
    }

    if (digits.length === 12 && digits.startsWith('91')) {
      return `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`;
    }

    return String(value || '').trim();
  }

  function getItemKey(test) {
    return String(test?.id || test?.test_code || test?.itemKey || '').trim();
  }

  function isInCart(itemKey) {
    return cart.some((item) => item.itemKey === itemKey);
  }

  function getCartTotal() {
    return cart.reduce((total, item) => total + getPayableAmount(item), 0);
  }

  function updateCartTotals() {
    const total = getCartTotal();
    const totalLabel = `Rs. ${formatCurrency(total)}`;

    if (bookingCartTotal) {
      bookingCartTotal.textContent = totalLabel;
    }

    if (heroCartTotal) {
      heroCartTotal.textContent = totalLabel;
    }

    if (cartCountBadge) {
      cartCountBadge.textContent = `${cart.length} ${cart.length === 1 ? 'test' : 'tests'}`;
    }

    if (clearCartBtn) {
      clearCartBtn.disabled = !cart.length;
    }
  }

  function persistCart(nextCart) {
    cart = saveStoredCart(nextCart);
    updateCartTotals();
  }

  function renderCart() {
    if (!bookingCartItems) {
      return;
    }

    if (!cart.length) {
      bookingCartItems.innerHTML = `
        <div class="cart-empty">
          <strong>No tests added yet.</strong>
          <span>Search and add tests from the left panel.</span>
        </div>
      `;
      updateCartTotals();
      return;
    }

    bookingCartItems.innerHTML = cart
      .map((item) => {
        const payableAmount = getPayableAmount(item);
        const hasDiscount =
          Number.isFinite(Number(item.price)) &&
          Number.isFinite(Number(item.discounted_price)) &&
          Number(item.discounted_price) > 0 &&
          Number(item.discounted_price) < Number(item.price);

        return `
          <div class="cart-item">
            <div class="cart-item-copy">
              <strong>${escapeHtml(item.test_name)}</strong>
              <span>${escapeHtml(item.category || 'General Test')}</span>
            </div>
            <div class="cart-item-actions">
              <div class="cart-item-price">
                ${hasDiscount ? `<span class="cart-item-original">Rs. ${formatCurrency(item.price)}</span>` : ''}
                <strong>Rs. ${formatCurrency(payableAmount)}</strong>
              </div>
              <button type="button" class="cart-remove-btn" data-remove-cart-item="${escapeHtml(item.itemKey)}">Remove</button>
            </div>
          </div>
        `;
      })
      .join('');

    updateCartTotals();
  }

  function highlightActiveFilter(filter) {
    if (!pricingFilters) {
      return;
    }

    pricingFilters.querySelectorAll('.filter-btn').forEach((button) => {
      button.classList.toggle('active', button.dataset.filter === filter);
    });
  }

  function setPricingMessage(message, state) {
    if (!pricingGrid) {
      return;
    }

    if (catalogResultCount) {
      catalogResultCount.textContent = '0 tests';
    }

    pricingGrid.innerHTML = `
      <div class="pricing-loading${state === 'error' ? ' pricing-loading-error' : ''}">
        ${escapeHtml(message)}
      </div>
    `;
  }

  function renderPriceCard(test) {
    const itemKey = getItemKey(test);
    const originalPrice = Number(test.price);
    const discountedPrice = Number(test.discounted_price);
    const hasDiscount =
      Number.isFinite(originalPrice) &&
      Number.isFinite(discountedPrice) &&
      discountedPrice > 0 &&
      discountedPrice < originalPrice;
    const displayPrice = getPayableAmount(test);
    const inCart = isInCart(itemKey);

    return `
      <article class="price-card price-card-clean">
        <div class="price-card-top">
          <div>
            ${test.category ? `<span class="price-card-tag">${escapeHtml(test.category)}</span>` : ''}
            <h4>${escapeHtml(test.test_name)}</h4>
          </div>
          ${test.offer_text ? `<div class="price-card-offer">${escapeHtml(test.offer_text)}</div>` : ''}
        </div>
        <div class="price-card-bottom">
          <div class="price-amount">
            ${hasDiscount ? `<span class="price-original">Rs. ${formatCurrency(originalPrice)}</span>` : ''}
            <span class="price-current"><span class="rupee">Rs.</span> ${formatCurrency(displayPrice)}</span>
          </div>
          <button type="button" class="btn-book-sm${inCart ? ' is-selected' : ''}" data-cart-toggle="${escapeHtml(itemKey)}">
            ${inCart ? 'Remove' : 'Add to Cart'}
          </button>
        </div>
      </article>
    `;
  }

  function filterByCategory(test) {
    if (activeFilter === 'all') {
      return true;
    }

    if (activeFilter === 'popular') {
      return Boolean(test.is_popular);
    }

    return normalizeText(test.category) === activeFilter;
  }

  function filterBySearch(test) {
    if (!searchTerm) {
      return true;
    }

    const haystack = [
      test.test_name,
      test.test_code,
      test.category,
      test.offer_text,
    ]
      .map(normalizeText)
      .join(' ');

    return haystack.includes(searchTerm);
  }

  function getVisiblePrices() {
    return allPrices.filter((item) => filterByCategory(item) && filterBySearch(item));
  }

  function updateCatalogCount(visibleCount) {
    if (!catalogResultCount) {
      return;
    }

    const totalCount = allPrices.length;
    if (!totalCount) {
      catalogResultCount.textContent = '0 tests';
      return;
    }

    if (visibleCount === totalCount && !searchTerm && activeFilter === 'all') {
      catalogResultCount.textContent = `${totalCount} tests`;
      return;
    }

    catalogResultCount.textContent = `${visibleCount} of ${totalCount} tests`;
  }

  function renderPrices(filter) {
    if (!pricingGrid) {
      return;
    }

    activeFilter = filter || 'all';
    highlightActiveFilter(activeFilter);

    const filteredPrices = getVisiblePrices();
    updateCatalogCount(filteredPrices.length);

    if (!filteredPrices.length) {
      setPricingMessage('No tests match this filter right now.');
      return;
    }

    pricingGrid.innerHTML = filteredPrices.map(renderPriceCard).join('');
  }

  async function loadPrices() {
    setPricingMessage('Loading prices...');

    const { data, error } = await supabase
      .from('test_prices')
      .select('*')
      .eq('is_active', true)
      .order('sort_order');

    if (error) {
      console.error('Failed to load prices:', error);
      setPricingMessage('Unable to load prices right now.', 'error');
      return;
    }

    allPrices = Array.isArray(data) ? data : [];
    renderPrices(activeFilter);
  }

  function syncUi() {
    renderCart();
    renderPrices(activeFilter);
  }

  function toggleCartItem(itemKey) {
    const selectedTest = allPrices.find((item) => getItemKey(item) === itemKey);

    if (!selectedTest) {
      return;
    }

    if (isInCart(itemKey)) {
      persistCart(cart.filter((item) => item.itemKey !== itemKey));
      setBookingStatus(`${selectedTest.test_name} removed from cart.`, 'info');
    } else {
      persistCart([...cart, mapTestToCartItem(selectedTest)]);
      setBookingStatus(`${selectedTest.test_name} added to cart.`, 'success');
    }

    renderPrices(activeFilter);
  }

  function setMinPreferredDate() {
    if (!preferredDateInput) {
      return;
    }

    const today = new Date();
    const offset = today.getTimezoneOffset();
    const localDate = new Date(today.getTime() - offset * 60000).toISOString().split('T')[0];
    preferredDateInput.min = localDate;

    if (!preferredDateInput.value) {
      preferredDateInput.value = localDate;
    }
  }

  if (navToggle && navLinks) {
    navToggle.addEventListener('click', () => {
      setNavOpen(!navLinks.classList.contains('open'));
    });

    navLinks.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', () => setNavOpen(false));
    });

    document.addEventListener('click', (event) => {
      if (!navLinks.classList.contains('open')) {
        return;
      }

      if (navLinks.contains(event.target) || navToggle.contains(event.target)) {
        return;
      }

      setNavOpen(false);
    });
  }

  document.querySelectorAll('a[href^="#"]').forEach((anchor) => {
    const href = anchor.getAttribute('href');
    if (!href || href === '#') {
      return;
    }

    anchor.addEventListener('click', (event) => {
      const target = document.getElementById(href.slice(1));
      if (!target) {
        return;
      }

      event.preventDefault();
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setNavOpen(false);
    });
  });

  pricingFilters?.addEventListener('click', (event) => {
    const button = event.target.closest('.filter-btn');
    if (!button) {
      return;
    }

    renderPrices(button.dataset.filter);
  });

  pricingGrid?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-cart-toggle]');
    if (!button) {
      return;
    }

    toggleCartItem(button.dataset.cartToggle);
  });

  bookingCartItems?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-remove-cart-item]');
    if (!button) {
      return;
    }

    cart = removeStoredCartItem(button.dataset.removeCartItem);
    setBookingStatus('Test removed from cart.', 'info');
    syncUi();
  });

  clearCartBtn?.addEventListener('click', () => {
    clearStoredCart();
    cart = [];
    syncUi();
    setBookingStatus('Cart cleared. Search and add tests to continue.', 'info');
  });

  testSearchInput?.addEventListener('input', (event) => {
    searchTerm = normalizeText(event.target.value);
    renderPrices(activeFilter);
  });

  contactForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    setBookingStatus('', '');

    if (!cart.length) {
      setBookingStatus('Add at least one test to the cart before continuing.', 'error');
      return;
    }

    if (!contactForm.reportValidity()) {
      setBookingStatus('Please complete all required patient details before continuing.', 'error');
      return;
    }

    const formData = new FormData(contactForm);
    const name = String(formData.get('name') || '').trim();
    const phone = String(formData.get('phone') || '').trim();
    const cleanPhone = normalizePhone(phone);
    const age = String(formData.get('patientAge') || '').trim();
    const gender = String(formData.get('patientGender') || '').trim();
    const collectionType = String(formData.get('collectionType') || '').trim();
    const fastingStatus = String(formData.get('fastingStatus') || '').trim();
    const preferredDate = String(formData.get('preferredDate') || '').trim();
    const preferredSlot = String(formData.get('preferredSlot') || '').trim();
    const patientNotes = String(formData.get('patientNotes') || '').trim();

    if (name.length < 2) {
      setBookingStatus('Please enter a valid patient name.', 'error');
      return;
    }

    if (cleanPhone.length < 10) {
      setBookingStatus('Please enter a valid phone number.', 'error');
      return;
    }

    if (!Number.isFinite(Number(age)) || Number(age) <= 0) {
      setBookingStatus('Please enter a valid patient age.', 'error');
      return;
    }

    setButtonState(bookingSubmitBtn, {
      label: `
        <svg width="18" height="18" viewBox="0 0 18 18" fill="none" class="spinner">
          <circle cx="9" cy="9" r="7" stroke="currentColor" stroke-width="2" stroke-dasharray="35" stroke-linecap="round"></circle>
        </svg>
        <span>Creating booking...</span>
      `,
      disabled: true,
    });

    const order = buildOrderPayload({
      cart,
      patient: {
        name,
        phone: formatBookingPhone(phone),
        age,
        gender,
        collectionType,
        fastingStatus,
        preferredDate,
        preferredSlot,
        notes: patientNotes,
      },
    });

    try {
      const { data, error } = await supabase
        .from('bookings')
        .insert({
          name: order.patient.name,
          phone: order.patient.phone,
          test_type: summarizeCart(order.cart),
          status: 'pending',
          remarks: encodeOrderRemark(order),
        })
        .select('id')
        .single();

      if (error) {
        throw error;
      }

      order.bookingRowId = data?.id || null;
      saveStoredOrder(order);

      const paymentUrl = new URL('payment.html', window.location.href);
      paymentUrl.searchParams.set('booking', order.bookingReference);
      if (order.bookingRowId) {
        paymentUrl.searchParams.set('row', order.bookingRowId);
      }

      window.location.href = paymentUrl.toString();
    } catch (error) {
      console.error('Booking failed:', error);
      setBookingStatus('We could not create your booking right now. Please try again.', 'error');
    } finally {
      setButtonState(bookingSubmitBtn, { disabled: false });
    }
  });

  setMinPreferredDate();
  renderCart();
  loadPrices();
});
