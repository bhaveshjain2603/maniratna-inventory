import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import authRoutes from './routes/auth.js';
import productRoutes from './routes/products.js';
import transactionRoutes from './routes/transactions.js';
import analyticsRoutes from './routes/analytics.js';
import stockOutRoutes from './routes/stockOutRoutes.js';
import voucherRoutes from './routes/vouchers.js';
import factoryVoucherRoutes from './routes/factoryVouchers.js';
import factoryPurchaseRoutes from './routes/factoryPurchases.js';
import stockAuditRoutes from './routes/stockAudits.js';
import ledgerRoutes from './routes/ledger.js';
import { removeTagBarcodeFields } from './utils/removeTagBarcodeFields.js';
import { prefixExistingFactoryTags } from './utils/prefixExistingFactoryTags.js';
import { removeMakingCharges } from './utils/removeMakingCharges.js';
import { removePurchaseSettlementFields } from './utils/removePurchaseSettlementFields.js';

dotenv.config();

const app = express();

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// MongoDB Connection
mongoose.connect(process.env.MONGODB_URI, {
  useNewUrlParser: true,
  useUnifiedTopology: true,
})
.then(async () => {
  await removePurchaseSettlementFields();
  await removeMakingCharges();
  await removeTagBarcodeFields();
  await prefixExistingFactoryTags();
  console.log('MongoDB connected');
})
.catch(err => console.log('MongoDB connection error:', err));

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/products', productRoutes);
app.use('/api/transactions', transactionRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/stock-out', stockOutRoutes);
app.use('/api/vouchers', voucherRoutes);
app.use('/api/factory-vouchers', factoryVoucherRoutes);
app.use('/api/factory-purchases', factoryPurchaseRoutes);
app.use('/api/stock-audits', stockAuditRoutes);
app.use('/api/ledger', ledgerRoutes);

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({ status: 'Server running' });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ message: 'Route not found' });
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ 
    message: 'Something went wrong!',
    error: process.env.NODE_ENV === 'development' ? err.message : {}
  });
});

const PORT = process.env.PORT;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
