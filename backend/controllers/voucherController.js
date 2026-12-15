import mongoose from "mongoose";
import Customer from "../models/Customer.js";
import Product from "../models/Product.js";
import Transaction from "../models/Transaction.js";
import Voucher from "../models/Voucher.js";
import VoucherCounter from "../models/VoucherCounter.js";
import VoucherNumberReservation from "../models/VoucherNumberReservation.js";
import {
  fineWeightFromUnits,
  fineWeightUnits,
  totalFineWeightFromItems,
} from "../utils/fineWeight.js";

const bulkCategories = new Set([
  "Earrings (Without Tag)",
  "Gents Ring (Without Tag)",
  "Ladies Ring (Without Tag)",
  "Baby Rings (Without Tag)",
]);
const round = (value, places) => Number(Number(value).toFixed(places));
const hydrateVoucherStoneWeights = async (vouchers) => {
  const values = vouchers.map((voucher) => voucher.toObject());
  const missingItems = values.flatMap((voucher) =>
    voucher.items
      .filter((item) => item.stoneWeight == null && item.product)
      .map((item) => ({ voucherId: String(voucher._id), productId: String(item.product) })),
  );
  const soldTransactions = missingItems.length
    ? await Transaction.find({
        voucher: { $in: values.map((voucher) => voucher._id) },
        statusType: "Sold",
      })
        .select("voucher product weight.stone")
        .lean()
    : [];
  const stoneWeightsByVoucherItem = new Map(
    soldTransactions.map((transaction) => [
      `${transaction.voucher}:${transaction.product}`,
      Number(transaction.weight?.stone || 0),
    ]),
  );
  const missingProductIds = missingItems
    .filter(({ voucherId, productId }) => !stoneWeightsByVoucherItem.has(`${voucherId}:${productId}`))
    .map(({ productId }) => productId);
  const products = missingProductIds.length
    ? await Product.find({ _id: { $in: missingProductIds } })
        .select("weight.stone")
        .lean()
    : [];
  const stoneWeightsByProductId = new Map(
    products.map((product) => [String(product._id), Number(product.weight?.stone || 0)]),
  );

  return values.map((value) => {
    value.items = value.items.map((item) => ({
      ...item,
      stoneWeight:
        item.stoneWeight == null
          ? stoneWeightsByVoucherItem.get(`${value._id}:${item.product}`) ??
            stoneWeightsByProductId.get(String(item.product)) ??
            0
          : Number(item.stoneWeight),
    }));
    return value;
  });
};
const userId = (req) =>
  mongoose.Types.ObjectId.isValid(req.user?.id) ? req.user.id : undefined;

const nextVoucherNumber = async (session) => {
  const year = new Date().getFullYear();
  const counter = await VoucherCounter.findOneAndUpdate(
    { _id: `voucher-${year}` },
    { $inc: { sequence: 1 } },
    { new: true, upsert: true, setDefaultsOnInsert: true, session },
  );
  return `VCH-${year}-${String(counter.sequence).padStart(4, "0")}`;
};

export const reserveVoucherNumber = async (req, res) => {
  try {
    const currentUserId = userId(req);
    if (mongoose.Types.ObjectId.isValid(req.body.reservationId)) {
      const currentReservation = await VoucherNumberReservation.findOne({
        _id: req.body.reservationId,
        user: currentUserId,
        expiresAt: { $gt: new Date() },
      });
      if (currentReservation) {
        return res.json({
          reservationId: currentReservation._id,
          voucherNumber: currentReservation.voucherNumber,
        });
      }
    }
    const voucherNumber = await nextVoucherNumber();
    const reservation = await VoucherNumberReservation.create({
      voucherNumber,
      user: currentUserId,
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    });
    res.status(201).json({ reservationId: reservation._id, voucherNumber });
  } catch (error) {
    res
      .status(500)
      .json({
        message: "Unable to reserve voucher number",
        error: error.message,
      });
  }
};

