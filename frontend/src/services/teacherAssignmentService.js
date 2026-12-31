import axios from 'axios'

const api = axios.create({ baseURL: 'http://localhost:5000/api/teacher', withCredentials: true, headers: { 'Content-Type': 'application/json' } })
export async function getTeacherAssignments(status = 'all') { const response = await api.get('/assignments', { params: { status } }); return response.data }
export async function getAssignmentSubmissions(id, params = {}) { const response = await api.get(`/assignments/${encodeURIComponent(id)}/submissions`, { params }); return response.data }
export async function getTeacherSubmission(id) { const response = await api.get(`/submissions/${encodeURIComponent(id)}`); return response.data }
export async function reviewTeacherSubmission(id, data) { const response = await api.patch(`/submissions/${encodeURIComponent(id)}/review`, data); return response.data }
export async function downloadSubmissionAttachment(id) { const response = await api.get(`/submissions/${encodeURIComponent(id)}/attachment`, { responseType: 'blob' }); const disposition = response.headers['content-disposition'] || ''; const filename = disposition.match(/filename="?([^";]+)"?/i)?.[1] || `submission-${id}`; return { blob: response.data, filename } }
