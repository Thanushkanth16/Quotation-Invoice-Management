
const express = require('express')
const router = express.Router()

const {
  getCustomers,
  createCustomer,
  updateCustomer,
  deleteCustomer
} = require('../controllers/customerController')

const { protect, authorize } = require('../middleware/authMiddleware')

// Admin, Manager and Staff can manage customers
router.get('/', protect, authorize('admin', 'manager', 'staff'), getCustomers)

router.post('/', protect, authorize('admin', 'manager', 'staff'), createCustomer)

router.put('/:id', protect, authorize('admin', 'manager', 'staff'), updateCustomer)

router.delete('/:id', protect, authorize('admin', 'manager'), deleteCustomer)

module.exports = router
