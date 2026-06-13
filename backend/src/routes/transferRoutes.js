const express = require('express');
const router = express.Router();
const { param } = require('express-validator');
const validate = require('../middleware/validate');
const { authenticateToken, authorizeRoles } = require('../middleware/authMiddleware');
const { getAllTransfers, getTransferById, createTransfer, markDispatched, confirmReceived } = require('../controllers/transferController');

router.use(authenticateToken);

// List all transfers (role-filtered)
router.get('/', getAllTransfers);

// Get single transfer
router.get('/:id', [param('id').isInt(), validate], getTransferById);

// Create a manual transfer (super_admin or source branch)
router.post('/', authorizeRoles('super_admin', 'branch_admin'), createTransfer);

// Source branch marks items as dispatched
router.patch('/:id/dispatch', [
  authorizeRoles('super_admin', 'branch_admin'),
  param('id').isInt().withMessage('Invalid transfer ID.'),
  validate
], markDispatched);

// Destination branch confirms receipt → Completed
router.patch('/:id/receive', [
  authorizeRoles('super_admin', 'branch_admin'),
  param('id').isInt().withMessage('Invalid transfer ID.'),
  validate
], confirmReceived);

module.exports = router;
