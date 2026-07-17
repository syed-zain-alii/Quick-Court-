import { supabase, escapeHtml } from './supabaseClient.js';

/* =========================
   PAGE DETECTION
========================= */
const page = {
  isLogin: !!document.getElementById('loginForm'),
  isSignup: !!document.getElementById('signupForm'),
  isAdminLogin: !!document.getElementById('adminLoginForm'),
  isUserDashboard: !!document.getElementById('courtsContainer')
};

/* =========================
   ERROR HANDLING
========================= */
function showError(form, message) {
  let error = form.querySelector('.error-message');
  if (!error) {
    error = document.createElement('p');
    error.className = 'error-message';
    form.appendChild(error);
  }
  error.textContent = message;
}

function clearError(form) {
  const error = form.querySelector('.error-message');
  if (error) error.textContent = '';
}

/* =========================
   LOGIN
========================= */
if (page.isLogin) {
  const form = document.getElementById('loginForm');

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearError(form);

    const email = document.getElementById('email').value.trim();
    const password = document.getElementById('password').value;

    const { error } = await supabase.auth.signInWithPassword({ email, password });

    if (error) return showError(form, error.message);

    // role check karo — admin ho toh admin dashboard
    const { data: { user } } = await supabase.auth.getUser();
    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single();

    if (profile?.role === 'admin') {
      window.location.href = 'AdminDashboard.html';
    } else {
      window.location.href = 'dashboard.html';
    }
  });
}

/* =========================
   SIGNUP
   NOTE (SECURITY): admin code ab server-side, Postgres
   trigger (handle_new_user) ke andar verify hota hai —
   secret sirf database ke andar rehta hai, kabhi bhi
   browser/JS bundle mein nahi aata. Client sirf jo code
   user ne type kiya wo signup metadata ke saath bhej
   raha hai; sahi/galat check poora DB side pe hota hai.
   Dekhein: secure_admin_signup.sql

   NOTE (PHONE): phone bhi ab signup metadata mein jaata
   hai, taake handle_new_user trigger use profiles.phone
   mein save kar sake (admin ko booking pe caller ka
   number dikhane ke liye zaroori hai).
========================= */
if (page.isSignup) {
  const form = document.getElementById('signupForm');

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearError(form);

    const username = document.getElementById('username').value.trim();
    const email = document.getElementById('email').value.trim();
    const password = document.getElementById('password').value;
    const phone = document.getElementById('phone')?.value.trim();
    const adminCode = document.getElementById('adminCode')?.value.trim();

    if (password.length < 6) {
      return showError(form, "Password must be at least 6 characters");
    }

    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          username,
          phone: phone || null,
          adminCode: adminCode || null
        }
      }
    });

    if (error) return showError(form, error.message);

    alert("Signup successful!");
    window.location.href = 'login.html';
  });
}

/* =========================
   ADMIN LOGIN
========================= */
if (page.isAdminLogin) {
  const form = document.getElementById('adminLoginForm');

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearError(form);

    const email = document.getElementById('adminEmail').value.trim();
    const password = document.getElementById('adminPassword').value;

    const { error } = await supabase.auth.signInWithPassword({ email, password });

    if (error) return showError(form, error.message);

    const { data: { user } } = await supabase.auth.getUser();

    const { data, error: roleError } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single();

    if (roleError || !data || data.role !== 'admin') {
      await supabase.auth.signOut();
      return showError(form, "Not authorized as admin");
    }

    window.location.href = 'AdminDashboard.html';
  });
}

