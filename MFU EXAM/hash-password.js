import bcrypt from 'bcryptjs';
import readline from 'readline';

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

console.log('=== MFU Exam System - Password Hash Generator ===\n');

rl.question('Enter password to hash: ', async (password) => {
  if (!password || password.trim().length < 6) {
    console.error('Error: Password must be at least 6 characters long');
    rl.close();
    return;
  }

  try {
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);
    
    console.log('\n✓ Password hashed successfully!\n');
    console.log('Hashed Password:');
    console.log(hashedPassword);
    console.log('\nUse this SQL to update the database:');
    console.log(`UPDATE lecturers SET password = '${hashedPassword}' WHERE email = 'lecturer@mfu.ac.th';`);
    console.log('\nOr insert a new lecturer:');
    console.log(`INSERT INTO lecturers (lecturer_id, email, password, name) VALUES`);
    console.log(`('LEC001', 'lecturer@mfu.ac.th', '${hashedPassword}', 'Dr. Test Lecturer');`);
  } catch (error) {
    console.error('Error hashing password:', error.message);
  }
  
  rl.close();
});
