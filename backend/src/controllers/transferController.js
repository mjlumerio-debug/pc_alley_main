const { StockTransfer, StockTransferItem, Branch, Product, User, Notification } = require('../models');

const getAllTransfers = async (req, res) => {
  try {
    const { Op } = require('sequelize');
    const isAdmin = req.user.role === 'super_admin';
    const branchId = !isAdmin ? req.user.branch_id : (req.query.branchId ? parseInt(req.query.branchId) : null);
    const where = {};

    if (branchId) {
      where[Op.or] = [{ fromBranchId: branchId }, { toBranchId: branchId }];
    }

    const transfers = await StockTransfer.findAll({
      where,
      include: [
        { model: Branch, as: 'SourceBranch', attributes: ['id', 'name'] },
        { model: Branch, as: 'DestBranch',   attributes: ['id', 'name'] },
        { model: StockTransferItem, include: [{ model: Product, attributes: ['id', 'name', 'sku'] }] }
      ],
      order: [['createdAt', 'DESC']]
    });
    res.json(transfers);
  } catch (error) {
    console.error('[Transfers] getAllTransfers error:', error);
    res.status(500).json({ error: error.message });
  }
};

const getTransferById = async (req, res) => {
  try {
    const transfer = await StockTransfer.findByPk(req.params.id, {
      include: [
        { model: Branch, as: 'SourceBranch', attributes: ['id', 'name'] },
        { model: Branch, as: 'DestBranch',   attributes: ['id', 'name'] },
        { model: StockTransferItem, include: [{ model: Product, attributes: ['id', 'name', 'sku'] }] }
      ]
    });
    if (!transfer) return res.status(404).json({ message: 'Stock Transfer not found.' });
    if (req.user.role !== 'super_admin' && transfer.fromBranchId !== req.user.branch_id && transfer.toBranchId !== req.user.branch_id) {
      return res.status(403).json({ message: 'Forbidden.' });
    }
    res.json(transfer);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

const createTransfer = async (req, res) => {
  try {
    const { fromBranchId, toBranchId, items, notes } = req.body;
    if (req.user.role !== 'super_admin' && parseInt(fromBranchId) !== req.user.branch_id) {
      return res.status(403).json({ message: 'Forbidden: You cannot transfer stock out of another branch.' });
    }
    const transfer = await StockTransfer.create({ fromBranchId, toBranchId, status: 'Pending', notes });
    for (const item of items) {
      await StockTransferItem.create({ transferId: transfer.id, productId: item.productId, quantity: item.quantity });
    }
    res.status(201).json(transfer);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// SOURCE branch marks items as dispatched → notifies destination to expect arrival
const markDispatched = async (req, res) => {
  try {
    const transfer = await StockTransfer.findByPk(req.params.id, {
      include: [
        { model: Branch, as: 'SourceBranch', attributes: ['id', 'name'] },
        { model: Branch, as: 'DestBranch',   attributes: ['id', 'name'] },
        { model: StockTransferItem, include: [{ model: Product, attributes: ['name'] }] }
      ]
    });
    if (!transfer) return res.status(404).json({ message: 'Transfer not found.' });
    if (transfer.status !== 'Pending') return res.status(400).json({ message: `Transfer cannot be dispatched — current status is "${transfer.status}".` });
    if (req.user.role !== 'super_admin' && transfer.fromBranchId !== req.user.branch_id) {
      return res.status(403).json({ message: 'Forbidden: Only the source branch can mark this as dispatched.' });
    }

    transfer.status = 'In-Transit'; // Now the destination branch can confirm receipt
    const dispatcher = req.user.full_name || req.user.username;
    transfer.notes = `${transfer.notes || ''} | Dispatched by ${dispatcher} on ${new Date().toLocaleString('en-PH')}`;
    await transfer.save();

    const productSummary = transfer.StockTransferItems?.map(i => `${i.quantity}x ${i.Product?.name}`).join(', ') || 'items';

    // Notify destination branch
    const destAdmins = await User.findAll({ where: { role: 'branch_admin', branch_id: transfer.toBranchId } });
    if (destAdmins.length > 0) {
      await Notification.bulkCreate(destAdmins.map(a => ({
        userId: a.id, branchId: transfer.toBranchId,
        title: '🚚 Stock On The Way — Confirm Receipt',
        message: `${transfer.SourceBranch?.name} has dispatched ${productSummary} to your branch. Go to Branch Transfers and confirm receipt when goods arrive.`,
        type: 'restock_request', link: `/purchases/transfers?search=TRF-${String(transfer.id).padStart(5,'0')}`
      })));
    }

    // Notify super admin
    const superAdmins = await User.findAll({ where: { role: 'super_admin' } });
    if (superAdmins.length > 0) {
      await Notification.bulkCreate(superAdmins.map(a => ({
        userId: a.id, branchId: transfer.fromBranchId,
        title: 'Transfer Dispatched',
        message: `TRF-${String(transfer.id).padStart(5,'0')}: ${transfer.SourceBranch?.name} dispatched ${productSummary} → ${transfer.DestBranch?.name}.`,
        type: 'info', link: `/purchases/transfers?search=TRF-${String(transfer.id).padStart(5,'0')}`
      })));
    }

    res.json({ message: 'Transfer marked as dispatched. Destination branch notified.', transfer });
  } catch (error) {
    console.error('[Transfers] markDispatched error:', error);
    res.status(500).json({ error: error.message });
  }
};

// DESTINATION branch confirms receipt → status Completed, all parties notified
const confirmReceived = async (req, res) => {
  try {
    const transfer = await StockTransfer.findByPk(req.params.id, {
      include: [
        { model: Branch, as: 'SourceBranch', attributes: ['id', 'name'] },
        { model: Branch, as: 'DestBranch',   attributes: ['id', 'name'] },
        { model: StockTransferItem, include: [{ model: Product, attributes: ['name'] }] }
      ]
    });
    if (!transfer) return res.status(404).json({ message: 'Transfer not found.' });
    if (transfer.status === 'Completed') return res.status(400).json({ message: 'Transfer already completed.' });
    if (req.user.role !== 'super_admin' && transfer.toBranchId !== req.user.branch_id) {
      return res.status(403).json({ message: 'Forbidden: Only the destination branch can confirm receipt.' });
    }

    transfer.status = 'Completed';
    const receiver = req.user.full_name || req.user.username;
    transfer.notes = `${transfer.notes || ''} | Received & confirmed by ${receiver} on ${new Date().toLocaleString('en-PH')}`;
    await transfer.save();

    const productSummary = transfer.StockTransferItems?.map(i => `${i.quantity}x ${i.Product?.name}`).join(', ') || 'items';

    // Notify source branch
    const sourceAdmins = await User.findAll({ where: { role: 'branch_admin', branch_id: transfer.fromBranchId } });
    if (sourceAdmins.length > 0) {
      await Notification.bulkCreate(sourceAdmins.map(a => ({
        userId: a.id, branchId: transfer.fromBranchId,
        title: '✅ Delivery Confirmed',
        message: `${transfer.DestBranch?.name} confirmed receipt of ${productSummary}. TRF-${String(transfer.id).padStart(5,'0')} is complete.`,
        type: 'success', link: `/purchases/transfers?search=TRF-${String(transfer.id).padStart(5,'0')}`
      })));
    }

    // Notify super admin
    const superAdmins = await User.findAll({ where: { role: 'super_admin' } });
    if (superAdmins.length > 0) {
      await Notification.bulkCreate(superAdmins.map(a => ({
        userId: a.id, branchId: transfer.toBranchId,
        title: 'Transfer Completed ✅',
        message: `TRF-${String(transfer.id).padStart(5,'0')}: ${transfer.DestBranch?.name} confirmed receipt of ${productSummary} from ${transfer.SourceBranch?.name}.`,
        type: 'success', link: `/purchases/transfers?search=TRF-${String(transfer.id).padStart(5,'0')}`
      })));
    }

    res.json({ message: 'Transfer confirmed as received. All parties notified.', transfer });
  } catch (error) {
    console.error('[Transfers] confirmReceived error:', error);
    res.status(500).json({ error: error.message });
  }
};

module.exports = { getAllTransfers, getTransferById, createTransfer, markDispatched, confirmReceived };
