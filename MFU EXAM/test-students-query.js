import mysql from "mysql2/promise";

const dbConfig = {
  host: 'localhost',
  user: 'root',
  password: '',
  database: 'mfu_exam_system'
};

async function testQuery() {
  let connection;
  try {
    connection = await mysql.createConnection(dbConfig);
    
    // Show all courses
    console.log('\n📚 All Courses:');
    const [courses] = await connection.query('SELECT * FROM courses');
    console.table(courses);
    
    // Show all enrolled students
    console.log('\n👥 All Enrolled Students:');
    const [students] = await connection.query(`
      SELECT s.*, c.course_code, c.course_name 
      FROM students s 
      JOIN courses c ON s.course_id = c.id 
      ORDER BY s.created_at DESC
    `);
    
    if (students.length === 0) {
      console.log('No students enrolled yet.');
    } else {
      console.table(students);
    }
    
    // Count students per course
    console.log('\n📊 Students per Course:');
    const [counts] = await connection.query(`
      SELECT c.course_code, c.course_name, COUNT(s.id) as student_count
      FROM courses c
      LEFT JOIN students s ON c.id = s.course_id
      GROUP BY c.id
    `);
    console.table(counts);
    
  } catch (error) {
    console.error('Error:', error);
  } finally {
    if (connection) {
      await connection.end();
    }
  }
}

testQuery();
