import bcrypt from 'bcryptjs';

async function generateHash() {
  const password = 'lecturer123';
  const salt = await bcrypt.genSalt(10);
  const hash = await bcrypt.hash(password, salt);
  console.log('Password: lecturer123');
  console.log('Hash:', hash);
}

generateHash();
