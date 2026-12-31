import { useEffect, useState } from 'react'
import * as batchService from '../../services/batchService.js'
import * as courseService from '../../services/courseService.js'
import * as enrollmentService from '../../services/enrollmentService.js'
import * as studentService from '../../services/studentService.js'
import '../../styles/enrollments.css'

const PAGE_SIZE = 10
const EMPTY_PAGINATION = { page: 1, limit: PAGE_SIZE, total: 0, totalPages: 0 }
const STATUSES = ['active', 'completed', 'cancelled']

async function getAllPages(fetchPage, collection) {
  const first = await fetchPage(1)
  if (!first.pagination?.totalPages || first.pagination.totalPages <= 1) return first[collection] || []
  const remaining = await Promise.all(Array.from({ length: first.pagination.totalPages - 1 }, (_, index) => fetchPage(index + 2)))
  return [...(first[collection] || []), ...remaining.flatMap((result) => result[collection] || [])]
}

function formatDate(value) {
  if (!value) return '—'
  const date = value instanceof Date ? value : new Date(`${String(value).slice(0, 10)}T00:00:00`)
  return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(date)
}

function EnrollmentModal({ enrollment, onClose, onSaved }) {
  const editing = Boolean(enrollment)
  const [students, setStudents] = useState([])
  const [courses, setCourses] = useState([])
  const [batches, setBatches] = useState([])
  const [loadingOptions, setLoadingOptions] = useState(true)
  const [optionsError, setOptionsError] = useState('')
  const [form, setForm] = useState({ student_id: enrollment?.student_id ? String(enrollment.student_id) : '', course_id: enrollment?.course_id ? String(enrollment.course_id) : '', batch_id: enrollment?.batch_id ? String(enrollment.batch_id) : '', enrollment_date: enrollment?.enrollment_date || new Date().toISOString().slice(0, 10), status: enrollment?.status || 'active' })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let active = true
    Promise.all([
      getAllPages((page) => studentService.getStudents({ page, limit: 100 }), 'students'),
      getAllPages((page) => courseService.getCourses({ page, limit: 100, status: 'all' }), 'courses'),
      getAllPages((page) => batchService.getBatches({ page, limit: 100, status: 'all' }), 'batches'),
    ]).then(([studentRows, courseRows, batchRows]) => {
      if (!active) return
      setStudents(studentRows)
      setCourses(courseRows)
      setBatches(batchRows)
    }).catch((requestError) => {
      if (active) setOptionsError(requestError.response?.data?.message || 'Unable to load students, courses, and batches.')
    }).finally(() => { if (active) setLoadingOptions(false) })
    return () => { active = false }
  }, [])

  function change(event) {
    const { name, value } = event.target
    setForm((current) => ({ ...current, [name]: value, ...(name === 'course_id' ? { batch_id: '' } : {}) }))
    setError('')
  }

  async function submit(event) {
    event.preventDefault()
    if (!form.student_id || !form.course_id || !form.batch_id || !form.enrollment_date) { setError('Select a student, course, batch, and enrollment date.'); return }
    setSaving(true)
    try {
      const details = { student_id: Number(form.student_id), batch_id: Number(form.batch_id), enrollment_date: form.enrollment_date, status: form.status }
      const result = editing ? await enrollmentService.updateEnrollment(enrollment.id, details) : await enrollmentService.createEnrollment(details)
      onSaved(result.message || (editing ? 'Enrollment updated.' : 'Student enrolled successfully.'))
    } catch (requestError) { setError(requestError.response?.data?.message || 'Unable to save enrollment right now.') }
    finally { setSaving(false) }
  }

  const availableBatches = batches.filter((batch) => String(batch.course_id) === form.course_id)
  return <div className="enrollment-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) onClose() }}><section className="enrollment-modal" role="dialog" aria-modal="true" aria-labelledby="enrollment-modal-title">
    <header className="enrollment-modal__heading"><div><span className="enrollment-modal__eyebrow">STUDENT RECORDS</span><h2 id="enrollment-modal-title">{editing ? 'Edit enrollment' : 'Add enrollment'}</h2><p>Assign a student to a course batch.</p></div><button className="enrollment-modal__close" type="button" aria-label="Close dialog" onClick={onClose} disabled={saving}>×</button></header>
    {loadingOptions && <div className="enrollments-loading"><span className="spinner-border spinner-border-sm" aria-hidden="true" /> Loading students, courses, and batches…</div>}
    {optionsError && <p className="enrollment-form__error" role="alert">{optionsError}</p>}
    {!loadingOptions && !optionsError && <form className="enrollment-form" onSubmit={submit}>
      <label>Student<select className="form-select" name="student_id" value={form.student_id} onChange={change} required><option value="">Select a student</option>{students.map((student) => <option value={student.id} key={student.id}>{student.name} · {student.email}</option>)}</select></label>
      <label>Course<select className="form-select" name="course_id" value={form.course_id} onChange={change} required><option value="">Select a course</option>{courses.map((course) => <option value={course.id} key={course.id}>{course.name} ({course.code})</option>)}</select></label>
      <label>Batch<select className="form-select" name="batch_id" value={form.batch_id} onChange={change} required disabled={!form.course_id}><option value="">{form.course_id ? 'Select a batch' : 'Select a course first'}</option>{availableBatches.map((batch) => <option value={batch.id} key={batch.id}>{batch.name} ({batch.code}) · {batch.status}</option>)}</select></label>
      <label>Enrollment date<input className="form-control" type="date" name="enrollment_date" value={form.enrollment_date} onChange={change} required /></label>
      <label>Status<select className="form-select" name="status" value={form.status} onChange={change}>{STATUSES.map((status) => <option value={status} key={status}>{status[0].toUpperCase() + status.slice(1)}</option>)}</select></label>
      {error && <p className="enrollment-form__error" role="alert">{error}</p>}
      <div className="enrollment-form__actions"><button className="enrollment-button enrollment-button--secondary" type="button" onClick={onClose} disabled={saving}>Cancel</button><button className="enrollment-button enrollment-button--primary" type="submit" disabled={saving}>{saving ? 'Saving…' : editing ? 'Save changes' : 'Enroll student'}</button></div>
    </form>}
  </section></div>
}

