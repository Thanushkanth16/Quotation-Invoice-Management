
const Customer = require('../models/Customer')
const User = require('../models/User')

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

    if (!userId || !name || !email || !phone || !address) {
      return res.status(400).json({
        success: false,
        message: 'All fields are required'
      })
    }

    const user = await User.findById(userId)

    if (!user || user.role !== 'customer') {
      return res.status(400).json({
        success: false,
        message: 'A valid customer user account is required'
      })
    }

    const existingCustomer = await Customer.findOne({
      $or: [{ userId }, { email: email.toLowerCase() }]
    })

    if (existingCustomer) {
      return res.status(409).json({
        success: false,
        message: 'Customer profile already exists'
      })
    }

    if (user.email !== email.toLowerCase().trim()) {
      return res.status(400).json({
        success: false,
        message: 'Customer email must match the user account email'
      })
    }

    const customer = await Customer.create({
      userId,
      name,
      email,
      phone,
      address
    })

    res.status(201).json({
      success: true,
      message: 'Customer created successfully',
      customer
    })
  } catch (error) {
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

    const customer = await Customer.findById(req.params.id)

    if (!customer) {
      return res.status(404).json({
        success: false,
        message: 'Customer not found'
      })
    }

    if (name !== undefined) customer.name = name
    if (phone !== undefined) customer.phone = phone
    if (address !== undefined) customer.address = address

    await customer.save()

    res.status(200).json({
      success: true,
      message: 'Customer updated successfully',
      customer
    })
  } catch (error) {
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
