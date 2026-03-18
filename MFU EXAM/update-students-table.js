import mysql from 'mysql2/promise';

async function updateStudentsTable() {
  const connection = await mysql.createConnection({
    host: 'localhost',
    user: 'root',
    password: 'root',
    database: 'mfu_exam_system',
    multipleStatements: true
  });

  console.log('Connected to database...');

  try {
    // Check if students table exists
    const [tables] = await connection.query(`
      SHOW TABLES LIKE 'students'
    `);
    
    if (tables.length === 0) {
      // Create students table if it doesn't exist
      await connection.query(`
        CREATE TABLE students (
          id INT PRIMARY KEY AUTO_INCREMENT,
          course_id INT NOT NULL,
          student_id VARCHAR(50) NOT NULL,
          student_name VARCHAR(255) NOT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
          UNIQUE KEY unique_course_student (course_id, student_id),
          INDEX idx_students_course (course_id),
          INDEX idx_students_student (student_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
      `);
      console.log('✓ Created students table');
    } else {
      console.log('ℹ Students table already exists');
      
      // Check if course_id column exists
      const [columns] = await connection.query(`
        SHOW COLUMNS FROM students LIKE 'course_id'
      `);
      
      if (columns.length === 0) {
        console.log('Adding course_id column...');
        
        // Add course_id column if it doesn't exist
        await connection.query(`
          ALTER TABLE students
          ADD COLUMN course_id INT NOT NULL AFTER id,
          ADD FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE
        `);
        console.log('✓ Added course_id column');
        
        // Add unique constraint
        await connection.query(`
          ALTER TABLE students
          ADD UNIQUE KEY unique_course_student (course_id, student_id)
        `);
        console.log('✓ Added unique constraint');
        
        // Add indexes
        await connection.query(`
          ALTER TABLE students
          ADD INDEX idx_students_course (course_id),
          ADD INDEX idx_students_student (student_id)
        `);
        console.log('✓ Added indexes');
      }
      
      // Migrate data from course_students if it exists
      const [courseStudentsTables] = await connection.query(`
        SHOW TABLES LIKE 'course_students'
      `);
      
      if (courseStudentsTables.length > 0) {
        console.log('Migrating data from course_students...');
        
        await connection.query(`
          INSERT IGNORE INTO students (course_id, student_id, student_name, created_at)
          SELECT course_id, student_id, student_name, created_at
          FROM course_students
        `);
        
        console.log('✓ Migrated data from course_students');
      }
    }
    
    console.log('\n✅ Database update completed successfully!');
    console.log('\nTable structure:');
    console.log('- students: Manages which students have access to which courses');
    console.log('- Each course has its own set of enrolled students');
    console.log('- Duplicate prevention: UNIQUE constraint on (course_id, student_id)');
    
  } catch (error) {
    console.error('❌ Update failed:', error.message);
    throw error;
  } finally {
    await connection.end();
  }
}

// Run the update
updateStudentsTable()
  .then(() => {
    console.log('\n🎉 Ready to use! Restart your server.');
    process.exit(0);
  })
  .catch((error) => {
    console.error('Error:', error);
    process.exit(1);
  });
