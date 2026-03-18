import mysql from "mysql2/promise";
import fs from "fs";

const dbConfig = {
  host: 'localhost',
  user: 'root',
  password: '',
  database: 'mfu_exam_system',
  multipleStatements: true
};

async function updateDatabase() {
  let connection;
  try {
    connection = await mysql.createConnection(dbConfig);
    
    const sql = fs.readFileSync('./database-update.sql', 'utf8');
    
    await connection.query(sql);
    
    console.log('✓ Database updated successfully!');
    console.log('✓ course_students table created');
  } catch (error) {
    console.error('Error updating database:', error);
    process.exit(1);
  } finally {
    if (connection) {
      await connection.end();
    }
  }
}

updateDatabase();
