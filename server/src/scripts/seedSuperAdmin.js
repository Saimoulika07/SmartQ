import { connectDatabase, disconnectDatabase, env } from '../config/index.js';
import { User } from '../models/User.model.js';
import { USER_ROLES } from '../utils/constants.js';
import { logger } from '../utils/logger.js';
import { isEmail } from '../validators/common.validator.js';
import { isStrongPassword } from '../validators/auth.validator.js';

const run = async () => {
  const email = env.superAdminEmail.toLowerCase();
  const password = env.superAdminPassword;
  const name = env.superAdminName || 'SmartQ Super Admin';

  if (!email || !password) {
    logger.error(
      'Missing SUPER_ADMIN_EMAIL or SUPER_ADMIN_PASSWORD in server/.env. Aborting Super Admin seed.'
    );
    process.exit(1);
  }

  if (!isEmail(email)) {
    logger.error('SUPER_ADMIN_EMAIL is not a valid email address. Aborting Super Admin seed.');
    process.exit(1);
  }

  if (!isStrongPassword(password)) {
    logger.error(
      'SUPER_ADMIN_PASSWORD must be at least 8 characters and include uppercase, lowercase, and a number.'
    );
    process.exit(1);
  }

  const dbResult = await connectDatabase();
  if (!dbResult.connected) {
    logger.error('Could not connect to MongoDB. Aborting Super Admin seed.');
    process.exit(1);
  }

  try {
    const existingSuperAdmin = await User.findOne({ role: USER_ROLES.SUPER_ADMIN }).select('_id').lean();
    if (existingSuperAdmin) {
      logger.info('A Super Admin account already exists. No duplicate record was created.');
      return;
    }

    const existingEmail = await User.findOne({ email }).select('_id role').lean();
    if (existingEmail) {
      logger.warn(
        'An account with SUPER_ADMIN_EMAIL already exists with a different role. Aborting without modifying it.'
      );
      process.exitCode = 1;
      return;
    }

    await User.create({
      name,
      email,
      phone: '',
      password,
      role: USER_ROLES.SUPER_ADMIN,
      isActive: true,
      isEmailVerified: true,
    });

    logger.info('Super Admin account seeded successfully.');
  } catch (error) {
    logger.error('Failed to seed Super Admin account', { message: error.message });
    process.exitCode = 1;
  } finally {
    await disconnectDatabase();
  }
};

run();