export const getCustomers = async (req, res) => {
  try {
    const search = String(req.query.search || "").trim();
    const filter = search
      ? {
          $or: [
            {
              name: {
                $regex: search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
                $options: "i",
              },
            },
            {
              phone: {
                $regex: search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
                $options: "i",
              },
            },
          ],
        }
      : {};
    const customers = await Customer.find(filter).sort({ name: 1 }).limit(100);
    res.json({ customers });
  } catch (error) {
    res
      .status(500)
      .json({ message: "Unable to load customers", error: error.message });
  }
};

export const createCustomer = async (req, res) => {
  try {
    const name = String(req.body.name || "").trim();
    if (!name)
      return res.status(400).json({ message: "Customer name is required" });
    const phone = String(req.body.phone || "").trim();
    let customer = phone ? await Customer.findOne({ phone }) : null;
    if (customer) {
      if (req.body.address && !customer.address) {
        customer.address = req.body.address;
        await customer.save();
      }
      return res.json({ customer });
    }
    customer = await Customer.create({
      name,
      phone,
      address: String(req.body.address || "").trim(),
    });
    return res.status(201).json({ customer });
  } catch (error) {
    res
      .status(500)
      .json({ message: "Unable to save customer", error: error.message });
  }
};

export const lookupVoucherProduct = async (req, res) => {
  try {
    const scannedValue = String(req.params.code).trim();
    const productCode = scannedValue.toUpperCase();
    const matches = await Product.find({
      $or: [{ productCode }, { barcode: productCode }],
    }).sort({ createdAt: 1 });
    if (!matches.length)
      return res.status(404).json({ message: "Product not found" });

    const toCandidate = (product) => {
      const gross = Number(product.weight?.gross);
      const stone = Number(product.weight?.stone || 0);
      let unavailableReason = "";
      if (product.status !== "In Stock") {
        unavailableReason = `Product is ${product.status}`;
      } else if (bulkCategories.has(product.category)) {
        unavailableReason = "Bulk inventory items cannot be added to a voucher";
      } else if (
        !Number.isFinite(gross) ||
        gross <= 0 ||
        !Number.isFinite(stone) ||
        stone < 0 ||
        (req.query.stoneLess === "true" && stone > gross)
      ) {
        unavailableReason = "Product has invalid weight information";
      }
      return {
        id: product._id,
        productCode: product.productCode,
        category: product.category,
        grossWeight: gross,
        stoneWeight: stone,
        status: product.status,
        eligible: !unavailableReason,
        unavailableReason,
      };
    };

    if (matches.length > 1) {
      return res.json({ products: matches.map(toCandidate) });
    }

    const candidate = toCandidate(matches[0]);
    if (!candidate.eligible) {
      const statusUnavailable = candidate.status !== "In Stock";
      return res.status(statusUnavailable ? 409 : 400).json({
        message: candidate.unavailableReason,
      });
    }

    res.json({
      product: {
        id: candidate.id,
        productCode: candidate.productCode,
        category: candidate.category,
        grossWeight: candidate.grossWeight,
        stoneWeight: candidate.stoneWeight,
      },
    });
  } catch (error) {
    res
      .status(500)
      .json({ message: "Unable to look up product", error: error.message });
  }
};

