import { useEffect, useState } from 'react'
import * as teacherService from '../../services/teacherService.js'
import '../../styles/teachers.css'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PHONE_PATTERN = /^\+?[0-9\s().-]{7,20}$/
const PAGE_SIZE = 10
const EMPTY_PAGINATION = { page: 1, limit: PAGE_SIZE, total: 0, totalPages: 0 }

function emptyForm() {
  return { name: '', email: '', phone: '', password: '' }
}

function validateTeacherForm(form, isEditing) {
  if (!form.name.trim() || !form.email.trim() || !form.phone.trim() || (!isEditing && !form.password)) {
    return isEditing ? 'Name, email, and phone are required.' : 'Complete all fields to add a teacher.'
  }
  if (form.name.trim().length > 100) return 'Name must be 100 characters or fewer.'
  if (form.email.trim().length > 150 || !EMAIL_PATTERN.test(form.email.trim())) return 'Enter a valid email address.'
  const digits = form.phone.replace(/\D/g, '')
  if (!PHONE_PATTERN.test(form.phone.trim()) || digits.length < 7 || digits.length > 15) return 'Enter a valid phone number.'
  if (!isEditing && form.password.length < 8) return 'Initial password must be at least 8 characters long.'
  return ''
}

function formatDate(value) {
  if (!value) return 'â€”'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'â€”' : new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(date)
}

