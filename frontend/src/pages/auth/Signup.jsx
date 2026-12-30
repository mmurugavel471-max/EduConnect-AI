import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/useAuth.js'
import { validateSignupForm } from './signupValidation.js'
import '../../styles/login.css'
import '../../styles/signup.css'

function Signup() {
  const navigate = useNavigate()
  const { signup } = useAuth()
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '', confirmPassword: '', role: 'student' })
  const [showPassword, setShowPassword] = useState(false)
  const [message, setMessage] = useState('')
  const [submitting, setSubmitting] = useState(false)

  function updateField(event) {
    const { name, value } = event.target
    setForm((current) => ({ ...current, [name]: value }))
    if (message) setMessage('')
  }

  async function handleSubmit(event) {
    event.preventDefault()
    const validationError = validateSignupForm(form)
    if (validationError) {
      setMessage(validationError)
      return
    }

    setMessage('')
    setSubmitting(true)
    try {
      await signup({
        name: form.name.trim(),
        email: form.email.trim().toLowerCase(),
        phone: form.phone.trim(),
        password: form.password,
        role: form.role,
      })
      navigate('/login', {
        replace: true,
        state: { registrationSuccess: 'Account created successfully. You can now sign in.' },
      })
    } catch (error) {
      setMessage(error.response?.data?.message || 'Unable to create your account right now. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="login-page signup-page">
      <section className="login-story" aria-labelledby="signup-story-heading">
        <div className="login-story__glow login-story__glow--top" aria-hidden="true" />
        <div className="login-story__glow login-story__glow--bottom" aria-hidden="true" />
        <Link className="edu-brand" to="/login" aria-label="EduConnect AI home">
          <span className="edu-brand__mark" aria-hidden="true">
            <svg viewBox="0 0 36 36" fill="none">
              <path d="M18 4 3.5 11.5 18 19l14.5-7.5L18 4Z" fill="currentColor" />
              <path d="M8 15v8.2c5.8 5 14.2 5 20 0V15l-10 5.2L8 15Z" fill="currentColor" opacity=".78" />
              <path d="M32.5 12v10" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
            </svg>
          </span>
          <span className="edu-brand__name">EduConnect<span> AI</span></span>
        </Link>
        <div className="login-story__copy">
          <span className="login-eyebrow"><span /> YOUR LEARNING, CONNECTED</span>
          <h1 id="signup-story-heading">A brighter way<br />to learn <em>together.</em></h1>
          <p>Create your account and make space for the people and ideas that move you forward.</p>
        </div>
        <div className="learning-art" aria-label="Decorative illustration of connected learning" role="img">
          <div className="learning-art__orbit learning-art__orbit--one" />
          <div className="learning-art__orbit learning-art__orbit--two" />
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

      <section className="login-panel signup-panel" aria-labelledby="signup-heading">
        <div className="login-panel__topline">
          <span>Already have an account?</span>
          <Link className="signup-top-link" to="/login">Sign in</Link>
        </div>
        <div className="login-card signup-card">
          <div className="login-card__intro">
            <span className="login-card__spark" aria-hidden="true">✦</span>
            <p className="login-card__kicker">GET STARTED</p>
            <h2 id="signup-heading">Create your account</h2>
            <p className="login-card__subtitle">Join a community built for your next step.</p>
          </div>

          <form className="login-form signup-form" onSubmit={handleSubmit} noValidate>
            <div className="login-field">
              <label htmlFor="signup-name">Full name</label>
              <input className="form-control login-control signup-control" id="signup-name" name="name" type="text" autoComplete="name" maxLength="100" value={form.name} onChange={updateField} required />
            </div>
            <div className="login-field">
              <label htmlFor="signup-email">Email address</label>
              <input className="form-control login-control signup-control" id="signup-email" name="email" type="email" autoComplete="email" maxLength="150" placeholder="you@example.com" value={form.email} onChange={updateField} required />
            </div>
            <div className="login-field">
              <label htmlFor="signup-phone">Phone number</label>
              <input className="form-control login-control signup-control" id="signup-phone" name="phone" type="tel" autoComplete="tel" maxLength="20" placeholder="+1 555 123 4567" value={form.phone} onChange={updateField} required />
            </div>
            <div className="signup-form__row">
              <div className="login-field">
                <label htmlFor="signup-password">Password</label>
                <div className="login-input-wrap">
                  <input className="form-control login-control signup-control signup-control--password" id="signup-password" name="password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" minLength="8" value={form.password} onChange={updateField} required />
                </div>
              </div>
              <div className="login-field">
                <label htmlFor="signup-confirm-password">Confirm password</label>
                <div className="login-input-wrap">
                  <input className="form-control login-control signup-control signup-control--password" id="signup-confirm-password" name="confirmPassword" type={showPassword ? 'text' : 'password'} autoComplete="new-password" minLength="8" value={form.confirmPassword} onChange={updateField} required />
                  <button className="password-toggle signup-password-toggle" type="button" aria-label={showPassword ? 'Hide passwords' : 'Show passwords'} aria-pressed={showPassword} onClick={() => setShowPassword((visible) => !visible)}>
                    {showPassword ? 'Hide' : 'Show'}
                  </button>
                </div>
              </div>
            </div>
            <small className="login-field__hint signup-hint">Use at least 8 characters.</small>

            <fieldset className="role-picker signup-role-picker">
              <legend>Account type</legend>
              <div className="role-picker__options" role="group" aria-label="Choose account type">
                {['teacher', 'student'].map((role) => (
                  <button
                    className={`role-option${form.role === role ? ' is-selected' : ''}`}
                    type="button"
                    key={role}
                    aria-pressed={form.role === role}
                    onClick={() => setForm((current) => ({ ...current, role }))}
                  >
                    <span className={`role-option__icon role-option__icon--${role}`} aria-hidden="true">{role === 'teacher' ? 'T' : 'S'}</span>
                    {role === 'teacher' ? 'Teacher' : 'Student'}
                  </button>
                ))}
              </div>
            </fieldset>

            {message && <p className="login-message signup-message" role="alert">{message}</p>}
            <button className="btn login-submit signup-submit" type="submit" disabled={submitting}>
              {submitting ? 'Creating account…' : 'Create account'} <span aria-hidden="true">→</span>
            </button>
          </form>
          <p className="signup-switch">Already have an account? <Link to="/login">Sign in</Link></p>
        </div>
        <footer className="login-panel__footer">
          <span>© 2025 EduConnect AI</span>
          <span>Learning looks good on you <span aria-hidden="true">✦</span></span>
        </footer>
      </section>
    </main>
  )
}

export default Signup
