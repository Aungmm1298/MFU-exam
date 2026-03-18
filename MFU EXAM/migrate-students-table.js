import mysql from "mysql2/promise";

const dbConfig = {
  host: 'localhost',
  user: 'root',
  password: 'root',
  database: 'mfu_exam_system'
};

async function migrateData() {
  let connection;
  try {
    connection = await mysql.createConnection(dbConfig);
    
    // Drop the old students table (has email, first_name, last_name structure)
    console.log('Dropping old students table...');
    await connection.query('DROP TABLE IF EXISTS students');
    
    // Rename course_students to students
    console.log('Renaming course_students to students...');
    await connection.query('RENAME TABLE course_students TO students');
    
    console.log('✓ Migration completed successfully!');
    console.log('✓ Table "students" now contains course enrollment data');
    
    // Show new structure
    const [students] = await connection.query('SELECT * FROM students');
    console.log('\n📊 Current students table:');
    console.table(students);
    
  } catch (error) {
    console.error('Error during migration:', error);
    process.exit(1);
  } finally {
    if (connection) {
      await connection.end();
    }
  }
}

migrateData();
