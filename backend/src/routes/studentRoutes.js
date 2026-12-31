import { Router } from 'express'
import { createStudentSubmission, getStudentAssignment, getStudentSubmission, listStudentAssignments, updateStudentSubmission } from '../controllers/studentAssignmentController.js'
import { downloadSubmissionAttachment } from '../controllers/assignmentFileController.js'
import { assignmentAttachmentUpload } from '../middleware/assignmentUpload.js'
import { requireAuth } from '../middleware/requireAuth.js'
import { requireRole } from '../middleware/requireRole.js'

const router = Router()
router.use(requireAuth, requireRole('student'))
router.get('/assignments', listStudentAssignments)
router.get('/assignments/:id', getStudentAssignment)
router.post('/assignments/:id/submit', assignmentAttachmentUpload, createStudentSubmission)
router.put('/assignments/:id/submission', assignmentAttachmentUpload, updateStudentSubmission)
router.get('/assignments/:id/submission', getStudentSubmission)
router.get('/submissions/:submissionId/attachment', (req, res) => downloadSubmissionAttachment(req, res, 'student'))
export default router
