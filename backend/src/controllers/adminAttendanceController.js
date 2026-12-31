import pool from '../config/db.js'

const ATTENDANCE_STATUSES = new Set(['present', 'absent', 'late', 'excused'])
const SESSION_FIELDS = "s.id, s.batch_id, DATE_FORMAT(s.attendance_date, '%Y-%m-%d') AS attendance_date, s.topic, s.created_by, s.created_at, b.name AS batch_name, b.code AS batch_code, b.course_id, c.name AS course_name, c.code AS course_code"

function parseId(raw) {
  const id = Number(raw)
  return Number.isSafeInteger(id) && id > 0 ? id : null
}

function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = new Date(`${value}T00:00:00.000Z`)
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
}

function percent(present, absent, late) {
  const denominator = Number(present || 0) + Number(absent || 0) + Number(late || 0)
  return denominator ? Number((((Number(present || 0) + Number(late || 0)) / denominator) * 100).toFixed(2)) : 0
}

function overviewFilters(query) {
  const { date, search = '', status = 'all' } = query
  const batchId = query.batch_id === undefined || query.batch_id === '' ? null : parseId(query.batch_id)
  const courseId = query.course_id === undefined || query.course_id === '' ? null : parseId(query.course_id)
  if (date !== undefined && !validDate(date)) return { error: 'Date must be a valid YYYY-MM-DD date.' }
  if (typeof search !== 'string' || search.trim().length > 150) return { error: 'Search must be 150 characters or fewer.' }
  if (typeof status !== 'string' || (status !== 'all' && !ATTENDANCE_STATUSES.has(status))) return { error: 'Attendance status filter is invalid.' }
  if (query.batch_id !== undefined && query.batch_id !== '' && !batchId) return { error: 'A valid batch filter is required.' }
  if (query.course_id !== undefined && query.course_id !== '' && !courseId) return { error: 'A valid course filter is required.' }
  return { value: { date, search: search.trim(), status, batchId, courseId } }
}

function buildAttendanceWhere({ date, search, status, batchId, courseId }) {
  const clauses = []
  const values = []
  if (date) { clauses.push('s.attendance_date = ?'); values.push(date) }
  if (batchId) { clauses.push('s.batch_id = ?'); values.push(batchId) }
  if (courseId) { clauses.push('b.course_id = ?'); values.push(courseId) }
  if (status !== 'all') { clauses.push('ar.status = ?'); values.push(status) }
  if (search) { clauses.push('(student.name LIKE ? OR student.email LIKE ?)'); values.push(`%${search}%`, `%${search}%`) }
  return { sql: clauses.length ? ` WHERE ${clauses.join(' AND ')}` : '', values }
}

function parsePage(query) {
  const page = query.page === undefined ? 1 : Number(query.page)
  const limit = query.limit === undefined ? 20 : Number(query.limit)
  if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(limit) || limit < 1 || limit > 100) return { error: 'Page must be positive and limit must be between 1 and 100.' }
  const offset = (page - 1) * limit
  if (!Number.isSafeInteger(offset)) return { error: 'Requested page is too large.' }
  return { value: { page, limit, offset } }
}

export async function getAttendance(request, response) {
  const parsedFilters = overviewFilters(request.query)
  if (parsedFilters.error) return response.status(400).json({ success: false, message: parsedFilters.error })
  const parsedPage = parsePage(request.query)
  if (parsedPage.error) return response.status(400).json({ success: false, message: parsedPage.error })
  const filters = parsedFilters.value
  const page = parsedPage.value
  const where = buildAttendanceWhere(filters)
  try {
    const [sessions] = await pool.execute(
      `SELECT ${SESSION_FIELDS}, COUNT(ar.id) AS record_count, SUM(ar.status = 'present') AS present_count, SUM(ar.status = 'absent') AS absent_count, SUM(ar.status = 'late') AS late_count, SUM(ar.status = 'excused') AS excused_count FROM attendance_sessions s INNER JOIN batches b ON b.id = s.batch_id INNER JOIN courses c ON c.id = b.course_id LEFT JOIN attendance_records ar ON ar.session_id = s.id LEFT JOIN users student ON student.id = ar.student_id${where.sql} GROUP BY s.id ORDER BY s.attendance_date DESC, s.id DESC LIMIT ? OFFSET ?`,
      [...where.values, page.limit, page.offset],
    )
    const [counts] = await pool.execute(
      `SELECT COUNT(DISTINCT s.id) AS total FROM attendance_sessions s INNER JOIN batches b ON b.id = s.batch_id INNER JOIN courses c ON c.id = b.course_id LEFT JOIN attendance_records ar ON ar.session_id = s.id LEFT JOIN users student ON student.id = ar.student_id${where.sql}`,
      where.values,
    )
    const total = Number(counts[0].total)
    return response.status(200).json({ success: true, sessions: sessions.map((session) => ({ ...session, attendance_percentage: percent(session.present_count, session.absent_count, session.late_count) })), pagination: { page: page.page, limit: page.limit, total, totalPages: Math.ceil(total / page.limit) } })
  } catch {
    console.error('Could not list attendance sessions.')
    return response.status(500).json({ success: false, message: 'Unable to retrieve attendance right now.' })
  }
}

