import pool from '../config/db.js'

const id = (value) => { const number = Number(value); return Number.isSafeInteger(number) && number > 0 ? number : null }
const fail = (res, status, message) => res.status(status).json({ success: false, message })
const validSubmissionStatuses = new Set(['submitted', 'late', 'reviewed'])

export async function listTeacherAssignments(req, res) {
  const status = req.query.status ?? 'all'
  if (!['all', 'draft', 'published', 'closed'].includes(status)) return fail(res, 400, 'Invalid assignment status filter.')
  try {
    const params = [req.auth.id]
    let where = ' WHERE a.teacher_id=? AND b.teacher_id=?'
    params.push(req.auth.id)
    if (status !== 'all') { where += ' AND a.status=?'; params.push(status) }
    const [rows] = await pool.execute(`SELECT a.id,a.batch_id,a.title,a.description,a.instructions,DATE_FORMAT(a.due_date,'%Y-%m-%dT%H:%i:%s') AS due_date,a.total_marks,a.status,b.name AS batch_name,c.name AS course_name,COUNT(s.id) AS submission_count,COUNT(CASE WHEN s.status IN ('submitted','late') THEN 1 END) AS pending_count,COUNT(CASE WHEN s.status='late' THEN 1 END) AS late_count,COUNT(CASE WHEN s.status='reviewed' THEN 1 END) AS reviewed_count FROM assignments a JOIN batches b ON b.id=a.batch_id JOIN courses c ON c.id=b.course_id LEFT JOIN assignment_submissions s ON s.assignment_id=a.id${where} GROUP BY a.id ORDER BY a.due_date ASC,a.id DESC`, params)
    return res.json({ success: true, assignments: rows })
  } catch (error) { console.error('Could not list teacher assignments.', error.code); return fail(res, 500, 'Unable to retrieve assignments right now.') }
}

export async function listTeacherSubmissions(req, res) {
  const assignmentId = id(req.params.id); if (!assignmentId) return fail(res, 400, 'A valid assignment ID is required.')
  const status = req.query.status ?? 'all'
  if (status !== 'all' && !validSubmissionStatuses.has(status)) return fail(res, 400, 'Invalid submission status filter.')
  const page = Number(req.query.page ?? 1); const limit = Number(req.query.limit ?? 50)
  if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(limit) || limit < 1 || limit > 100) return fail(res, 400, 'Invalid pagination.')
  const params = [assignmentId, req.auth.id, req.auth.id]
  const statusSql = status === 'all' ? '' : ' AND s.status=?'
  if (status !== 'all') params.push(status)
  try {
    const [assignments] = await pool.execute('SELECT id FROM assignments WHERE id=? AND teacher_id=? LIMIT 1', [assignmentId, req.auth.id])
    if (!assignments.length) return fail(res, 404, 'Assignment not found or not assigned to this teacher.')
    const [rows] = await pool.execute(`SELECT s.id AS submission_id,s.assignment_id,s.student_id,u.name AS student_name,u.email AS student_email,s.submission_text,(s.attachment_path IS NOT NULL) AS has_attachment,DATE_FORMAT(s.submitted_at,'%Y-%m-%dT%H:%i:%s') AS submitted_at,s.marks_obtained,s.teacher_feedback,s.status,a.total_marks,DATE_FORMAT(a.due_date,'%Y-%m-%dT%H:%i:%s') AS due_date,b.name AS batch_name,c.name AS course_name FROM assignment_submissions s JOIN assignments a ON a.id=s.assignment_id JOIN batches b ON b.id=a.batch_id JOIN courses c ON c.id=b.course_id JOIN users u ON u.id=s.student_id AND LOWER(u.role)='student' WHERE s.assignment_id=? AND a.teacher_id=? AND b.teacher_id=?${statusSql} ORDER BY s.submitted_at DESC,s.id DESC LIMIT ? OFFSET ?`, [...params, limit, (page - 1) * limit])
    const [counts] = await pool.execute(`SELECT COUNT(*) total FROM assignment_submissions s JOIN assignments a ON a.id=s.assignment_id JOIN batches b ON b.id=a.batch_id WHERE s.assignment_id=? AND a.teacher_id=? AND b.teacher_id=?${statusSql}`, params)
    const total = Number(counts[0].total)
    return res.json({ success: true, submissions: rows, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } })
  } catch (error) { console.error('Could not list teacher submissions.', error.code); return fail(res, 500, 'Unable to retrieve submissions right now.') }
}

