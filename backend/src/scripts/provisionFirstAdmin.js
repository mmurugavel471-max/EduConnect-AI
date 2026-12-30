import 'dotenv/config'
import bcrypt from 'bcrypt'
import jwt from 'jsonwebtoken'
import pool from '../config/db.js'
import { readFile, rm } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ADMIN_SETUP_LOCK = 'educonnect_ai_first_admin_setup'
const BCRYPT_ROUNDS = 12
const API_BASE_URL = process.env.API_BASE_URL || 'http://localhost:5000/api'
const BACKEND_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const ADMIN_SETUP_PATH = resolve(BACKEND_DIR, '.admin-setup.json')

class SetupError extends Error {}

function validateAdminDetails(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new SetupError('The admin setup file must contain a JSON object.')
  }

  const labels = { name: 'Admin name', email: 'Admin email', phone: 'Admin phone', password: 'Admin password' }
  for (const field of Object.keys(labels)) {
    if (!Object.hasOwn(value, field)) throw new SetupError(`The admin setup file is missing the ${field} field.`)
    if (typeof value[field] !== 'string') throw new SetupError(`${labels[field]} must be a string.`)
    if (field === 'password' ? value[field].length === 0 : value[field].trim().length === 0) {
      throw new SetupError(`${labels[field]} cannot be empty.`)
    }
  }

  const details = {
    name: value.name.trim(),
    email: value.email.trim().toLowerCase(),
    phone: value.phone.trim(),
    password: value.password,
  }

  if (details.name.length > 100) throw new SetupError('Name must be 100 characters or fewer.')
  if (details.email.length > 150 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(details.email)) {
    throw new SetupError('Enter a valid email address in the admin setup file.')
  }
  const phoneDigits = details.phone.replace(/\D/g, '')
  if (!/^\+?[0-9\s().-]{7,20}$/.test(details.phone) || phoneDigits.length < 7 || phoneDigits.length > 15) {
    throw new SetupError('Enter a valid phone number in the admin setup file.')
  }
  if (details.password.length < 8) throw new SetupError('Admin password must be at least 8 characters long.')
  if (Buffer.byteLength(details.password, 'utf8') > 72) {
    throw new SetupError('Admin password must be 72 UTF-8 bytes or fewer.')
  }

  return details
}

async function loadAdminDetails() {
  let contents
  try {
    contents = await readFile(ADMIN_SETUP_PATH, 'utf8')
  } catch (error) {
    if (error.code === 'ENOENT') {
      throw new SetupError('Create backend/.admin-setup.json using the documented format, then rerun setup.')
    }
    throw error
  }

  let config
  try {
    config = JSON.parse(contents)
  } catch {
    throw new SetupError('backend/.admin-setup.json is not valid JSON.')
  }
  return validateAdminDetails(config)
}

async function createFirstAdmin(details) {
  const connection = await pool.getConnection()
  let lockAcquired = false

  try {
    const [lockRows] = await connection.execute('SELECT GET_LOCK(?, 10) AS acquired', [ADMIN_SETUP_LOCK])
    lockAcquired = Number(lockRows[0]?.acquired) === 1
    if (!lockAcquired) throw new SetupError('Could not acquire the first-admin setup lock. Try again.')

    const [admins] = await connection.execute('SELECT id FROM users WHERE role = ? LIMIT 1', ['admin'])
    if (admins.length) throw new SetupError('An admin account already exists. First-admin setup refused.')

    const [existingEmail] = await connection.execute('SELECT id FROM users WHERE email = ? LIMIT 1', [details.email])
    if (existingEmail.length) throw new SetupError('That email is already in use. First-admin setup refused.')

    const passwordHash = await bcrypt.hash(details.password, BCRYPT_ROUNDS)
    const [insert] = await connection.execute(
      "INSERT INTO users (name, email, phone, password_hash, role) VALUES (?, ?, ?, ?, 'admin')",
      [details.name, details.email, details.phone, passwordHash],
    )

    const [created] = await connection.execute('SELECT id, role FROM users WHERE id = ? LIMIT 1', [insert.insertId])
    if (!created[0] || created[0].role !== 'admin') {
      throw new SetupError('Could not verify the provisioned admin account.')
    }
    return created[0].id
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') throw new SetupError('That email is already in use. First-admin setup refused.')
    throw error
  } finally {
    if (lockAcquired) {
      try {
        await connection.execute('SELECT RELEASE_LOCK(?)', [ADMIN_SETUP_LOCK])
      } catch {
        console.error('Could not release the admin setup lock cleanly.')
      }
    }
    connection.release()
  }
}

async function requestJson(url, options) {
  try {
    return await fetch(url, options)
  } catch {
    throw new SetupError('Could not reach the backend for setup verification. Confirm the API is running.')
  }
}

async function verifyAdminLoginAndAccess(email, password, adminId) {
  const loginResponse = await requestJson(`${API_BASE_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  })
  const loginData = await loginResponse.json().catch(() => ({}))
  if (loginResponse.status !== 200 || loginData.user?.id !== adminId) {
    throw new SetupError('Admin account was created, but login verification failed.')
  }

  const setCookie = loginResponse.headers.get('set-cookie') || ''
  const cookiePair = setCookie.split(';')[0]
  if (!cookiePair.startsWith('authToken=')) throw new SetupError('Admin login succeeded but no auth cookie was issued.')

  const adminResponse = await requestJson(`${API_BASE_URL}/admin/students`, { headers: { Cookie: cookiePair } })
  const adminData = await adminResponse.json().catch(() => ({}))
  if (adminResponse.status !== 200 || adminData.success !== true || !Array.isArray(adminData.students)) {
    throw new SetupError('Admin login succeeded, but admin student access verification failed.')
  }

  const jwtSecret = process.env.JWT_SECRET
  if (!jwtSecret) throw new SetupError('JWT_SECRET is not configured; role access checks could not run.')

  for (const role of ['teacher', 'student']) {
    const [users] = await pool.execute('SELECT id FROM users WHERE role = ? ORDER BY id LIMIT 1', [role])
    if (!users[0]) throw new SetupError(`No ${role} account is available for the access check.`)
    const roleToken = jwt.sign({ id: users[0].id, role }, jwtSecret, { expiresIn: '1m' })
    const roleResponse = await requestJson(`${API_BASE_URL}/admin/students`, {
      headers: { Cookie: `authToken=${roleToken}` },
    })
    if (roleResponse.status !== 403) throw new SetupError(`The ${role} access check did not return HTTP 403.`)
  }
}

async function removeSetupFile() {
  try {
    await rm(ADMIN_SETUP_PATH)
  } catch {
    throw new SetupError('Admin was created, but the setup file could not be deleted. Remove backend/.admin-setup.json manually.')
  }
}

async function main() {
  const healthResponse = await requestJson(`${API_BASE_URL}/health`, {})
  if (!healthResponse.ok) throw new SetupError('Start the backend API before running first-admin setup.')

  const details = await loadAdminDetails()

  const [existingAdmins] = await pool.execute('SELECT id FROM users WHERE role = ? LIMIT 1', ['admin'])
  if (existingAdmins.length) throw new SetupError('An admin account already exists. First-admin setup refused.')

  const adminId = await createFirstAdmin(details)
  await removeSetupFile()
  await verifyAdminLoginAndAccess(details.email, details.password, adminId)
  console.log('First admin account created and verified. Login and admin access passed; teacher/student access was denied.')
}

try {
  await main()
} catch (error) {
  console.error(error instanceof SetupError ? error.message : 'First-admin setup failed. Check backend configuration and try again.')
  process.exitCode = 1
} finally {
  await pool.end()
}
