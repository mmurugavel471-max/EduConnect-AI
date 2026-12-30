import { useEffect, useState } from 'react'
import * as studentService from '../../services/studentService.js'
import '../../styles/students.css'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PHONE_PATTERN = /^\+?[0-9\s().-]{7,20}$/
const PAGE_SIZE = 10
const EMPTY_PAGINATION = { page: 1, limit: PAGE_SIZE, total: 0, totalPages: 0 }

function emptyForm() {
  return { name: '', email: '', phone: '', password: '' }
}

function validateStudentForm(form, isEditing) {
  if (!form.name.trim() || !form.email.trim() || !form.phone.trim() || (!isEditing && !form.password)) {
    return isEditing ? 'Name, email, and phone are required.' : 'Complete all fields to add a student.'
  }
  if (form.name.trim().length > 100) return 'Name must be 100 characters or fewer.'
  if (form.email.trim().length > 150 || !EMAIL_PATTERN.test(form.email.trim())) return 'Enter a valid email address.'
  const digits = form.phone.replace(/\D/g, '')
  if (!PHONE_PATTERN.test(form.phone.trim()) || digits.length < 7 || digits.length > 15) return 'Enter a valid phone number.'
  if (!isEditing && form.password.length < 8) return 'Initial password must be at least 8 characters long.'
  return ''
}

function formatDate(value) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(date)
}

