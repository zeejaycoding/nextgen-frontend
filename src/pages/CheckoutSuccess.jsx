import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import CredentialsModal from '../components/CredentialsModal'
import { useMember } from '../context/MemberContext'
import { getCheckoutSession, getProductCredentials } from '../lib/api'

export default function CheckoutSuccess() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { token, user } = useMember()
  const sessionId = params.get('session_id') || ''
  const [popup, setPopup] = useState(null)

  useEffect(() => {
    if (!sessionId || !token) {
      setPopup({ error: 'Missing checkout session. Please contact support.' })
      return undefined
    }

    let active = true
    let timer

    // Stripe has already finished the payment before it redirects here. These
    // silent retries only cover the short delay while Stripe settles the
    // session; no "Checking Stripe" screen is shown to the buyer.
    const confirm = async (attempt = 0) => {
      try {
        const data = await getCheckoutSession(sessionId)
        if (!active) return

        if (!data.paid && attempt < 8) {
          timer = setTimeout(() => confirm(attempt + 1), 1000)
          return
        }

        if (!data.paid) {
          setPopup({ error: 'Payment was not completed. Please contact support.' })
          return
        }

        let result
        try {
          result = await getProductCredentials(data.productId)
        } catch {
          result = { credentials: {}, loadFailed: true }
        }
        if (!active) return

        setPopup({
          ...result,
          recipient: result?.recipient || user?.email || '',
        })
      } catch (error) {
        if (active) setPopup({ error: error.message || 'Unable to confirm this order.' })
      }
    }

    confirm()

    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [sessionId, token])

  const closePopup = () => navigate('/users/software')

  // Keep the original waiting screen while Stripe's payment is being read.
  // The receipt itself is not shown; a successful check goes straight to the
  // credentials popup.
  if (!popup) {
    return (
      <div className="checkout-result">
        <div className="checkout-result-card checkout-result-card--loading">
          <div className="checkout-result-icon checkout-waiting-icon" aria-hidden="true">↻</div>
          <h1 className="checkout-result-title">Checking Stripe</h1>
          <p className="checkout-result-message">Confirming your payment. Please wait…</p>
        </div>
      </div>
    )
  }

  if (popup.error) {
    return (
      <div className="fmt-container fmt-page checkout-result">
        <p className="fmt-alert fmt-alert-error">{popup.error}</p>
        <Link to="/shop" className="fmt-btn">Back to Shop</Link>
      </div>
    )
  }

  return <CredentialsModal data={popup} onClose={closePopup} />
}
