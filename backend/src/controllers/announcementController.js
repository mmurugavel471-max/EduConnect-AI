import pool from '../config/db.js'

const AUDIENCES = new Set(['all', 'teachers', 'students', 'course', 'batch'])
const STATUSES = new Set(['draft', 'published'])
const id = (raw) => { const value = Number(raw); return Number.isSafeInteger(value) && value > 0 ? value : null }
const fail = (res, code, message) => res.status(code).json({ success: false, message })
const columns = `a.id,a.created_by,a.title,a.body,a.audience_type,a.course_id,a.batch_id,a.status,a.published_at,a.created_at,a.updated_at,creator.name AS created_by_name,COALESCE(target_course.name,target_batch.name) AS audience_target_name`
const targetJoins = ' JOIN users creator ON creator.id=a.created_by LEFT JOIN courses target_course ON a.audience_type=\'course\' AND target_course.id=a.course_id LEFT JOIN batches target_batch ON a.audience_type=\'batch\' AND target_batch.id=a.batch_id'
const eligible = `(
  a.audience_type='all'
  OR (a.audience_type='teachers' AND LOWER(u.role)='teacher')
  OR (a.audience_type='students' AND LOWER(u.role)='student')
  OR (a.audience_type='course' AND (
    (LOWER(u.role)='teacher' AND EXISTS (SELECT 1 FROM batches bt WHERE bt.course_id=a.course_id AND bt.teacher_id=u.id))
    OR (LOWER(u.role)='student' AND EXISTS (SELECT 1 FROM enrollments en JOIN batches bs ON bs.id=en.batch_id WHERE bs.course_id=a.course_id AND en.student_id=u.id AND en.status='active'))
  ))
  OR (a.audience_type='batch' AND (
    (LOWER(u.role)='teacher' AND EXISTS (SELECT 1 FROM batches bt WHERE bt.id=a.batch_id AND bt.teacher_id=u.id))
    OR (LOWER(u.role)='student' AND EXISTS (SELECT 1 FROM enrollments en WHERE en.batch_id=a.batch_id AND en.student_id=u.id AND en.status='active'))
  ))
)`

function validate(body) {
  const value = body ?? {}
  if (typeof value.title !== 'string' || !value.title.trim() || value.title.trim().length > 200) return { error: 'Title is required and must be 200 characters or fewer.' }
  if (typeof value.body !== 'string' || !value.body.trim() || value.body.length > 20000) return { error: 'Announcement text is required and must be 20000 characters or fewer.' }
  if (!AUDIENCES.has(value.audience_type)) return { error: 'Choose a valid announcement audience.' }
  const courseId = value.audience_type === 'course' ? id(value.course_id) : null
  const batchId = value.audience_type === 'batch' ? id(value.batch_id) : null
  if (value.audience_type === 'course' && (!courseId || value.batch_id != null)) return { error: 'Choose a valid course and leave the batch target empty.' }
  if (value.audience_type === 'batch' && (!batchId || value.course_id != null)) return { error: 'Choose a valid batch and leave the course target empty.' }
  if (!['course', 'batch'].includes(value.audience_type) && (value.course_id != null || value.batch_id != null)) return { error: 'Only course and batch audiences may have a target.' }
  const status = value.status ?? 'draft'
  if (!STATUSES.has(status)) return { error: 'Status must be draft or published.' }
  return { value: { title: value.title.trim(), body: value.body.trim(), audienceType: value.audience_type, courseId, batchId, status } }
}