function StudentModal({ mode, student, onClose, onSaved }) {
  const isEditing = mode === 'edit'
  const [form, setForm] = useState(() => isEditing
    ? { name: student.name || '', email: student.email || '', phone: student.phone || '', password: '' }
    : emptyForm())
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  function updateField(event) {
    const { name, value } = event.target
    setForm((current) => ({ ...current, [name]: value }))
    if (error) setError('')
  }

  async function handleSubmit(event) {
    event.preventDefault()
    const validationError = validateStudentForm(form, isEditing)
    if (validationError) {
      setError(validationError)
      return
    }

    setSaving(true)
    setError('')
    const details = { name: form.name.trim(), email: form.email.trim().toLowerCase(), phone: form.phone.trim() }
    try {
      const result = isEditing
        ? await studentService.updateStudent(student.id, details)
        : await studentService.createStudent({ ...details, password: form.password })
      onSaved(result.message || (isEditing ? 'Student updated.' : 'Student added.'))
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to save student right now.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="student-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) onClose() }}>
      <section className="student-modal" role="dialog" aria-modal="true" aria-labelledby="student-modal-title">
        <div className="student-modal__heading">
          <div><span className="student-modal__eyebrow">STUDENT DIRECTORY</span><h2 id="student-modal-title">{isEditing ? 'Edit student' : 'Add a student'}</h2><p>{isEditing ? 'Update the student’s contact details.' : 'Create a student account with a temporary initial password.'}</p></div>
          <button className="student-modal__close" type="button" aria-label="Close dialog" onClick={onClose} disabled={saving}>×</button>
        </div>
        <form className="student-form" onSubmit={handleSubmit} noValidate>
          <label>Full name<input className="form-control" name="name" autoComplete="name" maxLength="100" value={form.name} onChange={updateField} required /></label>
          <label>Email address<input className="form-control" name="email" type="email" autoComplete="email" maxLength="150" value={form.email} onChange={updateField} required /></label>
          <label>Phone number<input className="form-control" name="phone" type="tel" autoComplete="tel" maxLength="20" value={form.phone} onChange={updateField} required /></label>
          {!isEditing && <label>Initial password<input className="form-control" name="password" type="password" autoComplete="new-password" minLength="8" value={form.password} onChange={updateField} required /><small>At least 8 characters. The password is stored as a secure hash.</small></label>}
          {error && <p className="student-form__error" role="alert">{error}</p>}
          <div className="student-form__actions">
            <button className="student-button student-button--secondary" type="button" onClick={onClose} disabled={saving}>Cancel</button>
            <button className="student-button student-button--primary" type="submit" disabled={saving}>{saving ? 'Saving…' : isEditing ? 'Save changes' : 'Add student'}</button>
          </div>
        </form>
      </section>
    </div>
  )
}

function Students() {
  const [listResult, setListResult] = useState({
    requestKey: null,
    students: [],
    pagination: EMPTY_PAGINATION,
    error: '',
  })
  const [page, setPage] = useState(1)
  const [searchText, setSearchText] = useState('')
  const [search, setSearch] = useState('')
  const [actionError, setActionError] = useState('')
  const [notice, setNotice] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)
  const [modal, setModal] = useState(null)
  const [deletingId, setDeletingId] = useState(null)
  const requestKey = `${page}:${search}:${refreshKey}`
  const loading = listResult.requestKey !== requestKey
  const students = listResult.students
  const pagination = listResult.pagination
  const error = actionError || (loading ? '' : listResult.error)

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchText.trim())
      setPage(1)
    }, 280)
    return () => clearTimeout(timer)
  }, [searchText])

  useEffect(() => {
    let active = true
    studentService.getStudents({ page, limit: PAGE_SIZE, search })
      .then((result) => {
        if (!active) return
        setListResult({ requestKey, students: result.students, pagination: result.pagination, error: '' })
      })
      .catch((requestError) => {
        if (active) setListResult({
          requestKey,
          students: [],
          pagination: EMPTY_PAGINATION,
          error: requestError.response?.data?.message || 'Unable to load students. Please try again.',
        })
      })
    return () => { active = false }
  }, [page, search, refreshKey, requestKey])

  function handleSaved(message) {
    setActionError('')
    setModal(null)
    setNotice(message)
    setPage(1)
    setRefreshKey((value) => value + 1)
  }

  async function handleDelete(student) {
    if (!window.confirm(`Delete ${student.name}’s student account? This cannot be undone.`)) return
    setDeletingId(student.id)
    setActionError('')
    setNotice('')
    try {
      const result = await studentService.deleteStudent(student.id)
      setNotice(result.message || 'Student deleted successfully.')
      setPage(1)
      setRefreshKey((value) => value + 1)
    } catch (requestError) {
      setActionError(requestError.response?.data?.message || 'Unable to delete student right now.')
    } finally {
      setDeletingId(null)
    }
  }

  const totalPages = Math.max(1, pagination.totalPages || 1)

  return (
    <section className="students-page">
      <div className="students-heading-row">
        <div><p className="students-eyebrow">PEOPLE · DIRECTORY</p><h2>Students</h2><p className="students-subtitle">Manage student accounts and contact information.</p></div>
        <button className="student-button student-button--primary students-add-button" type="button" onClick={() => { setNotice(''); setModal({ mode: 'create' }) }}><span aria-hidden="true">+</span> Add student</button>
      </div>

      <section className="students-summary-card" aria-label="Student total">
        <div className="students-summary-card__icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M16 20v-1.5a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4V20" /><circle cx="10" cy="7" r="3.5" /><path d="M20 20v-1.5a4 4 0 0 0-3-3.87M16 3.2a3.5 3.5 0 0 1 0 6.6" /></svg></div>
        <div><span>Total students</span><strong>{loading && !pagination.total ? '—' : pagination.total.toLocaleString()}</strong></div>
        <span className="students-summary-card__caption">Live count from the student directory</span>
      </section>

      <section className="students-table-card">
        <div className="students-table-toolbar">
          <div><h3>Student directory</h3><p>{pagination.total.toLocaleString()} student{pagination.total === 1 ? '' : 's'} in your institute</p></div>
          <label className="students-search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4.5 4.5" /></svg><input type="search" placeholder="Search name, email or phone" aria-label="Search students by name, email or phone" value={searchText} onChange={(event) => setSearchText(event.target.value)} /><kbd>⌕</kbd></label>
        </div>

        {notice && <div className="students-notice" role="status"><span>{notice}</span><button type="button" aria-label="Dismiss message" onClick={() => setNotice('')}>×</button></div>}
        {error && <div className="students-error" role="alert"><span>{error}</span><button type="button" onClick={() => setRefreshKey((value) => value + 1)}>Try again</button></div>}

        <div className="table-responsive students-table-wrap">
          <table className="table students-table align-middle mb-0">
            <thead><tr><th scope="col">Student</th><th scope="col">Email address</th><th scope="col">Phone</th><th scope="col">Registered</th><th scope="col" className="students-actions-heading">Actions</th></tr></thead>
            <tbody>
              {loading && <tr><td colSpan="5"><div className="students-loading"><span className="spinner-border spinner-border-sm" aria-hidden="true" /> Loading students…</div></td></tr>}
              {!loading && !error && students.map((student) => {
                const initials = student.name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase()
                return <tr key={student.id}>
                  <td><div className="student-table-person"><span className="student-table-avatar">{initials || 'S'}</span><span><strong>{student.name}</strong><small>Student ID · {student.id}</small></span></div></td>
                  <td className="student-table-email">{student.email}</td>
                  <td className="student-table-phone">{student.phone || '—'}</td>
                  <td className="student-table-date">{formatDate(student.created_at)}</td>
                  <td><div className="student-row-actions"><button type="button" aria-label={`Edit ${student.name}`} title="Edit student" onClick={() => { setNotice(''); setModal({ mode: 'edit', student }) }}>Edit</button><button className="is-danger" type="button" aria-label={`Delete ${student.name}`} title="Delete student" disabled={deletingId === student.id} onClick={() => handleDelete(student)}>{deletingId === student.id ? 'Deleting…' : 'Delete'}</button></div></td>
                </tr>
              })}
              {!loading && !error && students.length === 0 && <tr><td colSpan="5"><div className="students-empty"><span className="students-empty__icon" aria-hidden="true">⌕</span><strong>{search ? 'No students found' : 'No students yet'}</strong><p>{search ? 'Try a different name, email or phone number.' : 'Add a student to start building your directory.'}</p>{!search && <button className="student-button student-button--primary" type="button" onClick={() => setModal({ mode: 'create' })}>Add student</button>}</div></td></tr>}
            </tbody>
          </table>
        </div>

        <div className="students-pagination"><span>Showing {pagination.total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, pagination.total)} of {pagination.total}</span><div><button type="button" disabled={page <= 1 || loading} onClick={() => setPage((value) => Math.max(1, value - 1))}>Previous</button><span>Page {page} of {totalPages}</span><button type="button" disabled={page >= totalPages || loading} onClick={() => setPage((value) => Math.min(totalPages, value + 1))}>Next</button></div></div>
      </section>

      {modal && <StudentModal mode={modal.mode} student={modal.student} onClose={() => setModal(null)} onSaved={handleSaved} />}
    </section>
  )
}

export default Students
