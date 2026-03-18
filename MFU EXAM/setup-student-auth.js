import mysql from 'mysql2/promise';

async function setupStudentAuthTable() {
  const connection = await mysql.createConnection({
    host: 'localhost',
    user: 'root',
    password: 'root',
    database: 'mfu_exam_system',
    multipleStatements: true
  });

  console.log('Connected to database...');

  try {
    // Create student_auth table for authentication
    await connection.query(`
      CREATE TABLE IF NOT EXISTS student_auth (
        id INT PRIMARY KEY AUTO_INCREMENT,
        student_id VARCHAR(50) UNIQUE NOT NULL,
        email VARCHAR(255) UNIQUE NOT NULL,
        first_name VARCHAR(100),
        last_name VARCHAR(100),
        password VARCHAR(255),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_student_auth_email (email),
        INDEX idx_student_auth_student_id (student_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);
    console.log('✓ Created student_auth table for authentication');
    
    console.log('\n✅ Database setup completed successfully!');
    console.log('\nTable structure:');
    console.log('- student_auth: For student login/authentication (email, password, names)');
    console.log('- students: For course enrollment (which students can access which courses)');
    console.log('\nNote: student_auth has unique student_id, students can have same student_id for different courses');
    
  } catch (error) {
    console.error('❌ Setup failed:', error.message);
    throw error;
  } finally {
    await connection.end();
  }
}

// Run the setup
setupStudentAuthTable()
  .then(() => {
    console.log('\n🎉 Ready to use!');
    process.exit(0);
  })
  .catch((error) => {
    console.error('Error:', error);
    process.exit(1);
  });
