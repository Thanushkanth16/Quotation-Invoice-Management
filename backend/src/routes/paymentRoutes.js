
const express = require('express')

const router = express.Router()

const {
  getPayments,
  getPaymentById,
  createPayment,
  createPayHereCheckout,
  handlePayHereNotification,
  verifyPayment,
  rejectPayment
} = require('../controllers/paymentController')

const { protect, authorize } = require('../middleware/authMiddleware')
const uploadPaymentReceipt = require('../middleware/paymentReceiptUpload')
const { getPaymentReceipt, getPaymentReceiptPdf } = require('../controllers/paymentController')

router.post('/payhere/notify', handlePayHereNotification)

router.post(
  '/payhere/checkout',
  protect,
  authorize('customer'),
  createPayHereCheckout
)

// Admin, Manager and Staff can view payments
router.get(
  '/',
  protect,
  authorize('admin', 'manager', 'staff', 'customer'),
  getPayments
)

// Admin, Manager and Staff can view a single payment
router.get(
  '/:id',
  protect,
  authorize('admin', 'manager', 'staff', 'customer'),
  getPaymentById
)

router.get(
  '/:id/receipt',
  protect,
  authorize('admin', 'manager', 'staff', 'customer'),
  getPaymentReceipt
)

router.get(
  '/:id/receipt.pdf',
  protect,
  authorize('admin', 'manager', 'staff', 'customer'),
  getPaymentReceiptPdf
)

// Customers submit payments; Staff may record offline payments.
router.post(
  '/',
  protect,
  authorize('staff', 'customer'),
  uploadPaymentReceipt,
  createPayment
)

router.patch(
  '/:id/verify',
  protect,
  authorize('staff'),
  verifyPayment
)

router.patch(
  '/:id/reject',
  protect,
  authorize('staff'),
  rejectPayment
)

module.exports = router