export async function getAttendanceSummary(request, response) {
  const today = new Date().toISOString().slice(0, 10)
  const date = request.query.date ?? today
  if (!validDate(date)) return response.status(400).json({ success: false, message: 'Date must be a valid YYYY-MM-DD date.' })
  const batchId = request.query.batch_id === undefined || request.query.batch_id === '' ? null : parseId(request.query.batch_id)
  const courseId = request.query.course_id === undefined || request.query.course_id === '' ? null : parseId(request.query.course_id)
  if (request.query.batch_id !== undefined && request.query.batch_id !== '' && !batchId) return response.status(400).json({ success: false, message: 'A valid batch filter is required.' })
  if (request.query.course_id !== undefined && request.query.course_id !== '' && !courseId) return response.status(400).json({ success: false, message: 'A valid course filter is required.' })
  const clauses = ['s.attendance_date = ?']
  const params = [date]
  if (batchId) { clauses.push('s.batch_id = ?'); params.push(batchId) }
  if (courseId) { clauses.push('b.course_id = ?'); params.push(courseId) }
  const where = clauses.join(' AND ')
  try {
    const [[population]] = await pool.execute(
      `SELECT COUNT(DISTINCT e.student_id) AS total_students FROM attendance_sessions s INNER JOIN batches b ON b.id = s.batch_id INNER JOIN enrollments e ON e.batch_id = b.id AND e.status = 'active' WHERE ${where}`,
      params,
    )
    const [[totals]] = await pool.execute(
      `SELECT COUNT(DISTINCT CASE WHEN ar.status = 'present' THEN ar.student_id END) AS present_today, COUNT(DISTINCT CASE WHEN ar.status = 'absent' THEN ar.student_id END) AS absent_today, SUM(ar.status = 'present') AS present_records, SUM(ar.status = 'absent') AS absent_records, SUM(ar.status = 'late') AS late_records, SUM(ar.status = 'excused') AS excused_records FROM attendance_sessions s INNER JOIN batches b ON b.id = s.batch_id LEFT JOIN attendance_records ar ON ar.session_id = s.id WHERE ${where}`,
      params,
    )
    return response.status(200).json({ success: true, date, summary: { total_students: Number(population.total_students || 0), present_today: Number(totals.present_today || 0), absent_today: Number(totals.absent_today || 0), late_today: Number(totals.late_records || 0), excused_today: Number(totals.excused_records || 0), average_attendance: percent(totals.present_records, totals.absent_records, totals.late_records) } })
  } catch {
    console.error('Could not calculate attendance summary.')
    return response.status(500).json({ success: false, message: 'Unable to retrieve attendance summary right now.' })
  }
}

