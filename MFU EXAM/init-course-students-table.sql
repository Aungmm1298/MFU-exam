-- Create course_students table for managing student access to courses
-- This is separate from the students table (which is for student authentication)

CREATE TABLE IF NOT EXISTS course_students (
  id INT PRIMARY KEY AUTO_INCREMENT,
  course_id INT NOT NULL,
  student_id VARCHAR(50) NOT NULL,
  student_name VARCHAR(255) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
  UNIQUE KEY unique_course_student (course_id, student_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Create indexes for faster lookups
CREATE INDEX IF NOT EXISTS idx_course_students_course ON course_students(course_id);
CREATE INDEX IF NOT EXISTS idx_course_students_student ON course_students(student_id);
