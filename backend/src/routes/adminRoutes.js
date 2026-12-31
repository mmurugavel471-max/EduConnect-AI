import { Router } from 'express'
import { createStudent, deleteStudent, getStudent, listStudents, updateStudent } from '../controllers/adminStudentController.js'
import { createTeacher, deleteTeacher, getTeacher, listTeachers, updateTeacher } from '../controllers/adminTeacherController.js'
import { createCourse, deleteCourse, getCourse, listCourses, updateCourse, updateCourseStatus } from '../controllers/adminCourseController.js'
import { createBatch, deleteBatch, getBatch, listBatches, updateBatch, updateBatchStatus } from '../controllers/adminBatchController.js'
import { createEnrollment, deleteEnrollment, getEnrollment, listEnrollments, updateEnrollment, updateEnrollmentStatus } from '../controllers/adminEnrollmentController.js'
import { createAttendanceSession, getAttendance, getAttendanceSession, getAttendanceSummary, getBatchAttendance, getStudentAttendanceHistory, saveAttendanceRecords, updateAttendanceRecord, updateAttendanceSession } from '../controllers/adminAttendanceController.js'
import { requireAdmin } from '../middleware/requireAdmin.js'
import { requireAuth } from '../middleware/requireAuth.js'
import { createAssignment, deleteAssignment, getAssignment, getSubmission, listAssignments, listSubmissions, reviewSubmission, updateAssignment, updateAssignmentStatus } from '../controllers/adminAssignmentController.js'
import { createAnnouncement, deleteAnnouncement, getAdminAnnouncement, listAdminAnnouncements, updateAnnouncement, updateAnnouncementStatus } from '../controllers/announcementController.js'
import { downloadSubmissionAttachment } from '../controllers/assignmentFileController.js'

const router = Router()

router.use(requireAuth, requireAdmin)
router.get('/students', listStudents)
router.get('/students/:id', getStudent)
router.post('/students', createStudent)
router.put('/students/:id', updateStudent)
router.delete('/students/:id', deleteStudent)
router.get('/teachers', listTeachers)
router.get('/teachers/:id', getTeacher)
router.post('/teachers', createTeacher)
router.put('/teachers/:id', updateTeacher)
router.delete('/teachers/:id', deleteTeacher)
router.get('/courses', listCourses)
router.get('/courses/:id', getCourse)
router.post('/courses', createCourse)
router.put('/courses/:id', updateCourse)
router.patch('/courses/:id/status', updateCourseStatus)
router.delete('/courses/:id', deleteCourse)
router.get('/batches', listBatches)
router.get('/batches/:id', getBatch)
router.post('/batches', createBatch)
router.put('/batches/:id', updateBatch)
router.patch('/batches/:id/status', updateBatchStatus)
router.delete('/batches/:id', deleteBatch)
router.get('/enrollments', listEnrollments)
router.get('/enrollments/:id', getEnrollment)
router.post('/enrollments', createEnrollment)
router.put('/enrollments/:id', updateEnrollment)
router.patch('/enrollments/:id/status', updateEnrollmentStatus)
router.delete('/enrollments/:id', deleteEnrollment)
router.get('/attendance/summary', getAttendanceSummary)
router.get('/attendance/students/:studentId', getStudentAttendanceHistory)
router.get('/attendance/batches/:batchId', getBatchAttendance)
router.get('/attendance/sessions/:sessionId', getAttendanceSession)
router.post('/attendance/sessions', createAttendanceSession)
router.put('/attendance/sessions/:sessionId', updateAttendanceSession)
router.post('/attendance/sessions/:sessionId/records', saveAttendanceRecords)
router.patch('/attendance/records/:recordId', updateAttendanceRecord)
router.get('/attendance', getAttendance)
router.get('/assignments', listAssignments)
router.get('/assignments/:id/submissions', listSubmissions)
router.get('/assignments/submissions/:submissionId/attachment', (request, response) => downloadSubmissionAttachment(request, response, 'admin'))
router.get('/assignments/submissions/:submissionId', getSubmission)
router.patch('/assignments/submissions/:submissionId/review', reviewSubmission)
router.get('/assignments/:id', getAssignment)
router.post('/assignments', createAssignment)
router.put('/assignments/:id', updateAssignment)
router.patch('/assignments/:id/status', updateAssignmentStatus)
router.delete('/assignments/:id', deleteAssignment)
router.get('/announcements', listAdminAnnouncements)
router.get('/announcements/:id', getAdminAnnouncement)
router.post('/announcements', createAnnouncement)
router.put('/announcements/:id', updateAnnouncement)
router.patch('/announcements/:id/status', updateAnnouncementStatus)
router.delete('/announcements/:id', deleteAnnouncement)

export default router
