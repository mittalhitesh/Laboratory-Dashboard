document.addEventListener('DOMContentLoaded', () => {
  if (!window.GANPATI_CONFIG) {
    console.error('Site configuration failed to load.');
    return;
  }

  const { createSupabaseClient, utils } = window.GANPATI_CONFIG;
  const {
    addStoredCartItem,
    escapeHtml,
    formatCurrency,
    getPayableAmount,
    loadStoredCart,
    removeStoredCartItem,
  } = utils;

  const supabase = createSupabaseClient();

  const navbar = document.getElementById('navbar');
  const navToggle = document.getElementById('navToggle');
  const navLinks = document.getElementById('navLinks');
  const pricingGrid = document.getElementById('pricingGrid');
  const pricingFilters = document.getElementById('pricingFilters');
  const navCartCount = document.getElementById('navCartCount');
  const heroCartCount = document.getElementById('heroCartCount');
  const homeDiscoveryCartCount = document.getElementById('homeDiscoveryCartCount');
  const heroSearchForm = document.getElementById('heroSearchForm');
  const heroTestSearch = document.getElementById('heroTestSearch');
  const homeSearchForm = document.getElementById('homeSearchForm');
  const homeTestSearch = document.getElementById('homeTestSearch');
  const homeTestResultCount = document.getElementById('homeTestResultCount');
  const heroQuickTags = document.getElementById('heroQuickTags');

  const prefersReducedMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let allPrices = [];
  let activeFilter = 'all';
  let searchTerm = '';
  let cart = loadStoredCart();

  function normalizeText(value) {
    return String(value || '').trim().toLowerCase();
  }

  function syncSearchInputs() {
    if (heroTestSearch && heroTestSearch.value !== searchTerm) {
      heroTestSearch.value = searchTerm;
    }

    if (homeTestSearch && homeTestSearch.value !== searchTerm) {
      homeTestSearch.value = searchTerm;
    }
  }

  function setNavOpen(isOpen) {
    if (!navLinks || !navToggle) {
      return;
    }

    navLinks.classList.toggle('open', isOpen);
    navToggle.classList.toggle('active', isOpen);
    navToggle.setAttribute('aria-expanded', String(isOpen));
  }

  function updateCartBadges() {
    const cartCount = cart.length;

    if (navCartCount) {
      navCartCount.textContent = String(cartCount);
    }

    if (heroCartCount) {
      heroCartCount.textContent = `${cartCount} ${cartCount === 1 ? 'test selected' : 'tests selected'}`;
    }

    if (homeDiscoveryCartCount) {
      homeDiscoveryCartCount.textContent = `${cartCount} ${cartCount === 1 ? 'test' : 'tests'}`;
    }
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

    if (homeTestResultCount) {
      homeTestResultCount.textContent = '0 tests';
    }

    pricingGrid.innerHTML = `
      <div class="pricing-loading${state === 'error' ? ' pricing-loading-error' : ''}">
        ${escapeHtml(message)}
      </div>
    `;
  }

  function getItemKey(test) {
    return String(test?.id || test?.test_code || '').trim();
  }

  function isInCart(itemKey) {
    return cart.some((item) => item.itemKey === itemKey);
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
    const categoryLabel = String(test.category || 'General Test').trim();

    return `
      <article class="price-card price-card-portal">
        <div class="price-card-head">
          <span class="price-card-tag">${escapeHtml(categoryLabel)}</span>
          ${test.offer_text ? `<div class="price-card-offer">${escapeHtml(test.offer_text)}</div>` : ''}
        </div>
        <h4>${escapeHtml(test.test_name)}</h4>
        <p class="price-card-note">${escapeHtml(test.test_code || 'Laboratory panel')}</p>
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
    const normalizedSearch = normalizeText(searchTerm);

    if (!normalizedSearch) {
      return true;
    }

    const haystack = [test.test_name, test.test_code, test.category, test.offer_text]
      .map(normalizeText)
      .join(' ');

    return haystack.includes(normalizedSearch);
  }

  function getVisiblePrices() {
    return allPrices.filter((item) => filterByCategory(item) && filterBySearch(item));
  }

  function updateResultCount(visibleCount) {
    if (!homeTestResultCount) {
      return;
    }

    const totalCount = allPrices.length;

    if (!totalCount) {
      homeTestResultCount.textContent = '0 tests';
      return;
    }

    if (visibleCount === totalCount && !String(searchTerm || '').trim() && activeFilter === 'all') {
      homeTestResultCount.textContent = `${totalCount} tests`;
      return;
    }

    homeTestResultCount.textContent = `${visibleCount} of ${totalCount} tests`;
  }

  function renderHeroQuickTags() {
    if (!heroQuickTags) {
      return;
    }

    const preferredTags = allPrices.filter((item) => item.is_popular).slice(0, 6);

    if (!preferredTags.length) {
      heroQuickTags.innerHTML = '';
      return;
    }

    heroQuickTags.innerHTML = preferredTags
      .map(
        (item) => `
          <button type="button" class="hero-chip-btn" data-test-query="${escapeHtml(String(item.test_name || ''))}">
            ${escapeHtml(String(item.test_name || ''))}
          </button>
        `
      )
      .join('');
  }

  function renderPrices(filter) {
    if (!pricingGrid) {
      return;
    }

    activeFilter = filter || 'all';
    highlightActiveFilter(activeFilter);
    syncSearchInputs();

    const filteredPrices = getVisiblePrices();
    updateResultCount(filteredPrices.length);

    if (!filteredPrices.length) {
      setPricingMessage('No tests match this search right now.');
      return;
    }

    pricingGrid.innerHTML = filteredPrices.map(renderPriceCard).join('');
  }

  async function loadPrices() {
    if (!pricingGrid) {
      return;
    }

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
    renderHeroQuickTags();
    renderPrices(activeFilter);
  }

  function toggleCartItem(itemKey) {
    const selectedTest = allPrices.find((item) => getItemKey(item) === itemKey);

    if (!selectedTest) {
      return;
    }

    if (isInCart(itemKey)) {
      cart = removeStoredCartItem(itemKey);
    } else {
      cart = addStoredCartItem(selectedTest);
    }

    updateCartBadges();
    renderPrices(activeFilter);
  }

  function applySearch(term, options) {
    searchTerm = String(term || '').trim();
    renderPrices(activeFilter);

    if (options?.scrollToResults) {
      const target = document.getElementById('tests');
      target?.scrollIntoView({
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
        block: 'start',
      });
    }
  }

  function animateCounter(element, targetValue) {
    if (!element) {
      return;
    }

    const renderValue = (value) => {
      element.textContent = targetValue >= 1000 ? value.toLocaleString('en-IN') : String(value);
    };

    if (prefersReducedMotion) {
      renderValue(targetValue);
      return;
    }

    const duration = 1600;
    const startTime = performance.now();

    const tick = (now) => {
      const progress = Math.min((now - startTime) / duration, 1);
      const easedProgress = 1 - Math.pow(1 - progress, 4);
      const currentValue = Math.round(targetValue * easedProgress);
      renderValue(currentValue);

      if (progress < 1) {
        window.requestAnimationFrame(tick);
      }
    };

    window.requestAnimationFrame(tick);
  }

  if (navbar) {
    const syncNavbarState = () => {
      navbar.classList.toggle('scrolled', window.scrollY > 40);
    };

    window.addEventListener('scroll', syncNavbarState, { passive: true });
    syncNavbarState();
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

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        setNavOpen(false);
      }
    });
  }

  document.querySelectorAll('a[href^="#"]').forEach((anchor) => {
    const href = anchor.getAttribute('href');

    if (!href || href === '#') {
      return;
    }

    anchor.addEventListener('click', (event) => {
      const targetId = href.slice(1);
      const target = document.getElementById(targetId);

      if (!target) {
        return;
      }

      event.preventDefault();
      target.scrollIntoView({
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
        block: 'start',
      });
      setNavOpen(false);
    });
  });

  const revealElements = Array.from(document.querySelectorAll('[data-aos]'));
  if (revealElements.length) {
    if (prefersReducedMotion || !('IntersectionObserver' in window)) {
      revealElements.forEach((element) => element.classList.add('visible'));
    } else {
      const revealObserver = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (!entry.isIntersecting) {
              return;
            }

            const siblings = entry.target.parentElement
              ? Array.from(entry.target.parentElement.children).filter((element) => element.hasAttribute('data-aos'))
              : [entry.target];
            const delay = siblings.indexOf(entry.target) * 70;

            window.setTimeout(() => {
              entry.target.classList.add('visible');
            }, delay);

            revealObserver.unobserve(entry.target);
          });
        },
        {
          threshold: 0.12,
          rootMargin: '0px 0px -48px 0px',
        }
      );

      revealElements.forEach((element) => revealObserver.observe(element));
    }
  }

  const counterElements = Array.from(document.querySelectorAll('.stat-num[data-count]'));
  if (counterElements.length) {
    if (prefersReducedMotion || !('IntersectionObserver' in window)) {
      counterElements.forEach((element) => animateCounter(element, Number.parseInt(element.dataset.count || '0', 10)));
    } else {
      const counterObserver = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (!entry.isIntersecting) {
              return;
            }

            const targetValue = Number.parseInt(entry.target.dataset.count || '0', 10);
            animateCounter(entry.target, targetValue);
            counterObserver.unobserve(entry.target);
          });
        },
        { threshold: 0.45 }
      );

      counterElements.forEach((element) => counterObserver.observe(element));
    }
  }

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

  heroSearchForm?.addEventListener('submit', (event) => {
    event.preventDefault();
    applySearch(heroTestSearch?.value || '', { scrollToResults: true });
  });

  homeSearchForm?.addEventListener('submit', (event) => {
    event.preventDefault();
    applySearch(homeTestSearch?.value || '', { scrollToResults: false });
  });

  homeTestSearch?.addEventListener('input', (event) => {
    applySearch(event.target.value || '', { scrollToResults: false });
  });

  document.addEventListener('click', (event) => {
    const shortcut = event.target.closest('[data-test-query], [data-test-filter]');
    if (!shortcut) {
      return;
    }

    const shortcutFilter = shortcut.dataset.testFilter;
    const shortcutQuery = shortcut.dataset.testQuery || '';

    if (shortcutFilter) {
      activeFilter = shortcutFilter;
    } else {
      activeFilter = 'all';
    }

    applySearch(shortcutQuery, { scrollToResults: true });
  });

  cart = loadStoredCart();
  updateCartBadges();
  syncSearchInputs();
  loadPrices();
});
