import { useEffect, useState } from 'react'
import * as batchService from '../../services/batchService.js'
import * as courseService from '../../services/courseService.js'
import * as teacherService from '../../services/teacherService.js'
import '../../styles/batches.css'

const PAGE_SIZE = 10
const EMPTY_PAGINATION = { page: 1, limit: PAGE_SIZE, total: 0, totalPages: 0 }
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const blankForm = () => ({ name: '', code: '', course_id: '', teacher_id: '', start_date: '', end_date: '', class_days: [], start_time: '', end_time: '', capacity: '', status: 'active' })

function validate(form) {
  if (!form.name.trim() || !form.code.trim() || !form.course_id || !form.teacher_id) return 'Batch name, code, course, and teacher are required.'
  if (!/^[A-Z0-9][A-Z0-9_-]{1,49}$/i.test(form.code.trim())) return 'Use 2–50 letters, numbers, underscores, or hyphens for the batch code.'
  if (!form.start_date || !form.end_date || form.end_date <= form.start_date) return 'End date must be after the start date.'
  if (!form.class_days.length) return 'Select at least one class day.'
  if (!form.start_time || !form.end_time || form.end_time <= form.start_time) return 'End time must be after the start time.'
  if (!/^[1-9]\d*$/.test(String(form.capacity)) || Number(form.capacity) > 4294967295) return 'Capacity must be a positive whole number.'
  return ''
}

function displayDate(value) {
  if (!value) return '—'
  const date = new Date(`${String(value).slice(0, 10)}T00:00:00`)
  return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(date)
}

function BatchModal({ batch, onClose, onSaved }) {
  const editing = Boolean(batch)
  const [form, setForm] = useState(() => editing ? {
    name: batch.name || '', code: batch.code || '', course_id: String(batch.course_id || ''), teacher_id: String(batch.teacher_id || ''),
    start_date: String(batch.start_date || '').slice(0, 10), end_date: String(batch.end_date || '').slice(0, 10),
    class_days: typeof batch.class_days === 'string' ? batch.class_days.split(',').filter(Boolean) : batch.class_days || [],
    start_time: String(batch.start_time || '').slice(0, 5), end_time: String(batch.end_time || '').slice(0, 5), capacity: String(batch.capacity ?? ''), status: batch.status || 'active',
  } : blankForm())
  const [courses, setCourses] = useState([])
  const [teachers, setTeachers] = useState([])
  const [optionsLoading, setOptionsLoading] = useState(true)
  const [optionsError, setOptionsError] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let active = true
    Promise.all([
      courseService.getCourses({ page: 1, limit: 100, status: 'active' }),
      teacherService.getTeachers({ page: 1, limit: 100 }),
    ]).then(([courseResult, teacherResult]) => {
      if (!active) return
      setCourses(courseResult.courses || [])
      setTeachers(teacherResult.teachers || [])
      setOptionsError('')
    }).catch((requestError) => {
      if (active) setOptionsError(requestError.response?.data?.message || 'Unable to load active courses and teachers.')
    }).finally(() => { if (active) setOptionsLoading(false) })
    return () => { active = false }
  }, [])

  function change(event) { setForm((current) => ({ ...current, [event.target.name]: event.target.value })); setError('') }
  function toggleDay(day) { setForm((current) => ({ ...current, class_days: current.class_days.includes(day) ? current.class_days.filter((value) => value !== day) : [...current.class_days, day] })); setError('') }
  async function submit(event) {
    event.preventDefault()
    const validationError = validate(form)
    if (validationError) { setError(validationError); return }
    setSaving(true)
    const details = { ...form, name: form.name.trim(), code: form.code.trim().toUpperCase(), course_id: Number(form.course_id), teacher_id: Number(form.teacher_id), capacity: Number(form.capacity) }
    try {
      const result = editing ? await batchService.updateBatch(batch.id, details) : await batchService.createBatch(details)
      onSaved(result.message || (editing ? 'Batch updated.' : 'Batch added.'))
    } catch (requestError) { setError(requestError.response?.data?.message || 'Unable to save batch right now.') }
    finally { setSaving(false) }
  }

  return <div className="batch-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) onClose() }}><section className="batch-modal" role="dialog" aria-modal="true" aria-labelledby="batch-modal-title">
    <header className="batch-modal__heading"><div><span className="batch-modal__eyebrow">BATCH SCHEDULE</span><h2 id="batch-modal-title">{editing ? 'Edit batch' : 'Add a batch'}</h2><p>Set the course, instructor, schedule and capacity.</p></div><button className="batch-modal__close" type="button" aria-label="Close dialog" onClick={onClose} disabled={saving}>×</button></header>
    {optionsLoading && <div className="batches-options-loading"><span className="spinner-border spinner-border-sm" aria-hidden="true" /> Loading courses and teachers…</div>}
    {optionsError && <p className="batch-form__error" role="alert">{optionsError}</p>}
    {!optionsLoading && !optionsError && <form className="batch-form" onSubmit={submit} noValidate>
      <label>Batch name<input className="form-control" name="name" maxLength="150" value={form.name} onChange={change} required /></label>
      <label>Batch code<input className="form-control" name="code" maxLength="50" value={form.code} onChange={change} required /></label>
      <div className="batch-form__row"><label>Course<select className="form-select" name="course_id" value={form.course_id} onChange={change} required><option value="">Select an active course</option>{courses.map((course) => <option value={course.id} key={course.id}>{course.name} ({course.code})</option>)}</select></label><label>Teacher<select className="form-select" name="teacher_id" value={form.teacher_id} onChange={change} required><option value="">Select a teacher</option>{teachers.map((teacher) => <option value={teacher.id} key={teacher.id}>{teacher.name}</option>)}</select></label></div>
      <div className="batch-form__row"><label>Start date<input className="form-control" name="start_date" type="date" value={form.start_date} onChange={change} required /></label><label>End date<input className="form-control" name="end_date" type="date" min={form.start_date || undefined} value={form.end_date} onChange={change} required /></label></div>
      <fieldset className="batch-days"><legend>Class days</legend><div>{DAYS.map((day) => <label key={day}><input type="checkbox" checked={form.class_days.includes(day)} onChange={() => toggleDay(day)} /><span>{day.slice(0, 3)}</span></label>)}</div></fieldset>
      <div className="batch-form__row"><label>Start time<input className="form-control" name="start_time" type="time" value={form.start_time} onChange={change} required /></label><label>End time<input className="form-control" name="end_time" type="time" value={form.end_time} onChange={change} required /></label></div>
      <div className="batch-form__row"><label>Maximum students<input className="form-control" name="capacity" type="number" min="1" step="1" value={form.capacity} onChange={change} required /></label><label>Status<select className="form-select" name="status" value={form.status} onChange={change}><option value="active">Active</option><option value="inactive">Inactive</option></select></label></div>
      {error && <p className="batch-form__error" role="alert">{error}</p>}
      <div className="batch-form__actions"><button className="batch-button batch-button--secondary" type="button" onClick={onClose} disabled={saving}>Cancel</button><button className="batch-button batch-button--primary" type="submit" disabled={saving}>{saving ? 'Saving…' : editing ? 'Save changes' : 'Add batch'}</button></div>
    </form>}
  </section></div>
}

