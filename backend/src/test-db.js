import dotenv from "dotenv";
import pool from "./config/db.js";

dotenv.config();

async function testDatabase() {
  try {
    const [rows] = await pool.query("DESCRIBE users");

    console.log("Users table found successfully!");
    console.table(rows);
  } catch (error) {
    console.error("Database test failed:", error.message);
  } finally {
    await pool.end();
  }
}

testDatabase();