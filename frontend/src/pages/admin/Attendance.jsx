import { useEffect, useMemo, useState } from 'react'
import * as attendanceService from '../../services/attendanceService.js'
import * as batchService from '../../services/batchService.js'
import * as courseService from '../../services/courseService.js'
import '../../styles/attendance.css'

const PAGE_SIZE = 20
const STATUSES = ['present', 'absent', 'late', 'excused']
const today = () => {
  const date = new Date()
  const offset = date.getTimezoneOffset() * 60_000
  return new Date(date.getTime() - offset).toISOString().slice(0, 10)
}

async function allPages(load, key) {
  const first = await load(1)
  const remaining = await Promise.all(Array.from({ length: Math.max(0, (first.pagination?.totalPages || 1) - 1) }, (_, index) => load(index + 2)))
  return [first[key] || [], ...remaining.map((page) => page[key] || [])].flat()
}

function formatDate(value) {
  if (!value) return '—'
  const date = value instanceof Date ? value : new Date(`${String(value).slice(0, 10)}T00:00:00`)
  return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(date)
}

function SessionModal({ session, batches, onClose, onSaved }) {
  const [form, setForm] = useState({ batch_id: String(session?.batch_id || ''), attendance_date: session?.attendance_date || today(), topic: session?.topic || '' })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  async function submit(event) {
    event.preventDefault()
    if (!form.batch_id || !form.attendance_date) { setError('Select a batch and attendance date.'); return }
    if (!session && batches.find((batch) => String(batch.id) === form.batch_id)?.status !== 'active') { setError('Choose an active batch to create an attendance session.'); return }
    if (session && !window.confirm('Save the attendance session details?')) return
    setSaving(true)
    try {
      const payload = { batch_id: Number(form.batch_id), attendance_date: form.attendance_date, topic: form.topic.trim() }
      const response = session ? await attendanceService.updateAttendanceSession(session.id, payload) : await attendanceService.createAttendanceSession(payload)
      onSaved(response.session, response.message || 'Attendance session saved.')
    } catch (requestError) { setError(requestError.response?.data?.message || 'Unable to save attendance session.') }
    finally { setSaving(false) }
  }
  return <div className="attendance-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) onClose() }}><section className="attendance-modal" role="dialog" aria-modal="true" aria-labelledby="attendance-session-title">
    <header className="attendance-modal__heading"><div><span>ATTENDANCE SESSION</span><h2 id="attendance-session-title">{session ? 'Edit session' : 'Create session'}</h2><p>Choose the batch and class date.</p></div><button type="button" aria-label="Close dialog" onClick={onClose} disabled={saving}>×</button></header>
    <form className="attendance-form" onSubmit={submit}><label>Batch<select className="form-select" value={form.batch_id} onChange={(event) => { setForm((current) => ({ ...current, batch_id: event.target.value })); setError('') }} required><option value="">Select a batch</option>{batches.map((batch) => <option key={batch.id} value={batch.id}>{batch.name} · {batch.course_name} · {batch.status}</option>)}</select></label><label>Attendance date<input className="form-control" type="date" value={form.attendance_date} onChange={(event) => { setForm((current) => ({ ...current, attendance_date: event.target.value })); setError('') }} required /></label><label>Topic<input className="form-control" maxLength="255" placeholder="Optional class topic" value={form.topic} onChange={(event) => { setForm((current) => ({ ...current, topic: event.target.value })); setError('') }} /></label>{error && <p className="attendance-form__error" role="alert">{error}</p>}<div className="attendance-form__actions"><button className="attendance-button attendance-button--secondary" type="button" onClick={onClose} disabled={saving}>Cancel</button><button className="attendance-button attendance-button--primary" type="submit" disabled={saving}>{saving ? 'Saving…' : session ? 'Save session' : 'Create session'}</button></div></form>
  </section></div>
}

