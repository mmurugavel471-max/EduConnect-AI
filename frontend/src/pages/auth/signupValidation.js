const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PHONE_PATTERN = /^\+?[0-9\s().-]{7,20}$/

export function validateSignupForm({ name, email, phone, password, confirmPassword }) {
  if (![name, email, phone, password, confirmPassword].every((value) => value.trim())) {
    return 'Please complete all fields.'
  }
  if (!EMAIL_PATTERN.test(email.trim())) return 'Enter a valid email address.'
  const phoneDigits = phone.replace(/\D/g, '')
  if (!PHONE_PATTERN.test(phone.trim()) || phoneDigits.length < 7 || phoneDigits.length > 15) {
    return 'Enter a valid phone number.'
  }
  if (password.length < 8) return 'Password must be at least 8 characters long.'
  if (password !== confirmPassword) return 'Passwords do not match.'
  return ''
}
