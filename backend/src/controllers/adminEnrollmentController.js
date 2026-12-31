import pool from '../config/db.js'

const STATUSES = new Set(['active', 'completed', 'cancelled'])
const ENROLLMENT_FIELDS = "e.id, e.student_id, e.batch_id, DATE_FORMAT(e.enrollment_date, '%Y-%m-%d') AS enrollment_date, e.status, e.created_at, e.updated_at, student.name AS student_name, student.email AS student_email, b.name AS batch_name, b.code AS batch_code, b.capacity AS batch_capacity, c.id AS course_id, c.name AS course_name, c.code AS course_code"

function parseId(raw) {
  const id = Number(raw)
  return Number.isSafeInteger(id) && id > 0 ? id : null
}

function parseFilters(query) {
  const search = query.search ?? ''
  const status = query.status ?? 'all'
  const page = query.page === undefined ? 1 : Number(query.page)
  const limit = query.limit === undefined ? 10 : Number(query.limit)
  const courseId = query.course_id === undefined || query.course_id === '' ? null : parseId(query.course_id)
  const batchId = query.batch_id === undefined || query.batch_id === '' ? null : parseId(query.batch_id)
  if (typeof search !== 'string' || search.trim().length > 150) return { error: 'Search must be a string of 150 characters or fewer.' }
  if (typeof status !== 'string' || (status !== 'all' && !STATUSES.has(status))) return { error: 'Status filter must be active, completed, cancelled, or all.' }
  if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(limit) || limit < 1 || limit > 100) return { error: 'Page must be positive and limit must be between 1 and 100.' }
  if (query.course_id !== undefined && query.course_id !== '' && !courseId) return { error: 'A valid course filter is required.' }
  if (query.batch_id !== undefined && query.batch_id !== '' && !batchId) return { error: 'A valid batch filter is required.' }
  const offset = (page - 1) * limit
  if (!Number.isSafeInteger(offset)) return { error: 'Requested page is too large.' }
  return { value: { search: search.trim(), status, page, limit, offset, courseId, batchId } }
}

function buildWhere({ search, status, courseId, batchId }) {
  const parts = []
  const params = []
  if (search) {
    parts.push('(student.name LIKE ? OR student.email LIKE ? OR b.name LIKE ? OR c.name LIKE ?)')
    params.push(`%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`)
  }
  if (status !== 'all') { parts.push('e.status = ?'); params.push(status) }
  if (courseId) { parts.push('b.course_id = ?'); params.push(courseId) }
  if (batchId) { parts.push('e.batch_id = ?'); params.push(batchId) }
  return { sql: parts.length ? ` WHERE ${parts.join(' AND ')}` : '', params }
}

function detailsQuery(where = '') {
  return `SELECT ${ENROLLMENT_FIELDS} FROM enrollments e INNER JOIN users student ON student.id = e.student_id INNER JOIN batches b ON b.id = e.batch_id INNER JOIN courses c ON c.id = b.course_id${where}`
}

function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00.000Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

function validateBody(body, { statusRequired = true } = {}) {
  const { student_id, batch_id, enrollment_date, status = 'active' } = body ?? {}
  const studentId = parseId(student_id)
  const batchId = parseId(batch_id)
  if (!studentId) return { error: 'A valid student ID is required.' }
  if (!batchId) return { error: 'A valid batch ID is required.' }
  if (enrollment_date !== undefined && !validDate(enrollment_date)) return { error: 'Enrollment date must be a valid YYYY-MM-DD date.' }
  if (statusRequired && (typeof status !== 'string' || !STATUSES.has(status))) return { error: 'Status must be active, completed, or cancelled.' }
  return { value: { studentId, batchId, enrollmentDate: enrollment_date, status } }
}