function TeacherModal({ mode, teacher, onClose, onSaved }) {
  const isEditing = mode === 'edit'
  const [form, setForm] = useState(() => isEditing
    ? { name: teacher.name || '', email: teacher.email || '', phone: teacher.phone || '', password: '' }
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
    const validationError = validateTeacherForm(form, isEditing)
    if (validationError) {
      setError(validationError)
      return
    }

    setSaving(true)
    setError('')
    const details = { name: form.name.trim(), email: form.email.trim().toLowerCase(), phone: form.phone.trim() }
    try {
      const result = isEditing
        ? await teacherService.updateTeacher(teacher.id, details)
        : await teacherService.createTeacher({ ...details, password: form.password })
      onSaved(result.message || (isEditing ? 'Teacher updated.' : 'Teacher added.'))
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to save teacher right now.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="teacher-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) onClose() }}>
      <section className="teacher-modal" role="dialog" aria-modal="true" aria-labelledby="teacher-modal-title">
        <div className="teacher-modal__heading">
          <div><span className="teacher-modal__eyebrow">TEACHER DIRECTORY</span><h2 id="teacher-modal-title">{isEditing ? 'Edit teacher' : 'Add a teacher'}</h2><p>{isEditing ? 'Update the teacherâ€™s contact details.' : 'Create a teacher account with a temporary initial password.'}</p></div>
          <button className="teacher-modal__close" type="button" aria-label="Close dialog" onClick={onClose} disabled={saving}>Ã—</button>
        </div>
        <form className="teacher-form" onSubmit={handleSubmit} noValidate>
          <label>Full name<input className="form-control" name="name" autoComplete="name" maxLength="100" value={form.name} onChange={updateField} required /></label>
          <label>Email address<input className="form-control" name="email" type="email" autoComplete="email" maxLength="150" value={form.email} onChange={updateField} required /></label>
          <label>Phone number<input className="form-control" name="phone" type="tel" autoComplete="tel" maxLength="20" value={form.phone} onChange={updateField} required /></label>
          {!isEditing && <label>Initial password<input className="form-control" name="password" type="password" autoComplete="new-password" minLength="8" value={form.password} onChange={updateField} required /><small>At least 8 characters. The password is stored as a secure hash.</small></label>}
          {error && <p className="teacher-form__error" role="alert">{error}</p>}
          <div className="teacher-form__actions">
            <button className="teacher-button teacher-button--secondary" type="button" onClick={onClose} disabled={saving}>Cancel</button>
            <button className="teacher-button teacher-button--primary" type="submit" disabled={saving}>{saving ? 'Savingâ€¦' : isEditing ? 'Save changes' : 'Add teacher'}</button>
          </div>
        </form>
      </section>
    </div>
  )
}

function Teachers() {
  const [listResult, setListResult] = useState({
    requestKey: null,
    teachers: [],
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
  const teachers = listResult.teachers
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
    teacherService.getTeachers({ page, limit: PAGE_SIZE, search })
      .then((result) => {
        if (!active) return
        setListResult({ requestKey, teachers: result.teachers, pagination: result.pagination, error: '' })
      })
      .catch((requestError) => {
        if (active) setListResult({
          requestKey,
          teachers: [],
          pagination: EMPTY_PAGINATION,
          error: requestError.response?.data?.message || 'Unable to load teachers. Please try again.',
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

  async function handleDelete(teacher) {
    if (!window.confirm(`Delete ${teacher.name}â€™s teacher account? This cannot be undone.`)) return
    setDeletingId(teacher.id)
    setActionError('')
    setNotice('')
    try {
      const result = await teacherService.deleteTeacher(teacher.id)
      setNotice(result.message || 'Teacher deleted successfully.')
      setPage(1)
      setRefreshKey((value) => value + 1)
    } catch (requestError) {
      setActionError(requestError.response?.data?.message || 'Unable to delete teacher right now.')
    } finally {
      setDeletingId(null)
    }
  }

  const totalPages = Math.max(1, pagination.totalPages || 1)

  return (
    <section className="teachers-page">
      <div className="teachers-heading-row">
        <div><p className="teachers-eyebrow">PEOPLE Â· DIRECTORY</p><h2>Teachers</h2><p className="teachers-subtitle">Manage teacher accounts and contact information.</p></div>
        <button className="teacher-button teacher-button--primary teachers-add-button" type="button" onClick={() => { setNotice(''); setModal({ mode: 'create' }) }}><span aria-hidden="true">+</span> Add teacher</button>
      </div>

      <section className="teachers-summary-card" aria-label="Teacher total">
        <div className="teachers-summary-card__icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M16 20v-1.5a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4V20" /><circle cx="10" cy="7" r="3.5" /><path d="M20 20v-1.5a4 4 0 0 0-3-3.87M16 3.2a3.5 3.5 0 0 1 0 6.6" /></svg></div>
        <div><span>Total teachers</span><strong>{loading && !pagination.total ? 'â€”' : pagination.total.toLocaleString()}</strong></div>
        <span className="teachers-summary-card__caption">Live count from the teacher directory</span>
      </section>

      <section className="teachers-table-card">
        <div className="teachers-table-toolbar">
          <div><h3>Teacher directory</h3><p>{pagination.total.toLocaleString()} teacher{pagination.total === 1 ? '' : 's'} in your institute</p></div>
          <label className="teachers-search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4.5 4.5" /></svg><input type="search" placeholder="Search name, email or phone" aria-label="Search teachers by name, email or phone" value={searchText} onChange={(event) => setSearchText(event.target.value)} /><kbd>âŒ•</kbd></label>
        </div>

        {notice && <div className="teachers-notice" role="status"><span>{notice}</span><button type="button" aria-label="Dismiss message" onClick={() => setNotice('')}>Ã—</button></div>}
        {error && <div className="teachers-error" role="alert"><span>{error}</span><button type="button" onClick={() => setRefreshKey((value) => value + 1)}>Try again</button></div>}

        <div className="table-responsive teachers-table-wrap">
          <table className="table teachers-table align-middle mb-0">
            <thead><tr><th scope="col">Teacher</th><th scope="col">Email address</th><th scope="col">Phone</th><th scope="col">Registered</th><th scope="col" className="teachers-actions-heading">Actions</th></tr></thead>
            <tbody>
              {loading && <tr><td colSpan="5"><div className="teachers-loading"><span className="spinner-border spinner-border-sm" aria-hidden="true" /> Loading teachersâ€¦</div></td></tr>}
              {!loading && !error && teachers.map((teacher) => {
                const initials = teacher.name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase()
                return <tr key={teacher.id}>
                  <td><div className="teacher-table-person"><span className="teacher-table-avatar">{initials || 'T'}</span><span><strong>{teacher.name}</strong><small>Teacher ID Â· {teacher.id}</small></span></div></td>
                  <td className="teacher-table-email">{teacher.email}</td>
                  <td className="teacher-table-phone">{teacher.phone || 'â€”'}</td>
                  <td className="teacher-table-date">{formatDate(teacher.created_at)}</td>
                  <td><div className="teacher-row-actions"><button type="button" aria-label={`Edit ${teacher.name}`} title="Edit teacher" onClick={() => { setNotice(''); setModal({ mode: 'edit', teacher }) }}>Edit</button><button className="is-danger" type="button" aria-label={`Delete ${teacher.name}`} title="Delete teacher" disabled={deletingId === teacher.id} onClick={() => handleDelete(teacher)}>{deletingId === teacher.id ? 'Deletingâ€¦' : 'Delete'}</button></div></td>
                </tr>
              })}
              {!loading && !error && teachers.length === 0 && <tr><td colSpan="5"><div className="teachers-empty"><span className="teachers-empty__icon" aria-hidden="true">âŒ•</span><strong>{search ? 'No teachers found' : 'No teachers yet'}</strong><p>{search ? 'Try a different name, email or phone number.' : 'Add a teacher to start building your directory.'}</p>{!search && <button className="teacher-button teacher-button--primary" type="button" onClick={() => setModal({ mode: 'create' })}>Add teacher</button>}</div></td></tr>}
            </tbody>
          </table>
        </div>

        <div className="teachers-pagination"><span>Showing {pagination.total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1}â€“{Math.min(page * PAGE_SIZE, pagination.total)} of {pagination.total}</span><div><button type="button" disabled={page <= 1 || loading} onClick={() => setPage((value) => Math.max(1, value - 1))}>Previous</button><span>Page {page} of {totalPages}</span><button type="button" disabled={page >= totalPages || loading} onClick={() => setPage((value) => Math.min(totalPages, value + 1))}>Next</button></div></div>
      </section>

      {modal && <TeacherModal mode={modal.mode} teacher={modal.teacher} onClose={() => setModal(null)} onSaved={handleSaved} />}
    </section>
  )
}

export default Teachers