const prepareDraft = async ({ items = [], stoneLess, session }) => {
  if (!Array.isArray(items)) throw new Error("Voucher items must be a list");
  const ids = items.map((item) => String(item.productId || ""));
  if (ids.some((id) => !mongoose.Types.ObjectId.isValid(id)) || new Set(ids).size !== ids.length)
    throw new Error("Invalid or duplicate voucher product");
  const products = ids.length
    ? await Product.find({ _id: { $in: ids } }).session(session)
    : [];
  if (products.length !== ids.length) throw new Error("One or more products no longer exist");
  const byId = new Map(products.map((product) => [String(product._id), product]));
  let fineUnits = 0;
  const savedItems = items.map((input) => {
    const product = byId.get(String(input.productId));
    if (!product || product.status !== "In Stock")
      throw new Error(`${product?.productCode || "Product"} is no longer available`);
    if (bulkCategories.has(product.category))
      throw new Error(`${product.productCode} is not eligible for voucher sale`);
    const gross = Number(product.weight?.gross);
    const stone = Number(product.weight?.stone || 0);
    if (!Number.isFinite(gross) || gross <= 0 || !Number.isFinite(stone) || stone < 0 || (stoneLess && stone > gross))
      throw new Error(`Invalid inventory weight for ${product.productCode}`);
    const percentage = input.percentage === "" || input.percentage === null || input.percentage === undefined
      ? null
      : Number(input.percentage);
    if (percentage !== null && (!Number.isFinite(percentage) || percentage < 0 || percentage > 100 || Math.abs(percentage * 100 - Math.round(percentage * 100)) > 1e-7))
      throw new Error(`Enter a percentage from 0 to 100 with at most 2 decimal places for ${product.productCode}`);
    const stoneRate = stoneLess ? Number(input.stoneRate ?? 1000) : null;
    if (stoneLess && (!Number.isFinite(stoneRate) || stoneRate < 0))
      throw new Error(`Invalid stone rate for ${product.productCode}`);
    const netWeight = round(stoneLess ? gross - stone : gross, 3);
    const itemFineUnits = percentage === null ? 0 : fineWeightUnits(netWeight, percentage);
    fineUnits += itemFineUnits;
    return {
      product: product._id,
      productCode: product.productCode,
      category: product.category,
      grossWeight: round(gross, 3),
      stoneWeight: round(stone, 3),
      netWeight,
      percentage,
      fineWeight: fineWeightFromUnits(itemFineUnits),
      stoneRate,
      stoneAmount: stoneLess ? round(stone * stoneRate, 2) : null,
    };
  });
  const totals = savedItems.reduce((sum, item) => ({
    totalProducts: sum.totalProducts + 1,
    totalGrossWeight: round(sum.totalGrossWeight + item.grossWeight, 3),
    totalStoneWeight: round(sum.totalStoneWeight + (stoneLess ? item.stoneWeight || 0 : 0), 3),
    totalNetWeight: round(sum.totalNetWeight + item.netWeight, 3),
    totalFineWeight: sum.totalFineWeight,
    totalStoneAmount: round(sum.totalStoneAmount + (item.stoneAmount || 0), 2),
  }), { totalProducts: 0, totalGrossWeight: 0, totalStoneWeight: 0, totalNetWeight: 0, totalFineWeight: 0, totalStoneAmount: 0 });
  totals.totalFineWeight = fineWeightFromUnits(fineUnits);
  return { savedItems, totals };
};

const resolveDraftCustomer = async (customerId, session) => {
  if (!customerId) return null;
  if (!mongoose.Types.ObjectId.isValid(customerId)) throw new Error("Select a valid customer");
  const customer = await Customer.findById(customerId).session(session);
  if (!customer) throw new Error("Customer not found");
  return customer;
};

