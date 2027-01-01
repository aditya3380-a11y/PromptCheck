// Provider errors can carry internal detail, so only known, user-actionable messages are shown.
const KNOWN: [RegExp, string][] = [
  [/invalid login credentials/i, 'Wrong email or password.'],
  [/email not confirmed/i, 'Confirm your email first, then sign in.'],
  [/already (been )?registered/i, 'An account with this email already exists. Sign in instead.'],
  [/password should|weak password/i, 'Choose a stronger password.'],
  [/rate limit|too many requests|security purposes/i, 'Too many attempts. Wait a minute and try again.'],
  [/access_denied|access denied/i, 'Sign-in was cancelled.'],
  [/expired/i, 'That link or code has expired. Try again.'],
  [/failed to fetch|network/i, 'Network problem. Check your connection and try again.'],
]

export function safeMessage(raw: unknown, fallback: string) {
  const text = String(raw ?? '')
  return KNOWN.find(([pattern]) => pattern.test(text))?.[1] ?? fallback
}
