
const express = require('express')

const router = express.Router()

const {
  getInvoices,
  getInvoiceById,
  createInvoice,
  updateInvoice,
  issueInvoice,
  cancelInvoice,
  deleteInvoice
} = require('../controllers/invoiceController')

const { protect, authorize } = require('../middleware/authMiddleware')
const { getInvoicePdf } = require('../controllers/pdfController')

router.get(
  '/:id/pdf',
  protect,
  authorize('admin', 'manager', 'staff', 'customer'),
  getInvoicePdf
)

// Get all invoices
router.get(
  '/',
  protect,
  authorize('admin', 'manager', 'staff', 'customer'),
  getInvoices
)

// Create invoice
router.post(
  '/',
  protect,
  authorize('manager'),
  createInvoice
)

// Issue invoice
router.patch(
  '/:id/issue',
  protect,
  authorize('manager'),
  issueInvoice
)

// Cancel invoice
router.patch(
  '/:id/cancel',
  protect,
  authorize('admin', 'manager'),
  cancelInvoice
)

// Get invoice by ID
router.get(
  '/:id',
  protect,
  authorize('admin', 'manager', 'staff', 'customer'),
  getInvoiceById
)

// Update invoice
router.put(
  '/:id',
  protect,
  authorize('manager'),
  updateInvoice
)

// Delete invoice
router.delete(
  '/:id',
  protect,
  authorize('admin', 'manager'),
  deleteInvoice
)

module.exports = router
