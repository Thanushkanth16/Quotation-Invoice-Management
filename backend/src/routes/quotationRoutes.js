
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
const { getQuotationPdf } = require('../controllers/pdfController')

router.get(
  '/:id/pdf',
  protect,
  authorize('admin', 'manager', 'staff', 'customer'),
  getQuotationPdf
)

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
  authorize('staff'),
  sendQuotation
)

// Manager approves quotation
router.patch(
  '/:id/approve',
  protect,
  authorize('manager'),
  approveQuotation
)

// Manager rejects quotation approval
router.patch(
  '/:id/reject-approval',
  protect,
  authorize('manager'),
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
  authorize('staff'),
  createQuotation
)

// Update quotation
router.put(
  '/:id',
  protect,
  authorize('staff'),
  updateQuotation
)

// Delete quotation
router.delete(
  '/:id',
  protect,
  authorize('admin', 'manager', 'staff'),
  deleteQuotation
)

module.exports = router