async function verifyStudentAndLockBatch(connection, studentId, batchId, response, requireActive = true) {
  const [students] = await connection.execute("SELECT id FROM users WHERE id = ? AND LOWER(role) = 'student' LIMIT 1", [studentId])
  if (!students.length) { response.status(400).json({ success: false, message: 'The selected user does not exist or is not a student.' }); return null }
  const [batches] = await connection.execute('SELECT id, capacity, status FROM batches WHERE id = ? LIMIT 1 FOR UPDATE', [batchId])
  if (!batches.length) { response.status(400).json({ success: false, message: 'The selected batch does not exist.' }); return null }
  if (requireActive && batches[0].status !== 'active') { response.status(409).json({ success: false, message: 'Active enrollments can only be assigned to an active batch.' }); return null }
  return batches[0]
}

async function checkActiveCapacity(connection, batch, studentId, excludeEnrollmentId = null) {
  const [duplicate] = await connection.execute("SELECT id FROM enrollments WHERE student_id = ? AND batch_id = ? AND status = 'active' AND id <> ? LIMIT 1", [studentId, batch.id, excludeEnrollmentId || 0])
  if (duplicate.length) return { error: 'This student already has an active enrollment in this batch.', status: 409 }
  const [counts] = await connection.execute("SELECT COUNT(*) AS total FROM enrollments WHERE batch_id = ? AND status = 'active' AND id <> ?", [batch.id, excludeEnrollmentId || 0])
  if (Number(counts[0].total) >= Number(batch.capacity)) return { error: 'This batch has reached its active student capacity.', status: 409 }
  return null
}

async function rollbackQuietly(connection) {
  try { await connection.rollback() } catch { /* The connection may already have rolled back. */ }
}

async function sendEnrollment(connection, response, id, statusCode, message) {
  const [rows] = await connection.execute(`${detailsQuery(' WHERE e.id = ?')} LIMIT 1`, [id])
  return response.status(statusCode).json({ success: true, ...(message ? { message } : {}), enrollment: rows[0] })
}

export async function listEnrollments(request, response) {
  const parsed = parseFilters(request.query)
  if (parsed.error) return response.status(400).json({ success: false, message: parsed.error })
  const filters = parsed.value
  const where = buildWhere(filters)
  try {
    const [rows] = await pool.execute(`${detailsQuery(where.sql)} ORDER BY e.enrollment_date DESC, e.id DESC LIMIT ? OFFSET ?`, [...where.params, filters.limit, filters.offset])
    const [counts] = await pool.execute("SELECT COUNT(*) AS total, SUM(status = 'active') AS active, SUM(status = 'completed') AS completed, SUM(status = 'cancelled') AS cancelled FROM enrollments")
    const [filtered] = await pool.execute(`SELECT COUNT(*) AS total FROM enrollments e INNER JOIN users student ON student.id = e.student_id INNER JOIN batches b ON b.id = e.batch_id INNER JOIN courses c ON c.id = b.course_id${where.sql}`, where.params)
    const total = Number(filtered[0].total)
    return response.status(200).json({ success: true, enrollments: rows, statistics: { total: Number(counts[0].total), active: Number(counts[0].active || 0), completed: Number(counts[0].completed || 0), cancelled: Number(counts[0].cancelled || 0) }, pagination: { page: filters.page, limit: filters.limit, total, totalPages: Math.ceil(total / filters.limit) } })
  } catch {
    console.error('Could not list enrollments.')
    return response.status(500).json({ success: false, message: 'Unable to retrieve enrollments right now.' })
  }
}

export async function getEnrollment(request, response) {
  const id = parseId(request.params.id)
  if (!id) return response.status(400).json({ success: false, message: 'A valid enrollment ID is required.' })
  try {
    const [rows] = await pool.execute(`${detailsQuery(' WHERE e.id = ?')} LIMIT 1`, [id])
    if (!rows[0]) return response.status(404).json({ success: false, message: 'Enrollment not found.' })
    return response.status(200).json({ success: true, enrollment: rows[0] })
  } catch {
    console.error('Could not retrieve enrollment.')
    return response.status(500).json({ success: false, message: 'Unable to retrieve enrollment right now.' })
  }
}

