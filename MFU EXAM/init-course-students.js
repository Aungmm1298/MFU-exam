import mysql from 'mysql2/promise';

async function initializeCourseStudentsTable() {
  const connection = await mysql.createConnection({
    host: 'localhost',
    user: 'root',
    password: 'root',
    database: 'mfu_exam_system',
    multipleStatements: true
  });

  console.log('Connected to database...');

  try {
    // Create course_students table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS course_students (
        id INT PRIMARY KEY AUTO_INCREMENT,
        course_id INT NOT NULL,
        student_id VARCHAR(50) NOT NULL,
        student_name VARCHAR(255) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
        UNIQUE KEY unique_course_student (course_id, student_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);
    console.log('✓ Created course_students table');

    // Check if indexes exist and create if not
    const [indexes] = await connection.query(`
      SHOW INDEX FROM course_students WHERE Key_name = 'idx_course_students_course'
    `);
    
    if (indexes.length === 0) {
      await connection.query(`
        CREATE INDEX idx_course_students_course ON course_students(course_id)
      `);
      console.log('✓ Created index on course_id');
    }

    const [indexes2] = await connection.query(`
      SHOW INDEX FROM course_students WHERE Key_name = 'idx_course_students_student'
    `);
    
    if (indexes2.length === 0) {
      await connection.query(`
        CREATE INDEX idx_course_students_student ON course_students(student_id)
      `);
      console.log('✓ Created index on student_id');
    }

    console.log('\n✅ Database migration completed successfully!');
    console.log('\nTable structure:');
    console.log('- course_students: Manages which students have access to which courses');
    console.log('- Each course has its own set of enrolled students');
    console.log('- Duplicate prevention: UNIQUE constraint on (course_id, student_id)');
    
  } catch (error) {
    console.error('❌ Migration failed:', error.message);
    throw error;
  } finally {
    await connection.end();
  }
}

// Run the migration
initializeCourseStudentsTable()
  .then(() => {
    console.log('\n🎉 Ready to use! Restart your server.');
    process.exit(0);
  })
  .catch((error) => {
    console.error('Error:', error);
    process.exit(1);
  });
