
const express = require('express')
const router = express.Router()

const {
  getQuotations,
  getQuotationById,
  createQuotation,
  updateQuotation,
  deleteQuotation
} = require('../controllers/quotationController')

const { protect, authorize } = require('../middleware/authMiddleware')

// View quotations - Admin, Manager, Staff and Customer
router.get(
  '/',
  protect,
  authorize('admin', 'manager', 'staff', 'customer'),
  getQuotations
)

// Get quotation by ID - Admin, Manager and Staff only
router.get(
  '/:id',
  protect,
  authorize('admin', 'manager', 'staff'),
  getQuotationById
)

// Create quotation - Admin, Manager and Staff only
router.post(
  '/',
  protect,
  authorize('admin', 'manager', 'staff'),
  createQuotation
)

// Update quotation - Admin, Manager and Staff only
router.put(
  '/:id',
  protect,
  authorize('admin', 'manager', 'staff'),
  updateQuotation
)

// Delete quotation - Admin and Manager only
router.delete(
  '/:id',
  protect,
  authorize('admin', 'manager'),
  deleteQuotation
)

module.exports = router