export async function createEnrollment(request, response) {
  const validation = validateBody(request.body)
  if (validation.error) return response.status(400).json({ success: false, message: validation.error })
  let connection
  try { connection = await pool.getConnection() } catch {
    console.error('Could not open enrollment transaction.')
    return response.status(500).json({ success: false, message: 'Unable to create enrollment right now.' })
  }
  try {
    await connection.beginTransaction()
    const value = validation.value
    const batch = await verifyStudentAndLockBatch(connection, value.studentId, value.batchId, response, value.status === 'active')
    if (!batch) { await rollbackQuietly(connection); return response }
    if (value.status === 'active') {
      const problem = await checkActiveCapacity(connection, batch, value.studentId)
      if (problem) { await rollbackQuietly(connection); return response.status(problem.status).json({ success: false, message: problem.error }) }
    }
    const columns = value.enrollmentDate ? '(student_id, batch_id, enrollment_date, status)' : '(student_id, batch_id, status)'
    const placeholders = value.enrollmentDate ? '(?, ?, ?, ?)' : '(?, ?, ?)'
    const params = value.enrollmentDate ? [value.studentId, value.batchId, value.enrollmentDate, value.status] : [value.studentId, value.batchId, value.status]
    const [result] = await connection.execute(`INSERT INTO enrollments ${columns} VALUES ${placeholders}`, params)
    await connection.commit()
    return await sendEnrollment(connection, response, result.insertId, 201, 'Enrollment created successfully.')
  } catch (error) {
    await rollbackQuietly(connection)
    if (error.code === 'ER_DUP_ENTRY') return response.status(409).json({ success: false, message: 'This student already has an active enrollment in this batch.' })
    if (error.sqlState === '45000') return response.status(400).json({ success: false, message: 'The selected user must have the student role.' })
    console.error('Could not create enrollment.')
    return response.status(500).json({ success: false, message: 'Unable to create enrollment right now.' })
  } finally { connection.release() }
}

export async function updateEnrollment(request, response) {
  const id = parseId(request.params.id)
  if (!id) return response.status(400).json({ success: false, message: 'A valid enrollment ID is required.' })
  const validation = validateBody(request.body)
  if (validation.error) return response.status(400).json({ success: false, message: validation.error })
  let connection
  try { connection = await pool.getConnection() } catch {
    console.error('Could not open enrollment transaction.')
    return response.status(500).json({ success: false, message: 'Unable to update enrollment right now.' })
  }
  try {
    await connection.beginTransaction()
    const [existing] = await connection.execute('SELECT id FROM enrollments WHERE id = ? LIMIT 1 FOR UPDATE', [id])
    if (!existing.length) { await rollbackQuietly(connection); return response.status(404).json({ success: false, message: 'Enrollment not found.' }) }
    const value = validation.value
    const batch = await verifyStudentAndLockBatch(connection, value.studentId, value.batchId, response, value.status === 'active')
    if (!batch) { await rollbackQuietly(connection); return response }
    if (value.status === 'active') {
      const problem = await checkActiveCapacity(connection, batch, value.studentId, id)
      if (problem) { await rollbackQuietly(connection); return response.status(problem.status).json({ success: false, message: problem.error }) }
    }
    await connection.execute('UPDATE enrollments SET student_id = ?, batch_id = ?, enrollment_date = COALESCE(?, enrollment_date), status = ? WHERE id = ?', [value.studentId, value.batchId, value.enrollmentDate || null, value.status, id])
    await connection.commit()
    return await sendEnrollment(connection, response, id, 200, 'Enrollment updated successfully.')
  } catch (error) {
    await rollbackQuietly(connection)
    if (error.code === 'ER_DUP_ENTRY') return response.status(409).json({ success: false, message: 'This student already has an active enrollment in this batch.' })
    if (error.sqlState === '45000') return response.status(400).json({ success: false, message: 'The selected user must have the student role.' })
    console.error('Could not update enrollment.')
    return response.status(500).json({ success: false, message: 'Unable to update enrollment right now.' })
  } finally { connection.release() }
}

