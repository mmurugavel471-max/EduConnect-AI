import 'dotenv/config'
import app from './app.js'
import { checkDatabaseConnection } from './config/db.js'

const port = Number(process.env.PORT || 5000)

try {
  await checkDatabaseConnection()
  app.listen(port, () => {
    console.log(`EduConnect AI API is listening on port ${port}.`)
  })
} catch (error) {
  console.error('Could not connect to MySQL. Check the local backend .env settings and confirm MySQL is running.')
  console.error(error.message)
  process.exitCode = 1
}
