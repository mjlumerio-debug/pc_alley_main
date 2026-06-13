const { RestockRequest, Product, Inventory, User, Branch, Notification, StockMovement, StockTransfer, StockTransferItem } = require('../models');

const createRequest = async (req, res) => {
  try {
    const { product_id, quantity, notes, cost_price, supplier_id, branch_id: body_branch_id } = req.body;
    const branch_id = body_branch_id || req.user.branch_id;

    if (!branch_id) {
      return res.status(400).json({ message: 'User must be assigned to a branch to make restock requests.' });
    }

    // Validate quantity
    if (!quantity || parseInt(quantity) < 1) {
      return res.status(400).json({ message: 'Quantity must be at least 1.' });
    }

    const request = await RestockRequest.create({
      product_id,
      branch_id,
      manager_id: req.user.id,
      quantity: parseInt(quantity),
      cost_price,
      supplier_id,
      notes,
      status: 'Pending'
    });

    // Notify all Super Admins and the branch admins for this branch
    const { Op } = require('sequelize');
    const admins = await User.findAll({
      where: {
        [Op.or]: [
          { role: 'super_admin' },
          { role: 'branch_admin', branch_id }
        ]
      }
    });
    const product = await Product.findByPk(product_id);
    const branch = await Branch.findByPk(branch_id);

    if (admins.length > 0 && product && branch) {
      const notifications = admins.map(admin => ({
        userId: admin.id,
        branchId: branch_id,
        title: 'New Restock Request',
        message: `${req.user.username} requested ${quantity} units of ${product.name} for ${branch.name}.`,
        type: 'restock_request',
        link: `/admin?tab=restock&id=${request.id}`
      }));
      await Notification.bulkCreate(notifications);
    }

    res.status(201).json(request);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

const listRequests = async (req, res) => {
  try {
    const { status, branch_id, from, to } = req.query;
    const { Op } = require('sequelize');

    let where = {};

    // Role-based branch filter
    if (req.user.role === 'branch_admin' || req.user.role === 'employee') {
      where.branch_id = req.user.branch_id;
    } else if (branch_id) {
      where.branch_id = branch_id;
    }

    // Status filter
    if (status && ['Pending', 'Approved', 'Rejected'].includes(status)) {
      where.status = status;
    }

    // Date range filter
    if (from || to) {
      where.createdAt = {};
      if (from) where.createdAt[Op.gte] = new Date(from);
      if (to) {
        const toDate = new Date(to);
        toDate.setHours(23, 59, 59, 999);
        where.createdAt[Op.lte] = toDate;
      }
    }

    const requests = await RestockRequest.findAll({
      where,
      include: [
        { model: Product, attributes: ['name', 'sku'] },
        { model: Branch, attributes: ['name'] },
        { model: User, as: 'Manager', attributes: ['username'] },
        { model: User, as: 'Admin', attributes: ['username'] }
      ],
      order: [['createdAt', 'DESC']]
    });

    res.json(requests);
  } catch (error) {
    console.error('ERROR in listRequests:', error);
    res.status(500).json({ error: error.message });
  }
};

const approveRequest = async (req, res) => {
  const sequelize = require('../db');
  const transaction = await sequelize.transaction();
  try {
    const { id } = req.params;
    const { source_branch_id } = req.body;
    const request = await RestockRequest.findByPk(id, {
      include: [Product, Branch],
      transaction
    });

    if (!request) {
      await transaction.rollback();
      return res.status(404).json({ message: 'Request not found.' });
    }
    if (request.status !== 'Pending') {
      await transaction.rollback();
      return res.status(400).json({ message: 'Request already processed.' });
    }

    // Security check for branch admins (Managers)
    if (req.user.role === 'branch_admin' && request.branch_id !== req.user.branch_id) {
      await transaction.rollback();
      return res.status(403).json({ message: 'Forbidden: You can only approve restock requests for your assigned branch.' });
    }

    let sourceBranchName = 'External Supplier';
    if (source_branch_id && source_branch_id !== 'external') {
      const source_id = parseInt(source_branch_id);
      if (source_id === request.branch_id) {
        await transaction.rollback();
        return res.status(400).json({ message: 'Source branch cannot be the same as requesting branch.' });
      }

      const sourceInventory = await Inventory.findOne({
        where: { product_id: request.product_id, branch_id: source_id },
        transaction
      });
      if (!sourceInventory || sourceInventory.quantity < request.quantity) {
        await transaction.rollback();
        return res.status(400).json({ message: `Insufficient stock in selected source branch (available: ${sourceInventory?.quantity ?? 0}).` });
      }

      const sourcePrevStock = sourceInventory.quantity;
      sourceInventory.quantity -= parseInt(request.quantity);
      await sourceInventory.save({ transaction });

      // Log negative StockMovement for source
      await StockMovement.create({
        product_id: request.product_id,
        type: 'SALE',
        quantity: -parseInt(request.quantity),
        previous_stock: sourcePrevStock,
        new_stock: sourceInventory.quantity,
        user_id: req.user.id,
        note: `Transferred to branch restock request #${request.id}`
      }, { transaction });

      const sourceBranch = await Branch.findByPk(source_id, { transaction });
      if (sourceBranch) {
        sourceBranchName = sourceBranch.name;
      }

      // ── Create a StockTransfer record ── status starts as Pending (source must dispatch first)
      const transfer = await StockTransfer.create({
        fromBranchId: source_id,
        toBranchId: request.branch_id,
        status: 'Pending',
        notes: `Transfer created for restock request #${request.id} approved by ${req.user.username}. Product: ${request.Product?.name || 'N/A'}, Qty: ${request.quantity}`
      }, { transaction });

      await StockTransferItem.create({
        transferId: transfer.id,
        productId: request.product_id,
        quantity: parseInt(request.quantity)
      }, { transaction });

      // Notify source branch manager/admins to prepare dispatch
      const sourceAdmins = await User.findAll({
        where: { role: 'branch_admin', branch_id: source_id },
        transaction
      });
      if (sourceAdmins.length > 0) {
        const sourceNotifications = sourceAdmins.map(admin => ({
          userId: admin.id,
          branchId: source_id,
          title: '📦 Action Required: Dispatch Stock',
          message: `Super Admin approved a transfer. Please prepare and dispatch ${request.quantity}x ${request.Product.name} to ${request.Branch.name}. Mark as dispatched in Branch Transfers once sent.`,
          type: 'restock_request',
          link: `/purchases/transfers?search=TRF-${String(transfer.id).padStart(5,'0')}`
        }));
        await Notification.bulkCreate(sourceNotifications, { transaction });
      }
    }

    // Update inventory for requesting branch (create record if product is new to this branch)
    const [inventory] = await Inventory.findOrCreate({
      where: { product_id: request.product_id, branch_id: request.branch_id },
      defaults: { product_id: request.product_id, branch_id: request.branch_id, quantity: 0, low_stock_threshold: 5 },
      transaction
    });

    const previous_stock = inventory.quantity;
    const new_stock = previous_stock + parseInt(request.quantity);
    inventory.quantity = new_stock;
    await inventory.save({ transaction });

    // Log movement for requesting branch
    await StockMovement.create({
      product_id: request.product_id,
      type: 'RESTOCK',
      quantity: parseInt(request.quantity),
      previous_stock,
      new_stock,
      user_id: req.user.id,
      note: `Approved restock request #${request.id} (Source: ${sourceBranchName})`
    }, { transaction });

    // Update request notes indicating source
    request.notes = `${request.notes ? request.notes + ' | ' : ''}Approved source: ${sourceBranchName}`;
    request.status = 'Approved';
    request.admin_id = req.user.id;
    request.processed_at = new Date();
    await request.save({ transaction });

    // Notify the requester (Manager/Employee) that their request was approved
    const approverName = req.user.full_name || req.user.username || 'Admin';
    await Notification.create({
      userId: request.manager_id,
      branchId: request.branch_id,
      title: 'Restock Request Approved ✅',
      message: `Your restock of ${request.quantity}x ${request.Product.name} has been approved by ${approverName} (Source: ${sourceBranchName}). Inventory has been updated.`,
      type: 'success',
      link: '/purchases'
    }, { transaction });

    // Notify the super admin who approved — action confirmation
    await Notification.create({
      userId: req.user.id,
      branchId: request.branch_id,
      title: 'Approval Confirmed',
      message: `You approved REQ-${String(request.id).padStart(5,'0')}: ${request.quantity}x ${request.Product.name} for ${request.Branch.name} (Source: ${sourceBranchName}).`,
      type: 'info',
      link: '/purchases'
    }, { transaction });

    // Remove the original pending-review notifications for this request
    await Notification.destroy({
      where: {
        type: 'restock_request',
        link: `/admin?tab=restock&id=${request.id}`
      },
      transaction
    });

    await transaction.commit();

    if (req.app.get('io')) {
      req.app.get('io').emit('dashboard_update', { type: 'RESTOCK_APPROVED' });
    }

    res.json({ message: 'Restock request approved and inventory updated', request });
  } catch (error) {
    await transaction.rollback();
    res.status(500).json({ error: error.message });
  }
};

const rejectRequest = async (req, res) => {
  try {
    const { id } = req.params;
    const { reason } = req.body;
    const request = await RestockRequest.findByPk(id, {
      include: [Product, Branch]
    });

    if (!request) return res.status(404).json({ message: 'Request not found.' });
    if (request.status !== 'Pending') return res.status(400).json({ message: 'Request already processed.' });

    // Security check for branch admins (Managers)
    if (req.user.role === 'branch_admin' && request.branch_id !== req.user.branch_id) {
      return res.status(403).json({ message: 'Forbidden: You can only reject restock requests for your assigned branch.' });
    }

    request.status = 'Rejected';
    request.admin_id = req.user.id;
    request.rejection_reason = reason;
    request.processed_at = new Date();
    await request.save();

    // Notify the requester (Manager/Employee) with rejection reason
    const rejecterName = req.user.full_name || req.user.username || 'Admin';
    await Notification.create({
      userId: request.manager_id,
      branchId: request.branch_id,
      title: 'Restock Request Rejected ❌',
      message: `Your restock of ${request.quantity}x ${request.Product.name} was rejected by ${rejecterName}. Reason: ${reason || 'No reason provided.'}`,
      type: 'error',
      link: '/purchases'
    });

    // Notify the super admin who rejected — action confirmation (different message)
    await Notification.create({
      userId: req.user.id,
      branchId: request.branch_id,
      title: 'Rejection Confirmed',
      message: `You rejected REQ-${String(request.id).padStart(5,'0')}: ${request.quantity}x ${request.Product.name} for ${request.Branch.name}. Reason: ${reason || 'No reason provided.'}`,
      type: 'warning',
      link: '/purchases'
    });

    // Remove the original pending-review notifications for this request
    await Notification.destroy({
      where: {
        type: 'restock_request',
        link: `/admin?tab=restock&id=${request.id}`
      }
    });

    res.json({ message: 'Request rejected.', request });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

module.exports = {
  createRequest,
  listRequests,
  approveRequest,
  rejectRequest
};
