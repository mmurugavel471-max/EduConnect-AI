import axios from 'axios'

const adminApi = axios.create({
  baseURL: 'http://localhost:5000/api/admin',
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
})

export async function getTeachers({ page = 1, limit = 10, search = '' } = {}) {
  const response = await adminApi.get('/teachers', { params: { page, limit, search } })
  return response.data
}

export async function getTeacher(id) {
  const response = await adminApi.get(`/teachers/${encodeURIComponent(id)}`)
  return response.data
}

export async function createTeacher(teacher) {
  const response = await adminApi.post('/teachers', teacher)
  return response.data
}

export async function updateTeacher(id, teacher) {
  const response = await adminApi.put(`/teachers/${encodeURIComponent(id)}`, teacher)
  return response.data
}

export async function deleteTeacher(id) {
  const response = await adminApi.delete(`/teachers/${encodeURIComponent(id)}`)
  return response.data
}
