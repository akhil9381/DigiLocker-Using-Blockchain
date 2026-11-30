'use strict';

const bcrypt = require('bcryptjs');
const { connectDB, disconnectDB } = require('../src/config/db');
const env = require('../src/config/env');
const { User, ROLES, ISSUER_APPROVAL_STATUS } = require('../src/models/User');

async function seedAdmin() {
  const email = (process.env.ADMIN_EMAIL || 'admin@digilocker.local').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || 'Admin12345';
  const fullName = (process.env.ADMIN_NAME || 'Platform Administrator').trim();

  await connectDB(env.MONGO_URI);

  const passwordHash = await bcrypt.hash(password, 12);
  let admin = await User.findOne({ email });

  if (admin) {
    admin.fullName = fullName;
    admin.role = ROLES.ADMIN;
    admin.isActive = true;
    admin.issuerApprovalStatus = ISSUER_APPROVAL_STATUS.NOT_APPLICABLE;
    admin.passwordHash = passwordHash;
    await admin.save();
    console.log(`[seed:admin] Updated platform administrator account: ${email}`);
  } else {
    admin = await User.create({
      fullName,
      email,
      passwordHash,
      role: ROLES.ADMIN,
      isActive: true,
      issuerApprovalStatus: ISSUER_APPROVAL_STATUS.NOT_APPLICABLE,
    });
    console.log(`[seed:admin] Created platform administrator account: ${email}`);
  }

  await disconnectDB();
}

seedAdmin()
  .then(() => process.exit(0))
  .catch(async (err) => {
    console.error('[seed:admin] Failed:', err.message);
    try {
      await disconnectDB();
    } catch {
      // Ignore disconnect cleanup error
    }
    process.exit(1);
  });
