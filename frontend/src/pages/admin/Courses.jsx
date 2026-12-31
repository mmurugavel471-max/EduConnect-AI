import { useEffect, useState } from 'react'
import * as courseService from '../../services/courseService.js'
import '../../styles/courses.css'

const PAGE_SIZE = 10
const EMPTY_PAGINATION = { page: 1, limit: PAGE_SIZE, total: 0, totalPages: 0 }
const blankForm = () => ({ name: '', code: '', description: '', duration: '', fee: '', status: 'active' })

function validate(form) {
  if (!form.name.trim() || !form.code.trim() || !form.duration.trim() || form.fee === '') return 'Course name, code, duration, and fee are required.'
  if (form.name.trim().length > 150) return 'Course name must be 150 characters or fewer.'
  if (!/^[A-Z0-9][A-Z0-9_-]{1,49}$/i.test(form.code.trim())) return 'Use 2–50 letters, numbers, underscores, or hyphens for the course code.'
  if (form.description.length > 5000) return 'Description must be 5,000 characters or fewer.'
  if (form.duration.trim().length > 100) return 'Duration must be 100 characters or fewer.'
  if (!/^\d{1,8}(?:\.\d{1,2})?$/.test(form.fee) || Number(form.fee) > 99999999.99) return 'Enter a valid non-negative fee with up to two decimal places.'
  return ''
}

function formatDate(value) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(date)
}

function CourseModal({ course, onClose, onSaved }) {
  const editing = Boolean(course)
  const [form, setForm] = useState(() => editing ? { name: course.name || '', code: course.code || '', description: course.description || '', duration: course.duration || '', fee: String(course.fee ?? ''), status: course.status || 'active' } : blankForm())
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  function change(event) { setForm((current) => ({ ...current, [event.target.name]: event.target.value })); setError('') }
  async function submit(event) {
    event.preventDefault()
    const message = validate(form)
    if (message) { setError(message); return }
    setSaving(true)
    const details = { ...form, name: form.name.trim(), code: form.code.trim().toUpperCase(), description: form.description.trim(), duration: form.duration.trim(), fee: Number(form.fee) }
    try {
      const result = editing ? await courseService.updateCourse(course.id, details) : await courseService.createCourse(details)
      onSaved(result.message || (editing ? 'Course updated.' : 'Course added.'))
    } catch (requestError) { setError(requestError.response?.data?.message || 'Unable to save course right now.') }
    finally { setSaving(false) }
  }
  return <div className="course-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) onClose() }}><section className="course-modal" role="dialog" aria-modal="true" aria-labelledby="course-modal-title">
    <header className="course-modal__heading"><div><span className="course-modal__eyebrow">COURSE CATALOG</span><h2 id="course-modal-title">{editing ? 'Edit course' : 'Add a course'}</h2><p>{editing ? 'Update course details and availability.' : 'Add a course to your institute catalog.'}</p></div><button className="course-modal__close" type="button" aria-label="Close dialog" onClick={onClose} disabled={saving}>×</button></header>
    <form className="course-form" onSubmit={submit} noValidate>
      <label>Course name<input className="form-control" name="name" maxLength="150" value={form.name} onChange={change} required /></label>
      <label>Course code<input className="form-control" name="code" maxLength="50" value={form.code} onChange={change} required /><small>Unique code, such as CS101.</small></label>
      <label>Description<textarea className="form-control" name="description" rows="3" maxLength="5000" value={form.description} onChange={change} /></label>
      <div className="course-form__row"><label>Duration<input className="form-control" name="duration" maxLength="100" placeholder="e.g. 6 months" value={form.duration} onChange={change} required /></label><label>Course fee<input className="form-control" name="fee" type="number" min="0" max="99999999.99" step="0.01" value={form.fee} onChange={change} required /></label></div>
      <label>Status<select className="form-select" name="status" value={form.status} onChange={change}><option value="active">Active</option><option value="inactive">Inactive</option></select></label>
      {error && <p className="course-form__error" role="alert">{error}</p>}
      <div className="course-form__actions"><button className="course-button course-button--secondary" type="button" onClick={onClose} disabled={saving}>Cancel</button><button className="course-button course-button--primary" type="submit" disabled={saving}>{saving ? 'Saving…' : editing ? 'Save changes' : 'Add course'}</button></div>
    </form>
  </section></div>
}