export async function getBatchAttendance(request, response) {
  const batchId = parseId(request.params.batchId)
  if (!batchId) return response.status(400).json({ success: false, message: 'A valid batch ID is required.' })
  const date = request.query.date
  if (date !== undefined && !validDate(date)) return response.status(400).json({ success: false, message: 'Date must be a valid YYYY-MM-DD date.' })
  try {
    const [batches] = await pool.execute('SELECT b.id, b.name, b.code, b.course_id, c.name AS course_name FROM batches b INNER JOIN courses c ON c.id = b.course_id WHERE b.id = ? LIMIT 1', [batchId])
    if (!batches[0]) return response.status(404).json({ success: false, message: 'Batch not found.' })
    const params = [batchId]
    const dateWhere = date ? ' AND s.attendance_date = ?' : ''
    if (date) params.push(date)
    const [sessions] = await pool.execute(
      `SELECT s.id, DATE_FORMAT(s.attendance_date, '%Y-%m-%d') AS attendance_date, s.topic, COUNT(ar.id) AS record_count, SUM(ar.status = 'present') AS present_count, SUM(ar.status = 'absent') AS absent_count, SUM(ar.status = 'late') AS late_count, SUM(ar.status = 'excused') AS excused_count FROM attendance_sessions s LEFT JOIN attendance_records ar ON ar.session_id = s.id WHERE s.batch_id = ?${dateWhere} GROUP BY s.id ORDER BY s.attendance_date DESC, s.id DESC`,
      params,
    )
    const enriched = sessions.map((session) => ({ ...session, attendance_percentage: percent(session.present_count, session.absent_count, session.late_count) }))
    return response.status(200).json({ success: true, batch: batches[0], sessions: enriched })
  } catch {
    console.error('Could not retrieve batch attendance.')
    return response.status(500).json({ success: false, message: 'Unable to retrieve batch attendance right now.' })
  }
}

export async function getStudentAttendanceHistory(request, response) {
  const studentId = parseId(request.params.studentId)
  const batchId = request.query.batch_id === undefined || request.query.batch_id === '' ? null : parseId(request.query.batch_id)
  const courseId = request.query.course_id === undefined || request.query.course_id === '' ? null : parseId(request.query.course_id)
  if (!studentId) return response.status(400).json({ success: false, message: 'A valid student ID is required.' })
  if (request.query.batch_id !== undefined && request.query.batch_id !== '' && !batchId) return response.status(400).json({ success: false, message: 'A valid batch filter is required.' })
  if (request.query.course_id !== undefined && request.query.course_id !== '' && !courseId) return response.status(400).json({ success: false, message: 'A valid course filter is required.' })
  const parsedPage = parsePage(request.query)
  if (parsedPage.error) return response.status(400).json({ success: false, message: parsedPage.error })
  const clauses = ['ar.student_id = ?']
  const values = [studentId]
  if (batchId) { clauses.push('s.batch_id = ?'); values.push(batchId) }
  if (courseId) { clauses.push('b.course_id = ?'); values.push(courseId) }
  const where = clauses.join(' AND ')
  try {
    const [students] = await pool.execute("SELECT id, name, email FROM users WHERE id = ? AND LOWER(role) = 'student' LIMIT 1", [studentId])
    if (!students[0]) return response.status(404).json({ success: false, message: 'Student not found.' })
    const [records] = await pool.execute(
      `SELECT ar.id, DATE_FORMAT(s.attendance_date, '%Y-%m-%d') AS attendance_date, ar.status, ar.remarks, b.id AS batch_id, b.name AS batch_name, c.id AS course_id, c.name AS course_name, s.topic FROM attendance_records ar INNER JOIN attendance_sessions s ON s.id = ar.session_id INNER JOIN batches b ON b.id = s.batch_id INNER JOIN courses c ON c.id = b.course_id WHERE ${where} ORDER BY s.attendance_date DESC, s.id DESC LIMIT ? OFFSET ?`,
      [...values, parsedPage.value.limit, parsedPage.value.offset],
    )
    const [[statistics]] = await pool.execute(
      `SELECT COUNT(*) AS total, SUM(ar.status = 'present') AS present, SUM(ar.status = 'absent') AS absent, SUM(ar.status = 'late') AS late, SUM(ar.status = 'excused') AS excused FROM attendance_records ar INNER JOIN attendance_sessions s ON s.id = ar.session_id INNER JOIN batches b ON b.id = s.batch_id WHERE ${where}`,
      values,
    )
    const total = Number(statistics.total || 0)
    return response.status(200).json({ success: true, student: students[0], records, statistics: { total, present: Number(statistics.present || 0), absent: Number(statistics.absent || 0), late: Number(statistics.late || 0), excused: Number(statistics.excused || 0), attendance_percentage: percent(statistics.present, statistics.absent, statistics.late) }, pagination: { page: parsedPage.value.page, limit: parsedPage.value.limit, total, totalPages: Math.ceil(total / parsedPage.value.limit) } })
  } catch {
    console.error('Could not retrieve student attendance history.')
    return response.status(500).json({ success: false, message: 'Unable to retrieve student attendance history right now.' })
  }
}

