import { mkdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { randomUUID } from 'node:crypto'
import multer from 'multer'

const uploadRoot = fileURLToPath(new URL('../../private_uploads/assignment-submissions/', import.meta.url))
mkdirSync(uploadRoot, { recursive: true })

const allowed = new Map([
  ['.pdf', new Set(['application/pdf'])],
  ['.doc', new Set(['application/msword', 'application/vnd.ms-word', 'application/octet-stream'])],
  ['.docx', new Set(['application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/zip', 'application/octet-stream'])],
  ['.jpg', new Set(['image/jpeg'])],
  ['.jpeg', new Set(['image/jpeg'])],
  ['.png', new Set(['image/png'])],
  ['.zip', new Set(['application/zip', 'application/x-zip-compressed', 'application/octet-stream'])],
])

const storage = multer.diskStorage({
  destination: (_req, _file, callback) => callback(null, uploadRoot),
  filename: (_req, file, callback) => callback(null, `${randomUUID()}${path.extname(file.originalname).toLowerCase()}`),
})

const uploader = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024, files: 1, fields: 4, fieldSize: 256 * 1024 },
  fileFilter: (_req, file, callback) => {
    const extension = path.extname(file.originalname).toLowerCase()
    const mimes = allowed.get(extension)
    if (!mimes || !mimes.has(file.mimetype.toLowerCase())) return callback(new Error('File type and extension are not supported.'))
    return callback(null, true)
  },
}).single('attachment')

export function assignmentAttachmentUpload(req, res, next) {
  uploader(req, res, (error) => {
    if (!error) return next()
    const status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400
    return res.status(status).json({ success: false, message: error.code === 'LIMIT_FILE_SIZE' ? 'Attachments must be 10 MB or smaller.' : error.message || 'Invalid attachment upload.' })
  })
}

export { uploadRoot }
