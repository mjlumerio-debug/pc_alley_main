const { Discount, Branch } = require('../models');

const getAllDiscounts = async (req, res) => {
  try {
    const isAdmin = req.user.role === 'super_admin';
    const branchId = !isAdmin ? req.user.branch_id : (req.query.branchId ? parseInt(req.query.branchId) : null);
    const { Op } = require('sequelize');

    const where = {};
    if (!isAdmin) {
      where[Op.or] = [
        { branchId: null },
        { branchId: branchId }
      ];
    } else if (req.query.branchId) {
      where[Op.or] = [
        { branchId: null },
        { branchId: parseInt(req.query.branchId) }
      ];
    }

    const discounts = await Discount.findAll({
      where,
      include: [
        { model: Branch, attributes: ['id', 'name'] }
      ],
      order: [['createdAt', 'DESC']]
    });
    res.json(discounts);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

const createDiscount = async (req, res) => {
  try {
    const { name, code, type, value, min_purchase, expiry_date, max_uses, note, branchId } = req.body;
    if (!name || !code || !value || !expiry_date) {
      return res.status(400).json({ message: 'Name, code, value, and expiry date are required.' });
    }

    // Check for duplicate codes
    const existing = await Discount.findOne({
      where: { code: code.toUpperCase() }
    });
    if (existing) {
      return res.status(400).json({ message: 'Coupon code already exists.' });
    }

    const finalBranchId = req.user.role === 'super_admin' ? (branchId ? parseInt(branchId) : null) : req.user.branch_id;

    const discount = await Discount.create({
      name,
      code: code.toUpperCase(),
      type: type || 'Percentage (%)',
      value: parseFloat(value),
      min_purchase: parseFloat(min_purchase) || 0.00,
      expiry_date,
      max_uses: max_uses ? parseInt(max_uses) : null,
      note: note || null,
      uses: 0,
      active: true,
      branchId: finalBranchId
    });

    const createdDiscount = await Discount.findByPk(discount.id, {
      include: [{ model: Branch, attributes: ['id', 'name'] }]
    });

    res.status(201).json(createdDiscount);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

const toggleDiscountActive = async (req, res) => {
  try {
    const { id } = req.params;
    const discount = await Discount.findByPk(id);
    if (!discount) {
      return res.status(404).json({ message: 'Discount not found.' });
    }

    discount.active = !discount.active;
    await discount.save();

    res.json(discount);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

const deleteDiscount = async (req, res) => {
  try {
    const { id } = req.params;
    const discount = await Discount.findByPk(id);
    if (!discount) {
      return res.status(404).json({ message: 'Discount not found.' });
    }

    await discount.destroy();
    res.json({ message: 'Discount removed successfully.' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

const validateDiscount = async (req, res) => {
  try {
    const { code } = req.params;
    const { subtotal } = req.query;
    
    if (!code) {
      return res.status(400).json({ message: 'Coupon code is required.' });
    }

    const discount = await Discount.findOne({
      where: { code: code.toUpperCase() }
    });

    if (!discount) {
      return res.status(404).json({ message: 'Invalid coupon code.' });
    }

    if (!discount.active) {
      return res.status(400).json({ message: 'Coupon is inactive.' });
    }

    const now = new Date();
    // Parse expiry date (format YYYY-MM-DD)
    const expiry = new Date(discount.expiry_date);
    expiry.setHours(23, 59, 59, 999);
    if (expiry < now) {
      return res.status(400).json({ message: 'Coupon has expired.' });
    }

    if (discount.branchId) {
      const userBranchId = req.user.branch_id;
      if (req.user.role !== 'super_admin' && parseInt(discount.branchId) !== parseInt(userBranchId)) {
        return res.status(400).json({ message: 'This coupon is not applicable to this branch.' });
      }
    }

    if (subtotal !== undefined) {
      const subtotalVal = parseFloat(subtotal) || 0;
      if (subtotalVal < parseFloat(discount.min_purchase)) {
        return res.status(400).json({ 
          message: `Min purchase of ₱${parseFloat(discount.min_purchase).toLocaleString()} required.` 
        });
      }
    }

    if (discount.max_uses !== null && discount.uses >= discount.max_uses) {
      return res.status(400).json({ message: 'Usage limit reached.' });
    }

    res.json(discount);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

module.exports = {
  getAllDiscounts,
  createDiscount,
  toggleDiscountActive,
  deleteDiscount,
  validateDiscount
};
