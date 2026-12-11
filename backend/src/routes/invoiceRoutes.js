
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
  authorize('admin', 'manager', 'staff'),
  createInvoice
)

// Issue invoice
router.patch(
  '/:id/issue',
  protect,
  authorize('admin', 'manager'),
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
  authorize('admin', 'manager', 'staff'),
  getInvoiceById
)

// Update invoice
router.put(
  '/:id',
  protect,
  authorize('admin', 'manager'),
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
