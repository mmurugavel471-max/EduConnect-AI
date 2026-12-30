import { Router } from 'express'
import { createStudent, deleteStudent, getStudent, listStudents, updateStudent } from '../controllers/adminStudentController.js'
import { requireAdmin } from '../middleware/requireAdmin.js'
import { requireAuth } from '../middleware/requireAuth.js'

const router = Router()

router.use(requireAuth, requireAdmin)
router.get('/students', listStudents)
router.get('/students/:id', getStudent)
router.post('/students', createStudent)
router.put('/students/:id', updateStudent)
router.delete('/students/:id', deleteStudent)

export default router
