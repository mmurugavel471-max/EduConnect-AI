import bcrypt from 'bcrypt'
import pool from '../config/db.js'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PHONE_PATTERN = /^\+?[0-9\s().-]{7,20}$/
const BCRYPT_ROUNDS = 12
const STUDENT_FIELDS = 'id, name, email, phone, role, created_at'

function parseId(rawId) {
  const id = Number(rawId)
  return Number.isSafeInteger(id) && id > 0 ? id : null
}

function validateStudentDetails(body, { includePassword = false } = {}) {
  const { name, email, phone, password } = body ?? {}
  const values = includePassword ? [name, email, phone, password] : [name, email, phone]
  if (values.some((value) => typeof value !== 'string' || !value.trim())) {
    return { error: includePassword ? 'Name, email, phone, and password are required.' : 'Name, email, and phone are required.' }
  }

  const normalized = { name: name.trim(), email: email.trim().toLowerCase(), phone: phone.trim() }
  if (normalized.name.length > 100) return { error: 'Name must be 100 characters or fewer.' }
  if (normalized.email.length > 150 || !EMAIL_PATTERN.test(normalized.email)) return { error: 'A valid email address is required.' }
  const phoneDigits = normalized.phone.replace(/\D/g, '')
  if (!PHONE_PATTERN.test(normalized.phone) || phoneDigits.length < 7 || phoneDigits.length > 15) {
    return { error: 'A valid phone number is required.' }
  }
  if (includePassword && password.length < 8) return { error: 'Password must be at least 8 characters long.' }

  return { value: { ...normalized, ...(includePassword ? { password } : {}) } }
}

function parsePagination(query) {
  const page = query.page === undefined ? 1 : Number(query.page)
  const limit = query.limit === undefined ? 10 : Number(query.limit)
  if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(limit) || limit < 1 || limit > 100) {
    return { error: 'Page must be a positive integer and limit must be between 1 and 100.' }
  }
  const offset = (page - 1) * limit
  if (!Number.isSafeInteger(offset)) return { error: 'Requested page is too large.' }
  return { page, limit, offset }
}

export async function listStudents(request, response) {
  const pagination = parsePagination(request.query)
  if (pagination.error) return response.status(400).json({ success: false, message: pagination.error })

  const rawSearch = request.query.search ?? ''
  if (typeof rawSearch !== 'string') {
    return response.status(400).json({ success: false, message: 'Search must be a string.' })
  }
  const search = rawSearch.trim()
  if (search.length > 100) return response.status(400).json({ success: false, message: 'Search must be 100 characters or fewer.' })

  try {
    const where = search
      ? "role = 'student' AND (name LIKE ? OR email LIKE ? OR phone LIKE ?)"
      : "role = 'student'"
    const searchParams = search ? [`%${search}%`, `%${search}%`, `%${search}%`] : []
    const [students] = await pool.execute(
      `SELECT ${STUDENT_FIELDS} FROM users WHERE ${where} ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`,
      [...searchParams, pagination.limit, pagination.offset],
    )
    const [countRows] = await pool.execute(
      `SELECT COUNT(*) AS total FROM users WHERE ${where}`,
      searchParams,
    )
    const total = Number(countRows[0].total)

    return response.status(200).json({
      success: true,
      students,
      pagination: { page: pagination.page, limit: pagination.limit, total, totalPages: Math.ceil(total / pagination.limit) },
    })
  } catch {
    console.error('Could not list students.')
    return response.status(500).json({ success: false, message: 'Unable to retrieve students right now.' })
  }
}

export async function getStudent(request, response) {
  const id = parseId(request.params.id)
  if (!id) return response.status(400).json({ success: false, message: 'A valid student ID is required.' })

  try {
    const [students] = await pool.execute(
      `SELECT ${STUDENT_FIELDS} FROM users WHERE id = ? AND role = 'student' LIMIT 1`,
      [id],
    )
    if (!students[0]) return response.status(404).json({ success: false, message: 'Student not found.' })
    return response.status(200).json({ success: true, student: students[0] })
  } catch {
    console.error('Could not retrieve student.')
    return response.status(500).json({ success: false, message: 'Unable to retrieve student right now.' })
  }
}

export async function createStudent(request, response) {
  const validation = validateStudentDetails(request.body, { includePassword: true })
  if (validation.error) return response.status(400).json({ success: false, message: validation.error })

  try {
    const [existing] = await pool.execute('SELECT id FROM users WHERE email = ? LIMIT 1', [validation.value.email])
    if (existing.length) return response.status(409).json({ success: false, message: 'An account with this email already exists.' })

    const passwordHash = await bcrypt.hash(validation.value.password, BCRYPT_ROUNDS)
    const [result] = await pool.execute(
      "INSERT INTO users (name, email, phone, password_hash, role) VALUES (?, ?, ?, ?, 'student')",
      [validation.value.name, validation.value.email, validation.value.phone, passwordHash],
    )
    const [students] = await pool.execute(`SELECT ${STUDENT_FIELDS} FROM users WHERE id = ? LIMIT 1`, [result.insertId])
    return response.status(201).json({ success: true, message: 'Student created successfully.', student: students[0] })
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') return response.status(409).json({ success: false, message: 'An account with this email already exists.' })
    console.error('Could not create student.')
    return response.status(500).json({ success: false, message: 'Unable to create student right now.' })
  }
}

export async function updateStudent(request, response) {
  const id = parseId(request.params.id)
  if (!id) return response.status(400).json({ success: false, message: 'A valid student ID is required.' })
  const validation = validateStudentDetails(request.body)
  if (validation.error) return response.status(400).json({ success: false, message: validation.error })

  try {
    const [existingStudent] = await pool.execute("SELECT id FROM users WHERE id = ? AND role = 'student' LIMIT 1", [id])
    if (!existingStudent.length) return response.status(404).json({ success: false, message: 'Student not found.' })

    const [existingEmail] = await pool.execute(
      'SELECT id FROM users WHERE email = ? AND id <> ? LIMIT 1',
      [validation.value.email, id],
    )
    if (existingEmail.length) return response.status(409).json({ success: false, message: 'An account with this email already exists.' })

    await pool.execute(
      "UPDATE users SET name = ?, email = ?, phone = ? WHERE id = ? AND role = 'student'",
      [validation.value.name, validation.value.email, validation.value.phone, id],
    )
    const [students] = await pool.execute(`SELECT ${STUDENT_FIELDS} FROM users WHERE id = ? AND role = 'student' LIMIT 1`, [id])
    return response.status(200).json({ success: true, message: 'Student updated successfully.', student: students[0] })
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') return response.status(409).json({ success: false, message: 'An account with this email already exists.' })
    console.error('Could not update student.')
    return response.status(500).json({ success: false, message: 'Unable to update student right now.' })
  }
}

export async function deleteStudent(request, response) {
  const id = parseId(request.params.id)
  if (!id) return response.status(400).json({ success: false, message: 'A valid student ID is required.' })

  try {
    const [result] = await pool.execute("DELETE FROM users WHERE id = ? AND role = 'student'", [id])
    if (!result.affectedRows) return response.status(404).json({ success: false, message: 'Student not found.' })
    return response.status(200).json({ success: true, message: 'Student deleted successfully.' })
  } catch {
    console.error('Could not delete student.')
    return response.status(500).json({ success: false, message: 'Unable to delete student right now.' })
  }
}