function Courses() {
  const [result, setResult] = useState({ requestKey: null, courses: [], statistics: { total: 0, active: 0, inactive: 0 }, pagination: EMPTY_PAGINATION, error: '' })
  const [page, setPage] = useState(1)
  const [searchText, setSearchText] = useState('')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('all')
  const [refreshKey, setRefreshKey] = useState(0)
  const [actionError, setActionError] = useState('')
  const [notice, setNotice] = useState('')
  const [modal, setModal] = useState(null)
  const [busyId, setBusyId] = useState(null)
  const requestKey = `${page}:${search}:${status}:${refreshKey}`
  const loading = result.requestKey !== requestKey
  const error = actionError || (loading ? '' : result.error)
  useEffect(() => { const timer = setTimeout(() => { setSearch(searchText.trim()); setPage(1) }, 280); return () => clearTimeout(timer) }, [searchText])
  useEffect(() => {
    let active = true
    courseService.getCourses({ page, limit: PAGE_SIZE, search, status }).then((data) => { if (active) setResult({ requestKey, courses: data.courses, statistics: data.statistics, pagination: data.pagination, error: '' }) }).catch((requestError) => { if (active) setResult({ requestKey, courses: [], statistics: { total: 0, active: 0, inactive: 0 }, pagination: EMPTY_PAGINATION, error: requestError.response?.data?.message || 'Unable to load courses. Please try again.' }) })
    return () => { active = false }
  }, [page, search, status, refreshKey, requestKey])
  function changed(message) { setActionError(''); setModal(null); setNotice(message); setPage(1); setRefreshKey((value) => value + 1) }
  async function toggle(course) {
    setBusyId(course.id); setActionError(''); setNotice('')
    try { const response = await courseService.updateCourseStatus(course.id, course.status === 'active' ? 'inactive' : 'active'); changed(response.message || 'Course status updated.') }
    catch (requestError) { setActionError(requestError.response?.data?.message || 'Unable to update course status.') }
    finally { setBusyId(null) }
  }
  async function remove(course) {
    if (!window.confirm(`Delete “${course.name}”? Courses with dependent batches or records cannot be deleted.`)) return
    setBusyId(course.id); setActionError(''); setNotice('')
    try { const response = await courseService.deleteCourse(course.id); changed(response.message || 'Course deleted successfully.') }
    catch (requestError) { setActionError(requestError.response?.data?.message || 'Unable to delete course right now.') }
    finally { setBusyId(null) }
  }
  const totalPages = Math.max(1, result.pagination.totalPages || 1)
  return <section className="courses-page">
    <div className="courses-heading-row"><div><p className="courses-eyebrow">ACADEMICS · CATALOG</p><h2>Courses</h2><p className="courses-subtitle">Manage course details, fees and availability.</p></div><button className="course-button course-button--primary courses-add-button" type="button" onClick={() => { setNotice(''); setModal({ mode: 'create' }) }}><span aria-hidden="true">+</span> Add course</button></div>
    <div className="courses-stat-grid">{[['Total courses', result.statistics.total, 'all'], ['Active courses', result.statistics.active, 'active'], ['Inactive courses', result.statistics.inactive, 'inactive']].map(([label, count, value]) => <button className={`courses-summary-card${status === value ? ' is-selected' : ''}`} type="button" key={label} aria-pressed={status === value} onClick={() => { setStatus(value); setPage(1) }}><span>{label}</span><strong>{loading && !result.statistics.total ? '—' : Number(count).toLocaleString()}</strong><small>{value === 'all' ? 'In the course catalog' : `Currently ${value}`}</small></button>)}</div>
    <section className="courses-table-card"><div className="courses-table-toolbar"><div><h3>Course catalog</h3><p>{result.pagination.total.toLocaleString()} course{result.pagination.total === 1 ? '' : 's'}{status !== 'all' ? ` · ${status}` : ''}</p></div><div className="courses-toolbar-controls"><label className="courses-search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4.5 4.5" /></svg><input type="search" placeholder="Search name or description" aria-label="Search courses by name or description" value={searchText} onChange={(event) => setSearchText(event.target.value)} /></label><select className="form-select courses-status-filter" aria-label="Filter courses by status" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1) }}><option value="all">All statuses</option><option value="active">Active</option><option value="inactive">Inactive</option></select></div></div>
      {notice && <div className="courses-notice" role="status"><span>{notice}</span><button type="button" aria-label="Dismiss message" onClick={() => setNotice('')}>×</button></div>}{error && <div className="courses-error" role="alert"><span>{error}</span><button type="button" onClick={() => setRefreshKey((value) => value + 1)}>Try again</button></div>}
      <div className="table-responsive courses-table-wrap"><table className="table courses-table align-middle mb-0"><thead><tr><th>Course</th><th>Code</th><th>Duration</th><th>Fee</th><th>Status</th><th>Created</th><th className="courses-actions-heading">Actions</th></tr></thead><tbody>
        {loading && <tr><td colSpan="7"><div className="courses-loading"><span className="spinner-border spinner-border-sm" aria-hidden="true" /> Loading courses…</div></td></tr>}
        {!loading && !error && result.courses.map((course) => <tr key={course.id}><td><div className="course-table-person"><span className="course-table-avatar" aria-hidden="true">{course.name.trim().charAt(0).toUpperCase() || 'C'}</span><span><strong>{course.name}</strong><small>{course.description || 'No description'}</small></span></div></td><td className="course-table-code">{course.code}</td><td>{course.duration}</td><td>{new Intl.NumberFormat(undefined, { style: 'currency', currency: 'INR' }).format(Number(course.fee))}</td><td><span className={`course-status course-status--${course.status}`}>{course.status}</span></td><td className="course-table-date">{formatDate(course.created_at)}</td><td><div className="course-row-actions"><button type="button" aria-label={`Edit ${course.name}`} onClick={() => { setNotice(''); setModal({ mode: 'edit', course }) }}>Edit</button><button type="button" disabled={busyId === course.id} onClick={() => toggle(course)}>{course.status === 'active' ? 'Deactivate' : 'Activate'}</button><button className="is-danger" type="button" disabled={busyId === course.id} onClick={() => remove(course)}>{busyId === course.id ? 'Working…' : 'Delete'}</button></div></td></tr>)}
        {!loading && !error && result.courses.length === 0 && <tr><td colSpan="7"><div className="courses-empty"><span className="courses-empty__icon" aria-hidden="true">▤</span><strong>{search || status !== 'all' ? 'No courses found' : 'No courses yet'}</strong><p>{search || status !== 'all' ? 'Try another search or status filter.' : 'Add a course to start building your catalog.'}</p>{!search && status === 'all' && <button className="course-button course-button--primary" type="button" onClick={() => setModal({ mode: 'create' })}>Add course</button>}</div></td></tr>}
      </tbody></table></div>
      <div className="courses-pagination"><span>Showing {result.pagination.total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, result.pagination.total)} of {result.pagination.total}</span><div><button type="button" disabled={page <= 1 || loading} onClick={() => setPage((value) => Math.max(1, value - 1))}>Previous</button><span>Page {page} of {totalPages}</span><button type="button" disabled={page >= totalPages || loading} onClick={() => setPage((value) => Math.min(totalPages, value + 1))}>Next</button></div></div>
    </section>{modal && <CourseModal course={modal.course} onClose={() => setModal(null)} onSaved={changed} />}
  </section>
}

export default Courses