export async function getAttendanceSession(request, response) {
  const sessionId = parseId(request.params.sessionId)
  if (!sessionId) return response.status(400).json({ success: false, message: 'A valid session ID is required.' })
  try {
    const [sessions] = await pool.execute(`SELECT ${SESSION_FIELDS} FROM attendance_sessions s INNER JOIN batches b ON b.id = s.batch_id INNER JOIN courses c ON c.id = b.course_id WHERE s.id = ? LIMIT 1`, [sessionId])
    if (!sessions[0]) return response.status(404).json({ success: false, message: 'Attendance session not found.' })
    const session = sessions[0]
    const [students] = await pool.execute(
      `SELECT DISTINCT u.id AS student_id, u.name AS student_name, u.email AS student_email, ar.id AS record_id, ar.status, ar.remarks, ar.marked_at, ar.updated_at, COALESCE((SELECT ROUND(100 * SUM(history.status IN ('present','late')) / NULLIF(SUM(history.status IN ('present','absent','late')), 0), 2) FROM attendance_records history INNER JOIN attendance_sessions prior_session ON prior_session.id = history.session_id WHERE history.student_id = u.id AND prior_session.batch_id = s.batch_id), 0) AS attendance_percentage FROM enrollments e INNER JOIN users u ON u.id = e.student_id INNER JOIN attendance_sessions s ON s.id = ? AND s.batch_id = e.batch_id LEFT JOIN attendance_records ar ON ar.session_id = s.id AND ar.student_id = u.id WHERE (e.status = 'active' OR ar.id IS NOT NULL) ORDER BY u.name, u.id`,
      [sessionId],
    )
    const [totals] = await pool.execute("SELECT SUM(status = 'present') AS present_count, SUM(status = 'absent') AS absent_count, SUM(status = 'late') AS late_count, SUM(status = 'excused') AS excused_count FROM attendance_records WHERE session_id = ?", [sessionId])
    return response.status(200).json({ success: true, session: { ...session, students, statistics: { present: Number(totals[0].present_count || 0), absent: Number(totals[0].absent_count || 0), late: Number(totals[0].late_count || 0), excused: Number(totals[0].excused_count || 0), attendance_percentage: percent(totals[0].present_count, totals[0].absent_count, totals[0].late_count) } } })
  } catch {
    console.error('Could not retrieve attendance session.')
    return response.status(500).json({ success: false, message: 'Unable to retrieve attendance session right now.' })
  }
}

export async function createAttendanceSession(request, response) {
  const batchId = parseId(request.body?.batch_id)
  const { attendance_date: date, topic = '' } = request.body ?? {}
  if (!batchId) return response.status(400).json({ success: false, message: 'A valid batch ID is required.' })
  if (!validDate(date)) return response.status(400).json({ success: false, message: 'Attendance date must be a valid YYYY-MM-DD date.' })
  if (typeof topic !== 'string' || topic.trim().length > 255) return response.status(400).json({ success: false, message: 'Topic must be 255 characters or fewer.' })
  try {
    const [batches] = await pool.execute('SELECT id FROM batches WHERE id = ? LIMIT 1', [batchId])
    if (!batches.length) return response.status(400).json({ success: false, message: 'The selected batch does not exist.' })
    const [result] = await pool.execute('INSERT INTO attendance_sessions (batch_id, attendance_date, topic, created_by) VALUES (?, ?, ?, ?)', [batchId, date, topic.trim() || null, request.auth.id])
    const [sessions] = await pool.execute(`SELECT ${SESSION_FIELDS} FROM attendance_sessions s INNER JOIN batches b ON b.id = s.batch_id INNER JOIN courses c ON c.id = b.course_id WHERE s.id = ?`, [result.insertId])
    return response.status(201).json({ success: true, message: 'Attendance session created.', session: sessions[0] })
  } catch {
    console.error('Could not create attendance session.')
    return response.status(500).json({ success: false, message: 'Unable to create attendance session right now.' })
  }
}