export const createVoucherDraft = async (req, res) => {
  const session = await mongoose.startSession();
  try {
    const { customerId, voucherDate, stoneLess, items, reservationId } = req.body;
    if (typeof stoneLess !== "boolean") return res.status(400).json({ message: "Calculation mode is required" });
    const customer = await resolveDraftCustomer(customerId, session);
    const { savedItems, totals } = await prepareDraft({ items, stoneLess, session });
    let reservation = null;
    let voucherNumber;
    if (reservationId && mongoose.Types.ObjectId.isValid(reservationId)) {
      reservation = await VoucherNumberReservation.findOne({ _id: reservationId, user: userId(req), expiresAt: { $gt: new Date() } });
      if (!reservation) throw new Error("Voucher number reservation expired; reload the draft and try again");
      voucherNumber = reservation.voucherNumber;
    } else voucherNumber = await nextVoucherNumber();
    const [draft] = await Voucher.create([{
      voucherNumber,
      voucherDate: voucherDate ? new Date(voucherDate) : new Date(),
      customer: customer?._id,
      customerSnapshot: customer ? { name: customer.name, phone: customer.phone, address: customer.address } : {},
      stoneLess, items: savedItems, totals, status: "Draft", createdBy: userId(req),
    }]);
    if (reservation) await VoucherNumberReservation.deleteOne({ _id: reservation._id });
    res.status(201).json({ message: "Voucher saved as draft", voucher: draft });
  } catch (error) {
    res.status(400).json({ message: "Unable to save voucher draft", error: error.message });
  } finally { await session.endSession(); }
};

export const updateVoucherDraft = async (req, res) => {
  const session = await mongoose.startSession();
  try {
    const { customerId, voucherDate, stoneLess, items } = req.body;
    if (typeof stoneLess !== "boolean") return res.status(400).json({ message: "Calculation mode is required" });
    const draft = await Voucher.findOne({ _id: req.params.id, status: "Draft" }).session(session);
    if (!draft) return res.status(404).json({ message: "Draft voucher not found" });
    if (draft.createdBy && String(draft.createdBy) !== String(req.user.id))
      return res.status(403).json({ message: "You cannot edit this voucher draft" });
    const customer = await resolveDraftCustomer(customerId, session);
    const { savedItems, totals } = await prepareDraft({ items, stoneLess, session });
    draft.customer = customer?._id || null;
    draft.customerSnapshot = customer ? { name: customer.name, phone: customer.phone, address: customer.address } : {};
    draft.voucherDate = voucherDate ? new Date(voucherDate) : draft.voucherDate;
    draft.stoneLess = stoneLess;
    draft.items = savedItems;
    draft.totals = totals;
    await draft.save({ session });
    res.json({ message: "Voucher draft updated", voucher: draft });
  } catch (error) {
    res.status(400).json({ message: "Unable to update voucher draft", error: error.message });
  } finally { await session.endSession(); }
};

