import { io } from 'socket.io-client'

export const MEMBER_TOKEN_KEY = 'domigen-member-token'
export const MEMBER_USER_KEY = 'domigen-member'
export const MEMBER_AUTH_EVENT = 'domigen:member-auth'
export const ACCOUNT_STATUS_EVENT = 'domigen:account-status'
export const BACKEND_ERROR_EVENT = 'domigen:backend-error'

const DEFAULT_PRODUCTION_API_URL = 'https://domigen-backend.onrender.com'
const configured = import.meta.env.VITE_API_URL
  || (import.meta.env.DEV ? 'http://127.0.0.1:4000' : DEFAULT_PRODUCTION_API_URL)

export const API_BASE = String(configured).replace(/\/$/, '')

export function apiUrl(path) {
  const suffix = path.startsWith('/api/') || path === '/api' ? path : `/api${path}`
  return `${API_BASE}${suffix}`
}

function authHeaders(token) {
  return token ? { Authorization: `Bearer ${token}` } : {}
}

export async function apiFetch(path, { token, ...options } = {}) {
  let response
  try {
    response = await fetch(apiUrl(path), {
      ...options,
      cache: options.cache || 'no-store',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders(token),
        ...options.headers,
      },
    })
  } catch {
    const message = 'Unable to reach the server. Check that the backend is running.'
    reportBackendError(message)
    const error = new Error(message)
    error.status = 0
    throw error
  }

  let data = null
  try {
    data = await response.json()
  } catch {
    const message = 'The backend returned an invalid response. Check the API URL.'
    reportBackendError(message)
    const error = new Error(message)
    error.status = response.status
    throw error
  }

  if (!response.ok) {
    const message = data?.message || `Request failed (${response.status}).`
    if (response.status >= 500) reportBackendError(message)
    const error = new Error(message)
    error.status = response.status
    error.code = data?.code || ''
    if (
      error.code === 'ACCOUNT_SUSPENDED'
      || error.code === 'ACCOUNT_DELETED'
      || error.code === 'ACCOUNT_PASSWORD_CHANGED'
    ) {
      window.dispatchEvent(new CustomEvent(ACCOUNT_STATUS_EVENT, {
        detail: { code: error.code, message: error.message },
      }))
    }
    throw error
  }

  return data
}

export function createSocket(auth = {}) {
  return io(API_BASE || window.location.origin, {
    autoConnect: false,
    transports: ['polling', 'websocket'],
    auth,
  })
}

function reportBackendError(message) {
  window.dispatchEvent(new CustomEvent(BACKEND_ERROR_EVENT, { detail: { message } }))
}

function notifyMemberAuth() {
  window.dispatchEvent(new Event(MEMBER_AUTH_EVENT))
}

export function readMemberAuth() {
  try {
    return {
      token: localStorage.getItem(MEMBER_TOKEN_KEY) || '',
      user: JSON.parse(localStorage.getItem(MEMBER_USER_KEY) || 'null'),
    }
  } catch {
    return { token: '', user: null }
  }
}

export function saveMemberAuth({ token, user }) {
  if (token) localStorage.setItem(MEMBER_TOKEN_KEY, token)
  if (user) localStorage.setItem(MEMBER_USER_KEY, JSON.stringify(user))
  notifyMemberAuth()
}

export function clearMemberAuth() {
  localStorage.removeItem(MEMBER_TOKEN_KEY)
  localStorage.removeItem(MEMBER_USER_KEY)
  notifyMemberAuth()
}

export async function signInMember(credentials) {
  const data = await apiFetch('/auth/signin', {
    method: 'POST',
    body: JSON.stringify(credentials),
  })
  saveMemberAuth(data)
  return data
}

export async function signUpMember(details) {
  const data = await apiFetch('/auth/signup', {
    method: 'POST',
    body: JSON.stringify(details),
  })
  // Signup no longer returns a token: save auth only if a server ever does.
  if (data.token) saveMemberAuth(data)
  return data
}

export async function verifyMemberEmail(token) {
  return apiFetch('/auth/verify-email', {
    method: 'POST',
    body: JSON.stringify({ token }),
  })
}

export async function resendVerificationEmail(email) {
  return apiFetch('/auth/resend-verification', {
    method: 'POST',
    body: JSON.stringify({ email }),
  })
}

export async function changeMemberPassword({ currentPassword, newPassword }) {
  const { token } = readMemberAuth()
  const data = await apiFetch('/auth/change-password', {
    method: 'POST',
    token,
    body: JSON.stringify({ currentPassword, newPassword }),
  })
  saveMemberAuth(data)
  return data
}

export async function updateMemberAccount({ username, email }) {
  const { token } = readMemberAuth()
  const data = await apiFetch('/auth/account', {
    method: 'PUT',
    token,
    body: JSON.stringify({ username, email }),
  })
  saveMemberAuth({ token: data.token || token, user: data.user })
  return data
}

export async function listMemberApplications() {
  const { token } = readMemberAuth()
  return apiFetch('/member/applications', { token })
}

export async function listMemberTickets() {
  const { token } = readMemberAuth()
  return apiFetch('/member/tickets', { token })
}

export async function createMemberTicket({ subject, message }) {
  const { token } = readMemberAuth()
  return apiFetch('/member/tickets', {
    method: 'POST',
    token,
    body: JSON.stringify({ subject, message }),
  })
}

export async function replyToMemberTicket(id, body) {
  const { token } = readMemberAuth()
  return apiFetch(`/member/tickets/${encodeURIComponent(id)}/replies`, {
    method: 'POST',
    token,
    body: JSON.stringify({ body }),
  })
}

export async function requestPasswordReset(email) {
  return apiFetch('/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ email }),
  })
}

export async function resetMemberPassword({ token: resetToken, newPassword }) {
  return apiFetch('/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify({ token: resetToken, newPassword }),
  })
}

export async function createFreeOrder(productId) {
  const { token } = readMemberAuth()
  return apiFetch('/payments', {
    method: 'POST',
    token,
    body: JSON.stringify({ productId }),
  })
}

export async function getPaymentConfig() {
  return apiFetch('/payments/config')
}

export async function createCheckoutSession(payload) {
  const { token } = readMemberAuth()
  return apiFetch('/checkout/session', {
    method: 'POST',
    token,
    body: JSON.stringify(payload),
  })
}

export async function getCheckoutSession(sessionId) {
  const { token } = readMemberAuth()
  return apiFetch(`/checkout/session/${encodeURIComponent(sessionId)}`, { token })
}

/** Only returns credentials after the backend confirms a purchase. */
export async function getProductCredentials(productId) {
  const { token } = readMemberAuth()
  return apiFetch(`/member/products/${encodeURIComponent(productId)}/credentials`, { token })
}