/* =========================
   USER DASHBOARD
========================= */
if (page.isUserDashboard) {

  let currentUser = null;

  async function init() {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      window.location.href = 'login.html';
      return;
    }
    currentUser = user;

    await loadUserInfo();
    await loadCourts();
    await loadMyBookings();
  }

  async function loadUserInfo() {
    const { data: profile } = await supabase
      .from('profiles')
      .select('username, role')
      .eq('id', currentUser.id)
      .single();

    const welcomeEl = document.getElementById('welcomeMsg');
    const nameEl = document.getElementById('userName');
    const emailEl = document.getElementById('userEmail');
    const roleEl = document.getElementById('userRole');

    if (welcomeEl) welcomeEl.textContent = `Welcome, ${profile?.username || 'User'}!`;
    if (nameEl) nameEl.textContent = `Name: ${profile?.username || '-'}`;
    if (emailEl) emailEl.textContent = `Email: ${currentUser.email}`;
    if (roleEl) roleEl.textContent = `Role: ${profile?.role || '-'}`;
  }

  /* =========================
     LOAD COURTS
     NOTE: court.status ab sirf admin ke "poora court
     disable/maintenance" ke liye hai. Actual slot
     availability booking date/time overlap check se
     decide hoti hai (dekho confirmBookingBtn handler).
  ========================= */
  async function loadCourts() {
    const container = document.getElementById('courtsContainer');

    const { data, error } = await supabase.from('courts').select('*');

    if (error) {
      container.innerHTML = '<p>Failed to load courts.</p>';
      console.error(error);
      return;
    }

    if (!data || data.length === 0) {
      container.innerHTML = '<p>No courts available.</p>';
      return;
    }

    container.innerHTML = '';

    data.forEach(court => {
      const isDisabled = court.status === 'Booked'; // whole-court disabled by admin
      const card = document.createElement('div');
      card.className = 'court-card';
      card.innerHTML = `
        <img src="${escapeHtml(court.image_url || '')}" width="200" alt="${escapeHtml(court.court_name)}">
        <h3>${escapeHtml(court.court_name)}</h3>
        <p>${escapeHtml(court.location)}</p>
        <p>PKR ${escapeHtml(court.price)}/hour</p>
        <p>Status: <strong>${escapeHtml(court.status)}</strong></p>
        <button ${isDisabled ? 'disabled style="opacity:0.5;cursor:not-allowed;"' : ''}>
          ${isDisabled ? 'Unavailable' : 'Book Now'}
        </button>
      `;
      if (!isDisabled) {
        card.querySelector('button').addEventListener('click', () => {
          openBookingModal(court.id, court.court_name);
        });
      }
      container.appendChild(card);
    });
  }

  async function loadMyBookings() {
    const container = document.getElementById('myBookingsContainer');
    if (!container) return;

    const { data, error } = await supabase
      .from('bookings')
      .select(`
        id,
        booking_date,
        start_time,
        end_time,
        status,
        court_id,
        courts ( court_name, location, image_url )
      `)
      .eq('user_id', currentUser.id)
      .order('booking_date', { ascending: false })
      .limit(5);

    if (error) {
      container.innerHTML = '<p>Failed to load bookings.</p>';
      return;
    }

    if (!data || data.length === 0) {
      container.innerHTML = '<p>No bookings yet. Book a court above!</p>';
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
        <img src="${escapeHtml(court?.image_url || '')}" width="200" alt="${escapeHtml(court?.court_name || '')}">
        <h3>${escapeHtml(court?.court_name || 'Court')}</h3>
        <p>${escapeHtml(court?.location || '')}</p>
        <p><strong>Date:</strong> ${escapeHtml(b.booking_date)}</p>
        <p><strong>Time:</strong> ${escapeHtml(b.start_time)} - ${escapeHtml(b.end_time)}</p>
        <p><strong>Status:</strong> ${escapeHtml(b.status)}</p>
      `;

      if (!isPast && !isCancelled) {
        const btn = document.createElement('button');
        btn.textContent = 'Cancel';
        btn.addEventListener('click', () => cancelBooking(b.id, b.court_id));
        card.appendChild(btn);
      } else {
        const em = document.createElement('em');
        em.textContent = isCancelled ? 'Cancelled' : 'Past booking';
        card.appendChild(em);
      }

      container.appendChild(card);
    });
  }

  /* BOOKING MODAL */
  function openBookingModal(courtId, courtName) {
    document.getElementById('modalCourtId').value = courtId;
    document.getElementById('modalCourtName').textContent = `Book: ${courtName}`;
    document.getElementById('bookingDate').min = new Date().toISOString().split('T')[0];
    document.getElementById('modalError').textContent = '';
    document.getElementById('bookingDate').value = '';
    document.getElementById('startTime').value = '';
    document.getElementById('endTime').value = '';
    document.getElementById('bookingModal').style.display = 'block';
  }

  document.getElementById('closeModalBtn').addEventListener('click', () => {
    document.getElementById('bookingModal').style.display = 'none';
  });

  document.getElementById('confirmBookingBtn').addEventListener('click', async () => {
    const courtId = document.getElementById('modalCourtId').value;
    const bookingDate = document.getElementById('bookingDate').value;
    const startTime = document.getElementById('startTime').value;
    const endTime = document.getElementById('endTime').value;
    const modalError = document.getElementById('modalError');
    const confirmBtn = document.getElementById('confirmBookingBtn');

    modalError.textContent = '';

    if (!bookingDate || !startTime || !endTime) {
      modalError.textContent = 'Please fill all fields.';
      return;
    }
    if (startTime >= endTime) {
      modalError.textContent = 'End time must be after start time.';
      return;
    }

    confirmBtn.disabled = true;

    // OVERLAP CHECK: same court, same date, not cancelled,
    // existing_start < new_end AND existing_end > new_start
    const { data: existing, error: overlapError } = await supabase
      .from('bookings')
      .select('start_time, end_time')
      .eq('court_id', courtId)
      .eq('booking_date', bookingDate)
      .neq('status', 'cancelled');

    if (overlapError) {
      modalError.textContent = overlapError.message;
      confirmBtn.disabled = false;
      return;
    }

    const hasOverlap = (existing || []).some(b =>
      startTime < b.end_time && endTime > b.start_time
    );

    if (hasOverlap) {
      modalError.textContent = 'This time slot is already booked. Please choose another time.';
      confirmBtn.disabled = false;
      return;
    }

    const { error } = await supabase.from('bookings').insert([{
      user_id: currentUser.id,
      court_id: courtId,
      booking_date: bookingDate,
      start_time: startTime,
      end_time: endTime,
      status: 'confirmed'
    }]);

    confirmBtn.disabled = false;

    if (error) {
      // Postgres code 23P01 = EXCLUDE constraint violation
      // (DB-level double-booking guard fired, meaning
      // the JS overlap check above missed a race condition)
      if (error.code === '23P01') {
        modalError.textContent = 'This time slot was just booked by someone else. Please choose another time.';
      } else {
        modalError.textContent = error.message;
      }
      return;
    }

    document.getElementById('bookingModal').style.display = 'none';
    alert('Booking confirmed!');
    await loadCourts();
    await loadMyBookings();
  });

  /* CANCEL BOOKING
     NOTE: ab delete() ki jagah status update hoti hai,
     taake booking history/analytics record safe rahe
     (bookings.js ke saath consistent behavior).
  */
  async function cancelBooking(bookingId, courtId) {
    if (!confirm('Cancel this booking?')) return;

    const { error } = await supabase
      .from('bookings')
      .update({ status: 'cancelled' })
      .eq('id', bookingId);

    if (error) { alert(error.message); return; }

    alert('Booking cancelled.');
    await loadCourts();
    await loadMyBookings();
  }

  /* LOGOUT */
  document.getElementById('logoutBtn').addEventListener('click', async () => {
    await supabase.auth.signOut();
    window.location.href = 'login.html';
  });

  // START
  init();
}