export const finalizeVoucher = async (req, res) => {
  const session = await mongoose.startSession();
  try {
    const draftId = req.params.id;
    const draft = draftId
      ? await Voucher.findOne({ _id: draftId, status: "Draft" }).session(session)
      : null;
    if (draftId && !draft)
      return res.status(404).json({ message: "Draft voucher not found" });
    if (draft?.createdBy && String(draft.createdBy) !== String(req.user.id))
      return res.status(403).json({ message: "You cannot finalize this voucher draft" });
    const customerId = draft ? draft.customer : req.body.customerId;
    const voucherDate = draft ? draft.voucherDate : req.body.voucherDate;
    const stoneLess = draft ? draft.stoneLess : req.body.stoneLess;
    const items = draft
      ? draft.items.map((item) => ({
          productId: item.product,
          percentage: item.percentage,
          stoneRate: item.stoneRate,
        }))
      : req.body.items;
    const reservationId = draft ? null : req.body.reservationId;
    if (typeof stoneLess !== "boolean")
      return res.status(400).json({ message: "Calculation mode is required" });
    if (!Array.isArray(items) || !items.length)
      return res.status(400).json({ message: "Add at least one product" });
    if (!mongoose.Types.ObjectId.isValid(customerId))
      return res.status(400).json({ message: "Select a valid customer" });
    const customer = await Customer.findById(customerId).session(session);
    if (!customer)
      return res.status(400).json({ message: "Customer not found" });
    const ids = items.map((item) => String(item.productId || ""));
    if (
      ids.some((id) => !mongoose.Types.ObjectId.isValid(id)) ||
      new Set(ids).size !== ids.length
    ) {
      return res
        .status(400)
        .json({ message: "Invalid or duplicate voucher product" });
    }
    const products = await Product.find({ _id: { $in: ids } }).session(session);
    if (products.length !== ids.length)
      return res
        .status(409)
        .json({ message: "One or more products no longer exist" });
    const byId = new Map(
      products.map((product) => [String(product._id), product]),
    );
    const savedItems = [];
    let totalFineWeightUnits = 0;
    for (const input of items) {
      const product = byId.get(String(input.productId));
      if (!product || product.status !== "In Stock")
        return res
          .status(409)
          .json({
            message: `${product?.productCode || "Product"} is no longer available`,
          });
      if (bulkCategories.has(product.category))
        return res
          .status(400)
          .json({
            message: `${product.productCode} is not eligible for voucher sale`,
          });
      const gross = Number(product.weight?.gross);
      const stone = Number(product.weight?.stone || 0);
      const percentage = Number(input.percentage);
      const rate = stoneLess ? Number(input.stoneRate ?? 1000) : null;
      if (
        !Number.isFinite(gross) ||
        gross <= 0 ||
        !Number.isFinite(stone) ||
        stone < 0 ||
        (stoneLess && stone > gross)
      )
        return res
          .status(400)
          .json({
            message: `Invalid inventory weight for ${product.productCode}`,
          });
      if (!Number.isFinite(percentage) || percentage < 0 || percentage > 100)
        return res
          .status(400)
          .json({
            message: `Enter a percentage from 0 to 100 for ${product.productCode}`,
          });
      if (Math.abs(percentage * 100 - Math.round(percentage * 100)) > 1e-7)
        return res.status(400).json({
          message: `Percentage can have at most 2 decimal places for ${product.productCode}`,
        });
      if (stoneLess && (!Number.isFinite(rate) || rate < 0))
        return res
          .status(400)
          .json({ message: `Invalid stone rate for ${product.productCode}` });
      const net = round(stoneLess ? gross - stone : gross, 3);
      const currentFineWeightUnits = fineWeightUnits(net, percentage);
      totalFineWeightUnits += currentFineWeightUnits;
      const fine = fineWeightFromUnits(currentFineWeightUnits);
      savedItems.push({
        product: product._id,
        productCode: product.productCode,
        category: product.category,
        grossWeight: round(gross, 3),
        stoneWeight: round(stone, 3),
        netWeight: net,
        percentage,
        fineWeight: fine,
        stoneRate: stoneLess ? rate : null,
        stoneAmount: stoneLess ? round(stone * rate, 2) : null,
      });
    }
    const totals = savedItems.reduce(
      (sum, item) => ({
        totalProducts: sum.totalProducts + 1,
        totalGrossWeight: round(sum.totalGrossWeight + item.grossWeight, 3),
        totalStoneWeight: round(
          sum.totalStoneWeight + (stoneLess ? item.stoneWeight || 0 : 0),
          3,
        ),
        totalNetWeight: round(sum.totalNetWeight + item.netWeight, 3),
        totalFineWeight: sum.totalFineWeight,
        totalStoneAmount: round(
          sum.totalStoneAmount + (item.stoneAmount || 0),
          2,
        ),
      }),
      {
        totalProducts: 0,
        totalGrossWeight: 0,
        totalStoneWeight: 0,
        totalNetWeight: 0,
        totalFineWeight: 0,
        totalStoneAmount: 0,
      },
    );
    totals.totalFineWeight = fineWeightFromUnits(totalFineWeightUnits);
    let createdVoucher;
    await session.withTransaction(async () => {
      let voucherNumber;
      if (draft) {
        voucherNumber = draft.voucherNumber;
        createdVoucher = await Voucher.findOne({
          _id: draft._id,
          status: "Draft",
        }).session(session);
        if (!createdVoucher) throw new Error("Draft voucher is no longer editable");
      } else if (reservationId && mongoose.Types.ObjectId.isValid(reservationId)) {
        const reservation = await VoucherNumberReservation.findOne({
          _id: reservationId,
          user: userId(req),
          expiresAt: { $gt: new Date() },
        }).session(session);
        if (!reservation)
          throw new Error(
            "Voucher number reservation expired; reload the draft and try again",
          );
        voucherNumber = reservation.voucherNumber;
        await VoucherNumberReservation.deleteOne(
          { _id: reservation._id },
          { session },
        );
      } else {
        voucherNumber = await nextVoucherNumber(session);
      }
      if (draft) {
        createdVoucher.voucherNumber = voucherNumber;
        createdVoucher.voucherDate = voucherDate ? new Date(voucherDate) : new Date();
        createdVoucher.customer = customer._id;
        createdVoucher.customerSnapshot = {
          name: customer.name,
          phone: customer.phone,
          address: customer.address,
        };
        createdVoucher.stoneLess = stoneLess;
        createdVoucher.items = savedItems;
        createdVoucher.totals = totals;
        createdVoucher.status = "Finalized";
        createdVoucher = await createdVoucher.save({ session });
      } else {
        [createdVoucher] = await Voucher.create(
          [{
            voucherNumber,
            voucherDate: voucherDate ? new Date(voucherDate) : new Date(),
            customer: customer._id,
            customerSnapshot: {
              name: customer.name,
              phone: customer.phone,
              address: customer.address,
            },
            stoneLess,
            items: savedItems,
            totals,
            status: "Finalized",
            createdBy: userId(req),
          }],
          { session },
        );
      }
      for (const item of savedItems) {
        const inventoryProduct = byId.get(String(item.product));
        const claimed = await Product.updateOne(
          { _id: item.product, status: "In Stock" },
          {
            $set: {
              status: "Sold",
              reason: "Customer Sale",
              soldVoucher: createdVoucher._id,
              lastModifiedBy: userId(req),
            },
          },
          { session },
        );
        if (claimed.modifiedCount !== 1)
          throw new Error(`${item.productCode} is no longer available`);
        await Transaction.create(
          [
            {
              product: item.product,
              productCode: item.productCode,
              category: item.category,
              statusType: "Sold",
              reason: "Customer Sale",
              voucher: createdVoucher._id,
              voucherNumber: createdVoucher.voucherNumber,
              weight: {
                gross: inventoryProduct.weight.gross,
                stone: inventoryProduct.weight.stone || 0,
                tag: inventoryProduct.weight.tag || 0,
                net: inventoryProduct.weight.net,
              },
              user: userId(req),
              metadata: { voucherId: String(createdVoucher._id) },
            },
          ],
          { session },
        );
      }
    });
    res
      .status(201)
      .json({ message: "Voucher finalized", voucher: createdVoucher });
  } catch (error) {
    const transactionUnsupported =
      /replica set|mongos|transaction numbers are only allowed|does not support transactions/i.test(
        error.message,
      );
    res.status(transactionUnsupported ? 503 : 400).json({
      message: transactionUnsupported
        ? "Voucher finalization requires a MongoDB replica set with transaction support"
        : "Unable to finalize voucher",
      error: error.message,
    });
  } finally {
    await session.endSession();
  }
};

