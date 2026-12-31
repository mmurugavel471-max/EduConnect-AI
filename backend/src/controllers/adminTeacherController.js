import bcrypt from 'bcrypt'
import pool from '../config/db.js'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PHONE_PATTERN = /^\+?[0-9\s().-]{7,20}$/
const TEACHER_FIELDS = 'id, name, email, phone, role, created_at'

function parseId(rawId) {
  const id = Number(rawId)
  return Number.isSafeInteger(id) && id > 0 ? id : null
}

function validateDetails(body, includePassword = false) {
  const { name, email, phone, password } = body ?? {}
  if ([name, email, phone].some((value) => typeof value !== 'string' || !value.trim()) || (includePassword && (typeof password !== 'string' || !password))) {
    return { error: includePassword ? 'Name, email, phone, and password are required.' : 'Name, email, and phone are required.' }
  }
  const value = { name: name.trim(), email: email.trim().toLowerCase(), phone: phone.trim() }
  if (value.name.length > 100) return { error: 'Name must be 100 characters or fewer.' }
  if (value.email.length > 150 || !EMAIL_PATTERN.test(value.email)) return { error: 'A valid email address is required.' }
  const digits = value.phone.replace(/\D/g, '')
  if (!PHONE_PATTERN.test(value.phone) || digits.length < 7 || digits.length > 15) return { error: 'A valid phone number is required.' }
  if (includePassword && password.length < 8) return { error: 'Password must be at least 8 characters long.' }
  return { value: { ...value, ...(includePassword ? { password } : {}) } }
}

export async function listTeachers(request, response) {
  const rawSearch = request.query.search ?? ''
  if (typeof rawSearch !== 'string' || rawSearch.trim().length > 100) return response.status(400).json({ success: false, message: 'Search must be a string of 100 characters or fewer.' })
  const page = request.query.page === undefined ? 1 : Number(request.query.page)
  const limit = request.query.limit === undefined ? 10 : Number(request.query.limit)
  if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(limit) || limit < 1 || limit > 100) return response.status(400).json({ success: false, message: 'Page must be a positive integer and limit must be between 1 and 100.' })
  const offset = (page - 1) * limit
  if (!Number.isSafeInteger(offset)) return response.status(400).json({ success: false, message: 'Requested page is too large.' })
  const search = rawSearch.trim()
  const where = search ? "role = 'teacher' AND (name LIKE ? OR email LIKE ? OR phone LIKE ?)" : "role = 'teacher'"
  const params = search ? [`%${search}%`, `%${search}%`, `%${search}%`] : []
  try {
    const [teachers] = await pool.execute(`SELECT ${TEACHER_FIELDS} FROM users WHERE ${where} ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`, [...params, limit, offset])
    const [counts] = await pool.execute(`SELECT COUNT(*) AS total FROM users WHERE ${where}`, params)
    const total = Number(counts[0].total)
    return response.status(200).json({ success: true, teachers, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } })
  } catch {
    console.error('Could not list teachers.')
    return response.status(500).json({ success: false, message: 'Unable to retrieve teachers right now.' })
  }
}

export async function getTeacher(request, response) {
  const id = parseId(request.params.id)
  if (!id) return response.status(400).json({ success: false, message: 'A valid teacher ID is required.' })
  try {
    const [teachers] = await pool.execute(`SELECT ${TEACHER_FIELDS} FROM users WHERE id = ? AND role = 'teacher' LIMIT 1`, [id])
    if (!teachers[0]) return response.status(404).json({ success: false, message: 'Teacher not found.' })
    return response.status(200).json({ success: true, teacher: teachers[0] })
  } catch {
    console.error('Could not retrieve teacher.')
    return response.status(500).json({ success: false, message: 'Unable to retrieve teacher right now.' })
  }
}

export async function createTeacher(request, response) {
  const validation = validateDetails(request.body, true)
  if (validation.error) return response.status(400).json({ success: false, message: validation.error })
  try {
    const passwordHash = await bcrypt.hash(validation.value.password, 12)
    const [result] = await pool.execute("INSERT INTO users (name, email, phone, password_hash, role) VALUES (?, ?, ?, ?, 'teacher')", [validation.value.name, validation.value.email, validation.value.phone, passwordHash])
    const [teachers] = await pool.execute(`SELECT ${TEACHER_FIELDS} FROM users WHERE id = ? AND role = 'teacher' LIMIT 1`, [result.insertId])
    return response.status(201).json({ success: true, message: 'Teacher created successfully.', teacher: teachers[0] })
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') return response.status(409).json({ success: false, message: 'An account with this email already exists.' })
    console.error('Could not create teacher.')
    return response.status(500).json({ success: false, message: 'Unable to create teacher right now.' })
  }
}

export async function updateTeacher(request, response) {
  const id = parseId(request.params.id)
  if (!id) return response.status(400).json({ success: false, message: 'A valid teacher ID is required.' })
  const validation = validateDetails(request.body)
  if (validation.error) return response.status(400).json({ success: false, message: validation.error })
  try {
    const [result] = await pool.execute("UPDATE users SET name = ?, email = ?, phone = ? WHERE id = ? AND role = 'teacher'", [validation.value.name, validation.value.email, validation.value.phone, id])
    if (!result.affectedRows) {
      const [teachers] = await pool.execute("SELECT id FROM users WHERE id = ? AND role = 'teacher' LIMIT 1", [id])
      if (!teachers.length) return response.status(404).json({ success: false, message: 'Teacher not found.' })
    }
    const [teachers] = await pool.execute(`SELECT ${TEACHER_FIELDS} FROM users WHERE id = ? AND role = 'teacher' LIMIT 1`, [id])
    return response.status(200).json({ success: true, message: 'Teacher updated successfully.', teacher: teachers[0] })
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') return response.status(409).json({ success: false, message: 'An account with this email already exists.' })
    console.error('Could not update teacher.')
    return response.status(500).json({ success: false, message: 'Unable to update teacher right now.' })
  }
}

export async function deleteTeacher(request, response) {
  const id = parseId(request.params.id)
  if (!id) return response.status(400).json({ success: false, message: 'A valid teacher ID is required.' })
  try {
    const [result] = await pool.execute("DELETE FROM users WHERE id = ? AND role = 'teacher'", [id])
    if (!result.affectedRows) return response.status(404).json({ success: false, message: 'Teacher not found.' })
    return response.status(200).json({ success: true, message: 'Teacher deleted successfully.' })
  } catch {
    console.error('Could not delete teacher.')
    return response.status(500).json({ success: false, message: 'Unable to delete teacher right now.' })
  }
}
