require('dotenv').config();

const bcrypt = require('bcryptjs');
const { connectDB, sequelize } = require('../config/database');
const { User } = require('../models');
const { normalizeEmail, validateEmail, validatePassword, passwordRequirement } = require('../utils/validation');

const [name, rawEmail, password] = process.argv.slice(2);
const email = normalizeEmail(rawEmail);

const run = async () => {
  if (!name || !email || !password) {
    console.error('Usage: npm run create-admin -- "Admin Name" admin@example.com Strong@Password123');
    process.exit(1);
  }
  if (!validateEmail(email)) {
    console.error('A valid email address is required');
    process.exit(1);
  }
  if (!validatePassword(password)) {
    console.error(passwordRequirement);
    process.exit(1);
  }

  await connectDB();

  const password_hash = await bcrypt.hash(password, 12);
  const [user, created] = await User.findOrCreate({
    where: { email },
    defaults: {
      name,
      email,
      password_hash,
      role: 'admin',
      is_active: true,
      password_changed_at: new Date()
    }
  });

  if (!created) {
    await user.update({
      name,
      password_hash,
      role: 'admin',
      is_active: true,
      password_changed_at: new Date(),
      token_version: user.token_version + 1,
      failed_login_attempts: 0,
      locked_until: null
    });
  }

  console.log(`${created ? 'Created' : 'Updated'} admin user: ${email}`);
  await sequelize.close();
};

run().catch(async (error) => {
  console.error(error.message);
  await sequelize.close();
  process.exit(1);
});