function StudentHistoryModal({ history, loading, error, onClose, onPage }) {
  if (!history && !loading && !error) return null
  const student = history?.student
  const stats = history?.statistics
  return <div className="attendance-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}><section className="attendance-modal attendance-history-modal" role="dialog" aria-modal="true" aria-labelledby="attendance-history-title">
    <header className="attendance-modal__heading"><div><span>STUDENT ATTENDANCE</span><h2 id="attendance-history-title">{student?.name || 'Attendance history'}</h2><p>{student?.email || 'Loading student history…'}</p></div><button type="button" aria-label="Close dialog" onClick={onClose}>×</button></header>
    {stats && <div className="attendance-history-summary"><span>Attendance <strong>{Number(stats.attendance_percentage || 0).toFixed(1)}%</strong></span><span>Present <strong>{stats.present}</strong></span><span>Late <strong>{stats.late}</strong></span><span>Absent <strong>{stats.absent}</strong></span><span>Excused <strong>{stats.excused}</strong></span></div>}
    {loading && <div className="attendance-loading"><span className="spinner-border spinner-border-sm" /> Loading attendance history…</div>}
    {error && <p className="attendance-form__error" role="alert">{error}</p>}
    {!loading && history && !history.records.length && <div className="attendance-empty"><strong>No attendance records</strong><p>This student has no recorded attendance history.</p></div>}
    {!loading && history?.records.length > 0 && <div className="table-responsive attendance-table-wrap"><table className="table attendance-table align-middle mb-0"><thead><tr><th>Date</th><th>Course</th><th>Batch</th><th>Status</th><th>Remarks</th></tr></thead><tbody>{history.records.map((record) => <tr key={record.id}><td>{formatDate(record.attendance_date)}</td><td>{record.course_name}</td><td>{record.batch_name}</td><td className="text-capitalize">{record.status}</td><td>{record.remarks || '—'}</td></tr>)}</tbody></table></div>}
    {history?.pagination?.totalPages > 1 && <div className="attendance-pagination"><span>Page {history.pagination.page} of {history.pagination.totalPages} · {history.pagination.total} records</span><div><button type="button" disabled={loading || history.pagination.page <= 1} onClick={() => onPage(history.pagination.page - 1)}>Previous</button><button type="button" disabled={loading || history.pagination.page >= history.pagination.totalPages} onClick={() => onPage(history.pagination.page + 1)}>Next</button></div></div>}
  </section></div>
}

