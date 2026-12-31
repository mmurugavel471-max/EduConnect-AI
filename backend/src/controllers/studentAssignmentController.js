import { unlink } from 'node:fs/promises'
import path from 'node:path'
import pool from '../config/db.js'
import { uploadRoot } from '../middleware/assignmentUpload.js'
import { attachmentStorageName, removeUploadedAttachment, verifyUploadedAttachment } from './assignmentFileController.js'

const fail = (res, status, message) => res.status(status).json({ success: false, message })
const id = (value) => { const number = Number(value); return Number.isSafeInteger(number) && number > 0 ? number : null }
function submissionText(body) {
  const text = body?.submission_text ?? ''
  if (typeof text !== 'string' || text.length > 20000) return { error: 'Submission text must be 20000 characters or fewer.' }
  return { value: text.trim() }
}
const attachmentExists = '(s.attachment_path IS NOT NULL) AS has_attachment'
const studentAssignmentSelect = `SELECT a.id,a.title,a.description,a.instructions,DATE_FORMAT(a.due_date,'%Y-%m-%dT%H:%i:%s') AS due_date,a.total_marks,a.status,b.id AS batch_id,b.name AS batch_name,c.name AS course_name,t.name AS teacher_name,s.id AS submission_id,s.submission_text,${attachmentExists},DATE_FORMAT(s.submitted_at,'%Y-%m-%dT%H:%i:%s') AS submitted_at,s.status AS submission_status,s.marks_obtained,s.teacher_feedback,(a.due_date < CURRENT_TIMESTAMP) AS overdue FROM assignments a JOIN batches b ON b.id=a.batch_id JOIN courses c ON c.id=b.course_id JOIN users t ON t.id=a.teacher_id JOIN enrollments e ON e.batch_id=a.batch_id AND e.student_id=? AND e.status='active' LEFT JOIN assignment_submissions s ON s.assignment_id=a.id AND s.student_id=e.student_id`

export async function listStudentAssignments(req, res) {
  const status = req.query.status ?? 'all'
  if (!['all', 'pending', 'submitted', 'late', 'reviewed', 'overdue'].includes(status)) return fail(res, 400, 'Invalid assignment status filter.')
  try {
    const conditions = ["(a.status='published' OR s.id IS NOT NULL)"]
    if (status === 'pending') conditions.push("a.status='published' AND s.id IS NULL AND a.due_date >= CURRENT_TIMESTAMP")
    if (status === 'overdue') conditions.push("a.status='published' AND s.id IS NULL AND a.due_date < CURRENT_TIMESTAMP")
    if (['submitted', 'late', 'reviewed'].includes(status)) { conditions.push('s.status=?') }
    const params = [req.auth.id, ...(conditions.length > 1 && ['submitted', 'late', 'reviewed'].includes(status) ? [status] : [])]
    const [rows] = await pool.execute(`${studentAssignmentSelect} WHERE ${conditions.join(' AND ')} ORDER BY a.due_date ASC,a.id DESC`, params)
    return res.json({ success: true, assignments: rows })
  } catch (error) { console.error('Could not list student assignments.', error.code); return fail(res, 500, 'Unable to retrieve assignments right now.') }
}

export async function getStudentAssignment(req, res) {
  const assignmentId = id(req.params.id); if (!assignmentId) return fail(res, 400, 'A valid assignment ID is required.')
  try {
    const [rows] = await pool.execute(`${studentAssignmentSelect} WHERE a.id=? AND (a.status='published' OR s.id IS NOT NULL) LIMIT 1`, [req.auth.id, assignmentId])
    return rows[0] ? res.json({ success: true, assignment: rows[0] }) : fail(res, 404, 'Published assignment not found for an active enrollment.')
  } catch (error) { console.error('Could not retrieve student assignment.', error.code); return fail(res, 500, 'Unable to retrieve assignment right now.') }
}

export async function getStudentSubmission(req, res) {
  const assignmentId = id(req.params.id); if (!assignmentId) return fail(res, 400, 'A valid assignment ID is required.')
  try {
    const [rows] = await pool.execute("SELECT s.id,s.assignment_id,s.submission_text,(s.attachment_path IS NOT NULL) AS has_attachment,DATE_FORMAT(s.submitted_at,'%Y-%m-%dT%H:%i:%s') AS submitted_at,s.status,s.marks_obtained,s.teacher_feedback,a.total_marks,DATE_FORMAT(a.due_date,'%Y-%m-%dT%H:%i:%s') AS due_date,(a.due_date >= CURRENT_TIMESTAMP) AS before_deadline,a.status AS assignment_status FROM assignment_submissions s JOIN assignments a ON a.id=s.assignment_id JOIN enrollments e ON e.batch_id=a.batch_id AND e.student_id=s.student_id AND e.status='active' WHERE s.assignment_id=? AND s.student_id=? LIMIT 1", [assignmentId, req.auth.id])
    return rows[0] ? res.json({ success: true, submission: rows[0] }) : fail(res, 404, 'Submission not found.')
  } catch (error) { console.error('Could not retrieve student submission.', error.code); return fail(res, 500, 'Unable to retrieve submission right now.') }
}

