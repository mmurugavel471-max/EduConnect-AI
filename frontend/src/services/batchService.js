import axios from 'axios'

const adminApi = axios.create({
  baseURL: 'http://localhost:5000/api/admin',
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
})

export async function getBatches({ page = 1, limit = 10, search = '', status = 'all' } = {}) {
  const response = await adminApi.get('/batches', { params: { page, limit, search, status } })
  return response.data
}

export async function getBatch(id) {
  const response = await adminApi.get(`/batches/${encodeURIComponent(id)}`)
  return response.data
}

export async function createBatch(batch) {
  const response = await adminApi.post('/batches', batch)
  return response.data
}

export async function updateBatch(id, batch) {
  const response = await adminApi.put(`/batches/${encodeURIComponent(id)}`, batch)
  return response.data
}

export async function updateBatchStatus(id, status) {
  const response = await adminApi.patch(`/batches/${encodeURIComponent(id)}/status`, { status })
  return response.data
}

export async function deleteBatch(id) {
  const response = await adminApi.delete(`/batches/${encodeURIComponent(id)}`)
  return response.data
}
