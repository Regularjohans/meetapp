/**
 * Wanna Join? Supabase configuration.
 *
 * Leave SUPABASE_URL and SUPABASE_ANON_KEY empty (or as placeholders)
 * to automatically run in local Demo Mode backed by localStorage.
 *
 * Paste your Supabase Project URL and anon key below to enable Live Mode.
 */
export const SUPABASE_URL = 'https://looquulhfwjwferfefbp.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_jSXTYErwJzoelH3NzxTgaw__kZzJ1OP';

const PLACEHOLDERS = new Set([
  '',
  'YOUR_SUPABASE_URL',
  'YOUR_SUPABASE_ANON_KEY',
  'https://your-project.supabase.co',
  'your-anon-key',
]);

/**
 * Returns true only when valid-looking Supabase credentials are configured.
 */
export function isLiveConfigured() {
  const url = String(SUPABASE_URL || '').trim();
  const key = String(SUPABASE_ANON_KEY || '').trim();
  if (PLACEHOLDERS.has(url) || PLACEHOLDERS.has(key)) {
    return false;
  }
  return /^https:\/\/[a-z0-9-]+\.supabase\.co/i.test(url) || url.startsWith('https://');
}