async function checkAssignmentAndEnrollment(connection, assignmentId, studentId) {
  const [assignments] = await connection.execute('SELECT id,batch_id,status,due_date FROM assignments WHERE id=? FOR UPDATE', [assignmentId])
  if (!assignments.length) return { error: 'Assignment not found.', status: 404 }
  const assignment = assignments[0]
  const [enrollment] = await connection.execute("SELECT id FROM enrollments WHERE batch_id=? AND student_id=? AND status='active' LIMIT 1 FOR UPDATE", [assignment.batch_id, studentId])
  if (!enrollment.length) return { error: 'An active enrollment in this assignment batch is required.', status: 403 }
  if (assignment.status !== 'published') return { error: 'Only published assignments accept submissions.', status: 409 }
  return { assignment }
}

async function handleSubmission(req, res, resubmission) {
  const assignmentId = id(req.params.id); if (!assignmentId) { await removeUploadedAttachment(req.file); return fail(res, 400, 'A valid assignment ID is required.') }
  const parsedText = submissionText(req.body)
  if (parsedText.error) { await removeUploadedAttachment(req.file); return fail(res, 400, parsedText.error) }
  if (!await verifyUploadedAttachment(req.file)) { await removeUploadedAttachment(req.file); return fail(res, 400, 'The attachment contents do not match the selected file type.') }
  if (!resubmission && !parsedText.value && !req.file) return fail(res, 400, 'Enter submission text or attach a file.')
  let connection
  let keepNewUpload = false
  try {
    connection = await pool.getConnection()
    await connection.beginTransaction()
    const checked = await checkAssignmentAndEnrollment(connection, assignmentId, req.auth.id)
    if (checked.error) { await connection.rollback(); return fail(res, checked.status, checked.error) }
    const [dates] = await connection.execute('SELECT (due_date < CURRENT_TIMESTAMP) AS is_late,(due_date >= CURRENT_TIMESTAMP) AS before_deadline FROM assignments WHERE id=?', [assignmentId])
    if (resubmission && !dates[0].before_deadline) { await connection.rollback(); return fail(res, 409, 'Resubmissions are closed after the assignment deadline.') }
    const [existing] = await connection.execute('SELECT id,attachment_path FROM assignment_submissions WHERE assignment_id=? AND student_id=? FOR UPDATE', [assignmentId, req.auth.id])
    if (!resubmission && existing.length) { await connection.rollback(); return fail(res, 409, 'A submission already exists. Use the resubmit action before the deadline.') }
    if (resubmission && !existing.length) { await connection.rollback(); return fail(res, 404, 'There is no existing submission to update.') }
    if (resubmission && !parsedText.value && !req.file && !existing[0].attachment_path) { await connection.rollback(); return fail(res, 400, 'Enter submission text or attach a file.') }
    const storageName = attachmentStorageName(req.file)
    let resultId
    if (resubmission) {
      resultId = existing[0].id
      await connection.execute("UPDATE assignment_submissions SET submission_text=?,attachment_path=COALESCE(?,attachment_path),submitted_at=CURRENT_TIMESTAMP,marks_obtained=NULL,teacher_feedback=NULL,status='submitted' WHERE id=?", [parsedText.value || null, storageName, resultId])
    } else {
      const submissionStatus = dates[0].is_late ? 'late' : 'submitted'
      const [result] = await connection.execute('INSERT INTO assignment_submissions (assignment_id,student_id,submission_text,attachment_path,submitted_at,status) VALUES (?,?,?,?,CURRENT_TIMESTAMP,?)', [assignmentId, req.auth.id, parsedText.value || null, storageName, submissionStatus])
      resultId = result.insertId
    }
    await connection.commit()
    keepNewUpload = Boolean(req.file)
    if (resubmission && req.file && existing[0].attachment_path && /^[0-9a-f-]{36}\.(pdf|doc|docx|jpg|jpeg|png|zip)$/i.test(existing[0].attachment_path)) {
      try { await unlink(path.resolve(uploadRoot, existing[0].attachment_path)) } catch (error) { if (error.code !== 'ENOENT') console.error('Could not remove replaced attachment.', error.code) }
    }
    const [rows] = await pool.execute("SELECT id,assignment_id,submission_text,(attachment_path IS NOT NULL) AS has_attachment,DATE_FORMAT(submitted_at,'%Y-%m-%dT%H:%i:%s') AS submitted_at,marks_obtained,teacher_feedback,status FROM assignment_submissions WHERE id=? AND student_id=?", [resultId, req.auth.id])
    return res.status(resubmission ? 200 : 201).json({ success: true, message: resubmission ? 'Submission updated.' : 'Assignment submitted.', submission: rows[0] })
  } catch (error) {
    if (connection) await connection.rollback()
    if (error.code === 'ER_DUP_ENTRY') return fail(res, 409, 'A submission already exists. Use the resubmit action before the deadline.')
    console.error('Could not save student submission.', error.code)
    return fail(res, 500, 'Unable to save submission right now.')
  } finally {
    connection?.release()
    if (!keepNewUpload) await removeUploadedAttachment(req.file)
  }
}

export const createStudentSubmission = (req, res) => handleSubmission(req, res, false)
export const updateStudentSubmission = (req, res) => handleSubmission(req, res, true)
