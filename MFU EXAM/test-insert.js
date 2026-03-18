import mysql from "mysql2/promise";

const dbConfig = {
  host: 'localhost',
  user: 'root',
  password: '',
  database: 'mfu_exam_system'
};

async function testInsert() {
  let connection;
  try {
    connection = await mysql.createConnection(dbConfig);
    
    console.log('Current students table structure:');
    const [structure] = await connection.query('DESCRIBE students');
    console.table(structure);
    
    console.log('\nAttempting to insert new student...');
    const courseId = 4; // Cyber Security
    const studentId = '6631502023';
    const studentName = 'Arkar Pyae Phyo';
    
    await connection.query(
      'INSERT INTO students (course_id, student_id, student_name) VALUES (?, ?, ?)',
      [courseId, studentId, studentName]
    );
    
    console.log('✓ Student added successfully!');
    
    console.log('\nAll students:');
    const [students] = await connection.query('SELECT * FROM students');
    console.table(students);
    
  } catch (error) {
    console.error('Error:', error.message);
    console.error('SQL State:', error.sqlState);
    console.error('Error Code:', error.errno);
  } finally {
    if (connection) {
      await connection.end();
    }
  }
}

testInsert();
