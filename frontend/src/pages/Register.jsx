import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import API from '../services/api'
import AuthLayout from '../components/AuthLayout'
import PasswordInput from '../components/PasswordInput'

function Register() {
  const navigate = useNavigate()

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleRegister = async (e) => {
    e.preventDefault()
    setError('')
    const normalizedName = name.trim()
    const normalizedEmail = email.trim().toLowerCase()
    const normalizedPhone = phone.trim()

    if (normalizedName.length < 2 || normalizedName.length > 100) {
      setError('Name must be between 2 and 100 characters')
      return
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalizedEmail)) {
      setError('Enter a valid email address')
      return
    }
    if (!/^\d{10}$/.test(normalizedPhone)) {
      setError('Phone number must contain exactly 10 digits')
      return
    }
    if (new TextEncoder().encode(password).length > 72) {
      setError('Password cannot exceed 72 bytes')
      return
    }
    if (password.length < 8 || !/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password)) {
      setError('Password must be at least 8 characters and include an uppercase letter, a lowercase letter, and a number')
      return
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match')
      return
    }

    setLoading(true)

    try {
      const response = await API.post('/auth/register', {
        name: normalizedName,
        email: normalizedEmail,
        phone: normalizedPhone,
        password,
      })

      localStorage.setItem('token', response.data.token)
      localStorage.setItem('user', JSON.stringify(response.data.user))

      navigate('/dashboard')
    } catch (err) {
      setError(
        err.response?.data?.message ||
        'Registration failed. Please try again.'
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Sign up as a customer to get started."
      pageClassName="auth-page-register"
      footer={(
        <p>
          Already have an account?{' '}
          <Link to="/login">Sign in</Link>
        </p>
      )}
    >
      <form onSubmit={handleRegister} className="auth-form">
          <Link to="/" className="auth-back-link">
            <span aria-hidden="true">←</span>
            Back to home
          </Link>

          <div>
            <label htmlFor="register-name" className="mb-2 block text-sm font-semibold text-slate-700">
              Full Name
            </label>
            <input
              id="register-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Enter your full name"
              autoComplete="name"
              minLength={2}
              maxLength={100}
              pattern=".*\S.*"
              required
              className="w-full rounded-xl border border-slate-300 px-4 py-3.5 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
            />
          </div>

          <div>
            <label htmlFor="register-email" className="mb-2 block text-sm font-semibold text-slate-700">
              Email Address
            </label>
            <input
              id="register-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Enter your email"
              autoComplete="email"
              maxLength={254}
              required
              className="w-full rounded-xl border border-slate-300 px-4 py-3.5 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
            />
          </div>

          <div>
            <label htmlFor="register-phone" className="mb-2 block text-sm font-semibold text-slate-700">
              Phone Number
            </label>
            <input
              id="register-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
              placeholder="Enter your 10-digit phone number"
              autoComplete="tel"
              inputMode="numeric"
              minLength={10}
              maxLength={10}
              pattern="[0-9]{10}"
              required
              className="w-full rounded-xl border border-slate-300 px-4 py-3.5 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
            />
          </div>

          <div>
            <label htmlFor="register-password" className="mb-2 block text-sm font-semibold text-slate-700">
              Password
            </label>
            <PasswordInput
              id="register-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Create a password"
              autoComplete="new-password"
              minLength={8}
              maxLength={72}
              required
              className="w-full rounded-xl border border-slate-300 px-4 py-3.5 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
            />
            <p className="mt-1.5 text-xs text-slate-500">Use at least 8 characters, including uppercase, lowercase, and a number.</p>
          </div>

          <div>
            <label htmlFor="register-confirm-password" className="mb-2 block text-sm font-semibold text-slate-700">
              Confirm Password
            </label>
            <PasswordInput
              id="register-confirm-password"
              fieldLabel="confirmation password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Confirm your password"
              autoComplete="new-password"
              minLength={8}
              maxLength={72}
              required
              className="w-full rounded-xl border border-slate-300 px-4 py-3.5 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
            />
          </div>

          {error && (
            <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-blue-600 py-3.5 font-semibold text-white transition hover:bg-blue-700 focus:outline-none focus:ring-4 focus:ring-blue-200 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? 'Creating Account...' : 'Create Account'}
          </button>
      </form>
    </AuthLayout>
  )
}

export default Register