export const getVouchers = async (req, res) => {
  try {
    const { search = "", status, startDate, endDate, customerKey } = req.query;
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));
    const filter = {};
    if (status) filter.status = status;
    if (customerKey) {
      if (mongoose.Types.ObjectId.isValid(customerKey)) {
        filter.customer = customerKey;
      } else if (customerKey.startsWith("legacy:")) {
        filter.customer = null;
        filter["customerSnapshot.name"] = customerKey.slice("legacy:".length);
      } else {
        return res.status(400).json({ message: "Invalid customer filter" });
      }
    }
    if (search.trim()) {
      const safeSearch = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.$or = [
        { voucherNumber: { $regex: safeSearch, $options: "i" } },
        { "customerSnapshot.name": { $regex: safeSearch, $options: "i" } },
      ];
    }
    if (startDate || endDate) {
      filter.voucherDate = {};
      if (startDate) filter.voucherDate.$gte = new Date(startDate);
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        filter.voucherDate.$lte = end;
      }
    }
    const [vouchers, total] = await Promise.all([
      Voucher.find(filter)
        .sort({ voucherDate: -1, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      Voucher.countDocuments(filter),
    ]);
    const normalizedVouchers = await hydrateVoucherStoneWeights(vouchers);
    normalizedVouchers.forEach((value) => {
      value.totals ||= {};
      value.totals.totalFineWeight = totalFineWeightFromItems(value.items);
    });
    res.json({
      vouchers: normalizedVouchers,
      total,
      page,
      pages: Math.ceil(total / limit),
    });
  } catch (error) {
    res
      .status(500)
      .json({ message: "Unable to load vouchers", error: error.message });
  }
};

