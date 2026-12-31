import axios from 'axios'

const adminApi = axios.create({
  baseURL: 'http://localhost:5000/api/admin',
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
})

export async function getAttendance(filters = {}) {
  const response = await adminApi.get('/attendance', { params: filters })
  return response.data
}

export async function getAttendanceSummary(filters = {}) {
  const response = await adminApi.get('/attendance/summary', { params: filters })
  return response.data
}

export async function getBatchAttendance(batchId, filters = {}) {
  const response = await adminApi.get(`/attendance/batches/${encodeURIComponent(batchId)}`, { params: filters })
  return response.data
}

export async function getStudentAttendanceHistory(studentId, filters = {}) {
  const response = await adminApi.get(`/attendance/students/${encodeURIComponent(studentId)}`, { params: filters })
  return response.data
}

export async function getAttendanceSession(sessionId) {
  const response = await adminApi.get(`/attendance/sessions/${encodeURIComponent(sessionId)}`)
  return response.data
}

export async function createAttendanceSession(session) {
  const response = await adminApi.post('/attendance/sessions', session)
  return response.data
}

export async function updateAttendanceSession(sessionId, session) {
  const response = await adminApi.put(`/attendance/sessions/${encodeURIComponent(sessionId)}`, session)
  return response.data
}

export async function saveAttendanceRecords(sessionId, records) {
  const response = await adminApi.post(`/attendance/sessions/${encodeURIComponent(sessionId)}/records`, { records })
  return response.data
}

export async function updateAttendanceRecord(recordId, record) {
  const response = await adminApi.patch(`/attendance/records/${encodeURIComponent(recordId)}`, record)
  return response.data
}
