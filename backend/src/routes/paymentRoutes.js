
const express = require('express')

const router = express.Router()

const {
  getPayments,
  getPaymentById,
  createPayment
} = require('../controllers/paymentController')

const { protect, authorize } = require('../middleware/authMiddleware')

// Admin, Manager and Staff can view payments
router.get(
  '/',
  protect,
  authorize('admin', 'manager', 'staff'),
  getPayments
)

// Admin, Manager and Staff can view a single payment
router.get(
  '/:id',
  protect,
  authorize('admin', 'manager', 'staff'),
  getPaymentById
)

// Admin, Manager and Staff can record payments
router.post(
  '/',
  protect,
  authorize('admin', 'manager', 'staff'),
  createPayment
)

module.exports = router