export const getVoucherCustomers = async (req, res) => {
  try {
    const { search = "", status, startDate, endDate } = req.query;
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(48, Math.max(1, Number(req.query.limit) || 12));
    const filter = {};
    if (status) filter.status = status;
    if (search.trim()) {
      const safeSearch = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.$or = [
        { voucherNumber: { $regex: safeSearch, $options: "i" } },
        { "customerSnapshot.name": { $regex: safeSearch, $options: "i" } },
      ];
    }
    if (startDate || endDate) {
      filter.voucherDate = {};
      if (startDate) filter.voucherDate.$gte = new Date(startDate);
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        filter.voucherDate.$lte = end;
      }
    }

    const [customerRecords, voucherGroups] = await Promise.all([
      Customer.find().select("name phone").sort({ name: 1 }).lean(),
      Voucher.aggregate([
      { $match: filter },
      { $sort: { voucherDate: -1 } },
      {
        $group: {
          _id: {
            customer: "$customer",
            legacyName: {
              $cond: [
                { $eq: ["$customer", null] },
                { $ifNull: ["$customerSnapshot.name", "Customer not specified"] },
                null,
              ],
            },
          },
          customerName: {
            $first: { $ifNull: ["$customerSnapshot.name", "Customer not specified"] },
          },
          phone: { $first: "$customerSnapshot.phone" },
          voucherCount: { $sum: 1 },
          latestVoucherDate: { $max: "$voucherDate" },
        },
      },
      {
        $project: {
          _id: 0,
          customerId: "$_id.customer",
          customerName: {
            $cond: [
              { $ne: ["$_id.customer", null] },
              "$customerName",
              "$_id.legacyName",
            ],
          },
          customerKey: {
            $cond: [
              { $ne: ["$_id.customer", null] },
              { $toString: "$_id.customer" },
              { $concat: ["legacy:", "$_id.legacyName"] },
            ],
          },
          phone: 1,
          voucherCount: 1,
          latestVoucherDate: 1,
        },
      },
      { $sort: { customerName: 1, customerKey: 1 } },
      ]),
    ]);

    const customerMap = new Map(
      customerRecords.map((customer) => [String(customer._id), {
        customerId: customer._id,
        customerKey: String(customer._id),
        customerName: customer.name,
        phone: customer.phone || "",
        voucherCount: 0,
        latestVoucherDate: null,
      }]),
    );
    voucherGroups.forEach((group) => {
      const existing = customerMap.get(group.customerKey);
      if (existing) {
        existing.voucherCount += group.voucherCount;
        existing.latestVoucherDate ||= group.latestVoucherDate;
        existing.phone ||= group.phone || "";
      } else {
        customerMap.set(group.customerKey, group);
      }
    });

    const searchPattern = search.trim()
      ? new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i")
      : null;
    let customers = [...customerMap.values()];
    if (searchPattern) {
      customers = customers.filter(
        (customer) => searchPattern.test(customer.customerName) || customer.voucherCount > 0,
      );
    }
    customers.sort((left, right) =>
      left.customerName.localeCompare(right.customerName) ||
      left.customerKey.localeCompare(right.customerKey),
    );
    const total = customers.length;
    customers = customers.slice((page - 1) * limit, page * limit);
    res.json({
      customers,
      total,
      page,
      pages: Math.ceil(total / limit),
    });
  } catch (error) {
    res.status(500).json({
      message: "Unable to load voucher customers",
      error: error.message,
    });
  }
};

