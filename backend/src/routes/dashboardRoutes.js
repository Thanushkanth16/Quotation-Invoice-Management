
const express = require('express')
const router = express.Router()

const {
  getDashboardStats,
  getRecentActivities
} = require('../controllers/dashboardController')

const { protect, authorize } = require('../middleware/authMiddleware')

// Dashboard statistics
router.get(
  '/stats',
  protect,
  authorize('admin', 'manager', 'staff'),
  getDashboardStats
)

// Recent activities
router.get(
  '/activities',
  protect,
  authorize('admin', 'manager', 'staff'),
  getRecentActivities
)

module.exports = router
