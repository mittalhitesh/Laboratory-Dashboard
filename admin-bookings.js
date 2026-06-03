// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
//  BOOKINGS LOGIC
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

let allBookings = [];

async function loadBookings() {
    const { data, error } = await window.sb
        .from('bookings')
        .select('*')
        .order('created_at', { ascending: false });

    if (error) {
        console.error('Error loading bookings:', error);
        return;
    }

    allBookings = (data || []).filter(booking => !window.decodeOrderRemark?.(booking.remarks));
    renderBookings();
    updateStats();
}

function renderBookings() {
    const tbody = document.getElementById('bookingsBody');

    if (allBookings.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" class="loading-row">No bookings yet</td></tr>';
        return;
    }

    const testNames = {
        cbc: 'CBC',
        lipid: 'Lipid Profile',
        sugar: 'Blood Sugar',
        thyroid: 'Thyroid',
        'liver-kidney': 'Liver & Kidney',
        'full-body': 'Full Body',
    };

    tbody.innerHTML = allBookings.map(b => `
    <tr>
      <td><strong>${window.esc(b.name)}</strong></td>
      <td>${window.esc(b.phone)}</td>
      <td>${testNames[b.test_type] || window.esc(b.test_type)}</td>
      <td>
        <select class="status-select" data-id="${b.id}" onchange="updateStatus(this)">
          ${['pending', 'confirmed', 'completed', 'cancelled'].map(s =>
        `<option value="${s}" ${b.status === s ? 'selected' : ''}>${s.charAt(0).toUpperCase() + s.slice(1)}</option>`
    ).join('')}
        </select>
      </td>
      <td>
        <span class="remarks-text ${b.remarks ? '' : 'empty'}" title="${window.esc(b.remarks || '')}">${window.esc(b.remarks) || 'No remarks'}</span>
      </td>
      <td>${window.formatDate(b.created_at)}</td>
      <td>
        <button class="btn-action" type="button" data-open-remarks data-booking-id="${b.id}" data-remarks="${window.esc(b.remarks || '')}">Edit Remarks</button>
      </td>
    </tr>
  `).join('');

    tbody.querySelectorAll('[data-open-remarks]').forEach(button => {
        button.addEventListener('click', () => {
            window.openRemarks(button.dataset.bookingId, button.dataset.remarks || '');
        });
    });
}

function updateStats() {
    document.getElementById('statTotal').textContent = allBookings.length;
    document.getElementById('statPending').textContent = allBookings.filter(b => b.status === 'pending').length;
    document.getElementById('statConfirmed').textContent = allBookings.filter(b => b.status === 'confirmed').length;
    document.getElementById('statCompleted').textContent = allBookings.filter(b => b.status === 'completed').length;
}

// â”€â”€â”€ Update Booking Status â”€â”€â”€
window.updateStatus = async function (select) {
    const id = select.dataset.id;
    const status = select.value;

    const { error } = await window.sb
        .from('bookings')
        .update({ status })
        .eq('id', id);

    if (error) {
        alert('Failed to update status: ' + error.message);
        return;
    }

    const booking = allBookings.find(b => b.id === id);
    if (booking) booking.status = status;
    updateStats();
};

// â”€â”€â”€ Remarks Modal â”€â”€â”€
const remarksModal = document.getElementById('remarksModal');
const remarksForm = document.getElementById('remarksForm');

window.openRemarks = function (id, currentRemarks) {
    document.getElementById('remarksBookingId').value = id;
    document.getElementById('remarksText').value = currentRemarks;
    remarksModal.style.display = 'flex';
};

document.getElementById('remarksModalClose').addEventListener('click', () => {
    remarksModal.style.display = 'none';
});

remarksForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('remarksBookingId').value;
    const remarks = document.getElementById('remarksText').value;

    const { error } = await window.sb
        .from('bookings')
        .update({ remarks })
        .eq('id', id);

    if (error) {
        alert('Failed to save remarks: ' + error.message);
        return;
    }

    remarksModal.style.display = 'none';
    loadBookings();
});

// Close modals on overlay click
document.querySelectorAll('.modal-overlay').forEach(overlay => {
    overlay.addEventListener('click', (e) => {
        if (e.target === overlay) overlay.style.display = 'none';
    });
});

// Load on start
document.addEventListener('DOMContentLoaded', () => {
    loadBookings();
});
