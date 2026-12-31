import pool from '../config/db.js'

const STATUSES = new Set(['draft', 'published', 'closed'])
const hasOwn = (value, key) => Object.prototype.hasOwnProperty.call(value ?? {}, key)
function id(raw) { const value = Number(raw); return Number.isSafeInteger(value) && value > 0 ? value : null }
function fail(response, status, message) { return response.status(status).json({ success: false, message }) }
function dateTime(value) { if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return false; const d = new Date(value); return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 16) === value }
function parseAssignment(body) {
  const v = body ?? {}
  if (typeof v.title !== 'string' || !v.title.trim() || v.title.trim().length > 200) return { error: 'Title is required and must be 200 characters or fewer.' }
  const batchId = id(v.batch_id); const teacherId = id(v.teacher_id)
  if (!batchId || !teacherId) return { error: 'Select a valid batch and teacher.' }
  if (!dateTime(v.due_date)) return { error: 'Enter a valid due date and time.' }
  const marks = Number(v.total_marks)
  if (!Number.isFinite(marks) || marks < 0 || marks > 999999.99) return { error: 'Total marks must be between 0 and 999999.99.' }
  const status = v.status ?? 'draft'
  if (!STATUSES.has(status)) return { error: 'Status must be draft, published, or closed.' }
  for (const key of ['description', 'instructions']) if (v[key] != null && (typeof v[key] !== 'string' || v[key].length > 20000)) return { error: `${key} must be text of 20000 characters or fewer.` }
  return { value: { title: v.title.trim(), batchId, teacherId, dueDate: `${v.due_date.replace('T', ' ')}:00`, marks, status, description: v.description?.trim() || null, instructions: v.instructions?.trim() || null, attachmentPath: v.attachment_path || null } }
}
const fields = `a.id, a.batch_id, a.teacher_id, a.title, a.description, a.instructions, (a.attachment_path IS NOT NULL) AS has_attachment, DATE_FORMAT(a.due_date, '%Y-%m-%dT%H:%i') AS due_date, a.total_marks, a.status, a.created_at, a.updated_at, b.name AS batch_name, c.name AS course_name, t.name AS teacher_name, COUNT(DISTINCT e.student_id) AS enrolled_count, COUNT(DISTINCT s.id) AS submission_count, COUNT(DISTINCT CASE WHEN s.status IN ('submitted','late') THEN s.id END) AS pending_count, COUNT(DISTINCT CASE WHEN s.status = 'late' THEN s.id END) AS late_count, COUNT(DISTINCT CASE WHEN s.status = 'reviewed' THEN s.id END) AS reviewed_count`
const joins = ` FROM assignments a JOIN batches b ON b.id=a.batch_id JOIN courses c ON c.id=b.course_id JOIN users t ON t.id=a.teacher_id LEFT JOIN enrollments e ON e.batch_id=a.batch_id AND e.status='active' LEFT JOIN assignment_submissions s ON s.assignment_id=a.id`
const group = ' GROUP BY a.id'
async function references(connection, batchId, teacherId) {
  const [rows] = await connection.execute('SELECT b.id FROM batches b WHERE b.id=? AND b.teacher_id=? LIMIT 1', [batchId, teacherId])
  return rows.length > 0
}
function filters(query) {
  const where = []; const params = []
  const search = query.search ?? ''
  if (typeof search !== 'string' || search.length > 150) return { error: 'Search must be 150 characters or fewer.' }
  if (search.trim()) { where.push('(a.title LIKE ? OR b.name LIKE ? OR t.name LIKE ? OR c.name LIKE ?)'); params.push(...Array(4).fill(`%${search.trim()}%`)) }
  for (const [key, column] of [['status', 'a.status'], ['batch_id', 'a.batch_id'], ['teacher_id', 'a.teacher_id']]) if (query[key] && query[key] !== 'all') { const value = key === 'status' ? query[key] : id(query[key]); if (key === 'status' ? !STATUSES.has(value) : !value) return { error: `Invalid ${key} filter.` }; where.push(`${column}=?`); params.push(value) }
  if (query.due_from) { if (typeof query.due_from !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(query.due_from)) return { error: 'Invalid due_from date.' }; where.push('a.due_date >= ?'); params.push(`${query.due_from} 00:00:00`) }
  if (query.due_to) { if (typeof query.due_to !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(query.due_to)) return { error: 'Invalid due_to date.' }; where.push('a.due_date < DATE_ADD(?, INTERVAL 1 DAY)'); params.push(`${query.due_to} 00:00:00`) }
  return { sql: where.length ? ` WHERE ${where.join(' AND ')}` : '', params }
}
export async function listAssignments(req, res) {
  const f = filters(req.query); if (f.error) return fail(res, 400, f.error)
  const page = Number(req.query.page ?? 1); const limit = Number(req.query.limit ?? 10)
  if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(limit) || limit < 1 || limit > 100) return fail(res, 400, 'Page must be positive and limit must be between 1 and 100.')
  try {
    const [rows] = await pool.execute(`SELECT ${fields}${joins}${f.sql}${group} ORDER BY a.created_at DESC,a.id DESC LIMIT ? OFFSET ?`, [...f.params, limit, (page - 1) * limit])
    const [count] = await pool.execute(`SELECT COUNT(*) total FROM assignments a JOIN batches b ON b.id=a.batch_id JOIN courses c ON c.id=b.course_id JOIN users t ON t.id=a.teacher_id${f.sql}`, f.params)
    const [stats] = await pool.execute("SELECT COUNT(*) total, SUM(status='published') published FROM assignments")
    const [pending] = await pool.execute("SELECT COUNT(*) total FROM assignment_submissions WHERE status IN ('submitted','late')")
    const [reviewed] = await pool.execute("SELECT COUNT(*) total FROM assignment_submissions WHERE status='reviewed'")
    const total = Number(count[0].total)
    return res.json({ success: true, assignments: rows, statistics: { total: Number(stats[0].total), published: Number(stats[0].published || 0), pending_submissions: Number(pending[0].total), reviewed: Number(reviewed[0].total) }, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } })
  } catch (error) { console.error('Could not list assignments.', error.code); return fail(res, 500, 'Unable to retrieve assignments right now.') }
}
export async function getAssignment(req, res) {
  const assignmentId = id(req.params.id); if (!assignmentId) return fail(res, 400, 'A valid assignment ID is required.')
  try { const [rows] = await pool.execute(`SELECT ${fields}${joins} WHERE a.id=?${group} LIMIT 1`, [assignmentId]); return rows[0] ? res.json({ success: true, assignment: rows[0] }) : fail(res, 404, 'Assignment not found.') }
  catch (error) { console.error('Could not retrieve assignment.', error.code); return fail(res, 500, 'Unable to retrieve assignment right now.') }
}
async function saveAssignment(req, res, editing) {
  const assignmentId = editing ? id(req.params.id) : null; if (editing && !assignmentId) return fail(res, 400, 'A valid assignment ID is required.')
  const parsed = parseAssignment(req.body); if (parsed.error) return fail(res, 400, parsed.error)
  const connection = await pool.getConnection()
  try {
    await connection.beginTransaction()
    if (!await references(connection, parsed.value.batchId, parsed.value.teacherId)) { await connection.rollback(); return fail(res, 400, 'The selected teacher must be assigned to the selected batch.') }
    if (editing) {
      const [current] = await connection.execute('SELECT id FROM assignments WHERE id=? FOR UPDATE', [assignmentId])
      if (!current.length) { await connection.rollback(); return fail(res, 404, 'Assignment not found.') }
      const [awarded] = await connection.execute('SELECT MAX(marks_obtained) AS highest_mark FROM assignment_submissions WHERE assignment_id=?', [assignmentId])
      if (awarded[0].highest_mark !== null && Number(awarded[0].highest_mark) > parsed.value.marks) { await connection.rollback(); return fail(res, 409, 'Total marks cannot be lower than marks already awarded.') }
      const [result] = await connection.execute('UPDATE assignments SET batch_id=?,teacher_id=?,title=?,description=?,instructions=?,due_date=?,total_marks=?,status=? WHERE id=?', [parsed.value.batchId, parsed.value.teacherId, parsed.value.title, parsed.value.description, parsed.value.instructions, parsed.value.dueDate, parsed.value.marks, parsed.value.status, assignmentId])
      if (!result.affectedRows) { const [found] = await connection.execute('SELECT id FROM assignments WHERE id=?', [assignmentId]); if (!found.length) { await connection.rollback(); return fail(res, 404, 'Assignment not found.') } }
    } else {
      const [result] = await connection.execute('INSERT INTO assignments (batch_id,teacher_id,title,description,instructions,due_date,total_marks,status) VALUES (?,?,?,?,?,?,?,?)', [parsed.value.batchId, parsed.value.teacherId, parsed.value.title, parsed.value.description, parsed.value.instructions, parsed.value.dueDate, parsed.value.marks, parsed.value.status]); req.params.id = result.insertId
    }
    await connection.commit()
    const [rows] = await pool.execute(`SELECT ${fields}${joins} WHERE a.id=?${group} LIMIT 1`, [editing ? assignmentId : req.params.id])
    return res.status(editing ? 200 : 201).json({ success: true, message: editing ? 'Assignment updated.' : 'Assignment created.', assignment: rows[0] })
  } catch (error) { await connection.rollback(); console.error('Could not save assignment.', error.code); return fail(res, 500, 'Unable to save assignment right now.') }
  finally { connection.release() }
}
export const createAssignment = (req, res) => saveAssignment(req, res, false)
export const updateAssignment = (req, res) => saveAssignment(req, res, true)
export async function updateAssignmentStatus(req, res) {
  const assignmentId = id(req.params.id); const status = req.body?.status
  if (!assignmentId) return fail(res, 400, 'A valid assignment ID is required.')
  if (!STATUSES.has(status)) return fail(res, 400, 'Status must be draft, published, or closed.')
  try { const [result] = await pool.execute('UPDATE assignments SET status=? WHERE id=?', [status, assignmentId]); if (!result.affectedRows) { const [found] = await pool.execute('SELECT id FROM assignments WHERE id=?', [assignmentId]); if (!found.length) return fail(res, 404, 'Assignment not found.') }; return res.json({ success: true, message: `Assignment ${status}.` }) }
  catch (error) { console.error('Could not update assignment status.', error.code); return fail(res, 500, 'Unable to update assignment status right now.') }
}
export async function deleteAssignment(req, res) {
  const assignmentId = id(req.params.id); if (!assignmentId) return fail(res, 400, 'A valid assignment ID is required.')
  try { const [submissions] = await pool.execute('SELECT id FROM assignment_submissions WHERE assignment_id=? LIMIT 1', [assignmentId]); if (submissions.length) return fail(res, 409, 'Assignments with submissions are retained to preserve submission history. Close the assignment instead.'); const [result] = await pool.execute('DELETE FROM assignments WHERE id=?', [assignmentId]); return result.affectedRows ? res.json({ success: true, message: 'Assignment deleted.' }) : fail(res, 404, 'Assignment not found.') }
  catch (error) { console.error('Could not delete assignment.', error.code); return fail(res, 500, 'Unable to delete assignment right now.') }
}
export async function listSubmissions(req, res) {
  const assignmentId = id(req.params.id); if (!assignmentId) return fail(res, 400, 'A valid assignment ID is required.')
  const page = Number(req.query.page ?? 1); const limit = Number(req.query.limit ?? 100); if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(limit) || limit < 1 || limit > 100) return fail(res, 400, 'Invalid pagination.')
  try {
    const [assignment] = await pool.execute('SELECT id,batch_id FROM assignments WHERE id=?', [assignmentId]); if (!assignment.length) return fail(res, 404, 'Assignment not found.')
    const [rows] = await pool.execute("SELECT u.id AS student_id,u.name AS student_name,u.email AS student_email,s.id AS submission_id,s.submission_text,(s.attachment_path IS NOT NULL) AS has_attachment,s.submitted_at,s.marks_obtained,s.teacher_feedback,s.status FROM enrollments e JOIN users u ON u.id=e.student_id AND LOWER(u.role)='student' LEFT JOIN assignment_submissions s ON s.assignment_id=? AND s.student_id=u.id WHERE e.batch_id=? AND e.status='active' ORDER BY u.name,u.id LIMIT ? OFFSET ?", [assignmentId, assignment[0].batch_id, limit, (page - 1) * limit])
    const [count] = await pool.execute("SELECT COUNT(*) total FROM enrollments WHERE batch_id=? AND status='active'", [assignment[0].batch_id]); const total = Number(count[0].total)
    return res.json({ success: true, submissions: rows, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } })
  } catch (error) { console.error('Could not list submissions.', error.code); return fail(res, 500, 'Unable to retrieve submissions right now.') }
}
export async function getSubmission(req, res) {
  const submissionId = id(req.params.submissionId); if (!submissionId) return fail(res, 400, 'A valid submission ID is required.')
  try { const [rows] = await pool.execute("SELECT s.id,s.assignment_id,s.student_id,u.name AS student_name,u.email AS student_email,s.submission_text,(s.attachment_path IS NOT NULL) AS has_attachment,s.submitted_at,s.marks_obtained,s.teacher_feedback,s.status,a.total_marks,a.due_date FROM assignment_submissions s JOIN users u ON u.id=s.student_id JOIN assignments a ON a.id=s.assignment_id WHERE s.id=?", [submissionId]); return rows[0] ? res.json({ success: true, submission: rows[0] }) : fail(res, 404, 'Submission not found.') }
  catch (error) { console.error('Could not retrieve submission.', error.code); return fail(res, 500, 'Unable to retrieve submission right now.') }
}
export async function reviewSubmission(req, res) {
  const submissionId = id(req.params.submissionId); if (!submissionId) return fail(res, 400, 'A valid submission ID is required.')
  const marks = Number(req.body?.marks_obtained); const feedback = req.body?.teacher_feedback ?? null
  if (!Number.isFinite(marks) || marks < 0 || typeof feedback === 'string' && feedback.length > 20000 || feedback !== null && typeof feedback !== 'string') return fail(res, 400, 'Enter valid marks and feedback.')
  const connection = await pool.getConnection()
  try {
    await connection.beginTransaction()
    const [references] = await connection.execute('SELECT assignment_id FROM assignment_submissions WHERE id=?', [submissionId])
    if (!references.length) { await connection.rollback(); return fail(res, 404, 'Submission not found.') }
    const assignmentId = references[0].assignment_id
    const [assignments] = await connection.execute('SELECT total_marks FROM assignments WHERE id=? FOR UPDATE', [assignmentId])
    const [submissions] = await connection.execute('SELECT id FROM assignment_submissions WHERE id=? AND assignment_id=? FOR UPDATE', [submissionId, assignmentId])
    if (!assignments.length || !submissions.length) { await connection.rollback(); return fail(res, 404, 'Submission not found.') }
    if (marks > Number(assignments[0].total_marks)) { await connection.rollback(); return fail(res, 400, 'Marks cannot exceed the assignment total.') }
    await connection.execute("UPDATE assignment_submissions SET marks_obtained=?,teacher_feedback=?,status='reviewed' WHERE id=?", [marks, feedback?.trim() || null, submissionId])
    await connection.commit()
    return res.json({ success: true, message: 'Submission reviewed.' })
  }
  catch (error) { await connection.rollback(); console.error('Could not review submission.', error.code); return fail(res, 500, 'Unable to review submission right now.') }
  finally { connection.release() }
}
