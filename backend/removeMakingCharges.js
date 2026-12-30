import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { removeMakingCharges } from './utils/removeMakingCharges.js';

dotenv.config();
try {
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is required');
  await mongoose.connect(process.env.MONGODB_URI);
  console.log(await removeMakingCharges());
} finally {
  await mongoose.disconnect();
}
