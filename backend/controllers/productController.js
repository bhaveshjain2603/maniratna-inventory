import mongoose from 'mongoose';

import Product from '../models/Product.js';
import Transaction from '../models/Transaction.js';
import { calculateNetWeight } from '../utils/helpers.js';
import { exactFactoryTag, numberedInventoryIds } from '../utils/factoryTag.js';

async function originalFactoryTag(product) {
  if (product.factoryTagNumber) return product.factoryTagNumber;
  const firstEdit = await Transaction.findOne({
    product: product._id,
    'metadata.oldData.productCode': { $type: 'string' },
  }).sort({ createdAt: 1, _id: 1 }).select('metadata.oldData').lean();
  return firstEdit?.metadata?.oldData?.factoryTagNumber ||
    firstEdit?.metadata?.oldData?.productCode || product.productCode;
}

export const getAllProducts = async (req, res) => {
  try {
    const { category, status, search, grossWeightBucket } = req.query;
    let query = {};

    if (category) query.category = category;
    if (status) query.status = status;
    if (grossWeightBucket !== undefined && grossWeightBucket !== '') {
      const grams = Number(grossWeightBucket);
      if (!Number.isInteger(grams) || grams < 0) {
        return res.status(400).json({ message: 'Invalid gross-weight bucket' });
      }
      query.status = 'In Stock';
      query['weight.gross'] = { $gte: grams, $lt: grams + 1 };
    }
    if (search?.trim()) {
      const literalSearch = exactFactoryTag(search.trim()).source.slice(1, -1);
      query.$or = [
        { productCode: { $regex: literalSearch, $options: 'i' } },
        { factoryTagNumber: { $regex: literalSearch, $options: 'i' } },
        { qrCode: { $regex: literalSearch, $options: 'i' } },
      ];
    }

    const products = await Product.find(query)
      .select('productCode factoryTagNumber category weight status createdAt reason')
      .sort({ createdAt: -1 })
      .lean();

    res.json({ products, total: products.length });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

export const getInStockGrossWeightBuckets = async (req, res) => {
  try {
    const match = { status: 'In Stock', 'weight.gross': { $gte: 0 } };
    if (req.query.category) match.category = req.query.category;
    const buckets = await Product.aggregate([
      { $match: match },
      { $group: { _id: { $floor: '$weight.gross' }, count: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]);
    res.json({
      buckets: buckets
        .filter((bucket) => Number.isInteger(bucket._id))
        .map((bucket) => ({ grams: bucket._id, count: bucket.count })),
    });
  } catch (error) {
    res.status(500).json({ message: 'Unable to load in-stock weight ranges', error: error.message });
  }
};

export const getProductById = async (req, res) => {
  try {
    const product = await Product.findById(req.params.id)
      .populate('createdBy', 'name')
      .populate('lastModifiedBy', 'name');

    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }

    const value = product.toObject();
    value.factoryTagNumber = await originalFactoryTag(product);
    res.json({ product: value });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

export const getProductByCode = async (req, res) => {
  try {
    const product = await Product.findOne({ productCode: req.params.code })
      .populate('createdBy', 'name');

    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }

    res.json({ product });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

export const getProductByScannedCode = async (req, res) => {
  try {
    const code = String(req.query.code || '').trim();
    if (!code) return res.status(400).json({ message: 'Enter a product code' });
    const matches = await Product.find({
      $or: [{ productCode: code.toUpperCase() }, { factoryTagNumber: exactFactoryTag(code) }, { productCode: numberedInventoryIds(code) }],
    }).populate('createdBy', 'name');
    if (matches.length > 1) return res.status(409).json({ message: 'Multiple products match. Enter the unique inventory ID.' });
    const product = matches[0];

    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }

    res.json({ product });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

export const findProductsByTag = async (req, res) => {
  try {
    const tag = String(req.params.tag).replace(/[\u0000-\u001f\u007f]/g, '').trim();
    if (!tag) return res.json({ products: [], exact: false });
    if (req.query.factoryTagOnly === 'true') {
      const exact = await Product.find({ factoryTagNumber: tag })
        .collation({ locale: 'en', strength: 2 }).sort({ productCode: 1 }).lean();
      if (exact.length) return res.json({ products: exact, exact: true });
      const partial = new RegExp(exactFactoryTag(tag).source.slice(1, -1), 'i');
      const products = await Product.find({ factoryTagNumber: partial }).sort({ productCode: 1 }).lean();
      return res.json({ products, exact: false });
    }
    const query = { $or: [{ factoryTagNumber: exactFactoryTag(tag) }, { productCode: tag.toUpperCase() }, { productCode: numberedInventoryIds(tag) }] };
    const products = await Product.find(query).sort({ productCode: 1 });
    res.json({ products });
  } catch (error) { res.status(500).json({ message: 'Unable to search factory tag' }); }
};

export const previewInventoryId = async (req, res) => {
  try {
    const tag = String(req.query.tag || '').trim().toUpperCase();
    if (!tag || tag.length > 100) return res.status(400).json({ message: 'Enter a valid factory tag' });
    const duplicate = Boolean(await Product.exists({ $or: [{ factoryTagNumber: exactFactoryTag(tag) }, { productCode: tag }, { productCode: numberedInventoryIds(tag) }] }));
    let inventoryId = tag;
    if (duplicate) {
      let sequence = 1;
      do { inventoryId = `${tag}-${String(sequence++).padStart(3, '0')}`; }
      while (await Product.exists({ productCode: inventoryId }));
    }
    res.json({ inventoryId, duplicate });
  } catch (error) {
    res.status(500).json({ message: 'Unable to preview inventory ID' });
  }
};

export const createProduct = async (req, res) => {
  try {
    const { productCode, category, weight, duplicateConfirmed } = req.body;

    if (!productCode || !category || !weight?.gross) {
      return res.status(400).json({ message: 'Missing required fields' });
    }

    const tag = String(productCode).trim().toUpperCase();
    if (!tag) return res.status(400).json({ message: 'Factory tag number is required' });
    const duplicate = Boolean(await Product.exists({ $or: [{ factoryTagNumber: exactFactoryTag(tag) }, { productCode: tag }, { productCode: numberedInventoryIds(tag) }] }));
    if (duplicate && duplicateConfirmed !== true) return res.status(409).json({ message: 'Duplicate tag number detected. Check the tag and confirm the new format.' });

    const product = new Product({
      productCode: tag,
      factoryTagNumber: String(productCode).trim(),
      category,
      weight: {
        gross: weight.gross,
        stone: weight.stone || 0,
        tag: weight.tag || 0,
        net: calculateNetWeight(weight.gross, weight.stone || 0, weight.tag || 0),
      },
      createdBy: req.user.id,
    });

    for (let sequence = 1; ; sequence += 1) {
      product.productCode = duplicate ? `${tag}-${String(sequence).padStart(3, '0')}` : tag;
      try {
        await product.save();
        break;
      } catch (error) {
        if (error.code === 11000 && error.keyPattern?.productCode && !duplicate)
          return res.status(409).json({ message: 'Duplicate tag number detected. Check the tag and confirm the new format.' });
        if (error.code !== 11000 || !error.keyPattern?.productCode || sequence >= 99999) throw error;
        product.isNew = true;
      }
    }

    await Transaction.create({
      product: product._id,
      productCode: product.productCode,
      category: product.category,

      weight: {
        gross: product.weight.gross,
        stone: product.weight.stone,
        tag: product.weight.tag,
        net: product.weight.net,
      },
    
      statusType: "In Stock",
    
      reason: "In Stock",
    
      user: mongoose.Types.ObjectId.isValid(req.user.id) ? req.user.id : undefined,
    });
 
    res.status(201).json({
      message: 'Product created successfully',
      product,
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

async function respondWithInventoryIdSuggestion(res, requestedId, productId) {
  // Reuse the base of an existing numbered ID to avoid nested suffixes.
  const base = requestedId.replace(/-\d{3,}$/, '') || requestedId;
  for (let sequence = 1; sequence <= 99999; sequence += 1) {
    const suggestedId = `${base}-${String(sequence).padStart(3, '0')}`;
    if (!(await Product.exists({ productCode: suggestedId, _id: { $ne: productId } }))) {
      return res.status(409).json({
        code: 'DUPLICATE_INVENTORY_ID',
        message: 'This inventory ID is already in use',
        suggestedId,
      });
    }
  }
  return res.status(409).json({ message: 'No available numbered inventory ID was found' });
}

export const updateProduct = async (req, res) => {
  try {
    const { weight, productCode, factoryTagNumber, barcode, ...updates } = req.body;

    const product = await Product.findById(req.params.id);
    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }

    // Store old data for transaction
    const oldData = product.toObject();

    // Preserve the original code for legacy products before changing the inventory ID.
    // Only an explicitly supplied factory tag can replace this value.
    if (factoryTagNumber !== undefined) {
      const tag = String(factoryTagNumber).trim();
      if (!tag) return res.status(400).json({ message: 'Factory tag number is required' });
      product.factoryTagNumber = tag;
    } else if (!product.factoryTagNumber) {
      product.factoryTagNumber = await originalFactoryTag(product);
    }

    if (productCode !== undefined) {
      const nextId = String(productCode).trim().toUpperCase();
      if (!nextId) return res.status(400).json({ message: 'Inventory ID is required' });
      if (nextId !== product.productCode) {
        const exists = await Product.exists({ productCode: nextId, _id: { $ne: product._id } });
        if (exists) return await respondWithInventoryIdSuggestion(res, nextId, product._id);
        product.productCode = nextId;
      }
    }

    // Update fields
    Object.assign(product, updates);

    if (weight) {
      product.weight.gross = weight.gross || product.weight.gross;
      product.weight.stone = weight.stone !== undefined ? weight.stone : product.weight.stone;
      product.weight.tag = weight.tag !== undefined ? weight.tag : product.weight.tag;
      product.weight.net = calculateNetWeight(
        product.weight.gross,
        product.weight.stone,
        product.weight.tag
      );
    }

    if (mongoose.Types.ObjectId.isValid(req.user.id)) {
      product.lastModifiedBy = req.user.id;
    }
    await product.save();

    let statusType = 'Edit';

    if (oldData.status !== product.status) {
      switch (product.status) {
        case 'In Stock':
          statusType = 'In Stock';
          break;
      
        case 'Sold':
          statusType = 'Sold';
          break;
      
        case 'Returned':
          statusType = 'Returned';
          break;
      
        default:
          statusType = 'Edit';
      }
    }

    // Log transaction
    await Transaction.create({
      product: product._id,
      productCode: product.productCode,
    
      category: product.category,
    
      weight: {
        gross: product.weight?.gross || 0,
        stone: product.weight?.stone || 0,
        tag: product.weight?.tag || 0,
        net: product.weight?.net || 0,
      },
    
      statusType,
    
      previousStatus: oldData.status,
      newStatus: product.status,
    
      reason: product.reason,
    
      user: mongoose.Types.ObjectId.isValid(req.user.id) ? req.user.id : undefined,
      device: 'Manual Entry',
    
      metadata: {
        oldData,
        newData: product.toObject(),
      },
    });

    res.json({
      message: 'Product updated successfully',
      product,
    });
  } catch (error) {
    if (error.code === 11000 && error.keyPattern?.productCode)
      return await respondWithInventoryIdSuggestion(res, String(req.body.productCode || '').trim().toUpperCase(), req.params.id);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

export const deleteProduct = async (req, res) => {
  try {
    const product = await Product.findByIdAndDelete(req.params.id);

    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }

    res.json({ message: 'Product deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};