function Batches() {
  const [result, setResult] = useState({ requestKey: null, batches: [], statistics: { total: 0, active: 0, inactive: 0 }, pagination: EMPTY_PAGINATION, error: '' })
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
    batchService.getBatches({ page, limit: PAGE_SIZE, search, status }).then((data) => { if (active) setResult({ requestKey, batches: data.batches, statistics: data.statistics, pagination: data.pagination, error: '' }) }).catch((requestError) => { if (active) setResult({ requestKey, batches: [], statistics: { total: 0, active: 0, inactive: 0 }, pagination: EMPTY_PAGINATION, error: requestError.response?.data?.message || 'Unable to load batches. Please try again.' }) })
    return () => { active = false }
  }, [page, search, status, refreshKey, requestKey])
  function changed(message) { setActionError(''); setModal(null); setNotice(message); setPage(1); setRefreshKey((value) => value + 1) }
  async function toggle(batch) {
    setBusyId(batch.id); setActionError(''); setNotice('')
    try { const response = await batchService.updateBatchStatus(batch.id, batch.status === 'active' ? 'inactive' : 'active'); changed(response.message || 'Batch status updated.') }
    catch (requestError) { setActionError(requestError.response?.data?.message || 'Unable to update batch status.') }
    finally { setBusyId(null) }
  }
  async function remove(batch) {
    if (!window.confirm(`Delete “${batch.name}”? Batches with enrolled students or linked records cannot be deleted.`)) return
    setBusyId(batch.id); setActionError(''); setNotice('')
    try { const response = await batchService.deleteBatch(batch.id); changed(response.message || 'Batch deleted successfully.') }
    catch (requestError) { setActionError(requestError.response?.data?.message || 'Unable to delete batch right now.') }
    finally { setBusyId(null) }
  }
  const totalPages = Math.max(1, result.pagination.totalPages || 1)
  return <section className="batches-page">
    <div className="batches-heading-row"><div><p className="batches-eyebrow">ACADEMICS · SCHEDULES</p><h2>Batches</h2><p className="batches-subtitle">Manage course cohorts, instructors and class schedules.</p></div><button className="batch-button batch-button--primary batches-add-button" type="button" onClick={() => { setNotice(''); setModal({ mode: 'create' }) }}><span aria-hidden="true">+</span> Add batch</button></div>
    <div className="batches-stat-grid">{[['Total batches', result.statistics.total, 'all'], ['Active batches', result.statistics.active, 'active'], ['Inactive batches', result.statistics.inactive, 'inactive']].map(([label, count, value]) => <button className={`batches-summary-card${status === value ? ' is-selected' : ''}`} type="button" key={label} aria-pressed={status === value} onClick={() => { setStatus(value); setPage(1) }}><span>{label}</span><strong>{loading && !result.statistics.total ? '—' : Number(count).toLocaleString()}</strong><small>{value === 'all' ? 'In the batch schedule' : `Currently ${value}`}</small></button>)}</div>
    <section className="batches-table-card"><div className="batches-table-toolbar"><div><h3>Batch schedule</h3><p>{result.pagination.total.toLocaleString()} batch{result.pagination.total === 1 ? '' : 'es'}{status !== 'all' ? ` · ${status}` : ''}</p></div><div className="batches-toolbar-controls"><label className="batches-search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4.5 4.5" /></svg><input type="search" placeholder="Search batch or course" aria-label="Search batches by batch or course name" value={searchText} onChange={(event) => setSearchText(event.target.value)} /></label><select className="form-select batches-status-filter" aria-label="Filter batches by status" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1) }}><option value="all">All statuses</option><option value="active">Active</option><option value="inactive">Inactive</option></select></div></div>
      {notice && <div className="batches-notice" role="status"><span>{notice}</span><button type="button" aria-label="Dismiss message" onClick={() => setNotice('')}>×</button></div>}{error && <div className="batches-error" role="alert"><span>{error}</span><button type="button" onClick={() => setRefreshKey((value) => value + 1)}>Try again</button></div>}
      <div className="table-responsive batches-table-wrap"><table className="table batches-table align-middle mb-0"><thead><tr><th>Batch</th><th>Course</th><th>Teacher</th><th>Dates</th><th>Capacity</th><th>Enrolled</th><th>Status</th><th className="batches-actions-heading">Actions</th></tr></thead><tbody>
        {loading && <tr><td colSpan="8"><div className="batches-loading"><span className="spinner-border spinner-border-sm" aria-hidden="true" /> Loading batches…</div></td></tr>}
        {!loading && !error && result.batches.map((batch) => <tr key={batch.id}><td><div className="batch-table-person"><span className="batch-table-avatar" aria-hidden="true">{batch.name.trim().charAt(0).toUpperCase() || 'B'}</span><span><strong>{batch.name}</strong><small>{batch.code} · {String(batch.class_days || '').replaceAll(',', ', ')}</small></span></div></td><td>{batch.course_name}</td><td>{batch.teacher_name}</td><td className="batch-table-dates">{displayDate(batch.start_date)}<span>to</span>{displayDate(batch.end_date)}</td><td>{batch.capacity}</td><td>{Number(batch.student_count || 0)}</td><td><span className={`batch-status batch-status--${batch.status}`}>{batch.status}</span></td><td><div className="batch-row-actions"><button type="button" aria-label={`Edit ${batch.name}`} onClick={() => { setNotice(''); setModal({ mode: 'edit', batch }) }}>Edit</button><button type="button" disabled={busyId === batch.id} onClick={() => toggle(batch)}>{batch.status === 'active' ? 'Deactivate' : 'Activate'}</button><button className="is-danger" type="button" disabled={busyId === batch.id} onClick={() => remove(batch)}>{busyId === batch.id ? 'Working…' : 'Delete'}</button></div></td></tr>)}
        {!loading && !error && result.batches.length === 0 && <tr><td colSpan="8"><div className="batches-empty"><span className="batches-empty__icon" aria-hidden="true">▦</span><strong>{search || status !== 'all' ? 'No batches found' : 'No batches yet'}</strong><p>{search || status !== 'all' ? 'Try another search or status filter.' : 'Add a batch to organize a course cohort.'}</p>{!search && status === 'all' && <button className="batch-button batch-button--primary" type="button" onClick={() => setModal({ mode: 'create' })}>Add batch</button>}</div></td></tr>}
      </tbody></table></div>
      <div className="batches-pagination"><span>Showing {result.pagination.total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, result.pagination.total)} of {result.pagination.total}</span><div><button type="button" disabled={page <= 1 || loading} onClick={() => setPage((value) => Math.max(1, value - 1))}>Previous</button><span>Page {page} of {totalPages}</span><button type="button" disabled={page >= totalPages || loading} onClick={() => setPage((value) => Math.min(totalPages, value + 1))}>Next</button></div></div>
    </section>{modal && <BatchModal batch={modal.batch} onClose={() => setModal(null)} onSaved={changed} />}
  </section>
}

export default Batches