export const getVoucher = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id))
      return res.status(400).json({ message: "Invalid voucher ID" });
    const voucher = await Voucher.findById(req.params.id);
    if (!voucher) return res.status(404).json({ message: "Voucher not found" });
    const [value] = await hydrateVoucherStoneWeights([voucher]);
    value.totals ||= {};
    value.totals.totalFineWeight = totalFineWeightFromItems(value.items);
    res.json({ voucher: value });
  } catch (error) {
    res
      .status(500)
      .json({ message: "Unable to load voucher", error: error.message });
  }
};

export const cancelVoucher = async (req, res) => {
  const session = await mongoose.startSession();
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id))
      return res.status(400).json({ message: "Invalid voucher ID" });
    const reason = String(req.body.reason || "").trim();
    if (!reason)
      return res
        .status(400)
        .json({ message: "Cancellation reason is required" });
    let updated;
    await session.withTransaction(async () => {
      const voucher = await Voucher.findOne({
        _id: req.params.id,
        status: "Finalized",
      }).session(session);
      if (!voucher) throw new Error("Voucher not found or already cancelled");
      for (const item of voucher.items) {
        const inventoryProduct = await Product.findOne({
          _id: item.product,
          status: "Sold",
          soldVoucher: voucher._id,
        }).session(session);
        if (!inventoryProduct)
          throw new Error(
            `Unable to restore ${item.productCode}; inventory has changed`,
          );
        const restored = await Product.updateOne(
          { _id: item.product, status: "Sold", soldVoucher: voucher._id },
          {
            $set: {
              status: "In Stock",
              reason: "In Stock",
              soldVoucher: null,
              lastModifiedBy: userId(req),
            },
          },
          { session },
        );
        if (restored.modifiedCount !== 1)
          throw new Error(
            `Unable to restore ${item.productCode}; inventory has changed`,
          );
        await Transaction.create(
          [
            {
              product: item.product,
              productCode: item.productCode,
              category: item.category,
              statusType: "Returned",
              reason: "Other",
              voucher: voucher._id,
              voucherNumber: voucher.voucherNumber,
              reversalOf: (
                await Transaction.findOne({
                  voucher: voucher._id,
                  product: item.product,
                  statusType: "Sold",
                }).session(session)
              )?._id,
              weight: {
                gross: inventoryProduct.weight.gross,
                stone: inventoryProduct.weight.stone || 0,
                tag: inventoryProduct.weight.tag || 0,
                net: inventoryProduct.weight.net,
              },
              user: userId(req),
              metadata: { cancellationReason: reason },
            },
          ],
          { session },
        );
      }
      voucher.status = "Cancelled";
      voucher.cancelledAt = new Date();
      voucher.cancellationReason = reason;
      updated = await voucher.save({ session });
    });
    const [voucher] = await hydrateVoucherStoneWeights([updated]);
    res.json({
      message: "Voucher cancelled and products restored",
      voucher,
    });
  } catch (error) {
    const unsupported =
      /replica set|mongos|transaction numbers are only allowed|does not support transactions/i.test(
        error.message,
      );
    res
      .status(unsupported ? 503 : 409)
      .json({
        message: unsupported
          ? "Voucher cancellation requires MongoDB transaction support"
          : error.message,
      });
  } finally {
    await session.endSession();
  }
};
