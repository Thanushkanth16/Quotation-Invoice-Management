const express = require('express')
const router = express.Router()

const {
  protect,
  authorize
} = require('../middleware/authMiddleware')

const User = require('../models/User')

// Get logged-in user's profile
router.get('/profile', protect, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('-password')

    if (!user) {
      return res.status(404).json({
        message: 'User not found'
      })
    }

    return res.status(200).json({
      message: 'Profile retrieved successfully',
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role
      }
    })
  } catch (error) {
    return res.status(500).json({
      message: 'Failed to retrieve profile'
    })
  }
})

// Admin and Manager only
router.get(
  '/manager',
  protect,
  authorize('admin', 'manager'),
  (req, res) => {
    res.status(200).json({
      message: 'Manager access granted'
    })
  }
)

// Staff only
router.get(
  '/staff',
  protect,
  authorize('admin', 'staff'),
  (req, res) => {
    res.status(200).json({
      message: 'Staff access granted'
    })
  }
)

// Customer only
router.get(
  '/customer',
  protect,
  authorize('customer'),
  (req, res) => {
    res.status(200).json({
      message: 'Customer access granted'
    })
  }
)

module.exports = router
