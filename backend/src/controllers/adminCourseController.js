import pool from '../config/db.js'

const COURSE_FIELDS = 'id, name, code, description, duration, fee, status, created_at'
const COURSE_STATUSES = new Set(['active', 'inactive'])
const CODE_PATTERN = /^[A-Z0-9][A-Z0-9_-]{1,49}$/

function parseId(rawId) {
  const id = Number(rawId)
  return Number.isSafeInteger(id) && id > 0 ? id : null
}

function validateCourse(body) {
  const { name, code, description = '', duration, fee, status = 'active' } = body ?? {}
  if ([name, code, duration].some((value) => typeof value !== 'string' || !value.trim())) {
    return { error: 'Course name, course code, and duration are required.' }
  }
  const normalizedCode = code.trim().toUpperCase()
  if (name.trim().length > 150) return { error: 'Course name must be 150 characters or fewer.' }
  if (!CODE_PATTERN.test(normalizedCode)) return { error: 'Course code must be 2–50 letters, numbers, underscores, or hyphens.' }
  if (typeof description !== 'string' || description.length > 5000) return { error: 'Description must be 5,000 characters or fewer.' }
  if (duration.trim().length > 100) return { error: 'Duration must be 100 characters or fewer.' }
  const numericFee = typeof fee === 'number' ? fee : Number(fee)
  if (fee === '' || fee === null || fee === undefined || !Number.isFinite(numericFee) || numericFee < 0 || numericFee > 99999999.99 || !/^\d{1,8}(?:\.\d{1,2})?$/.test(String(fee))) {
    return { error: 'Course fee must be a non-negative amount with up to two decimal places.' }
  }
  if (typeof status !== 'string' || !COURSE_STATUSES.has(status)) return { error: 'Status must be active or inactive.' }
  return { value: { name: name.trim(), code: normalizedCode, description: description.trim(), duration: duration.trim(), fee: numericFee.toFixed(2), status } }
}

export async function listCourses(request, response) {
  const rawSearch = request.query.search ?? ''
  if (typeof rawSearch !== 'string' || rawSearch.trim().length > 150) return response.status(400).json({ success: false, message: 'Search must be a string of 150 characters or fewer.' })
  const status = request.query.status ?? 'all'
  if (typeof status !== 'string' || (status !== 'all' && !COURSE_STATUSES.has(status))) return response.status(400).json({ success: false, message: 'Status filter must be active, inactive, or all.' })
  const page = request.query.page === undefined ? 1 : Number(request.query.page)
  const limit = request.query.limit === undefined ? 10 : Number(request.query.limit)
  if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(limit) || limit < 1 || limit > 100) return response.status(400).json({ success: false, message: 'Page must be positive and limit must be between 1 and 100.' })
  const offset = (page - 1) * limit
  if (!Number.isSafeInteger(offset)) return response.status(400).json({ success: false, message: 'Requested page is too large.' })
  const search = rawSearch.trim()
  const conditions = []
  const params = []
  if (search) { conditions.push('(name LIKE ? OR description LIKE ?)'); params.push(`%${search}%`, `%${search}%`) }
  if (status !== 'all') { conditions.push('status = ?'); params.push(status) }
  const where = conditions.length ? ` WHERE ${conditions.join(' AND ')}` : ''
  try {
    const [courses] = await pool.execute(`SELECT ${COURSE_FIELDS} FROM courses${where} ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`, [...params, limit, offset])
    const [counts] = await pool.execute('SELECT COUNT(*) AS total, SUM(status = \'active\') AS active, SUM(status = \'inactive\') AS inactive FROM courses')
    const [filtered] = await pool.execute(`SELECT COUNT(*) AS total FROM courses${where}`, params)
    const total = Number(filtered[0].total)
    return response.status(200).json({ success: true, courses, statistics: { total: Number(counts[0].total), active: Number(counts[0].active || 0), inactive: Number(counts[0].inactive || 0) }, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } })
  } catch {
    console.error('Could not list courses.')
    return response.status(500).json({ success: false, message: 'Unable to retrieve courses right now.' })
  }
}

export async function getCourse(request, response) {
  const id = parseId(request.params.id)
  if (!id) return response.status(400).json({ success: false, message: 'A valid course ID is required.' })
  try {
    const [courses] = await pool.execute(`SELECT ${COURSE_FIELDS} FROM courses WHERE id = ? LIMIT 1`, [id])
    if (!courses[0]) return response.status(404).json({ success: false, message: 'Course not found.' })
    return response.status(200).json({ success: true, course: courses[0] })
  } catch {
    console.error('Could not retrieve course.')
    return response.status(500).json({ success: false, message: 'Unable to retrieve course right now.' })
  }
}

