import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'

function CopyIcon({ copied }) {
  return copied ? (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="m9 16.2-4.2-4.2 1.4-1.4L9 13.4l7.8-7.8 1.4 1.4L9 16.2Z" />
    </svg>
  ) : (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M16 1H4a2 2 0 0 0-2 2v14h2V3h12V1Zm3 4H8a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2Zm0 16H8V7h11v14Z" />
    </svg>
  )
}

export function CredentialField({ label, value }) {
  const [copied, setCopied] = useState(false)
  const timer = useRef(null)

  useEffect(() => () => clearTimeout(timer.current), [])

  const copy = async () => {
    if (!value) return
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value)
      } else {
        // Insecure origins have no navigator.clipboard; use a temporary field.
        const input = document.createElement('textarea')
        input.value = value
        input.setAttribute('readonly', '')
        input.style.position = 'fixed'
        input.style.opacity = '0'
        document.body.appendChild(input)
        input.select()
        document.execCommand('copy')
        document.body.removeChild(input)
      }
      setCopied(true)
      clearTimeout(timer.current)
      timer.current = setTimeout(() => setCopied(false), 1600)
    } catch {
      setCopied(false)
    }
  }

  return (
    <div className="credential-field">
      <span className="credential-label">{label}</span>
      <div className="credential-value-row">
        <span className="credential-value">{value}</span>
        <button
          type="button"
          className={`credential-copy${copied ? ' credential-copy--done' : ''}`}
          onClick={copy}
          disabled={!value}
          aria-label={`Copy ${label}`}
          title={copied ? 'Copied' : 'Copy'}
        >
          <CopyIcon copied={copied} />
        </button>
      </div>
    </div>
  )
}

export default function CredentialsModal({ data, onClose }) {
  const navigate = useNavigate()
  const credentials = data?.credentials || {}
  const recipient = data?.recipient || ''
  const hasCredentials = Object.values(credentials).some(Boolean)
  // The email login/password are the same as the account ones unless the
  // admin saved different values for them.
  const emailLogin = credentials.emailLogin || credentials.accountLogin || ''
  const emailPassword = credentials.emailPassword || credentials.accountPassword || ''

  useEffect(() => {
    const handleKey = (event) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', handleKey)
    document.body.classList.add('modal-open')

    return () => {
      document.removeEventListener('keydown', handleKey)
      document.body.classList.remove('modal-open')
    }
  }, [onClose])

  const continueToOrder = () => {
    onClose()
    navigate('/users/software')
  }

  return (
    <div
      className="modal-backdrop credentials-backdrop"
      onMouseDown={(event) => {
        // The free-checkout flow can nest this dialog; a backdrop click here
        // must not also close the checkout dialog behind it.
        event.stopPropagation()
        onClose()
      }}
    >
      <div
        className="credentials-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="credentials-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <h2 id="credentials-title" className="credentials-title">here is your account!</h2>
        {recipient && <p className="credentials-recipient">{recipient}</p>}

        {hasCredentials ? (
          <>
            <section className="credentials-section">
              <h3>Account details</h3>
              <div className="credentials-box">
                <CredentialField label="login" value={credentials.accountLogin || ''} />
                <CredentialField label="password" value={credentials.accountPassword || ''} />
              </div>
            </section>

            <hr className="credentials-divider" />

            <section className="credentials-section">
              <h3>email details:</h3>
              <div className="credentials-box">
                <CredentialField label="provider url" value={credentials.emailProvider || ''} />
                <CredentialField label="login" value={emailLogin} />
                <CredentialField label="password" value={emailPassword} />
              </div>
            </section>
          </>
        ) : (
          <p className="credentials-empty">
            {data?.loadFailed
              ? 'We could not load your credentials. Please contact support.'
              : 'No credentials have been set for this product yet. Please contact support.'}
          </p>
        )}

        <div className="credentials-footer">
          <button type="button" className="btn btn-primary credentials-continue" onClick={continueToOrder}>
            continue to order page
          </button>
        </div>
      </div>
    </div>
  )
}