function audienceRecipientSql(type) {
  if (type === 'all') return 'SELECT id FROM users'
  if (type === 'teachers') return "SELECT id FROM users WHERE LOWER(role)='teacher'"
  if (type === 'students') return "SELECT id FROM users WHERE LOWER(role)='student'"
  if (type === 'batch') return `SELECT b.teacher_id AS id FROM batches b JOIN users t ON t.id=b.teacher_id AND LOWER(t.role)='teacher' WHERE b.id=? UNION SELECT e.student_id AS id FROM enrollments e JOIN users u ON u.id=e.student_id AND LOWER(u.role)='student' WHERE e.batch_id=? AND e.status='active'`
  return `SELECT b.teacher_id AS id FROM batches b JOIN users t ON t.id=b.teacher_id AND LOWER(t.role)='teacher' WHERE b.course_id=? UNION SELECT e.student_id AS id FROM enrollments e JOIN batches b ON b.id=e.batch_id JOIN users u ON u.id=e.student_id AND LOWER(u.role)='student' WHERE b.course_id=? AND e.status='active'`
}
async function publishRecipients(connection, announcementId, type, courseId, batchId) {
  const query = audienceRecipientSql(type)
  const targetId = type === 'course' ? courseId : batchId
  const params = ['course', 'batch'].includes(type) ? [announcementId, targetId, targetId] : [announcementId]
  await connection.execute(`INSERT IGNORE INTO notifications (announcement_id,user_id) SELECT ?, recipient.id FROM (${query}) recipient WHERE recipient.id IS NOT NULL`, params)
}
async function validAudience(connection, type, courseId, batchId) {
  if (type === 'course') { const [rows] = await connection.execute('SELECT id FROM courses WHERE id=? LIMIT 1', [courseId]); return rows.length > 0 }
  if (type === 'batch') { const [rows] = await connection.execute('SELECT id FROM batches WHERE id=? LIMIT 1', [batchId]); return rows.length > 0 }
  return true
}
function parsePage(query) {
  const page = Number(query.page ?? 1); const limit = Number(query.limit ?? 20)
  if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(limit) || limit < 1 || limit > 100) return null
  return { page, limit, offset: (page - 1) * limit }
}

