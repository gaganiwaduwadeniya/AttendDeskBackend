import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { connectDatabase } from '../config/db.js';
import { User } from '../models/User.js';
import { hashPassword } from '../utils/password.js';

async function seedAdmin() {
  try {
    await connectDatabase(env.mongodbUri);

    const existingAdmin = await User.findOne({ email: env.adminEmail });
    if (existingAdmin) {
      console.log(`Admin account already exists for ${env.adminEmail}. Skipping seed.`);
      return;
    }

    const passwordHash = await hashPassword(env.adminPassword);
    await User.create({
      fullName: 'System Administrator',
      email: env.adminEmail,
      department: 'Human Resources',
      designation: 'HR Admin',
      passwordHash,
      role: 'admin',
      mustChangePassword: false,
      isActive: true,
      tokenVersion: 0,
    });

    console.log(`Admin account created for ${env.adminEmail}.`);
  } catch (error) {
    console.error('Failed to seed admin account:', error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

seedAdmin();