function EnrollmentDetails({ enrollment, onClose }) {
  return <div className="enrollment-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}><section className="enrollment-modal enrollment-details" role="dialog" aria-modal="true" aria-labelledby="enrollment-details-title">
    <header className="enrollment-modal__heading"><div><span className="enrollment-modal__eyebrow">ENROLLMENT DETAILS</span><h2 id="enrollment-details-title">{enrollment.student_name}</h2><p>Record #{enrollment.id}</p></div><button className="enrollment-modal__close" type="button" aria-label="Close dialog" onClick={onClose}>×</button></header>
    <dl className="enrollment-details__grid"><div><dt>Email</dt><dd>{enrollment.student_email}</dd></div><div><dt>Course</dt><dd>{enrollment.course_name} ({enrollment.course_code})</dd></div><div><dt>Batch</dt><dd>{enrollment.batch_name} ({enrollment.batch_code})</dd></div><div><dt>Enrollment date</dt><dd>{formatDate(enrollment.enrollment_date)}</dd></div><div><dt>Status</dt><dd><span className={`enrollment-status enrollment-status--${enrollment.status}`}>{enrollment.status}</span></dd></div><div><dt>Last updated</dt><dd>{formatDate(enrollment.updated_at)}</dd></div></dl>
  </section></div>}

