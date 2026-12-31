import 'dotenv/config'
import cookieParser from 'cookie-parser'
import cors from 'cors'
import express from 'express'
import adminRoutes from './routes/adminRoutes.js'
import authRoutes from './routes/authRoutes.js'
import { getNotificationCenter, listVisibleAnnouncements, markAllNotificationsRead, markNotificationRead } from './controllers/announcementController.js'
import { requireAuth } from './middleware/requireAuth.js'
import studentRoutes from './routes/studentRoutes.js'
import teacherRoutes from './routes/teacherRoutes.js'

const app = express()
const clientOrigin = process.env.CLIENT_ORIGIN || 'http://localhost:5173'

app.use(cors({
  origin: clientOrigin,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}))
app.use(express.json({ limit: '256kb' }))
app.use(cookieParser())
app.use('/api/auth', authRoutes)
app.use('/api/student', studentRoutes)
app.use('/api/teacher', teacherRoutes)
app.get('/api/announcements', requireAuth, listVisibleAnnouncements)
app.get('/api/notifications', requireAuth, getNotificationCenter)
app.patch('/api/notifications/:id/read', requireAuth, markNotificationRead)
app.patch('/api/notifications/read-all', requireAuth, markAllNotificationsRead)
app.use('/api/admin', adminRoutes)

app.get('/api/health', (_request, response) => {
  response.json({ status: 'ok' })
})

export default app
