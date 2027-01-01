import mongoose from 'mongoose';
import { seedSchema } from '../validators/auth.validator.js';
import { env } from '../config/env.js';
import { connectDatabase } from '../config/db.js';
import { User } from '../models/User.js';
import { hashPassword } from '../utils/password.js';

class SeedError extends Error {}

async function seedAdmin() {
  try {
    const seed = seedSchema.safeParse(process.env);
    if (!seed.success) {
      throw new SeedError('Set ADMIN_EMAIL and a unique ADMIN_PASSWORD of at least 16 characters with letters and numbers (max 72 UTF-8 bytes).');
    }
    const { ADMIN_EMAIL: adminEmail, ADMIN_PASSWORD: adminPassword } = seed.data;
    await connectDatabase(env.mongodbUri);

    const existingAdmin = await User.findOne({ email: adminEmail });
    if (existingAdmin) {
      if (existingAdmin.role !== 'admin') throw new SeedError('That email is already assigned to an employee.');
      console.log('Admin already exists. Seed skipped.');
      return;
    }

    const passwordHash = await hashPassword(adminPassword);
    await User.create({
      fullName: 'System Administrator',
      email: adminEmail,
      department: 'Human Resources',
      designation: 'HR Admin',
      passwordHash,
      role: 'admin',
      mustChangePassword: false,
      isActive: true,
      tokenVersion: 0,
    });

    console.log('Admin account created.');
  } catch (error) {
    console.error('Could not seed admin.', error instanceof SeedError ? error.message : 'Check the database, replica set and indexes.');
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

seedAdmin();
