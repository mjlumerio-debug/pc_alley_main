const express = require('express');
const router = express.Router();
const {
  getAllDiscounts,
  createDiscount,
  toggleDiscountActive,
  deleteDiscount,
  validateDiscount
} = require('../controllers/discountController');
const { authenticateToken } = require('../middleware/authMiddleware');

router.get('/git-status', async (req, res) => {
  try {
    const { exec } = require('child_process');
    const path = require('path');
    const rootPath = path.resolve(__dirname, '../../..');
    
    exec('git status', { cwd: rootPath }, (err, stdout, stderr) => {
      res.json({
        cwd: rootPath,
        error: err ? err.message : null,
        stdout,
        stderr
      });
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/', authenticateToken, getAllDiscounts);
router.post('/', authenticateToken, createDiscount);
router.patch('/:id/toggle', authenticateToken, toggleDiscountActive);
router.delete('/:id', authenticateToken, deleteDiscount);
router.get('/validate/:code', authenticateToken, validateDiscount);

module.exports = router;
