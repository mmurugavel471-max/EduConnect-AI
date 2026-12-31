import axios from 'axios'

const adminApi = axios.create({ baseURL: 'http://localhost:5000/api/admin', withCredentials: true, headers: { 'Content-Type': 'application/json' } })
export async function getAssignments(filters = {}) { const response = await adminApi.get('/assignments', { params: filters }); return response.data }
export async function getAssignment(id) { const response = await adminApi.get(`/assignments/${encodeURIComponent(id)}`); return response.data }
export async function createAssignment(data) { const response = await adminApi.post('/assignments', data); return response.data }
export async function updateAssignment(id, data) { const response = await adminApi.put(`/assignments/${encodeURIComponent(id)}`, data); return response.data }
export async function updateAssignmentStatus(id, status) { const response = await adminApi.patch(`/assignments/${encodeURIComponent(id)}/status`, { status }); return response.data }
export async function deleteAssignment(id) { const response = await adminApi.delete(`/assignments/${encodeURIComponent(id)}`); return response.data }
export async function getSubmissions(id, filters = {}) { const response = await adminApi.get(`/assignments/${encodeURIComponent(id)}/submissions`, { params: filters }); return response.data }
export async function getSubmission(id) { const response = await adminApi.get(`/assignments/submissions/${encodeURIComponent(id)}`); return response.data }
export async function reviewSubmission(id, data) { const response = await adminApi.patch(`/assignments/submissions/${encodeURIComponent(id)}/review`, data); return response.data }
export async function downloadSubmissionAttachment(id) { const response = await adminApi.get(`/assignments/submissions/${encodeURIComponent(id)}/attachment`, { responseType: 'blob' }); const disposition = response.headers['content-disposition'] || ''; const filename = disposition.match(/filename="?([^";]+)"?/i)?.[1] || `submission-${id}`; return { blob: response.data, filename } }
