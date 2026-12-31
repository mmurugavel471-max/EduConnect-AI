import { open, unlink } from 'node:fs/promises'
import path from 'node:path'
import pool from '../config/db.js'
import { uploadRoot } from '../middleware/assignmentUpload.js'

const signatureChecks = {
  '.pdf': (bytes) => bytes.subarray(0, 5).toString() === '%PDF-',
  '.doc': (bytes) => bytes.subarray(0, 8).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])),
  '.docx': (bytes) => bytes.subarray(0, 2).toString() === 'PK',
  '.zip': (bytes) => bytes.subarray(0, 2).toString() === 'PK',
  '.jpg': (bytes) => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff,
  '.jpeg': (bytes) => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff,
  '.png': (bytes) => bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
}
const storedNamePattern = /^[0-9a-f-]{36}\.(pdf|doc|docx|jpg|jpeg|png|zip)$/i

export async function verifyUploadedAttachment(file) {
  if (!file) return true
  const extension = path.extname(file.filename).toLowerCase()
  const verify = signatureChecks[extension]
  if (!verify) return false
  let handle
  try {
    handle = await open(file.path, 'r')
    const bytes = Buffer.alloc(8)
    const { bytesRead } = await handle.read(bytes, 0, bytes.length, 0)
    return bytesRead >= 4 && verify(bytes.subarray(0, bytesRead))
  } catch { return false }
  finally { await handle?.close() }
}

export async function removeUploadedAttachment(file) {
  if (!file?.path) return
  try { await unlink(file.path) } catch (error) { if (error.code !== 'ENOENT') console.error('Could not remove rejected attachment.', error.code) }
}

export function attachmentStorageName(file) { return file ? path.basename(file.filename) : null }

export async function downloadSubmissionAttachment(req, res, access) {
  const submissionId = Number(req.params.submissionId)
  if (!Number.isSafeInteger(submissionId) || submissionId < 1) return res.status(400).json({ success: false, message: 'A valid submission ID is required.' })
  try {
    let sql = `SELECT s.attachment_path,a.id AS assignment_id FROM assignment_submissions s JOIN assignments a ON a.id=s.assignment_id JOIN batches b ON b.id=a.batch_id WHERE s.id=?`
    const params = [submissionId]
    if (access === 'student') { sql += ' AND s.student_id=?'; params.push(req.auth.id) }
    else if (access === 'teacher') { sql += ' AND a.teacher_id=? AND b.teacher_id=?'; params.push(req.auth.id, req.auth.id) }
    const [rows] = await pool.execute(sql, params)
    const row = rows[0]
    if (!row) return res.status(404).json({ success: false, message: 'Attachment not found or access denied.' })
    if (!row.attachment_path || !storedNamePattern.test(row.attachment_path)) return res.status(404).json({ success: false, message: 'Attachment not found.' })
    const filePath = path.resolve(uploadRoot, row.attachment_path)
    if (!filePath.startsWith(`${path.resolve(uploadRoot)}${path.sep}`)) return res.status(404).json({ success: false, message: 'Attachment not found.' })
    const extension = path.extname(row.attachment_path).toLowerCase()
    return res.download(filePath, `assignment-${row.assignment_id}-submission${extension}`, (error) => {
      if (error && !res.headersSent) res.status(error.code === 'ENOENT' ? 404 : 500).json({ success: false, message: error.code === 'ENOENT' ? 'Attachment file is unavailable.' : 'Unable to download attachment.' })
    })
  } catch (error) { console.error('Could not download submission attachment.', error.code); return res.status(500).json({ success: false, message: 'Unable to download attachment right now.' }) }
}
