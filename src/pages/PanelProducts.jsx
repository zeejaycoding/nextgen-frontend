import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import PanelShell from '../components/PanelShell'
import { CredentialField } from '../components/CredentialsModal'
import { useMember } from '../context/MemberContext'
import { getProductCredentials, listMemberApplications } from '../lib/api'

function displayDate(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    const parts = String(value).slice(0, 10).split('-')
    return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : String(value)
  }
  const day = String(date.getUTCDate()).padStart(2, '0')
  const month = String(date.getUTCMonth() + 1).padStart(2, '0')
  return `${day}/${month}/${date.getUTCFullYear()}`
}

function ProductCredentials({ credentials, loadFailed }) {
  const fields = credentials || {}
  const hasCredentials = Object.values(fields).some(Boolean)

  if (!hasCredentials) {
    return (
      <p className="credentials-empty">
        {loadFailed
          ? 'We could not load the credentials for this product. Please contact support.'
          : 'No credentials have been set for this product yet. Please contact support.'}
      </p>
    )
  }

  // Separate email values are optional; fall back to the account ones.
  const emailLogin = fields.emailLogin || fields.accountLogin || ''
  const emailPassword = fields.emailPassword || fields.accountPassword || ''

  return (
    <div className="panel-product-creds">
      <div className="panel-product-creds-block">
        <h4>Account details</h4>
        <div className="credentials-box">
          <CredentialField label="login" value={fields.accountLogin || ''} />
          <CredentialField label="password" value={fields.accountPassword || ''} />
        </div>
      </div>

      <div className="panel-product-creds-block">
        <h4>email details:</h4>
        <div className="credentials-box">
          <CredentialField label="provider url" value={fields.emailProvider || ''} />
          <CredentialField label="login" value={emailLogin} />
          <CredentialField label="password" value={emailPassword} />
        </div>
      </div>
    </div>
  )
}

export default function PanelProducts() {
  const navigate = useNavigate()
  const { token } = useMember()
  const [state, setState] = useState('loading')
  const [error, setError] = useState('')
  const [items, setItems] = useState([])

  useEffect(() => {
    if (!token) navigate('/signin', { replace: true })
  }, [token, navigate])

  useEffect(() => {
    if (!token) return undefined
    let active = true

    async function load() {
      try {
        const payments = await listMemberApplications()
        if (!active) return

        // One card per product even when it was bought more than once.
        const seen = new Set()
        const purchases = []
        for (const payment of Array.isArray(payments) ? payments : []) {
          const key = String(payment.productId || payment.product || '')
          if (!key || seen.has(key)) continue
          seen.add(key)
          purchases.push(payment)
        }

        const withCredentials = await Promise.all(
          purchases.map(async (payment) => {
            const key = payment.productId || payment.product
            try {
              const result = await getProductCredentials(key)
              return { ...payment, credentials: result.credentials || {} }
            } catch {
              return { ...payment, credentials: {}, loadFailed: true }
            }
          }),
        )

        if (!active) return
        setItems(withCredentials)
        setState('ready')
      } catch (err) {
        if (!active) return
        setError(err.message || 'Unable to load your products right now.')
        setState('error')
      }
    }

    load()

    return () => {
      active = false
    }
  }, [token])

  return (
    <PanelShell active="products" title="My Products" subtitle="Your purchases and delivery credentials.">
      {state === 'loading' && (
        <div className="fmt-notification-empty">Loading your products…</div>
      )}

      {state === 'error' && (
        <p className="fmt-alert fmt-alert-error">{error}</p>
      )}

      {state === 'ready' && items.length === 0 && (
        <div className="fmt-notification-empty">You have not purchased any products yet.</div>
      )}

      {state === 'ready' && items.length > 0 && (
        <div className="panel-products">
          {items.map((item) => (
            <article className="panel-product" key={item.productId || item.product}>
              <header className="panel-product-head">
                <h3>{item.product || 'Product'}</h3>
                <p className="panel-product-meta">
                  {displayDate(item.date || item.createdAt)}
                  {' · '}
                  {Number(item.amount) === 0 ? 'FREE' : `$${Number(item.amount || 0).toFixed(2)}`}
                  {' · '}
                  {item.status || 'Completed'}
                </p>
              </header>

              <ProductCredentials
                credentials={item.credentials}
                loadFailed={item.loadFailed}
              />
            </article>
          ))}
        </div>
      )}
    </PanelShell>
  )
}
