
const express = require('express')
const router = express.Router()

const {
  getAllUsers,
  getUserById,
  updateUserRole,
  updateUserStatus
} = require('../controllers/userController')

const { protect, authorize } = require('../middleware/authMiddleware')

// Admin only
router.get('/', protect, authorize('admin'), getAllUsers)
router.get('/:id', protect, authorize('admin'), getUserById)
router.patch('/:id/role', protect, authorize('admin'), updateUserRole)
router.patch('/:id/status', protect, authorize('admin'), updateUserStatus)

module.exports = router
