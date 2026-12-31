import axios from 'axios'

const adminApi = axios.create({
  baseURL: 'http://localhost:5000/api/admin',
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
})

export async function getEnrollments({ page = 1, limit = 10, search = '', status = 'all', course_id = '', batch_id = '' } = {}) {
  const response = await adminApi.get('/enrollments', { params: { page, limit, search, status, course_id, batch_id } })
  return response.data
}

export async function getEnrollment(id) {
  const response = await adminApi.get(`/enrollments/${encodeURIComponent(id)}`)
  return response.data
}

export async function createEnrollment(enrollment) {
  const response = await adminApi.post('/enrollments', enrollment)
  return response.data
}

export async function updateEnrollment(id, enrollment) {
  const response = await adminApi.put(`/enrollments/${encodeURIComponent(id)}`, enrollment)
  return response.data
}

export async function updateEnrollmentStatus(id, status) {
  const response = await adminApi.patch(`/enrollments/${encodeURIComponent(id)}/status`, { status })
  return response.data
}

export async function deleteEnrollment(id) {
  const response = await adminApi.delete(`/enrollments/${encodeURIComponent(id)}`)
  return response.data
}