export async function listAdminAnnouncements(req, res) {
  const paging = parsePage(req.query); if (!paging) return fail(res, 400, 'Page must be positive and limit must be between 1 and 100.')
  const search = req.query.search ?? ''; if (typeof search !== 'string' || search.length > 150) return fail(res, 400, 'Search must be 150 characters or fewer.')
  const where = []; const params = []
  if (search.trim()) { where.push('(a.title LIKE ? OR a.body LIKE ?)'); params.push(`%${search.trim()}%`, `%${search.trim()}%`) }
  if (req.query.status && req.query.status !== 'all') { if (!STATUSES.has(req.query.status)) return fail(res, 400, 'Invalid status filter.'); where.push('a.status=?'); params.push(req.query.status) }
  if (req.query.audience && req.query.audience !== 'all') { if (!AUDIENCES.has(req.query.audience)) return fail(res, 400, 'Invalid audience filter.'); where.push('a.audience_type=?'); params.push(req.query.audience) }
  const sqlWhere = where.length ? ` WHERE ${where.join(' AND ')}` : ''
  try {
    const [rows] = await pool.execute(`SELECT ${columns},COUNT(DISTINCT CASE WHEN ${eligible} THEN n.user_id END) AS recipient_count,COUNT(DISTINCT CASE WHEN n.is_read=0 AND ${eligible} THEN n.user_id END) AS unread_count FROM announcements a${targetJoins} LEFT JOIN notifications n ON n.announcement_id=a.id LEFT JOIN users u ON u.id=n.user_id${sqlWhere} GROUP BY a.id ORDER BY a.created_at DESC,a.id DESC LIMIT ? OFFSET ?`, [...params, paging.limit, paging.offset])
    const [counts] = await pool.execute('SELECT COUNT(*) total,SUM(status=\'published\') published,SUM(status=\'draft\') drafts FROM announcements')
    const [count] = await pool.execute(`SELECT COUNT(*) total FROM announcements a${sqlWhere}`, params); const total = Number(count[0].total)
    return res.json({ success: true, announcements: rows, statistics: { total: Number(counts[0].total), published: Number(counts[0].published || 0), drafts: Number(counts[0].drafts || 0) }, pagination: { page: paging.page, limit: paging.limit, total, totalPages: Math.ceil(total / paging.limit) } })
  } catch (error) { console.error('Could not list announcements.', error.code); return fail(res, 500, 'Unable to retrieve announcements right now.') }
}
export async function getAdminAnnouncement(req, res) {
  const announcementId = id(req.params.id); if (!announcementId) return fail(res, 400, 'A valid announcement ID is required.')
  try { const [rows] = await pool.execute(`SELECT ${columns} FROM announcements a${targetJoins} WHERE a.id=? LIMIT 1`, [announcementId]); return rows[0] ? res.json({ success: true, announcement: rows[0] }) : fail(res, 404, 'Announcement not found.') }
  catch (error) { console.error('Could not retrieve announcement.', error.code); return fail(res, 500, 'Unable to retrieve announcement right now.') }
}
async function saveAnnouncement(req, res, editing) {
  const announcementId = editing ? id(req.params.id) : null; if (editing && !announcementId) return fail(res, 400, 'A valid announcement ID is required.')
  const parsed = validate(req.body); if (parsed.error) return fail(res, 400, parsed.error)
  const connection = await pool.getConnection()
  try {
    await connection.beginTransaction()
    if (!await validAudience(connection, parsed.value.audienceType, parsed.value.courseId, parsed.value.batchId)) { await connection.rollback(); return fail(res, 400, 'The selected course or batch does not exist.') }
    let savedId = announcementId
    if (editing) {
      const [previous] = await connection.execute('SELECT status FROM announcements WHERE id=? FOR UPDATE', [announcementId])
      if (!previous.length) { await connection.rollback(); return fail(res, 404, 'Announcement not found.') }
      await connection.execute('UPDATE announcements SET title=?,body=?,audience_type=?,course_id=?,batch_id=?,status=?,published_at=CASE WHEN ?=\'published\' THEN COALESCE(published_at,CURRENT_TIMESTAMP) ELSE NULL END WHERE id=?', [parsed.value.title, parsed.value.body, parsed.value.audienceType, parsed.value.courseId, parsed.value.batchId, parsed.value.status, parsed.value.status, announcementId])
    } else {
      const [result] = await connection.execute('INSERT INTO announcements (created_by,title,body,audience_type,course_id,batch_id,status,published_at) VALUES (?,?,?,?,?,?,?,CASE WHEN ?=\'published\' THEN CURRENT_TIMESTAMP ELSE NULL END)', [req.auth.id, parsed.value.title, parsed.value.body, parsed.value.audienceType, parsed.value.courseId, parsed.value.batchId, parsed.value.status, parsed.value.status]); savedId = result.insertId
    }
    if (parsed.value.status === 'published') await publishRecipients(connection, savedId, parsed.value.audienceType, parsed.value.courseId, parsed.value.batchId)
    await connection.commit()
    const [rows] = await pool.execute(`SELECT ${columns} FROM announcements a${targetJoins} WHERE a.id=?`, [savedId])
    return res.status(editing ? 200 : 201).json({ success: true, message: editing ? 'Announcement updated.' : 'Announcement created.', announcement: rows[0] })
  } catch (error) { await connection.rollback(); console.error('Could not save announcement.', error.code); return fail(res, 500, 'Unable to save announcement right now.') }
  finally { connection.release() }
}
export const createAnnouncement = (req, res) => saveAnnouncement(req, res, false)
export const updateAnnouncement = (req, res) => saveAnnouncement(req, res, true)
export async function updateAnnouncementStatus(req, res) {
  const announcementId = id(req.params.id); const status = req.body?.status
  if (!announcementId) return fail(res, 400, 'A valid announcement ID is required.')
  if (!STATUSES.has(status)) return fail(res, 400, 'Status must be draft or published.')
  const connection = await pool.getConnection()
  try { await connection.beginTransaction(); const [rows] = await connection.execute('SELECT audience_type,course_id,batch_id FROM announcements WHERE id=? FOR UPDATE', [announcementId]); if (!rows.length) { await connection.rollback(); return fail(res, 404, 'Announcement not found.') }; await connection.execute('UPDATE announcements SET status=?,published_at=CASE WHEN ?=\'published\' THEN COALESCE(published_at,CURRENT_TIMESTAMP) ELSE NULL END WHERE id=?', [status, status, announcementId]); if (status === 'published') await publishRecipients(connection, announcementId, rows[0].audience_type, rows[0].course_id, rows[0].batch_id); await connection.commit(); return res.json({ success: true, message: `Announcement ${status}.` }) }
  catch (error) { await connection.rollback(); console.error('Could not change announcement status.', error.code); return fail(res, 500, 'Unable to update announcement right now.') }
  finally { connection.release() }
}
export async function deleteAnnouncement(req, res) {
  const announcementId = id(req.params.id); if (!announcementId) return fail(res, 400, 'A valid announcement ID is required.')
  try { const [result] = await pool.execute('DELETE FROM announcements WHERE id=?', [announcementId]); return result.affectedRows ? res.json({ success: true, message: 'Announcement deleted.' }) : fail(res, 404, 'Announcement not found.') }
  catch (error) { console.error('Could not delete announcement.', error.code); return fail(res, 500, 'Unable to delete announcement right now.') }
}

