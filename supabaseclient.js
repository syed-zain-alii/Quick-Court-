import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js/+esm';

const supabaseUrl = 'https://fymgznuxpglsokxiwvoa.supabase.co';
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZ5bWd6bnV4cGdsc29reGl3dm9hIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzg2NTUwOTUsImV4cCI6MjA5NDIzMTA5NX0.KHN3YbyLqDosUJZZOHFD2xsS2s9QMEJjusZCogrSWhI';

export const supabase = createClient(supabaseUrl, supabaseKey);

/* =========================
   SHARED HELPER: escape HTML
   Prevents stored XSS when injecting
   user-provided text via innerHTML.
========================= */
export function escapeHtml(value) {
    if (value === null || value === undefined) return '';
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}