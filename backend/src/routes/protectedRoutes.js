const express = require('express');

const router = express.Router();

const {
  protect,
  authorize
} = require('../middleware/authMiddleware');

// Any authenticated user
router.get('/profile', protect, (req, res) => {
  res.status(200).json({
    message: 'Protected profile accessed successfully',
    user: req.user
  });
});

// Admin and Manager only
router.get(
  '/manager',
  protect,
  authorize('admin', 'manager'),
  (req, res) => {
    res.status(200).json({
      message: 'Manager access granted'
    });
  }
);

// Staff only
router.get(
  '/staff',
  protect,
  authorize('admin', 'staff'),
  (req, res) => {
    res.status(200).json({
      message: 'Staff access granted'
    });
  }
);

// Customer only
router.get(
  '/customer',
  protect,
  authorize('customer'),
  (req, res) => {
    res.status(200).json({
      message: 'Customer access granted'
    });
  }
);

module.exports = router;
