import mongoose from 'mongoose';

export async function connectDatabase(uri) {
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri);
  const topology = await mongoose.connection.db.admin().command({ hello: 1 });
  if (!topology.setName && topology.msg !== 'isdbgrid') {
    throw new Error('Attendance requires MongoDB Atlas or a replica set.');
  }
  await Promise.all(Object.values(mongoose.models).map(model => model.init()));
}