export async function updateAttendanceSession(request, response) {
  const sessionId = parseId(request.params.sessionId)
  const batchId = parseId(request.body?.batch_id)
  const { attendance_date: date, topic = '' } = request.body ?? {}
  if (!sessionId) return response.status(400).json({ success: false, message: 'A valid session ID is required.' })
  if (!batchId) return response.status(400).json({ success: false, message: 'A valid batch ID is required.' })
  if (!validDate(date)) return response.status(400).json({ success: false, message: 'Attendance date must be a valid YYYY-MM-DD date.' })
  if (typeof topic !== 'string' || topic.trim().length > 255) return response.status(400).json({ success: false, message: 'Topic must be 255 characters or fewer.' })
  let connection
  try {
    connection = await pool.getConnection()
    await connection.beginTransaction()
    const [existing] = await connection.execute('SELECT id, batch_id FROM attendance_sessions WHERE id = ? LIMIT 1 FOR UPDATE', [sessionId])
    if (!existing.length) { await connection.rollback(); return response.status(404).json({ success: false, message: 'Attendance session not found.' }) }
    const [batches] = await connection.execute('SELECT id FROM batches WHERE id = ? LIMIT 1', [batchId])
    if (!batches.length) { await connection.rollback(); return response.status(400).json({ success: false, message: 'The selected batch does not exist.' }) }
    if (Number(existing[0].batch_id) !== batchId) {
      const [records] = await connection.execute('SELECT student_id FROM attendance_records WHERE session_id = ?', [sessionId])
      if (records.length) {
        const ids = [...new Set(records.map((row) => Number(row.student_id)))]
        const placeholders = ids.map(() => '?').join(',')
        const [enrolled] = await connection.execute(`SELECT DISTINCT student_id FROM enrollments WHERE batch_id = ? AND student_id IN (${placeholders})`, [batchId, ...ids])
        if (enrolled.length !== ids.length) { await connection.rollback(); return response.status(409).json({ success: false, message: 'The session cannot move to this batch because some recorded students are not enrolled there.' }) }
      }
    }
    await connection.execute('UPDATE attendance_sessions SET batch_id = ?, attendance_date = ?, topic = ? WHERE id = ?', [batchId, date, topic.trim() || null, sessionId])
    await connection.commit()
    const [sessions] = await connection.execute(`SELECT ${SESSION_FIELDS} FROM attendance_sessions s INNER JOIN batches b ON b.id = s.batch_id INNER JOIN courses c ON c.id = b.course_id WHERE s.id = ?`, [sessionId])
    return response.status(200).json({ success: true, message: 'Attendance session updated.', session: sessions[0] })
  } catch {
    if (connection) { try { await connection.rollback() } catch { /* Transaction already ended. */ } }
    console.error('Could not update attendance session.')
    return response.status(500).json({ success: false, message: 'Unable to update attendance session right now.' })
  } finally { connection?.release() }
}

function validateRecords(records) {
  if (!Array.isArray(records) || records.length < 1 || records.length > 500) return { error: 'Provide between 1 and 500 attendance records.' }
  const seen = new Set()
  for (const record of records) {
    const studentId = parseId(record?.student_id)
    if (!studentId) return { error: 'Every record must contain a valid student ID.' }
    if (seen.has(studentId)) return { error: 'A student can appear only once in a session save.' }
    seen.add(studentId)
    if (typeof record.status !== 'string' || !ATTENDANCE_STATUSES.has(record.status)) return { error: 'Every attendance status must be present, absent, late, or excused.' }
    if (record.remarks !== undefined && record.remarks !== null && (typeof record.remarks !== 'string' || record.remarks.length > 500)) return { error: 'Remarks must be 500 characters or fewer.' }
  }
  return { value: records.map((record) => ({ studentId: parseId(record.student_id), status: record.status, remarks: record.remarks?.trim() || null })) }
}