export async function createCourse(request, response) {
  const validation = validateCourse(request.body)
  if (validation.error) return response.status(400).json({ success: false, message: validation.error })
  const { name, code, description, duration, fee, status } = validation.value
  try {
    const [result] = await pool.execute('INSERT INTO courses (name, code, description, duration, fee, status) VALUES (?, ?, ?, ?, ?, ?)', [name, code, description, duration, fee, status])
    const [courses] = await pool.execute(`SELECT ${COURSE_FIELDS} FROM courses WHERE id = ? LIMIT 1`, [result.insertId])
    return response.status(201).json({ success: true, message: 'Course created successfully.', course: courses[0] })
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') return response.status(409).json({ success: false, message: 'A course with this code already exists.' })
    console.error('Could not create course.')
    return response.status(500).json({ success: false, message: 'Unable to create course right now.' })
  }
}

export async function updateCourse(request, response) {
  const id = parseId(request.params.id)
  if (!id) return response.status(400).json({ success: false, message: 'A valid course ID is required.' })
  const validation = validateCourse(request.body)
  if (validation.error) return response.status(400).json({ success: false, message: validation.error })
  const { name, code, description, duration, fee, status } = validation.value
  try {
    const [result] = await pool.execute('UPDATE courses SET name = ?, code = ?, description = ?, duration = ?, fee = ?, status = ? WHERE id = ?', [name, code, description, duration, fee, status, id])
    if (!result.affectedRows) {
      const [existing] = await pool.execute('SELECT id FROM courses WHERE id = ? LIMIT 1', [id])
      if (!existing.length) return response.status(404).json({ success: false, message: 'Course not found.' })
    }
    const [courses] = await pool.execute(`SELECT ${COURSE_FIELDS} FROM courses WHERE id = ? LIMIT 1`, [id])
    return response.status(200).json({ success: true, message: 'Course updated successfully.', course: courses[0] })
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') return response.status(409).json({ success: false, message: 'A course with this code already exists.' })
    console.error('Could not update course.')
    return response.status(500).json({ success: false, message: 'Unable to update course right now.' })
  }
}

export async function updateCourseStatus(request, response) {
  const id = parseId(request.params.id)
  if (!id) return response.status(400).json({ success: false, message: 'A valid course ID is required.' })
  const { status } = request.body ?? {}
  if (typeof status !== 'string' || !COURSE_STATUSES.has(status)) return response.status(400).json({ success: false, message: 'Status must be active or inactive.' })
  try {
    const [result] = await pool.execute('UPDATE courses SET status = ? WHERE id = ?', [status, id])
    if (!result.affectedRows) {
      const [existing] = await pool.execute('SELECT id FROM courses WHERE id = ? LIMIT 1', [id])
      if (!existing.length) return response.status(404).json({ success: false, message: 'Course not found.' })
    }
    const [courses] = await pool.execute(`SELECT ${COURSE_FIELDS} FROM courses WHERE id = ? LIMIT 1`, [id])
    return response.status(200).json({ success: true, message: `Course ${status === 'active' ? 'activated' : 'deactivated'} successfully.`, course: courses[0] })
  } catch {
    console.error('Could not update course status.')
    return response.status(500).json({ success: false, message: 'Unable to update course status right now.' })
  }
}

export async function deleteCourse(request, response) {
  const id = parseId(request.params.id)
  if (!id) return response.status(400).json({ success: false, message: 'A valid course ID is required.' })
  try {
    const [dependencies] = await pool.execute(
      `SELECT TABLE_NAME, COLUMN_NAME FROM information_schema.KEY_COLUMN_USAGE WHERE REFERENCED_TABLE_SCHEMA = DATABASE() AND REFERENCED_TABLE_NAME = 'courses' AND REFERENCED_COLUMN_NAME = 'id'`,
    )
    for (const dependency of dependencies) {
      const table = `\`${String(dependency.TABLE_NAME).replaceAll('`', '``')}\``
      const column = `\`${String(dependency.COLUMN_NAME).replaceAll('`', '``')}\``
      const [records] = await pool.execute(`SELECT 1 FROM ${table} WHERE ${column} = ? LIMIT 1`, [id])
      if (records.length) return response.status(409).json({ success: false, message: 'This course has dependent batches or records and cannot be deleted.' })
    }
    const [result] = await pool.execute('DELETE FROM courses WHERE id = ?', [id])
    if (!result.affectedRows) return response.status(404).json({ success: false, message: 'Course not found.' })
    return response.status(200).json({ success: true, message: 'Course deleted successfully.' })
  } catch (error) {
    if (error.code === 'ER_ROW_IS_REFERENCED_2' || error.code === 'ER_ROW_IS_REFERENCED') return response.status(409).json({ success: false, message: 'This course has dependent batches or records and cannot be deleted.' })
    console.error('Could not delete course.')
    return response.status(500).json({ success: false, message: 'Unable to delete course right now.' })
  }
}
