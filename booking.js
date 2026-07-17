import { supabase, escapeHtml } from './supabaseClient.js';

let allBookings = [];

/* =========================
   AUTH CHECK
========================= */
async function getUser() {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
        window.location.href = "login.html";
        return null;
    }
    return user;
}

/* =========================
   LOAD BOOKINGS
========================= */
async function loadBookings() {
    const user = await getUser();
    if (!user) return;

    const container = document.getElementById('bookingsContainer');
    container.innerHTML = '<p>Loading...</p>';

    const { data, error } = await supabase
        .from('bookings')
        .select(`
            id,
            booking_date,
            start_time,
            end_time,
            status,
            court_id,
            courts (
                court_name,
                location,
                price,
                image_url
            )
        `)
        .eq('user_id', user.id)
        .order('booking_date', { ascending: false });

    if (error) {
        console.error(error);
        container.innerHTML = '<p>Failed to load bookings.</p>';
        return;
    }

    if (!data || data.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <p>No bookings found.</p>
                <a href="dashboard.html">Book a Court</a>
            </div>
        `;
        return;
    }

    allBookings = data;
    filterBookings('confirmed');
}

/* =========================
   RENDER BOOKINGS
========================= */
function renderBookings(data) {
    const container = document.getElementById('bookingsContainer');

    if (!data || data.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <p>No bookings in this category.</p>
                <a href="dashboard.html">Book a Court</a>
            </div>
        `;
        return;
    }

    container.innerHTML = '';

    data.forEach(b => {
        const court = b.courts;
        const isPast = new Date(b.booking_date) < new Date();
        const isCancelled = b.status === 'cancelled';

        const card = document.createElement('div');
        card.className = 'court-card';
        card.innerHTML = `
            <img src="${escapeHtml(court?.image_url || '')}" alt="${escapeHtml(court?.court_name || '')}">
            <h3>${escapeHtml(court?.court_name || 'Unknown Court')}</h3>
            <p>${escapeHtml(court?.location || '')}</p>
            <p>PKR ${escapeHtml(court?.price || 0)}/hour</p>
            <hr>
            <p><strong>Date:</strong> ${escapeHtml(b.booking_date)}</p>
            <p><strong>Time:</strong> ${escapeHtml(b.start_time)} - ${escapeHtml(b.end_time)}</p>
            <p style="margin:8px 14px;">
                <span class="status-badge status-${isCancelled ? 'cancelled' : isPast ? 'past' : 'confirmed'}">
                    ${isCancelled ? 'Cancelled' : isPast ? 'Completed' : 'Confirmed'}
                </span>
            </p>
        `;

        if (!isPast && !isCancelled) {
            const btn = document.createElement('button');
            btn.textContent = 'Cancel Booking';
            btn.addEventListener('click', () => cancelBooking(b.id, b.court_id));
            card.appendChild(btn);
        } else {
            const btn = document.createElement('button');
            btn.disabled = true;
            btn.textContent = isCancelled ? 'Cancelled' : 'Completed';
            card.appendChild(btn);
        }

        container.appendChild(card);
    });
}

/* =========================
   FILTER BOOKINGS
========================= */
window.filterBookings = function(type) {
    // update active button
    document.querySelectorAll('.filter-btn').forEach(btn => {
        btn.classList.remove('active');
        if (btn.getAttribute('onclick').includes(type)) {
            btn.classList.add('active');
        }
    });

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    let filtered = allBookings;

    if (type === 'confirmed') {
        filtered = allBookings.filter(b =>
            b.status !== 'cancelled' && new Date(b.booking_date) >= today
        );
    } else if (type === 'cancelled') {
        filtered = allBookings.filter(b => b.status === 'cancelled');
    } else if (type === 'past') {
        filtered = allBookings.filter(b =>
            new Date(b.booking_date) < today && b.status !== 'cancelled'
        );
    }

    renderBookings(filtered);
};

/* =========================
   CANCEL BOOKING
   NOTE: court status ab per-slot overlap check se
   control hoti hai (dekho app.js), isliye yahan
   court.status ko wapas 'Available' set karna zaroori
   nahi — sirf tab karo jab admin ne poore court ko
   is booking ki wajah se manually 'Booked' kiya ho.
========================= */
window.cancelBooking = async function(bookingId, courtId) {
    if (!confirm("Are you sure you want to cancel this booking?")) return;

    const { error } = await supabase
        .from('bookings')
        .update({ status: 'cancelled' })
        .eq('id', bookingId);

    if (error) {
        alert(error.message);
        return;
    }

    alert("Booking cancelled.");
    loadBookings();
};

/* =========================
   LOGOUT
========================= */
document.getElementById('logoutBtn').addEventListener('click', async () => {
    await supabase.auth.signOut();
    window.location.href = 'login.html';
});

/* =========================
   INIT
========================= */
loadBookings();