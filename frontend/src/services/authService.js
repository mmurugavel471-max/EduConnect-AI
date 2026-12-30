import axios from 'axios'

const authApi = axios.create({
  baseURL: 'http://localhost:5000/api',
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
})

export async function register(details) {
  const response = await authApi.post('/auth/register', details)
  return response.data
}

export async function login(credentials) {
  const response = await authApi.post('/auth/login', credentials)
  return response.data
}

export async function logout() {
  const response = await authApi.post('/auth/logout')
  return response.data
}

export async function getCurrentUser() {
  const response = await authApi.get('/auth/me')
  return response.data
}