function Enrollments() {
  const [result, setResult] = useState({ requestKey: null, enrollments: [], statistics: { total: 0, active: 0, completed: 0, cancelled: 0 }, pagination: EMPTY_PAGINATION, error: '' })
  const [courses, setCourses] = useState([])
  const [batches, setBatches] = useState([])
  const [filterError, setFilterError] = useState('')
  const [page, setPage] = useState(1)
  const [searchText, setSearchText] = useState('')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('all')
  const [courseId, setCourseId] = useState('')
  const [batchId, setBatchId] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)
  const [actionError, setActionError] = useState('')
  const [notice, setNotice] = useState('')
  const [modal, setModal] = useState(null)
  const [details, setDetails] = useState(null)
  const [busyId, setBusyId] = useState(null)
  const requestKey = `${page}:${search}:${status}:${courseId}:${batchId}:${refreshKey}`
  const loading = result.requestKey !== requestKey
  const error = actionError || (loading ? '' : result.error)

  useEffect(() => {
    let active = true
    Promise.all([
      getAllPages((page) => courseService.getCourses({ page, limit: 100, status: 'all' }), 'courses'),
      getAllPages((page) => batchService.getBatches({ page, limit: 100, status: 'all' }), 'batches'),
    ]).then(([courseRows, batchRows]) => { if (active) { setCourses(courseRows); setBatches(batchRows); setFilterError('') } })
      .catch((requestError) => { if (active) setFilterError(requestError.response?.data?.message || 'Unable to load course and batch filters.') })
    return () => { active = false }
  }, [refreshKey])

  useEffect(() => { const timer = setTimeout(() => { setSearch(searchText.trim()); setPage(1) }, 280); return () => clearTimeout(timer) }, [searchText])
  useEffect(() => {
    let active = true
    enrollmentService.getEnrollments({ page, limit: PAGE_SIZE, search, status, course_id: courseId, batch_id: batchId })
      .then((data) => { if (active) setResult({ requestKey, enrollments: data.enrollments, statistics: data.statistics, pagination: data.pagination, error: '' }) })
      .catch((requestError) => { if (active) setResult({ requestKey, enrollments: [], statistics: { total: 0, active: 0, completed: 0, cancelled: 0 }, pagination: EMPTY_PAGINATION, error: requestError.response?.data?.message || 'Unable to load enrollments. Please try again.' }) })
    return () => { active = false }
  }, [page, search, status, courseId, batchId, refreshKey, requestKey])

  function changed(message) { setActionError(''); setModal(null); setDetails(null); setNotice(message); setPage(1); setRefreshKey((value) => value + 1) }
  async function view(enrollment) {
    setBusyId(enrollment.id); setActionError('')
    try { const data = await enrollmentService.getEnrollment(enrollment.id); setDetails(data.enrollment) }
    catch (requestError) { setActionError(requestError.response?.data?.message || 'Unable to load enrollment details.') }
    finally { setBusyId(null) }
  }
  async function changeStatus(enrollment, nextStatus) {
    setBusyId(enrollment.id); setActionError(''); setNotice('')
    try { const data = await enrollmentService.updateEnrollmentStatus(enrollment.id, nextStatus); changed(data.message || 'Enrollment status updated.') }
    catch (requestError) { setActionError(requestError.response?.data?.message || 'Unable to update enrollment status.') }
    finally { setBusyId(null) }
  }
  async function remove(enrollment) {
    if (!window.confirm(`Delete the active enrollment for ${enrollment.student_name}? Completed and cancelled history is retained.`)) return
    setBusyId(enrollment.id); setActionError(''); setNotice('')
    try { const data = await enrollmentService.deleteEnrollment(enrollment.id); changed(data.message || 'Enrollment deleted.') }
    catch (requestError) { setActionError(requestError.response?.data?.message || 'Unable to delete enrollment.') }
    finally { setBusyId(null) }
  }
  const visibleBatches = batches.filter((batch) => !courseId || String(batch.course_id) === courseId)
  const totalPages = Math.max(1, result.pagination.totalPages || 1)
  return <section className="enrollments-page">
    <div className="enrollments-heading-row"><div><p className="enrollments-eyebrow">PEOPLE · ENROLLMENTS</p><h2>Enrollments</h2><p className="enrollments-subtitle">Manage student placement and enrollment history.</p></div><button className="enrollment-button enrollment-button--primary" type="button" onClick={() => { setNotice(''); setModal({ mode: 'create' }) }}><span aria-hidden="true">+</span> Add enrollment</button></div>
    <div className="enrollments-stat-grid">{[['Total Enrollments', result.statistics.total, 'all'], ['Active', result.statistics.active, 'active'], ['Completed', result.statistics.completed, 'completed'], ['Cancelled', result.statistics.cancelled, 'cancelled']].map(([label, count, filter]) => <button className={`enrollments-summary-card${status === filter ? ' is-selected' : ''}`} type="button" key={label} aria-pressed={status === filter} onClick={() => { setStatus(filter); setPage(1) }}><span>{label}</span><strong>{loading && !result.statistics.total ? '—' : Number(count).toLocaleString()}</strong></button>)}</div>
    <section className="enrollments-table-card"><div className="enrollments-table-toolbar"><div><h3>Enrollment records</h3><p>{result.pagination.total.toLocaleString()} record{result.pagination.total === 1 ? '' : 's'}</p></div><div className="enrollments-filters"><label className="enrollments-search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4.5 4.5" /></svg><input type="search" placeholder="Search student, batch or course" aria-label="Search enrollments" value={searchText} onChange={(event) => setSearchText(event.target.value)} /></label><select className="form-select" aria-label="Filter by enrollment status" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1) }}><option value="all">All statuses</option>{STATUSES.map((value) => <option key={value} value={value}>{value[0].toUpperCase() + value.slice(1)}</option>)}</select><select className="form-select" aria-label="Filter by course" value={courseId} onChange={(event) => { setCourseId(event.target.value); setBatchId(''); setPage(1) }}><option value="">All courses</option>{courses.map((course) => <option value={course.id} key={course.id}>{course.name}</option>)}</select><select className="form-select" aria-label="Filter by batch" value={batchId} onChange={(event) => { setBatchId(event.target.value); setPage(1) }}><option value="">All batches</option>{visibleBatches.map((batch) => <option value={batch.id} key={batch.id}>{batch.name}</option>)}</select></div></div>
      {filterError && <div className="enrollments-error" role="alert"><span>{filterError}</span><button type="button" onClick={() => setRefreshKey((value) => value + 1)}>Retry filters</button></div>}
      {notice && <div className="enrollments-notice" role="status"><span>{notice}</span><button type="button" aria-label="Dismiss message" onClick={() => setNotice('')}>×</button></div>}{error && <div className="enrollments-error" role="alert"><span>{error}</span><button type="button" onClick={() => setRefreshKey((value) => value + 1)}>Try again</button></div>}
      <div className="table-responsive enrollments-table-wrap"><table className="table enrollments-table align-middle mb-0"><thead><tr><th>Student</th><th>Email</th><th>Course</th><th>Batch</th><th>Enrollment date</th><th>Status</th><th className="enrollments-actions-heading">Actions</th></tr></thead><tbody>
        {loading && <tr><td colSpan="7"><div className="enrollments-loading"><span className="spinner-border spinner-border-sm" aria-hidden="true" /> Loading enrollments…</div></td></tr>}
        {!loading && !error && result.enrollments.map((enrollment) => <tr key={enrollment.id}><td className="enrollment-student-name">{enrollment.student_name}</td><td>{enrollment.student_email}</td><td>{enrollment.course_name}</td><td>{enrollment.batch_name}</td><td>{formatDate(enrollment.enrollment_date)}</td><td><span className={`enrollment-status enrollment-status--${enrollment.status}`}>{enrollment.status}</span></td><td><div className="enrollment-row-actions"><button type="button" disabled={busyId === enrollment.id} onClick={() => view(enrollment)}>View</button><button type="button" onClick={() => { setNotice(''); setModal({ mode: 'edit', enrollment }) }}>Edit</button><select aria-label={`Change ${enrollment.student_name} enrollment status`} value={enrollment.status} disabled={busyId === enrollment.id} onChange={(event) => changeStatus(enrollment, event.target.value)}>{STATUSES.map((value) => <option value={value} key={value}>{value[0].toUpperCase() + value.slice(1)}</option>)}</select><button className="is-danger" type="button" disabled={busyId === enrollment.id || enrollment.status !== 'active'} title={enrollment.status !== 'active' ? 'Historical enrollments are preserved' : 'Delete active enrollment'} onClick={() => remove(enrollment)}>Delete</button></div></td></tr>)}
        {!loading && !error && result.enrollments.length === 0 && <tr><td colSpan="7"><div className="enrollments-empty"><strong>{search || status !== 'all' || courseId || batchId ? 'No enrollments found' : 'No enrollments yet'}</strong><p>{search || status !== 'all' || courseId || batchId ? 'Try changing your search or filters.' : 'Add an enrollment to assign a student to a batch.'}</p>{!search && status === 'all' && !courseId && !batchId && <button className="enrollment-button enrollment-button--primary" type="button" onClick={() => setModal({ mode: 'create' })}>Add enrollment</button>}</div></td></tr>}
      </tbody></table></div>
      <div className="enrollments-pagination"><span>Showing {result.pagination.total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, result.pagination.total)} of {result.pagination.total}</span><div><button type="button" disabled={page <= 1 || loading} onClick={() => setPage((value) => Math.max(1, value - 1))}>Previous</button><span>Page {page} of {totalPages}</span><button type="button" disabled={page >= totalPages || loading} onClick={() => setPage((value) => Math.min(totalPages, value + 1))}>Next</button></div></div>
    </section>{modal && <EnrollmentModal enrollment={modal.enrollment} onClose={() => setModal(null)} onSaved={changed} />}{details && <EnrollmentDetails enrollment={details} onClose={() => setDetails(null)} />}
  </section>
}

export default Enrollments
