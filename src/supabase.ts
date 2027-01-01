import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js'
import { safeMessage } from './errors'

const clean = (value: unknown) => String(value ?? '').trim().replace(/^['"]|['"]$/g, '')
const STORAGE_KEY = 'promptcheck:supabase'

// Public Supabase settings. Build-time values come from VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.
// A user can also save them in Settings; those values live in this browser only and override the build values.
function envConfig() {
  return { url: clean(import.meta.env.VITE_SUPABASE_URL).replace(/\/+$/, ''), anonKey: clean(import.meta.env.VITE_SUPABASE_ANON_KEY) }
}
function storedConfig() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}')
    return { url: clean(parsed?.url).replace(/\/+$/, ''), anonKey: clean(parsed?.anonKey) }
  } catch { return { url: '', anonKey: '' } }
}
const saved = storedConfig()
const env = envConfig()
const url = saved.url || env.url
const anonKey = saved.anonKey || env.anonKey

// Sign-in and cloud sync only run when both public Supabase settings exist.
export const supabaseReady = Boolean(url && anonKey) && /^https?:\/\//i.test(url)
export const supabaseSource: 'env' | 'browser' | 'none' = !supabaseReady ? 'none' : saved.url || saved.anonKey ? 'browser' : 'env'

export function saveSupabaseConfig(nextUrl: string, nextKey: string) {
  const value = { url: clean(nextUrl).replace(/\/+$/, ''), anonKey: clean(nextKey) }
  if (!/^https?:\/\/[^\s/]+/i.test(value.url)) throw new Error('Enter the project URL from Supabase Project Settings, for example https://YOUR-PROJECT.supabase.co')
  if (value.url.includes('/auth/v1')) throw new Error('Use the project URL, not the auth URL. It looks like https://YOUR-PROJECT.supabase.co')
  if (value.anonKey.length < 20) throw new Error('Enter the public anon key from Supabase Project Settings → API.')
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(value)) } catch { throw new Error('This browser blocked site storage, so the settings could not be saved.') }
}

export function clearSupabaseConfig() { try { localStorage.removeItem(STORAGE_KEY) } catch { /* Storage can be blocked. */ } }

const ROUTE_KEY = 'promptcheck:authRoute'
const PENDING_KEY = 'promptcheck:authPending'
const CALLBACK_KEYS = ['code', 'state', 'sb_flow_id', 'error', 'error_code', 'error_description', 'error_uri', 'access_token', 'refresh_token', 'expires_in', 'expires_at', 'token_type', 'provider_token', 'provider_refresh_token', 'type']

let client: SupabaseClient | null = null

export function getSupabase(): SupabaseClient | null {
  if (!supabaseReady) return null
  if (!client) {
    client = createClient(url, anonKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' },
    })
  }
  return client
}

const store = {
  get(key: string) { try { return sessionStorage.getItem(key) || '' } catch { return '' } },
  set(key: string, value: string) { try { sessionStorage.setItem(key, value) } catch { /* Storage can be blocked. */ } },
  remove(key: string) { try { sessionStorage.removeItem(key) } catch { /* Storage can be blocked. */ } },
}

// Plain page URL for the OAuth redirect. Supabase adds its own query parameters, so the hash route is left out and restored after the user returns.
export function authRedirect() {
  store.set(ROUTE_KEY, window.location.hash || '')
  return window.location.origin + window.location.pathname
}

export function restoreAuthRoute() {
  const saved = store.get(ROUTE_KEY)
  store.remove(ROUTE_KEY)
  if (saved.startsWith('#/') && window.location.hash !== saved) window.location.hash = saved
}

// Sign-in result information from the redirect URL and the pending marker set before leaving for Google.
export function authCallbackInfo() {
  let search = new URLSearchParams()
  let hash = new URLSearchParams()
  try {
    search = new URLSearchParams(window.location.search)
    hash = new URLSearchParams(window.location.hash.replace(/^#/, ''))
  } catch { /* Malformed URL parameters are treated as absent. */ }
  const get = (key: string) => (search.get(key) || hash.get(key) || '').trim()
  const description = get('error_description') || get('error')
  const code = get('error_code')
  const error = description ? description + (code ? ' (' + code + ')' : '') : code ? 'Sign-in failed (' + code + ')' : ''
  const hasCode = Boolean(search.get('code'))
  const pendingAt = Number(store.get(PENDING_KEY) || 0)
  const pending = pendingAt > 0 && Date.now() - pendingAt < 15 * 60 * 1000
  return { error, hasCode, pending }
}

// Remove OAuth callback parameters and the pending marker after the result is read.
export function clearAuthCallback() {
  store.remove(PENDING_KEY)
  try {
    const current = new URL(window.location.href)
    CALLBACK_KEYS.forEach(key => current.searchParams.delete(key))
    const hashText = current.hash.replace(/^#/, '')
    const hashParams = new URLSearchParams(hashText)
    if (CALLBACK_KEYS.some(key => hashParams.has(key))) {
      CALLBACK_KEYS.forEach(key => hashParams.delete(key))
      current.hash = hashParams.toString() ? '#' + hashParams.toString() : ''
    }
    const query = current.searchParams.toString()
    const next = current.pathname + (query ? '?' + query : '') + current.hash
    if (next !== window.location.pathname + window.location.search + window.location.hash) window.history.replaceState(window.history.state, '', next)
  } catch { /* Keep the address as it is. */ }
}

export async function signInWithGoogle() {
  const sb = getSupabase()
  if (!sb) throw new Error('Supabase is not configured.')
  store.set(PENDING_KEY, String(Date.now()))
  const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: authRedirect(), queryParams: { prompt: 'select_account' } } })
  if (error) { store.remove(PENDING_KEY); throw new Error(safeMessage(error.message, 'Google sign-in failed. Try again.')) }
}

export async function signInWithEmail(email: string, password: string) {
  const sb = getSupabase()
  if (!sb) throw new Error('Supabase is not configured.')
  const { error } = await sb.auth.signInWithPassword({ email, password })
  if (error) throw new Error(safeMessage(error.message, 'Sign-in failed. Try again.'))
}

// Returns true when a session exists right away, false when the user must confirm the email first.
export async function signUpWithEmail(email: string, password: string) {
  const sb = getSupabase()
  if (!sb) throw new Error('Supabase is not configured.')
  store.set(PENDING_KEY, String(Date.now()))
  const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: authRedirect() } })
  if (error) { store.remove(PENDING_KEY); throw new Error(safeMessage(error.message, 'Sign-up failed. Try again.')) }
  if (!data.session) store.remove(PENDING_KEY)
  return Boolean(data.session)
}

export async function sendResetEmail(email: string) {
  const sb = getSupabase()
  if (!sb) throw new Error('Supabase is not configured.')
  const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: authRedirect() })
  if (error) throw new Error(safeMessage(error.message, 'Could not send the reset email. Try again.'))
}

export async function signOut() {
  const sb = getSupabase()
  if (!sb) return
  const { error } = await sb.auth.signOut()
  if (error) throw new Error(safeMessage(error.message, 'Sign-out failed. Try again.'))
}

export type { Session }
