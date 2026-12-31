import pool from '../config/db.js'

const BATCH_FIELDS = "b.id, b.name, b.code, b.course_id, b.teacher_id, DATE_FORMAT(b.start_date, '%Y-%m-%d') AS start_date, DATE_FORMAT(b.end_date, '%Y-%m-%d') AS end_date, b.class_days, TIME_FORMAT(b.start_time, '%H:%i') AS start_time, TIME_FORMAT(b.end_time, '%H:%i') AS end_time, b.capacity, b.status, b.created_at, c.name AS course_name, teacher.name AS teacher_name, COUNT(DISTINCT e.student_id) AS student_count"
const DAYS = new Set(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'])
const STATUSES = new Set(['active', 'inactive'])

function parseId(raw) {
  const value = Number(raw)
  return Number.isSafeInteger(value) && value > 0 ? value : null
}

function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00.000Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

function validate(body) {
  const { name, code, course_id, teacher_id, start_date, end_date, class_days, start_time, end_time, capacity, status = 'active' } = body ?? {}
  if ([name, code].some((value) => typeof value !== 'string' || !value.trim())) return { error: 'Batch name and batch code are required.' }
  const normalizedCode = code.trim().toUpperCase()
  if (name.trim().length > 150) return { error: 'Batch name must be 150 characters or fewer.' }
  if (!/^[A-Z0-9][A-Z0-9_-]{1,49}$/.test(normalizedCode)) return { error: 'Batch code must be 2–50 letters, numbers, underscores, or hyphens.' }
  const courseId = parseId(course_id)
  const teacherId = parseId(teacher_id)
  if (!courseId) return { error: 'Select a valid course.' }
  if (!teacherId) return { error: 'Select a valid teacher.' }
  if (!validDate(start_date) || !validDate(end_date) || end_date <= start_date) return { error: 'End date must be a valid date after the start date.' }
  if (!Array.isArray(class_days) || !class_days.length || class_days.some((day) => typeof day !== 'string' || !DAYS.has(day)) || new Set(class_days).size !== class_days.length) return { error: 'Select one or more valid class days.' }
  if (typeof start_time !== 'string' || typeof end_time !== 'string' || !/^\d{2}:\d{2}$/.test(start_time) || !/^\d{2}:\d{2}$/.test(end_time) || start_time >= end_time) return { error: 'End time must be after the start time.' }
  const timeIsValid = (value) => Number(value.slice(0, 2)) < 24 && Number(value.slice(3, 5)) < 60
  if (!timeIsValid(start_time) || !timeIsValid(end_time)) return { error: 'Enter valid class times.' }
  const capacityValue = typeof capacity === 'number' ? capacity : Number(capacity)
  if (!Number.isSafeInteger(capacityValue) || capacityValue < 1 || capacityValue > 4294967295) return { error: 'Capacity must be a positive whole number.' }
  if (typeof status !== 'string' || !STATUSES.has(status)) return { error: 'Status must be active or inactive.' }
  return { value: { name: name.trim(), code: normalizedCode, course_id: courseId, teacher_id: teacherId, start_date, end_date, class_days: class_days.join(','), start_time: `${start_time}:00`, end_time: `${end_time}:00`, capacity: capacityValue, status } }
}

function joinedQuery(where = '') {
  return `SELECT ${BATCH_FIELDS} FROM batches b INNER JOIN courses c ON c.id = b.course_id INNER JOIN users teacher ON teacher.id = b.teacher_id LEFT JOIN enrollments e ON e.batch_id = b.id AND e.status = 'active'${where} GROUP BY b.id ORDER BY b.created_at DESC, b.id DESC`
}

export async function listBatches(request, response) {
  const rawSearch = request.query.search ?? ''
  if (typeof rawSearch !== 'string' || rawSearch.trim().length > 150) return response.status(400).json({ success: false, message: 'Search must be a string of 150 characters or fewer.' })
  const status = request.query.status ?? 'all'
  if (typeof status !== 'string' || (status !== 'all' && !STATUSES.has(status))) return response.status(400).json({ success: false, message: 'Status filter must be active, inactive, or all.' })
  const page = request.query.page === undefined ? 1 : Number(request.query.page)
  const limit = request.query.limit === undefined ? 10 : Number(request.query.limit)
  if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(limit) || limit < 1 || limit > 100) return response.status(400).json({ success: false, message: 'Page must be positive and limit must be between 1 and 100.' })
  const offset = (page - 1) * limit
  if (!Number.isSafeInteger(offset)) return response.status(400).json({ success: false, message: 'Requested page is too large.' })
  const search = rawSearch.trim()
  const conditions = []
  const params = []
  if (search) { conditions.push('(b.name LIKE ? OR c.name LIKE ?)'); params.push(`%${search}%`, `%${search}%`) }
  if (status !== 'all') { conditions.push('b.status = ?'); params.push(status) }
  const where = conditions.length ? ` WHERE ${conditions.join(' AND ')}` : ''
  try {
    const [batches] = await pool.execute(`${joinedQuery(where)} LIMIT ? OFFSET ?`, [...params, limit, offset])
    const [counts] = await pool.execute("SELECT COUNT(*) AS total, SUM(status = 'active') AS active, SUM(status = 'inactive') AS inactive FROM batches")
    const [filtered] = await pool.execute(`SELECT COUNT(*) AS total FROM batches b INNER JOIN courses c ON c.id = b.course_id${where}`, params)
    const total = Number(filtered[0].total)
    return response.status(200).json({ success: true, batches, statistics: { total: Number(counts[0].total), active: Number(counts[0].active || 0), inactive: Number(counts[0].inactive || 0) }, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } })
  } catch {
    console.error('Could not list batches.')
    return response.status(500).json({ success: false, message: 'Unable to retrieve batches right now.' })
  }
}

