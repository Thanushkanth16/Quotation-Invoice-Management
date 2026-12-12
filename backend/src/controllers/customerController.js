
const Customer = require('../models/Customer')
const User = require('../models/User')
const mongoose = require('mongoose')

const isValidEmail = email =>
  typeof email === 'string' &&
  email.length <= 254 &&
  /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)

const isValidPhone = phone => /^\d{10}$/.test(phone)

const isDuplicatePhoneError = error =>
  error.code === 11000 && (error.keyPattern?.phone || error.keyValue?.phone)

// Get all customers
const getCustomers = async (req, res) => {
  try {
    const customers = await Customer.find()
      .populate('userId', 'name email role')

    res.status(200).json({
      success: true,
      count: customers.length,
      customers
    })
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    })
  }
}

// Create customer
const createCustomer = async (req, res) => {
  try {
    const { userId, name, email, phone, address } = req.body

    if (
      !mongoose.isValidObjectId(userId) ||
      typeof name !== 'string' ||
      name.trim().length < 2 ||
      name.trim().length > 100 ||
      !isValidEmail(typeof email === 'string' ? email.trim() : '') ||
      typeof phone !== 'string' ||
      !isValidPhone(phone.trim()) ||
      typeof address !== 'string' ||
      !address.trim() ||
      address.trim().length > 500
    ) {
      return res.status(400).json({
        success: false,
        message: 'Enter a valid user ID, name, email, phone number and address'
      })
    }
    const normalizedEmail = email.trim().toLowerCase()

    const user = await User.findById(userId)

    if (!user || user.role !== 'customer') {
      return res.status(400).json({
        success: false,
        message: 'A valid customer user account is required'
      })
    }

    const existingCustomer = await Customer.findOne({
      $or: [{ userId }, { email: normalizedEmail }, { phone: phone.trim() }]
    })

    if (existingCustomer) {
      return res.status(409).json({
        success: false,
        message: 'Customer profile, email or phone number already exists'
      })
    }

    if (user.email !== normalizedEmail) {
      return res.status(400).json({
        success: false,
        message: 'Customer email must match the user account email'
      })
    }

    const customer = await Customer.create({
      userId,
      name: name.trim(),
      email: normalizedEmail,
      phone: phone.trim(),
      address: address.trim()
    })

    res.status(201).json({
      success: true,
      message: 'Customer created successfully',
      customer
    })
  } catch (error) {
    if (isDuplicatePhoneError(error)) {
      return res.status(409).json({
        success: false,
        message: 'Phone number already in use'
      })
    }
    res.status(500).json({
      success: false,
      message: error.message
    })
  }
}

// Update customer
const updateCustomer = async (req, res) => {
  try {
    const { name, phone, address } = req.body

    if (
      (name !== undefined &&
        (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 100)) ||
      (phone !== undefined &&
        (typeof phone !== 'string' || (phone.trim() && !isValidPhone(phone.trim())))) ||
      (address !== undefined &&
        (typeof address !== 'string' || address.trim().length > 500))
    ) {
      return res.status(400).json({
        success: false,
        message: 'Customer name, phone or address is invalid'
      })
    }

    const customer = await Customer.findById(req.params.id)

    if (!customer) {
      return res.status(404).json({
        success: false,
        message: 'Customer not found'
      })
    }

    if (phone?.trim()) {
      const existingPhone = await Customer.findOne({
        phone: phone.trim(),
        _id: { $ne: customer._id }
      })
      if (existingPhone) {
        return res.status(409).json({
          success: false,
          message: 'Phone number already in use'
        })
      }
    }

    if (name !== undefined) customer.name = name.trim()
    if (phone !== undefined) customer.phone = phone.trim()
    if (address !== undefined) customer.address = address.trim()

    await customer.save()

    res.status(200).json({
      success: true,
      message: 'Customer updated successfully',
      customer
    })
  } catch (error) {
    if (isDuplicatePhoneError(error)) {
      return res.status(409).json({
        success: false,
        message: 'Phone number already in use'
      })
    }
    res.status(500).json({
      success: false,
      message: error.message
    })
  }
}

// Delete customer
const deleteCustomer = async (req, res) => {
  try {
    const customer = await Customer.findById(req.params.id)

    if (!customer) {
      return res.status(404).json({
        success: false,
        message: 'Customer not found'
      })
    }

    await customer.deleteOne()

    res.status(200).json({
      success: true,
      message: 'Customer deleted successfully'
    })
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    })
  }
}

module.exports = {
  getCustomers,
  createCustomer,
  updateCustomer,
  deleteCustomer
}
