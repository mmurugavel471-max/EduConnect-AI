import axios from 'axios'

const api = axios.create({ baseURL: 'http://localhost:5000/api/student', withCredentials: true })
export async function getStudentAssignments(status = 'all') { const response = await api.get('/assignments', { params: { status } }); return response.data }
export async function getStudentAssignment(id) { const response = await api.get(`/assignments/${encodeURIComponent(id)}`); return response.data }
export async function getStudentSubmission(id) { const response = await api.get(`/assignments/${encodeURIComponent(id)}/submission`); return response.data }
export async function submitAssignment(id, data) { const response = await api.post(`/assignments/${encodeURIComponent(id)}/submit`, data); return response.data }
export async function resubmitAssignment(id, data) { const response = await api.put(`/assignments/${encodeURIComponent(id)}/submission`, data); return response.data }
export async function downloadSubmissionAttachment(id) { const response = await api.get(`/submissions/${encodeURIComponent(id)}/attachment`, { responseType: 'blob' }); const disposition = response.headers['content-disposition'] || ''; const filename = disposition.match(/filename="?([^";]+)"?/i)?.[1] || `submission-${id}`; return { blob: response.data, filename } }
