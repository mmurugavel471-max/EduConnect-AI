import axios from 'axios'

const api = axios.create({ baseURL: 'http://localhost:5000/api', withCredentials: true, headers: { 'Content-Type': 'application/json' } })
const adminApi = axios.create({ baseURL: 'http://localhost:5000/api/admin', withCredentials: true, headers: { 'Content-Type': 'application/json' } })
export async function getAnnouncements(filters = {}) { const response = await adminApi.get('/announcements', { params: filters }); return response.data }
export async function createAnnouncement(data) { const response = await adminApi.post('/announcements', data); return response.data }
export async function updateAnnouncement(id, data) { const response = await adminApi.put(`/announcements/${encodeURIComponent(id)}`, data); return response.data }
export async function updateAnnouncementStatus(id, status) { const response = await adminApi.patch(`/announcements/${encodeURIComponent(id)}/status`, { status }); return response.data }
export async function deleteAnnouncement(id) { const response = await adminApi.delete(`/announcements/${encodeURIComponent(id)}`); return response.data }
export async function getVisibleAnnouncements(filters = {}) { const response = await api.get('/announcements', { params: filters }); return response.data }
export async function getNotifications() { const response = await api.get('/notifications'); return response.data }
export async function markNotificationRead(id) { const response = await api.patch(`/notifications/${encodeURIComponent(id)}/read`); return response.data }
export async function markAllNotificationsRead() { const response = await api.patch('/notifications/read-all'); return response.data }