export async function saveAttendanceRecords(request, response) {
  const sessionId = parseId(request.params.sessionId)
  if (!sessionId) return response.status(400).json({ success: false, message: 'A valid session ID is required.' })
  const validation = validateRecords(request.body?.records)
  if (validation.error) return response.status(400).json({ success: false, message: validation.error })
  const connection = await pool.getConnection()
  try {
    await connection.beginTransaction()
    const [sessions] = await connection.execute('SELECT id, batch_id FROM attendance_sessions WHERE id = ? LIMIT 1 FOR UPDATE', [sessionId])
    if (!sessions.length) { await connection.rollback(); return response.status(404).json({ success: false, message: 'Attendance session not found.' }) }
    const ids = validation.value.map((record) => record.studentId)
    const placeholders = ids.map(() => '?').join(',')
    const [enrolled] = await connection.execute(`SELECT DISTINCT e.student_id FROM enrollments e INNER JOIN users u ON u.id = e.student_id AND LOWER(u.role) = 'student' WHERE e.batch_id = ? AND e.student_id IN (${placeholders})`, [sessions[0].batch_id, ...ids])
    const enrolledIds = new Set(enrolled.map((row) => Number(row.student_id)))
    const invalidIds = ids.filter((id) => !enrolledIds.has(id))
    if (invalidIds.length) { await connection.rollback(); return response.status(400).json({ success: false, message: 'Every attendance student must be enrolled in this session batch.', invalid_student_ids: invalidIds }) }
    for (const record of validation.value) {
      await connection.execute('INSERT INTO attendance_records (session_id, student_id, status, remarks) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE status = VALUES(status), remarks = VALUES(remarks)', [sessionId, record.studentId, record.status, record.remarks])
    }
    await connection.commit()
    const [students] = await pool.execute('SELECT id, student_id, status, remarks, marked_at, updated_at FROM attendance_records WHERE session_id = ? ORDER BY student_id', [sessionId])
    return response.status(200).json({ success: true, message: 'Attendance saved successfully.', records: students })
  } catch (error) {
    try { await connection.rollback() } catch { /* Transaction already ended. */ }
    if (error.code === 'ER_DUP_ENTRY') return response.status(409).json({ success: false, message: 'Duplicate attendance record detected.' })
    if (error.sqlState === '45000') return response.status(400).json({ success: false, message: 'Attendance can only be recorded for students enrolled in the session batch.' })
    console.error('Could not save attendance records.')
    return response.status(500).json({ success: false, message: 'Unable to save attendance right now.' })
  } finally { connection.release() }
}

export async function updateAttendanceRecord(request, response) {
  const recordId = parseId(request.params.recordId)
  const { status, remarks = null } = request.body ?? {}
  if (!recordId) return response.status(400).json({ success: false, message: 'A valid attendance record ID is required.' })
  if (typeof status !== 'string' || !ATTENDANCE_STATUSES.has(status)) return response.status(400).json({ success: false, message: 'Status must be present, absent, late, or excused.' })
  if (remarks !== null && (typeof remarks !== 'string' || remarks.length > 500)) return response.status(400).json({ success: false, message: 'Remarks must be 500 characters or fewer.' })
  try {
    const [result] = await pool.execute('UPDATE attendance_records SET status = ?, remarks = ? WHERE id = ?', [status, remarks?.trim() || null, recordId])
    if (!result.affectedRows) {
      const [existing] = await pool.execute('SELECT id FROM attendance_records WHERE id = ? LIMIT 1', [recordId])
      if (!existing.length) return response.status(404).json({ success: false, message: 'Attendance record not found.' })
    }
    const [records] = await pool.execute(`SELECT ar.id, ar.session_id, ar.student_id, ar.status, ar.remarks, ar.marked_at, ar.updated_at, student.name AS student_name, student.email AS student_email FROM attendance_records ar INNER JOIN users student ON student.id = ar.student_id WHERE ar.id = ? LIMIT 1`, [recordId])
    return response.status(200).json({ success: true, message: 'Attendance record updated.', record: records[0] })
  } catch (error) {
    if (error.sqlState === '45000') return response.status(400).json({ success: false, message: 'Attendance can only be recorded for students enrolled in the session batch.' })
    console.error('Could not update attendance record.')
    return response.status(500).json({ success: false, message: 'Unable to update attendance record right now.' })
  }
}
