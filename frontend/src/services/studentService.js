import axios from 'axios'

const adminApi = axios.create({
  baseURL: 'http://localhost:5000/api/admin',
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
})

export async function getStudents({ page = 1, limit = 10, search = '' } = {}) {
  const response = await adminApi.get('/students', { params: { page, limit, search } })
  return response.data
}

export async function getStudent(id) {
  const response = await adminApi.get(`/students/${encodeURIComponent(id)}`)
  return response.data
}

export async function createStudent(student) {
  const response = await adminApi.post('/students', student)
  return response.data
}

export async function updateStudent(id, student) {
  const response = await adminApi.put(`/students/${encodeURIComponent(id)}`, student)
  return response.data
}

export async function deleteStudent(id) {
  const response = await adminApi.delete(`/students/${encodeURIComponent(id)}`)
  return response.data
}
