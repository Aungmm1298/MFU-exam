import mysql from "mysql2/promise";

const dbConfig = {
  host: 'localhost',
  user: 'root',
  password: 'root',
  database: 'mfu_exam_system'
};

async function checkTables() {
  let connection;
  try {
    connection = await mysql.createConnection(dbConfig);
    
    // Check if course_students exists
    const [courseStudents] = await connection.query('SHOW TABLES LIKE "course_students"');
    console.log('course_students table exists:', courseStudents.length > 0);
    
    // Check if students exists
    const [students] = await connection.query('SHOW TABLES LIKE "students"');
    console.log('students table exists:', students.length > 0);
    
    if (courseStudents.length > 0) {
      console.log('\n📊 Data in course_students:');
      const [data] = await connection.query('SELECT * FROM course_students');
      console.table(data);
    }
    
    if (students.length > 0) {
      console.log('\n📊 Data in students:');
      const [data] = await connection.query('SELECT * FROM students');
      console.table(data);
      
      // Show structure
      console.log('\n🔧 Students table structure:');
      const [structure] = await connection.query('DESCRIBE students');
      console.table(structure);
    }
    
  } catch (error) {
    console.error('Error:', error);
  } finally {
    if (connection) {
      await connection.end();
    }
  }
}

checkTables();
