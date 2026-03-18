import mysql from "mysql2/promise";

const dbConfig = {
  host: 'localhost',
  user: 'root',
  password: 'root',
  database: 'mfu_exam_system'
};

async function renameTable() {
  let connection;
  try {
    connection = await mysql.createConnection(dbConfig);
    
    await connection.query('RENAME TABLE course_students TO students');
    
    console.log('✓ Table renamed successfully!');
    console.log('✓ course_students → students');
  } catch (error) {
    console.error('Error renaming table:', error);
    process.exit(1);
  } finally {
    if (connection) {
      await connection.end();
    }
  }
}

renameTable();
