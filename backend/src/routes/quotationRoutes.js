
const express = require('express')
const router = express.Router()

const {
  getQuotations,
  getQuotationById,
  createQuotation,
  updateQuotation,
  deleteQuotation,
  sendQuotation,
  approveQuotation,
  rejectQuotationApproval,
  acceptQuotation,
  rejectQuotation
} = require('../controllers/quotationController')

const { protect, authorize } = require('../middleware/authMiddleware')

// View quotations
router.get(
  '/',
  protect,
  authorize('admin', 'manager', 'staff', 'customer'),
  getQuotations
)

// Send quotation to customer
router.patch(
  '/:id/send',
  protect,
  authorize('admin', 'manager', 'staff'),
  sendQuotation
)

// Manager approves quotation
router.patch(
  '/:id/approve',
  protect,
  authorize('admin', 'manager'),
  approveQuotation
)

// Manager rejects quotation approval
router.patch(
  '/:id/reject-approval',
  protect,
  authorize('admin', 'manager'),
  rejectQuotationApproval
)

// Customer accepts quotation
router.patch(
  '/:id/accept',
  protect,
  authorize('customer'),
  acceptQuotation
)

// Customer rejects quotation
router.patch(
  '/:id/reject',
  protect,
  authorize('customer'),
  rejectQuotation
)

// Get quotation by ID
router.get(
  '/:id',
  protect,
  authorize('admin', 'manager', 'staff', 'customer'),
  getQuotationById
)

// Create quotation
router.post(
  '/',
  protect,
  authorize('admin', 'manager', 'staff'),
  createQuotation
)

// Update quotation
router.put(
  '/:id',
  protect,
  authorize('admin', 'manager', 'staff'),
  updateQuotation
)

// Delete quotation
router.delete(
  '/:id',
  protect,
  authorize('admin', 'manager'),
  deleteQuotation
)

module.exports = router
