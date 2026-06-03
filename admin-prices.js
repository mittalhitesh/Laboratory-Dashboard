// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
//  PRICES LOGIC
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

let allPrices = [];

async function loadPrices() {
    const { data, error } = await window.sb
        .from('test_prices')
        .select('*')
        .order('sort_order', { ascending: true });

    if (error) {
        console.error('Error loading prices:', error);
        return;
    }

    allPrices = data || [];
    renderPrices();
}

function renderPrices() {
    const tbody = document.getElementById('pricesBody');

    if (allPrices.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" class="loading-row">No prices added yet</td></tr>';
        return;
    }

    tbody.innerHTML = allPrices.map(t => `
    <tr>
      <td><strong>${window.esc(t.test_name)}</strong><br/><small style="color:var(--clr-text-muted)">${window.esc(t.test_code)}</small></td>
      <td><span class="status-badge" style="background:var(--clr-surface-2);color:var(--clr-text-muted)">${window.esc(t.category)}</span></td>
      <td>Rs. ${t.price}</td>
      <td>${t.discounted_price ? `Rs. ${t.discounted_price}` : '&mdash;'}</td>
      <td>${t.offer_text ? `<span style="color:var(--clr-primary)">${window.esc(t.offer_text)}</span>` : '&mdash;'}
          ${t.is_popular ? ' Popular' : ''}</td>
      <td>
        <label style="display:flex;align-items:center;cursor:pointer;gap:0.5rem;font-size:0.8rem">
          <input type="checkbox" ${t.is_active ? 'checked' : ''} onchange="togglePriceStatus('${t.id}', this.checked)">
          ${t.is_active ? 'Active' : 'Hidden'}
        </label>
      </td>
      <td>
        <button class="btn-action" onclick="openPriceModal('${t.id}')">Edit</button>
        <button class="btn-action danger" onclick="deletePrice('${t.id}')">Delete</button>
      </td>
    </tr>
  `).join('');
}

// â”€â”€â”€ Price Status Toggle â”€â”€â”€
window.togglePriceStatus = async function (id, isActive) {
    const { error } = await window.sb.from('test_prices').update({ is_active: isActive }).eq('id', id);
    if (error) {
        alert('Failed to update status: ' + error.message);
        loadPrices(); // revert UI if failed
    }
};

// â”€â”€â”€ Delete Price â”€â”€â”€
window.deletePrice = async function (id) {
    if (!confirm('Are you sure you want to delete this test?')) return;
    const { error } = await window.sb.from('test_prices').delete().eq('id', id);
    if (error) alert('Failed to delete: ' + error.message);
    else loadPrices();
};

// â”€â”€â”€ Price Modal (Add/Edit) â”€â”€â”€
const priceModal = document.getElementById('priceModal');
const priceForm = document.getElementById('priceForm');

document.getElementById('addPriceBtn').addEventListener('click', () => {
    document.getElementById('priceModalTitle').textContent = 'Add New Test';
    priceForm.reset();
    document.getElementById('priceId').value = '';
    priceModal.style.display = 'flex';
});

document.getElementById('priceModalClose').addEventListener('click', () => {
    priceModal.style.display = 'none';
});

window.openPriceModal = function (id) {
    const test = allPrices.find(t => t.id === id);
    if (!test) return;

    document.getElementById('priceModalTitle').textContent = 'Edit Test';
    document.getElementById('priceId').value = test.id;
    document.getElementById('priceName').value = test.test_name;
    document.getElementById('priceCode').value = test.test_code;
    document.getElementById('priceCategory').value = test.category;
    document.getElementById('priceOriginal').value = test.price;
    document.getElementById('priceDiscounted').value = test.discounted_price || '';
    document.getElementById('priceOffer').value = test.offer_text || '';
    document.getElementById('pricePopular').checked = test.is_popular;

    priceModal.style.display = 'flex';
};

priceForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = priceForm.querySelector('button[type="submit"]');
    btn.disabled = true;
    btn.textContent = 'Saving...';

    const id = document.getElementById('priceId').value;
    const testData = {
        test_name: document.getElementById('priceName').value,
        test_code: document.getElementById('priceCode').value,
        category: document.getElementById('priceCategory').value,
        price: parseFloat(document.getElementById('priceOriginal').value),
        discounted_price: document.getElementById('priceDiscounted').value ? parseFloat(document.getElementById('priceDiscounted').value) : null,
        offer_text: document.getElementById('priceOffer').value,
        is_popular: document.getElementById('pricePopular').checked
    };

    let error;
    if (id) {
        // Update
        const res = await window.sb.from('test_prices').update(testData).eq('id', id);
        error = res.error;
    } else {
        // Insert
        // Get max sort_order
        const maxSort = allPrices.length > 0 ? Math.max(...allPrices.map(p => p.sort_order || 0)) : 0;
        testData.sort_order = maxSort + 1;

        const res = await window.sb.from('test_prices').insert(testData);
        error = res.error;
    }

    if (error) {
        alert('Failed to save test: ' + error.message);
    } else {
        priceModal.style.display = 'none';
        loadPrices();
    }

    btn.disabled = false;
    btn.textContent = 'Save Test';
});

// Close modals on overlay click
document.querySelectorAll('.modal-overlay').forEach(overlay => {
    overlay.addEventListener('click', (e) => {
        if (e.target === overlay) overlay.style.display = 'none';
    });
});

// Load on start
document.addEventListener('DOMContentLoaded', () => {
    loadPrices();
});
