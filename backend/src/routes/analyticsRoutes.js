const express = require('express')
const { getAnalytics } = require('../controllers/analyticsController')
const { protect, authorize } = require('../middleware/authMiddleware')

const router = express.Router()

router.get(
  '/:section',
  protect,
  authorize('admin', 'manager', 'staff', 'customer'),
  getAnalytics
)

module.exports = router