export async function getBatch(request, response) {
  const id = parseId(request.params.id)
  if (!id) return response.status(400).json({ success: false, message: 'A valid batch ID is required.' })
  try {
    const [batches] = await pool.execute(`${joinedQuery(' WHERE b.id = ?')} LIMIT 1`, [id])
    if (!batches[0]) return response.status(404).json({ success: false, message: 'Batch not found.' })
    return response.status(200).json({ success: true, batch: batches[0] })
  } catch {
    console.error('Could not retrieve batch.')
    return response.status(500).json({ success: false, message: 'Unable to retrieve batch right now.' })
  }
}

async function validateReferences(courseId, teacherId, response) {
  const [courses] = await pool.execute("SELECT id FROM courses WHERE id = ? AND status = 'active' LIMIT 1", [courseId])
  if (!courses.length) { response.status(400).json({ success: false, message: 'The selected course does not exist or is inactive.' }); return false }
  const [teachers] = await pool.execute("SELECT id FROM users WHERE id = ? AND role = 'teacher' LIMIT 1", [teacherId])
  if (!teachers.length) { response.status(400).json({ success: false, message: 'The selected teacher does not exist or is not a teacher.' }); return false }
  return true
}

export async function createBatch(request, response) {
  const validation = validate(request.body)
  if (validation.error) return response.status(400).json({ success: false, message: validation.error })
  try {
    if (!await validateReferences(validation.value.course_id, validation.value.teacher_id, response)) return response
    const v = validation.value
    const [result] = await pool.execute('INSERT INTO batches (name, code, course_id, teacher_id, start_date, end_date, class_days, start_time, end_time, capacity, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [v.name, v.code, v.course_id, v.teacher_id, v.start_date, v.end_date, v.class_days, v.start_time, v.end_time, v.capacity, v.status])
    const [batches] = await pool.execute(`${joinedQuery(' WHERE b.id = ?')} LIMIT 1`, [result.insertId])
    return response.status(201).json({ success: true, message: 'Batch created successfully.', batch: batches[0] })
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') return response.status(409).json({ success: false, message: 'A batch with this code already exists.' })
    console.error('Could not create batch.')
    return response.status(500).json({ success: false, message: 'Unable to create batch right now.' })
  }
}

export async function updateBatch(request, response) {
  const id = parseId(request.params.id)
  if (!id) return response.status(400).json({ success: false, message: 'A valid batch ID is required.' })
  const validation = validate(request.body)
  if (validation.error) return response.status(400).json({ success: false, message: validation.error })
  try {
    if (!await validateReferences(validation.value.course_id, validation.value.teacher_id, response)) return response
    const v = validation.value
    const [result] = await pool.execute('UPDATE batches SET name = ?, code = ?, course_id = ?, teacher_id = ?, start_date = ?, end_date = ?, class_days = ?, start_time = ?, end_time = ?, capacity = ?, status = ? WHERE id = ?', [v.name, v.code, v.course_id, v.teacher_id, v.start_date, v.end_date, v.class_days, v.start_time, v.end_time, v.capacity, v.status, id])
    if (!result.affectedRows) {
      const [existing] = await pool.execute('SELECT id FROM batches WHERE id = ? LIMIT 1', [id])
      if (!existing.length) return response.status(404).json({ success: false, message: 'Batch not found.' })
    }
    const [batches] = await pool.execute(`${joinedQuery(' WHERE b.id = ?')} LIMIT 1`, [id])
    return response.status(200).json({ success: true, message: 'Batch updated successfully.', batch: batches[0] })
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') return response.status(409).json({ success: false, message: 'A batch with this code already exists.' })
    console.error('Could not update batch.')
    return response.status(500).json({ success: false, message: 'Unable to update batch right now.' })
  }
}

export async function updateBatchStatus(request, response) {
  const id = parseId(request.params.id)
  if (!id) return response.status(400).json({ success: false, message: 'A valid batch ID is required.' })
  const { status } = request.body ?? {}
  if (typeof status !== 'string' || !STATUSES.has(status)) return response.status(400).json({ success: false, message: 'Status must be active or inactive.' })
  try {
    const [result] = await pool.execute('UPDATE batches SET status = ? WHERE id = ?', [status, id])
    if (!result.affectedRows) {
      const [existing] = await pool.execute('SELECT id FROM batches WHERE id = ? LIMIT 1', [id])
      if (!existing.length) return response.status(404).json({ success: false, message: 'Batch not found.' })
    }
    const [batches] = await pool.execute(`${joinedQuery(' WHERE b.id = ?')} LIMIT 1`, [id])
    return response.status(200).json({ success: true, message: `Batch ${status === 'active' ? 'activated' : 'deactivated'} successfully.`, batch: batches[0] })
  } catch {
    console.error('Could not update batch status.')
    return response.status(500).json({ success: false, message: 'Unable to update batch status right now.' })
  }
}

export async function deleteBatch(request, response) {
  const id = parseId(request.params.id)
  if (!id) return response.status(400).json({ success: false, message: 'A valid batch ID is required.' })
  try {
    const [dependencies] = await pool.execute("SELECT TABLE_NAME, COLUMN_NAME FROM information_schema.KEY_COLUMN_USAGE WHERE REFERENCED_TABLE_SCHEMA = DATABASE() AND REFERENCED_TABLE_NAME = 'batches' AND REFERENCED_COLUMN_NAME = 'id'")
    for (const dependency of dependencies) {
      const table = `\`${String(dependency.TABLE_NAME).replaceAll('`', '``')}\``
      const column = `\`${String(dependency.COLUMN_NAME).replaceAll('`', '``')}\``
      const [records] = await pool.execute(`SELECT 1 FROM ${table} WHERE ${column} = ? LIMIT 1`, [id])
      if (records.length) return response.status(409).json({ success: false, message: 'This batch has enrolled students or dependent records and cannot be deleted.' })
    }
    const [result] = await pool.execute('DELETE FROM batches WHERE id = ?', [id])
    if (!result.affectedRows) return response.status(404).json({ success: false, message: 'Batch not found.' })
    return response.status(200).json({ success: true, message: 'Batch deleted successfully.' })
  } catch (error) {
    if (error.code === 'ER_ROW_IS_REFERENCED_2' || error.code === 'ER_ROW_IS_REFERENCED') return response.status(409).json({ success: false, message: 'This batch has enrolled students or dependent records and cannot be deleted.' })
    console.error('Could not delete batch.')
    return response.status(500).json({ success: false, message: 'Unable to delete batch right now.' })
  }
}