export async function getTeacherSubmission(req, res) {
  const submissionId = id(req.params.submissionId); if (!submissionId) return fail(res, 400, 'A valid submission ID is required.')
  try {
    const [rows] = await pool.execute("SELECT s.id AS submission_id,s.assignment_id,s.student_id,u.name AS student_name,u.email AS student_email,s.submission_text,(s.attachment_path IS NOT NULL) AS has_attachment,DATE_FORMAT(s.submitted_at,'%Y-%m-%dT%H:%i:%s') AS submitted_at,s.marks_obtained,s.teacher_feedback,s.status,a.title,a.total_marks,DATE_FORMAT(a.due_date,'%Y-%m-%dT%H:%i:%s') AS due_date,b.name AS batch_name,c.name AS course_name FROM assignment_submissions s JOIN users u ON u.id=s.student_id AND LOWER(u.role)='student' JOIN assignments a ON a.id=s.assignment_id JOIN batches b ON b.id=a.batch_id JOIN courses c ON c.id=b.course_id WHERE s.id=? AND a.teacher_id=? AND b.teacher_id=?", [submissionId, req.auth.id, req.auth.id])
    return rows[0] ? res.json({ success: true, submission: rows[0] }) : fail(res, 404, 'Submission not found or not assigned to this teacher.')
  } catch (error) { console.error('Could not retrieve teacher submission.', error.code); return fail(res, 500, 'Unable to retrieve submission right now.') }
}

export async function reviewTeacherSubmission(req, res) {
  const submissionId = id(req.params.submissionId); if (!submissionId) return fail(res, 400, 'A valid submission ID is required.')
  const rawMarks = req.body?.marks_obtained
  const marks = Number(rawMarks)
  const feedback = req.body?.teacher_feedback ?? null
  if (rawMarks === '' || rawMarks === null || rawMarks === undefined || !Number.isFinite(marks) || marks < 0 || typeof feedback === 'string' && feedback.length > 20000 || feedback !== null && typeof feedback !== 'string') return fail(res, 400, 'Enter valid non-negative marks and feedback.')
  const connection = await pool.getConnection()
  try {
    await connection.beginTransaction()
    const [references] = await connection.execute('SELECT assignment_id FROM assignment_submissions WHERE id=?', [submissionId])
    if (!references.length) { await connection.rollback(); return fail(res, 404, 'Submission not found.') }
    const assignmentId = references[0].assignment_id
    const [assignments] = await connection.execute('SELECT a.total_marks FROM assignments a JOIN batches b ON b.id=a.batch_id WHERE a.id=? AND a.teacher_id=? AND b.teacher_id=? FOR UPDATE', [assignmentId, req.auth.id, req.auth.id])
    if (!assignments.length) { await connection.rollback(); return fail(res, 404, 'Submission not found or not assigned to this teacher.') }
    const [submissions] = await connection.execute('SELECT id FROM assignment_submissions WHERE id=? AND assignment_id=? FOR UPDATE', [submissionId, assignmentId])
    if (!submissions.length) { await connection.rollback(); return fail(res, 404, 'Submission not found.') }
    if (marks > Number(assignments[0].total_marks)) { await connection.rollback(); return fail(res, 400, 'Marks cannot exceed the assignment total.') }
    await connection.execute("UPDATE assignment_submissions SET marks_obtained=?,teacher_feedback=?,status='reviewed' WHERE id=?", [marks, feedback?.trim() || null, submissionId])
    await connection.commit()
    return res.json({ success: true, message: 'Submission reviewed.' })
  } catch (error) { await connection.rollback(); console.error('Could not review teacher submission.', error.code); return fail(res, 500, 'Unable to review submission right now.') }
  finally { connection.release() }
}
