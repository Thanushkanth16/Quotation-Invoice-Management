const User = require('../models/User');
const Customer = require('../models/Customer');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

// Generate JWT Token
const generateToken = (user) => {
  return jwt.sign(
    {
      id: user._id,
      role: user.role
    },
    process.env.JWT_SECRET,
    {
      expiresIn: process.env.JWT_EXPIRES_IN || '1d'
    }
  );
};

const isValidEmail = (email) =>
  email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)

const hasStrongRegistrationPassword = password =>
  typeof password === 'string' &&
  password.length >= 8 &&
  /[a-z]/.test(password) &&
  /[A-Z]/.test(password) &&
  /\d/.test(password)

// Register Customer
const register = async (req, res) => {
  try {
    const { name, email, phone, password } = req.body;

    if (!name || !email || !phone || !password) {
      return res.status(400).json({
        message: 'Name, email, phone number and password are required'
      });
    }

    if (typeof name !== 'string' ||
        typeof email !== 'string' ||
        typeof phone !== 'string' ||
        typeof password !== 'string') {
      return res.status(400).json({
        message: 'Invalid input'
      });
    }

    const normalizedName = name.trim()
    const normalizedEmail = email.trim().toLowerCase()
    const normalizedPhone = phone.trim()
    if (normalizedName.length < 2 || normalizedName.length > 100) {
      return res.status(400).json({
        message: 'Name must be between 2 and 100 characters'
      })
    }
    if (!isValidEmail(normalizedEmail)) {
      return res.status(400).json({
        message: 'Enter a valid email address'
      })
    }

    if (!/^\d{10}$/.test(normalizedPhone)) {
      return res.status(400).json({
        message: 'Phone number must contain exactly 10 digits'
      })
    }
    if (!hasStrongRegistrationPassword(password)) {
      return res.status(400).json({
        message: 'Password must be at least 8 characters and include an uppercase letter, a lowercase letter, and a number'
      })
    }
    if (Buffer.byteLength(password, 'utf8') > 72) {
      return res.status(400).json({
        message: 'Password cannot exceed 72 bytes'
      })
    }

    const existingUser = await User.findOne({ email: normalizedEmail })
    if (existingUser) {
      return res.status(409).json({
        message: 'Email already registered'
      });
    }

    const existingCustomer = await Customer.findOne({ phone: normalizedPhone })
    if (existingCustomer) {
      return res.status(409).json({
        message: 'Phone number already registered'
      })
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    const user = await User.create({
      name: normalizedName,
      email: normalizedEmail,
      password: hashedPassword,
      role: 'customer'
    });

    try {
      await Customer.create({
        userId: user._id,
        name: user.name,
        email: user.email,
        phone: normalizedPhone
      })
    } catch (error) {
      try {
        await User.deleteOne({ _id: user._id })
      } catch (cleanupError) {
        console.error('Failed to remove account after customer profile creation failed:', cleanupError)
      }
      throw error
    }

    const token = generateToken(user);

    return res.status(201).json({
      message: 'Customer registered successfully',
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        phone: normalizedPhone,
        role: user.role
      }
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        message: error.keyPattern?.phone || error.keyValue?.phone
          ? 'Phone number already registered'
          : 'Email already registered'
      });
    }

    return res.status(500).json({
      message: 'Registration failed'
    });
  }
};

// Login
const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (typeof email !== 'string' ||
        typeof password !== 'string' ||
        !email.trim() ||
        !password ||
        !isValidEmail(email.trim().toLowerCase())) {
      return res.status(400).json({
        message: 'Valid email and password are required'
      });
    }

    const user = await User.findOne({
      email: email.trim().toLowerCase()
    });

    if (!user || !user.isActive) {
      return res.status(401).json({
        message: 'Invalid email or password'
      });
    }

    const isMatch = await bcrypt.compare(password, user.password);

    if (!isMatch) {
      return res.status(401).json({
        message: 'Invalid email or password'
      });
    }

    const token = generateToken(user);

    return res.status(200).json({
      message: 'Login successful',
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role
      }
    });
  } catch (error) {
    return res.status(500).json({
      message: 'Login failed'
    });
  }
};

module.exports = { register, login, hasStrongRegistrationPassword };
