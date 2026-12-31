import { Router } from 'express'
import { getTeacherSubmission, listTeacherAssignments, listTeacherSubmissions, reviewTeacherSubmission } from '../controllers/teacherAssignmentController.js'
import { downloadSubmissionAttachment } from '../controllers/assignmentFileController.js'
import { requireAuth } from '../middleware/requireAuth.js'
import { requireRole } from '../middleware/requireRole.js'

const router = Router()
router.use(requireAuth, requireRole('teacher'))
router.get('/assignments', listTeacherAssignments)
router.get('/assignments/:id/submissions', listTeacherSubmissions)
router.get('/submissions/:submissionId', getTeacherSubmission)
router.patch('/submissions/:submissionId/review', reviewTeacherSubmission)
router.get('/submissions/:submissionId/attachment', (req, res) => downloadSubmissionAttachment(req, res, 'teacher'))
export default router
