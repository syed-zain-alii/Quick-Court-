import { supabase, escapeHtml } from './supabaseClient.js';

/* =========================
   ADMIN GUARD
========================= */
async function adminGuard() {
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    window.location.href = "admin-login.html";
    return null;
  }

  const { data, error } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single();

  if (error || !data || data.role !== 'admin') {
    await supabase.auth.signOut();
    window.location.href = "login.html";
    return null;
  }

  return user;
}

/* =========================
   LOAD COURTS (ADMIN VIEW)
   NOTE: sirf isi admin ke apne courts fetch honge
   (owner_id = current admin), taake koi aur admin
   ke courts yahan na dikhein aur unhe edit/delete
   na kiya ja sake.
========================= */
let currentAdminId = null;

async function loadCourts() {
  const container = document.getElementById('courtsContainer');

  const { data, error } = await supabase
    .from('courts')
    .select('*')
    .eq('owner_id', currentAdminId);

  if (error) {
    console.error(error);
    container.innerHTML = '<p>Failed to load courts.</p>';
    return;
  }

  if (!data || data.length === 0) {
    container.innerHTML = '<p>No courts found.</p>';
    return;
  }

  container.innerHTML = '';

  data.forEach(court => {
    const card = document.createElement('div');
    card.className = 'court-card';
    card.innerHTML = `
      <img src="${escapeHtml(court.image_url || '')}" width="200" alt="${escapeHtml(court.court_name)}" />
      <h3>${escapeHtml(court.court_name)}</h3>
      <p>${escapeHtml(court.location)}</p>
      <p>PKR ${escapeHtml(court.price)}/hour</p>
      <p>Status: ${escapeHtml(court.status)}</p>
    `;

    const editBtn = document.createElement('button');
    editBtn.textContent = 'Edit';
    editBtn.addEventListener('click', () => editCourt(court.id));

    const deleteBtn = document.createElement('button');
    deleteBtn.textContent = 'Delete';
    deleteBtn.addEventListener('click', () => deleteCourt(court.id));

    card.appendChild(editBtn);
    card.appendChild(deleteBtn);
    container.appendChild(card);
  });
}

/* =========================
   LOAD BOOKINGS (ADMIN VIEW)
   NOTE: RLS policy "Admin can view bookings for own
   courts" + "Admin can view profiles of their bookers"
   ye guarantee karti hain ke admin sirf apne courts ki
   bookings, aur sirf unhi users ka naam/phone dekh
   sakta hai jinhone uska court book kiya ho.
========================= */
async function loadBookings() {
  const container = document.getElementById('adminBookingsContainer');
  if (!container) return;

  container.innerHTML = '<p>Loading bookings...</p>';

  const { data, error } = await supabase
    .from('bookings')
    .select(`
      id,
      booking_date,
      start_time,
      end_time,
      status,
      court_id,
      courts ( court_name, location ),
      profiles ( username, phone )
    `)
    .order('booking_date', { ascending: false })
    .order('start_time', { ascending: true });

  if (error) {
    console.error(error);
    container.innerHTML = '<p>Failed to load bookings.</p>';
    return;
  }

  if (!data || data.length === 0) {
    container.innerHTML = '<p>No bookings yet for your courts.</p>';
    return;
  }

  container.innerHTML = '';

  data.forEach(b => {
    const court = b.courts;
    const booker = b.profiles;
    const isCancelled = b.status === 'cancelled';

    const card = document.createElement('div');
    card.className = 'court-card';
    card.innerHTML = `
      <h3>${escapeHtml(court?.court_name || 'Unknown Court')}</h3>
      <p>${escapeHtml(court?.location || '')}</p>
      <hr>
      <p><strong>Booked by:</strong> ${escapeHtml(booker?.username || 'Unknown')}</p>
      <p><strong>Phone:</strong> ${escapeHtml(booker?.phone || 'Not provided')}</p>
      <p><strong>Date:</strong> ${escapeHtml(b.booking_date)}</p>
      <p><strong>Time:</strong> ${escapeHtml(b.start_time)} - ${escapeHtml(b.end_time)}</p>
      <p><strong>Status:</strong> ${escapeHtml(isCancelled ? 'Cancelled' : 'Confirmed')}</p>
    `;

    container.appendChild(card);
  });
}

/* =========================
   ADD / UPDATE COURT
========================= */
async function initCourtForm() {
  const courtForm = document.getElementById('courtForm');
  const submitBtn = document.getElementById('submitBtn');

  courtForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    const court_name = document.getElementById('court_name').value.trim();
    const location = document.getElementById('location').value.trim();
    const price = document.getElementById('price').value.trim();
    const status = document.getElementById('status').value;
    const sport_id = document.getElementById('sport_id').value;
    const imageInput = document.getElementById('image');
    const file = imageInput.files[0];

    const editingId = document.getElementById('court_id').value;

    let imageUrl = editingId ? null : '';

    /* Upload Image */
    if (file) {
      const fileName = `${Date.now()}-${file.name}`;

      const { error: uploadError } = await supabase.storage
        .from('courts-images')
        .upload(fileName, file);

      if (!uploadError) {
        const { data } = supabase.storage
          .from('courts-images')
          .getPublicUrl(fileName);

        imageUrl = data.publicUrl;
      } else {
        console.error("Image upload failed:", uploadError.message);
      }
    }

    if (editingId) {

      const updateData = { court_name, location, price, status, sport_id: parseInt(sport_id) };
      if (imageUrl) updateData.image_url = imageUrl;

      const { error } = await supabase
        .from('courts')
        .update(updateData)
        .eq('id', editingId);

      if (error) {
        alert(error.message);
        return;
      }

      alert("Court updated!");

      document.getElementById('court_id').value = '';
      submitBtn.textContent = 'Save Court';

    } else {

      const { error } = await supabase.from('courts').insert([{
        court_name,
        location,
        price,
        status,
        sport_id: parseInt(sport_id),
        image_url: imageUrl,
        owner_id: currentAdminId
      }]);

      if (error) {
        alert(error.message);
        return;
      }

      alert("Court added!");
    }

    courtForm.reset();
    loadCourts();
  });
}

/* =========================
   DELETE COURT
========================= */
async function deleteCourt(id) {
  if (!confirm("Delete this court?")) return;

  const { error } = await supabase.from('courts').delete().eq('id', id);

  if (error) {
    alert(error.message);
    return;
  }

  loadCourts();
}

/* =========================
   EDIT COURT
========================= */
async function editCourt(id) {
  const { data, error } = await supabase
    .from('courts')
    .select('*')
    .eq('id', id)
    .single();

  if (error || !data) {
    alert("Failed to load court data");
    return;
  }

  document.getElementById('court_name').value = data.court_name;
  document.getElementById('location').value = data.location;
  document.getElementById('price').value = data.price;
  document.getElementById('status').value = data.status;

  document.getElementById('court_id').value = id;

  document.getElementById('submitBtn').textContent = 'Update Court';

  document.getElementById('courtForm').scrollIntoView({ behavior: 'smooth' });
}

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
document.addEventListener("DOMContentLoaded", async () => {
  const user = await adminGuard();
  if (!user) return;

  currentAdminId = user.id;

  const emailEl = document.getElementById('adminEmail');
  if (emailEl) emailEl.textContent = `Logged in as: ${user.email}`;

  await loadCourts();
  await loadBookings();
  await initCourtForm();
});