export async function updateEnrollmentStatus(request, response) {
  const id = parseId(request.params.id)
  if (!id) return response.status(400).json({ success: false, message: 'A valid enrollment ID is required.' })
  const { status } = request.body ?? {}
  if (typeof status !== 'string' || !STATUSES.has(status)) return response.status(400).json({ success: false, message: 'Status must be active, completed, or cancelled.' })
  let connection
  try { connection = await pool.getConnection() } catch {
    console.error('Could not open enrollment transaction.')
    return response.status(500).json({ success: false, message: 'Unable to update enrollment status right now.' })
  }
  try {
    await connection.beginTransaction()
    const [rows] = await connection.execute('SELECT id, student_id, batch_id FROM enrollments WHERE id = ? LIMIT 1 FOR UPDATE', [id])
    if (!rows.length) { await rollbackQuietly(connection); return response.status(404).json({ success: false, message: 'Enrollment not found.' }) }
    if (status === 'active') {
      const batch = await verifyStudentAndLockBatch(connection, rows[0].student_id, rows[0].batch_id, response)
      if (!batch) { await rollbackQuietly(connection); return response }
      const problem = await checkActiveCapacity(connection, batch, rows[0].student_id, id)
      if (problem) { await rollbackQuietly(connection); return response.status(problem.status).json({ success: false, message: problem.error }) }
    }
    await connection.execute('UPDATE enrollments SET status = ? WHERE id = ?', [status, id])
    await connection.commit()
    return await sendEnrollment(connection, response, id, 200, `Enrollment marked ${status}.`)
  } catch (error) {
    await rollbackQuietly(connection)
    if (error.code === 'ER_DUP_ENTRY') return response.status(409).json({ success: false, message: 'This student already has an active enrollment in this batch.' })
    console.error('Could not update enrollment status.')
    return response.status(500).json({ success: false, message: 'Unable to update enrollment status right now.' })
  } finally { connection.release() }
}

export async function deleteEnrollment(request, response) {
  const id = parseId(request.params.id)
  if (!id) return response.status(400).json({ success: false, message: 'A valid enrollment ID is required.' })
  let connection
  try { connection = await pool.getConnection() } catch {
    console.error('Could not open enrollment transaction.')
    return response.status(500).json({ success: false, message: 'Unable to delete enrollment right now.' })
  }
  try {
    await connection.beginTransaction()
    const [rows] = await connection.execute('SELECT id, status FROM enrollments WHERE id = ? LIMIT 1 FOR UPDATE', [id])
    if (!rows.length) { await rollbackQuietly(connection); return response.status(404).json({ success: false, message: 'Enrollment not found.' }) }
    if (rows[0].status !== 'active') { await rollbackQuietly(connection); return response.status(409).json({ success: false, message: 'Completed and cancelled enrollment history is preserved and cannot be deleted.' }) }
    const [dependencies] = await connection.execute("SELECT TABLE_NAME, COLUMN_NAME FROM information_schema.KEY_COLUMN_USAGE WHERE REFERENCED_TABLE_SCHEMA = DATABASE() AND REFERENCED_TABLE_NAME = 'enrollments' AND REFERENCED_COLUMN_NAME = 'id'")
    for (const dependency of dependencies) {
      const table = `\`${String(dependency.TABLE_NAME).replaceAll('`', '``')}\``
      const column = `\`${String(dependency.COLUMN_NAME).replaceAll('`', '``')}\``
      const [records] = await connection.execute(`SELECT 1 FROM ${table} WHERE ${column} = ? LIMIT 1`, [id])
      if (records.length) { await rollbackQuietly(connection); return response.status(409).json({ success: false, message: 'This enrollment has dependent records and cannot be deleted.' }) }
    }
    await connection.execute('DELETE FROM enrollments WHERE id = ?', [id])
    await connection.commit()
    return response.status(200).json({ success: true, message: 'Active enrollment deleted successfully.' })
  } catch (error) {
    await rollbackQuietly(connection)
    if (error.code === 'ER_ROW_IS_REFERENCED_2' || error.code === 'ER_ROW_IS_REFERENCED') return response.status(409).json({ success: false, message: 'This enrollment has dependent records and cannot be deleted.' })
    console.error('Could not delete enrollment.')
    return response.status(500).json({ success: false, message: 'Unable to delete enrollment right now.' })
  } finally { connection.release() }
}
