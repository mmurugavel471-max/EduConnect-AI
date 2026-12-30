import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/useAuth.js'
import { dashboardPathForRole } from '../../layouts/authRouting.js'
import '../../styles/login.css'

const roles = ['Admin', 'Teacher', 'Student']

function Login() {
  const navigate = useNavigate()
  const location = useLocation()
  const { login } = useAuth()
  const [selectedRole, setSelectedRole] = useState('Student')
  const [showPassword, setShowPassword] = useState(false)
  const [message, setMessage] = useState(location.state?.registrationSuccess || '')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setMessage('')
    setSubmitting(true)
    try {
      const user = await login({ email, password })
      const dashboard = dashboardPathForRole(user.role)
      if (dashboard === '/login') {
        setMessage('This account has an unsupported role.')
        return
      }
      navigate(dashboard, { replace: true })
    } catch (error) {
      setMessage(error.response?.data?.message || 'Unable to sign in right now. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  function handleForgotPassword() {
    setMessage('Password reset will be available when authentication is connected.')
  }

  return (
    <main className="login-page">
      <section className="login-story" aria-labelledby="welcome-heading">
        <div className="login-story__glow login-story__glow--top" aria-hidden="true" />
        <div className="login-story__glow login-story__glow--bottom" aria-hidden="true" />

        <a className="edu-brand" href="#login" aria-label="EduConnect AI home">
          <span className="edu-brand__mark" aria-hidden="true">
            <svg viewBox="0 0 36 36" fill="none">
              <path d="M18 4 3.5 11.5 18 19l14.5-7.5L18 4Z" fill="currentColor" />
              <path d="M8 15v8.2c5.8 5 14.2 5 20 0V15l-10 5.2L8 15Z" fill="currentColor" opacity=".78" />
              <path d="M32.5 12v10" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
            </svg>
          </span>
          <span className="edu-brand__name">EduConnect<span> AI</span></span>
        </a>

        <div className="login-story__copy">
          <span className="login-eyebrow"><span /> YOUR LEARNING, CONNECTED</span>
          <h1 id="welcome-heading">Make room for<br />what comes <em>next.</em></h1>
          <p>One thoughtful space for your classes, your people, and every step forward.</p>
        </div>

        <div className="learning-art" aria-label="Decorative illustration of connected learning" role="img">
          <div className="learning-art__orbit learning-art__orbit--one" />
          <div className="learning-art__orbit learning-art__orbit--two" />
          <div className="learning-art__spark learning-art__spark--one">✦</div>
          <div className="learning-art__spark learning-art__spark--two">✦</div>
          <div className="learning-art__book">
            <div className="learning-art__book-pages"><span /><span /><span /></div>
            <div className="learning-art__book-spine" />
          </div>
          <div className="learning-art__badge learning-art__badge--people">
            <span className="mini-avatars"><i /><i /><i /></span>
            <span><strong>Learn together</strong><small>Every day, a little further</small></span>
          </div>
          <div className="learning-art__badge learning-art__badge--progress">
            <span className="progress-icon">↗</span>
            <span><strong>Keep growing</strong><small>Your next chapter starts here</small></span>
          </div>
          <div className="learning-art__dot learning-art__dot--one" />
          <div className="learning-art__dot learning-art__dot--two" />
        </div>

        <div className="login-story__footer">
          <span>Built for curious minds.</span><span className="login-story__footer-line" /><span>Made for what’s next.</span>
        </div>
      </section>

      <section className="login-panel" id="login" aria-labelledby="login-heading">
        <div className="login-panel__topline">
          <span>Already part of a learning community?</span>
          <span className="login-secure"><span aria-hidden="true">✳</span> A space to grow</span>
        </div>

        <div className="login-card">
          <div className="login-card__intro">
            <span className="login-card__spark" aria-hidden="true">✦</span>
            <p className="login-card__kicker">WELCOME BACK</p>
            <h2 id="login-heading">Sign in to continue</h2>
            <p className="login-card__subtitle">Pick up where your learning left off.</p>
          </div>

          <form className="login-form" onSubmit={handleSubmit}>
            <fieldset className="role-picker">
              <legend>I’m signing in as</legend>
              <div className="role-picker__options" role="group" aria-label="Choose your role">
                {roles.map((role) => (
                  <button
                    className={`role-option${selectedRole === role ? ' is-selected' : ''}`}
                    type="button"
                    key={role}
                    aria-pressed={selectedRole === role}
                    onClick={() => { setSelectedRole(role); setMessage('') }}
                  >
                    <span className={`role-option__icon role-option__icon--${role.toLowerCase()}`} aria-hidden="true">
                      {role === 'Admin' ? 'A' : role === 'Teacher' ? 'T' : 'S'}
                    </span>
                    {role}
                  </button>
                ))}
              </div>
            </fieldset>

            <div className="login-field">
              <label htmlFor="email">Email address</label>
              <div className="login-input-wrap">
                <span className="login-input-icon" aria-hidden="true">
                  <svg viewBox="0 0 20 20" fill="none"><rect x="2.5" y="4" width="15" height="12" rx="2.2" stroke="currentColor" strokeWidth="1.5" /><path d="m3.5 5.5 6.5 5 6.5-5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
                </span>
                <input className="form-control login-control" id="email" name="email" type="email" placeholder="you@example.com" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required />
              </div>
            </div>

            <div className="login-field">
              <div className="login-field__label-row">
                <label htmlFor="password">Password</label>
                <button className="login-text-button" type="button" onClick={handleForgotPassword}>Forgot password?</button>
              </div>
              <div className="login-input-wrap">
                <span className="login-input-icon" aria-hidden="true">
                  <svg viewBox="0 0 20 20" fill="none"><rect x="3.2" y="8.2" width="13.6" height="9" rx="2" stroke="currentColor" strokeWidth="1.5" /><path d="M6.1 8.2V5.9a3.9 3.9 0 0 1 7.8 0v2.3M10 11.3v2.8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
                </span>
                <input className="form-control login-control login-control--password" id="password" name="password" type={showPassword ? 'text' : 'password'} placeholder="Enter your password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} minLength="8" required />
                <button className="password-toggle" type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword} onClick={() => setShowPassword((visible) => !visible)}>
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>
              <small className="login-field__hint">Use at least 8 characters.</small>
            </div>

            <button className="btn login-submit" type="submit" disabled={submitting}>
              {submitting ? 'Signing in…' : 'Sign in'} <span aria-hidden="true">→</span>
            </button>
            {message && <p className="login-message" role="alert">{message}</p>}
          </form>

          <div className="login-card__bottom"><span className="login-card__bottom-icon" aria-hidden="true">✧</span><span>Your learning community is waiting.</span></div>
          <p className="login-switch">Don’t have an account? <Link to="/signup">Create account</Link></p>
        </div>

        <footer className="login-panel__footer">
          <span>© 2025 EduConnect AI</span>
          <span>Learning looks good on you <span aria-hidden="true">✦</span></span>
        </footer>
      </section>
    </main>
  )
}

export default Login
