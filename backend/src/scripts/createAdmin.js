require('dotenv').config();

const bcrypt = require('bcryptjs');
const { connectDB, sequelize } = require('../config/database');
const { User } = require('../models');

const [name, email, password] = process.argv.slice(2);

const run = async () => {
  if (!name || !email || !password) {
    console.error('Usage: npm run create-admin -- "Admin Name" admin@example.com password123');
    process.exit(1);
  }

  await connectDB();

  const password_hash = await bcrypt.hash(password, 12);
  const [user, created] = await User.findOrCreate({
    where: { email },
    defaults: { name, email, password_hash, role: 'admin', is_active: true }
  });

  if (!created) {
    await user.update({ name, password_hash, role: 'admin', is_active: true });
  }

  console.log(`${created ? 'Created' : 'Updated'} admin user: ${email}`);
  await sequelize.close();
};

run().catch(async (error) => {
  console.error(error.message);
  await sequelize.close();
  process.exit(1);
});
