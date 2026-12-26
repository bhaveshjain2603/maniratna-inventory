import express from 'express';
import {
  getAllProducts,
  getProductById,
  getProductByCode,
  getProductByScannedCode,
  getInStockGrossWeightBuckets,
  createProduct,
  previewInventoryId,
  findProductsByTag,
  updateProduct,
  deleteProduct,
} from '../controllers/productController.js';
import { authenticate } from '../middleware/auth.js';

const router = express.Router();

router.get('/', authenticate, getAllProducts);
router.get('/search', authenticate, getProductByScannedCode);
router.get('/weight-buckets', authenticate, getInStockGrossWeightBuckets);
router.get('/inventory-id-preview', authenticate, previewInventoryId);
router.get('/tag/:tag', authenticate, findProductsByTag);
router.get('/:id', authenticate, getProductById);
router.get('/code/:code', authenticate, getProductByCode);
router.post('/', authenticate, createProduct);
router.put('/:id', authenticate, updateProduct);
router.delete('/:id', authenticate, deleteProduct);

export default router;
