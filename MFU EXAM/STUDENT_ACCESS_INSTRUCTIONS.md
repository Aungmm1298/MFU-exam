# Student Access Management - Excel Upload Template

## Instructions for Lecturers

### How to Use the Student Access Management Feature

1. **Open the Manage Access Modal**
   - Click the "Manage Access" button on any course card
   - This opens the student management interface

2. **Manual Entry Tab**
   - Enter student ID (e.g., 6631502001)
   - Enter student name (e.g., John Doe)
   - Click "Add Student" to enroll them

3. **Excel Upload Tab**
   - Prepare an Excel file (.xlsx or .xls) with the following format:
   
   | Student ID  | Student Name |
   |-------------|--------------|
   | 6631502001  | John Doe     |
   | 6631502002  | Jane Smith   |
   | 6631502003  | Bob Johnson  |
   
   - **Important:** 
     - First row should be headers (will be skipped)
     - Column A: Student ID
     - Column B: Student Name
     - Both columns are required
   
4. **View Students Tab**
   - See all enrolled students
   - Search by student ID or name
   - Remove students from the course

### Excel File Requirements

- **Format:** .xlsx or .xls
- **Columns:** 
  - Column 1: Student ID (required)
  - Column 2: Student Name (required)
- **Headers:** First row will be treated as headers and skipped
- **Data:** Start actual student data from row 2

### Sample Excel Content

```
Student ID    Student Name
6631502001    John Doe
6631502002    Jane Smith
6631502003    Bob Johnson
6631502004    Alice Williams
6631502005    Charlie Brown
```

### Features

- **Duplicate Prevention:** Students already enrolled will be skipped
- **Bulk Upload:** Add multiple students at once via Excel
- **Preview:** Review the first 5 rows before confirming upload
- **Search:** Easily find students in the enrolled list
- **Remove Access:** Revoke student access when needed

### Tips

- Keep your Excel file simple - just two columns
- Ensure student IDs are unique
- Student names can include spaces and special characters
- The system will report how many students were added and how many were skipped (if already enrolled)
