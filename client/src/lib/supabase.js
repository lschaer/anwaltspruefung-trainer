import { createClient } from '@supabase/supabase-js';

// Öffentliche Werte (URL + Publishable Key) – dürfen im Frontend stehen; geschützt wird über Login + RLS.
const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

export const supabaseConfigured = Boolean(url && key);

// Einladungs- bzw. Reset-Link erkennen, bevor der Client den URL-Hash entfernt
const linkType = new URLSearchParams(window.location.hash.slice(1)).get('type');
export const needsPasswordFromLink = linkType === 'invite' || linkType === 'recovery';

export const supabase = supabaseConfigured
  ? createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } })
  : null;