function Attendance() {
  const [courses, setCourses] = useState([])
  const [batches, setBatches] = useState([])
  const [optionsLoading, setOptionsLoading] = useState(true)
  const [optionsError, setOptionsError] = useState('')
  const [date, setDate] = useState(today())
  const [courseId, setCourseId] = useState('')
  const [batchId, setBatchId] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [searchText, setSearchText] = useState('')
  const [search, setSearch] = useState('')
  const [sessions, setSessions] = useState([])
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 0 })
  const [summary, setSummary] = useState({ total_students: 0, present_today: 0, absent_today: 0, average_attendance: 0 })
  const [selectedSession, setSelectedSession] = useState(null)
  const [roster, setRoster] = useState([])
  const [rosterSearch, setRosterSearch] = useState('')
  const [page, setPage] = useState(1)
  const [refreshKey, setRefreshKey] = useState(0)
  const [loading, setLoading] = useState(false)
  const [rosterLoading, setRosterLoading] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [modal, setModal] = useState(null)
  const [saving, setSaving] = useState(false)
  const [recordBusy, setRecordBusy] = useState(null)
  const [studentHistory, setStudentHistory] = useState(null)
  const [historyLoading, setHistoryLoading] = useState(false)
  const [historyError, setHistoryError] = useState('')

  useEffect(() => {
    let active = true
    Promise.all([
      allPages((nextPage) => courseService.getCourses({ page: nextPage, limit: 100, status: 'all' }), 'courses'),
      allPages((nextPage) => batchService.getBatches({ page: nextPage, limit: 100, status: 'all' }), 'batches'),
    ]).then(([courseRows, batchRows]) => { if (active) { setCourses(courseRows); setBatches(batchRows); setOptionsError('') } })
      .catch((requestError) => { if (active) setOptionsError(requestError.response?.data?.message || 'Unable to load course and batch options.') })
      .finally(() => { if (active) setOptionsLoading(false) })
    return () => { active = false }
  }, [])

  useEffect(() => { const timer = setTimeout(() => { setSearch(searchText.trim()); setPage(1) }, 250); return () => clearTimeout(timer) }, [searchText])
  useEffect(() => {
    if (!date) return
    let active = true
    const loadingTimer = setTimeout(() => { if (active) setLoading(true) }, 0)
    const filters = { date, status: statusFilter, search, course_id: courseId, batch_id: batchId }
    const listRequest = batchId && statusFilter === 'all' && !search
      ? attendanceService.getBatchAttendance(batchId, { date }).then((value) => ({ sessions: value.sessions, pagination: { page: 1, total: value.sessions.length, totalPages: 1 } }))
      : attendanceService.getAttendance({ ...filters, page, limit: PAGE_SIZE })
    Promise.all([listRequest, attendanceService.getAttendanceSummary({ date, course_id: courseId, batch_id: batchId })])
      .then(([list, summaryResult]) => { if (!active) return; setSessions(list.sessions || []); setPagination(list.pagination || { page: 1, total: 0, totalPages: 0 }); setSummary(summaryResult.summary) })
      .catch((requestError) => { if (active) { setSessions([]); setPagination({ page: 1, total: 0, totalPages: 0 }); setError(requestError.response?.data?.message || 'Unable to load attendance.') } })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false; clearTimeout(loadingTimer) }
  }, [date, courseId, batchId, statusFilter, search, page, refreshKey])

  async function loadSession(sessionId) {
    setSelectedSession(null)
    setRoster([])
    setRosterLoading(true)
    setError('')
    try {
      const response = await attendanceService.getAttendanceSession(sessionId)
      setSelectedSession(response.session)
      setRoster((response.session.students || []).map((student) => ({ ...student, status: student.status || '', remarks: student.remarks || '' })))
    } catch (requestError) { setError(requestError.response?.data?.message || 'Unable to load session attendance.') }
    finally { setRosterLoading(false) }
  }

  function sessionSaved(session, message) {
    setModal(null)
    setNotice(message)
    setDate(session.attendance_date)
    setBatchId(String(session.batch_id))
    setPage(1)
    setRefreshKey((value) => value + 1)
    loadSession(session.id)
  }

  function changeStudent(studentId, key, value) {
    setRoster((rows) => rows.map((row) => row.student_id === studentId ? { ...row, [key]: value } : row))
  }

  async function saveRoster() {
    if (!selectedSession) return
    const unmarked = roster.some((student) => !student.status)
    if (unmarked) { setError('Choose an attendance status for every student before saving.'); return }
    if (!window.confirm(`Save attendance for ${roster.length} students?`)) return
    setSaving(true)
    setError('')
    try {
      const response = await attendanceService.saveAttendanceRecords(selectedSession.id, roster.map((student) => ({ student_id: student.student_id, status: student.status, remarks: student.remarks })))
      setNotice(response.message || 'Attendance saved successfully.')
      await loadSession(selectedSession.id)
      setPage(1)
      setRefreshKey((value) => value + 1)
    } catch (requestError) { setError(requestError.response?.data?.message || 'Unable to save attendance.') }
    finally { setSaving(false) }
  }

  async function updateRecord(student, status) {
    if (!student.record_id) { changeStudent(student.student_id, 'status', status); return }
    setRecordBusy(student.student_id)
    try {
      const response = await attendanceService.updateAttendanceRecord(student.record_id, { status, remarks: student.remarks })
      changeStudent(student.student_id, 'status', status)
      setNotice(response.message || 'Attendance record updated.')
      await loadSession(selectedSession.id)
      setRefreshKey((value) => value + 1)
    } catch (requestError) { setError(requestError.response?.data?.message || 'Unable to update attendance record.') }
    finally { setRecordBusy(null) }
  }

  async function loadStudentHistory(studentId, historyPage = 1) {
    setHistoryLoading(true)
    setHistoryError('')
    try {
      const response = await attendanceService.getStudentAttendanceHistory(studentId, { page: historyPage, limit: 100 })
      setStudentHistory(response)
    } catch (requestError) { setHistoryError(requestError.response?.data?.message || 'Unable to load student attendance history.') }
    finally { setHistoryLoading(false) }
  }

  const visibleBatches = useMemo(() => batches.filter((batch) => !courseId || String(batch.course_id) === courseId), [batches, courseId])
  const visibleRoster = useMemo(() => roster.filter((student) => !rosterSearch || `${student.student_name} ${student.student_email}`.toLowerCase().includes(rosterSearch.toLowerCase())), [roster, rosterSearch])
  const totalPages = Math.max(1, pagination.totalPages || 1)
  const summaryDateLabel = date === today() ? 'Today' : 'Selected date'

  return <section className="attendance-page">
    <div className="attendance-heading-row"><div><p className="attendance-eyebrow">ACADEMICS · DAILY OPERATIONS</p><h2>Attendance</h2><p className="attendance-subtitle">Record class attendance and review student history.</p></div><button className="attendance-button attendance-button--primary" type="button" onClick={() => setModal({ mode: 'create' })}>+ New session</button></div>
    {optionsError && <div className="attendance-error" role="alert"><span>{optionsError}</span><button type="button" onClick={() => window.location.reload()}>Reload</button></div>}
    <div className="attendance-stat-grid"><article className="attendance-stat-card"><span>Total Students</span><strong>{summary.total_students.toLocaleString()}</strong><small>Enrolled in {summaryDateLabel.toLowerCase()}’s sessions</small></article><article className="attendance-stat-card"><span>Present {summaryDateLabel}</span><strong>{summary.present_today.toLocaleString()}</strong><small>Distinct students marked present</small></article><article className="attendance-stat-card"><span>Absent {summaryDateLabel}</span><strong>{summary.absent_today.toLocaleString()}</strong><small>Distinct students marked absent</small></article><article className="attendance-stat-card"><span>Average Attendance</span><strong>{Number(summary.average_attendance || 0).toFixed(1)}%</strong><small>Present + late; excused excluded</small></article></div>
    <section className="attendance-workspace">
      <div className="attendance-toolbar"><div className="attendance-toolbar__title"><div><h3>Attendance sessions</h3><p>{pagination.total.toLocaleString()} session{pagination.total === 1 ? '' : 's'}</p></div><button className="attendance-button attendance-button--secondary" type="button" onClick={() => setModal({ mode: 'create' })}>Create session</button></div>
        <div className="attendance-filters"><label>Date<input className="form-control" type="date" value={date} onChange={(event) => { setDate(event.target.value); setPage(1) }} /></label><label>Course<select className="form-select" value={courseId} disabled={optionsLoading} onChange={(event) => { setCourseId(event.target.value); setBatchId(''); setPage(1) }}><option value="">{optionsLoading ? 'Loading courses…' : 'All courses'}</option>{courses.map((course) => <option key={course.id} value={course.id}>{course.name}</option>)}</select></label><label>Batch<select className="form-select" value={batchId} disabled={optionsLoading} onChange={(event) => { setBatchId(event.target.value); setPage(1) }}><option value="">{optionsLoading ? 'Loading batches…' : 'All batches'}</option>{visibleBatches.map((batch) => <option key={batch.id} value={batch.id}>{batch.name}</option>)}</select></label><label>Status<select className="form-select" value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(1) }}><option value="all">All statuses</option>{STATUSES.map((status) => <option key={status} value={status}>{status[0].toUpperCase() + status.slice(1)}</option>)}</select></label><label className="attendance-search">Search student<input className="form-control" type="search" placeholder="Name or email" value={searchText} onChange={(event) => setSearchText(event.target.value)} /></label></div>
      </div>
      {notice && <div className="attendance-notice" role="status"><span>{notice}</span><button type="button" aria-label="Dismiss notification" onClick={() => setNotice('')}>×</button></div>}{error && <div className="attendance-error" role="alert"><span>{error}</span><button type="button" onClick={() => selectedSession ? loadSession(selectedSession.id) : setRefreshKey((value) => value + 1)}>Retry</button></div>}
      <div className="attendance-history-list">{loading && <div className="attendance-loading"><span className="spinner-border spinner-border-sm" /> Loading attendance…</div>}{!loading && sessions.map((session) => <button type="button" className={`attendance-session-row${selectedSession?.id === session.id ? ' is-selected' : ''}`} key={session.id} onClick={() => loadSession(session.id)}><span className="attendance-session-row__main"><strong>{session.batch_name}</strong><small>{session.course_name}{session.topic ? ` · ${session.topic}` : ''}</small></span><span>{formatDate(session.attendance_date)}</span><span className="attendance-session-row__counts">P {Number(session.present_count || 0)} · A {Number(session.absent_count || 0)} · L {Number(session.late_count || 0)} · E {Number(session.excused_count || 0)}</span><span className="attendance-session-row__percent">{Number(session.attendance_percentage || 0).toFixed(1)}%</span></button>)}{!loading && !sessions.length && <div className="attendance-empty"><strong>No attendance sessions found</strong><p>Create a session or adjust the date and filters.</p><button type="button" className="attendance-button attendance-button--primary" onClick={() => setModal({ mode: 'create' })}>Create session</button></div>}</div>
      <div className="attendance-pagination"><span>Page {page} of {totalPages}</span><div><button type="button" disabled={page <= 1 || loading} onClick={() => setPage((value) => Math.max(1, value - 1))}>Previous</button><button type="button" disabled={page >= totalPages || loading} onClick={() => setPage((value) => Math.min(totalPages, value + 1))}>Next</button></div></div>
    </section>
    {selectedSession && <section className="attendance-roster-card"><div className="attendance-roster-heading"><div><p className="attendance-eyebrow">{selectedSession.course_name} · {formatDate(selectedSession.attendance_date)}</p><h3>{selectedSession.batch_name}{selectedSession.topic ? ` — ${selectedSession.topic}` : ''}</h3><p>{roster.length} enrolled student{roster.length === 1 ? '' : 's'} · {Number(selectedSession.statistics?.attendance_percentage || 0).toFixed(1)}% attendance</p></div><div className="attendance-roster-actions"><button className="attendance-button attendance-button--secondary" type="button" onClick={() => setModal({ mode: 'edit', session: selectedSession })}>Edit session</button><button className="attendance-button attendance-button--secondary" type="button" onClick={() => setRoster((rows) => rows.map((student) => ({ ...student, status: 'present' })))}>Mark all present</button><button className="attendance-button attendance-button--primary" type="button" onClick={saveRoster} disabled={saving || rosterLoading}>{saving ? 'Saving…' : 'Save Attendance'}</button></div></div>
      <div className="attendance-roster-search"><input className="form-control" type="search" placeholder="Search students by name or email" aria-label="Search session students" value={rosterSearch} onChange={(event) => setRosterSearch(event.target.value)} /></div>
      {rosterLoading ? <div className="attendance-loading"><span className="spinner-border spinner-border-sm" /> Loading students…</div> : <div className="table-responsive attendance-table-wrap"><table className="table attendance-table align-middle mb-0"><thead><tr><th>Student</th><th>Email</th><th>Status</th><th>Remarks</th><th>Attendance</th><th>History</th></tr></thead><tbody>{visibleRoster.map((student) => <tr key={student.student_id}><td className="attendance-student-name">{student.student_name}</td><td>{student.student_email}</td><td><select className="form-select attendance-status-select" aria-label={`Attendance status for ${student.student_name}`} value={student.status} disabled={recordBusy === student.student_id} onChange={(event) => updateRecord(student, event.target.value)}><option value="">Select status</option>{STATUSES.map((status) => <option key={status} value={status}>{status[0].toUpperCase() + status.slice(1)}</option>)}</select></td><td><input className="form-control attendance-remarks" maxLength="500" value={student.remarks} onChange={(event) => changeStudent(student.student_id, 'remarks', event.target.value)} placeholder="Optional remark" /></td><td>{Number(student.attendance_percentage || 0).toFixed(1)}%</td><td><button className="attendance-button attendance-button--secondary" type="button" onClick={() => loadStudentHistory(student.student_id)}>View</button></td></tr>)}{!visibleRoster.length && <tr><td colSpan="6"><div className="attendance-empty"><strong>No enrolled students found</strong><p>There are no students in this batch matching your search.</p></div></td></tr>}</tbody></table></div>}
    </section>}
    {modal && <SessionModal session={modal.session} batches={batches} onClose={() => setModal(null)} onSaved={sessionSaved} />}
    {studentHistory && <StudentHistoryModal history={studentHistory} loading={historyLoading} error={historyError} onClose={() => { setStudentHistory(null); setHistoryError('') }} onPage={(nextPage) => loadStudentHistory(studentHistory.student.id, nextPage)} />}
    {!studentHistory && (historyLoading || historyError) && <StudentHistoryModal history={null} loading={historyLoading} error={historyError} onClose={() => { setHistoryLoading(false); setHistoryError('') }} onPage={() => {}} />}
  </section>
}

export default Attendance
