// Demonstration-only values. These are not loaded from the API or database.
export const adminDashboardDemo = {
  stats: [
    { label: 'Total Students', value: '2,480', change: '+12.8%', icon: 'students', tone: 'violet' },
    { label: 'Total Teachers', value: '148', change: '+4.2%', icon: 'teachers', tone: 'blue' },
    { label: 'Total Courses', value: '64', change: '+8.1%', icon: 'courses', tone: 'amber' },
    { label: 'Active Batches', value: '32', change: '+2.4%', icon: 'batches', tone: 'green' },
  ],
  enrollment: [
    { month: 'Jan', value: 52 }, { month: 'Feb', value: 66 }, { month: 'Mar', value: 58 },
    { month: 'Apr', value: 78 }, { month: 'May', value: 69 }, { month: 'Jun', value: 92 },
    { month: 'Jul', value: 80 }, { month: 'Aug', value: 98 }, { month: 'Sep', value: 87 },
    { month: 'Oct', value: 112 }, { month: 'Nov', value: 101 }, { month: 'Dec', value: 126 },
  ],
  attendance: { present: 92, absent: 5, late: 3 },
  activity: [
    { initials: 'PS', tone: 'purple', title: 'Priya Sharma', detail: 'enrolled in Advanced Mathematics', time: '12 min ago' },
    { initials: 'AK', tone: 'blue', title: 'Arun Kumar', detail: 'published a new course resource', time: '48 min ago' },
    { initials: 'MC', tone: 'orange', title: 'Maya Chen', detail: 'completed the Biology assessment', time: '2 hours ago' },
    { initials: 'RD', tone: 'green', title: 'Ravi Das', detail: 'joined the institute as a teacher', time: '3 hours ago' },
  ],
  classes: [
    { subject: 'Data Structures', group: 'Batch CS-204 · Room 3A', time: '10:30 AM', teacher: 'A. Kumar', tone: 'violet' },
    { subject: 'General Biology', group: 'Batch SB-118 · Lab 2', time: '11:45 AM', teacher: 'M. Chen', tone: 'green' },
    { subject: 'Business Analytics', group: 'Batch BA-302 · Room 5C', time: '1:15 PM', teacher: 'S. Patel', tone: 'blue' },
  ],
}