export async function listVisibleAnnouncements(req, res) {
  const paging = parsePage(req.query); if (!paging) return fail(res, 400, 'Invalid pagination.')
  try {
    const [rows] = await pool.execute(`SELECT ${columns} FROM announcements a${targetJoins} JOIN users u ON u.id=? WHERE a.status='published' AND ${eligible} ORDER BY a.published_at DESC,a.id DESC LIMIT ? OFFSET ?`, [req.auth.id, paging.limit, paging.offset])
    const [countRows] = await pool.execute(`SELECT COUNT(*) total FROM announcements a JOIN users u ON u.id=? WHERE a.status='published' AND ${eligible}`, [req.auth.id])
    const total = Number(countRows[0].total)
    return res.json({ success: true, announcements: rows, pagination: { page: paging.page, limit: paging.limit, total, totalPages: Math.ceil(total / paging.limit) } })
  } catch (error) { console.error('Could not list visible announcements.', error.code); return fail(res, 500, 'Unable to retrieve announcements right now.') }
}
export async function getNotificationCenter(req, res) {
  try {
    const [rows] = await pool.execute(`SELECT n.id AS notification_id,n.is_read,n.created_at AS notified_at,a.id AS announcement_id,a.title,a.body,a.audience_type,a.course_id,a.batch_id,a.published_at FROM notifications n JOIN announcements a ON a.id=n.announcement_id JOIN users u ON u.id=n.user_id WHERE n.user_id=? AND a.status='published' AND ${eligible} ORDER BY n.is_read ASC,n.created_at DESC,n.id DESC LIMIT 20`, [req.auth.id])
    const [counts] = await pool.execute(`SELECT COUNT(*) unread_count FROM notifications n JOIN announcements a ON a.id=n.announcement_id JOIN users u ON u.id=n.user_id WHERE n.user_id=? AND n.is_read=0 AND a.status='published' AND ${eligible}`, [req.auth.id])
    return res.json({ success: true, notifications: rows, unread_count: Number(counts[0].unread_count) })
  } catch (error) { console.error('Could not retrieve notifications.', error.code); return fail(res, 500, 'Unable to retrieve notifications right now.') }
}
export async function markNotificationRead(req, res) {
  const notificationId = id(req.params.id); if (!notificationId) return fail(res, 400, 'A valid notification ID is required.')
  try { const [result] = await pool.execute('UPDATE notifications SET is_read=1,read_at=COALESCE(read_at,CURRENT_TIMESTAMP) WHERE id=? AND user_id=?', [notificationId, req.auth.id]); if (!result.affectedRows) { const [rows] = await pool.execute('SELECT id FROM notifications WHERE id=? AND user_id=?', [notificationId, req.auth.id]); if (!rows.length) return fail(res, 404, 'Notification not found.') }; return res.json({ success: true, message: 'Notification marked as read.' }) }
  catch (error) { console.error('Could not mark notification as read.', error.code); return fail(res, 500, 'Unable to update notification right now.') }
}
export async function markAllNotificationsRead(req, res) {
  try { await pool.execute('UPDATE notifications SET is_read=1,read_at=COALESCE(read_at,CURRENT_TIMESTAMP) WHERE user_id=? AND is_read=0', [req.auth.id]); return res.json({ success: true, message: 'All notifications marked as read.' }) }
  catch (error) { console.error('Could not mark notifications as read.', error.code); return fail(res, 500, 'Unable to update notifications right now.') }
}
