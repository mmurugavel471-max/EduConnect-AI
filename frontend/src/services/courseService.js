import axios from 'axios'

const adminApi = axios.create({
  baseURL: 'http://localhost:5000/api/admin',
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
})

export async function getCourses({ page = 1, limit = 10, search = '', status = 'all' } = {}) {
  const response = await adminApi.get('/courses', { params: { page, limit, search, status } })
  return response.data
}

export async function getCourse(id) {
  const response = await adminApi.get(`/courses/${encodeURIComponent(id)}`)
  return response.data
}

export async function createCourse(course) {
  const response = await adminApi.post('/courses', course)
  return response.data
}

export async function updateCourse(id, course) {
  const response = await adminApi.put(`/courses/${encodeURIComponent(id)}`, course)
  return response.data
}

export async function updateCourseStatus(id, status) {
  const response = await adminApi.patch(`/courses/${encodeURIComponent(id)}/status`, { status })
  return response.data
}

export async function deleteCourse(id) {
  const response = await adminApi.delete(`/courses/${encodeURIComponent(id)}`)
  return response.data
}
