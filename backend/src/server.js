
require('dotenv').config()

const express = require('express')
const cors = require('cors')
const connectDB = require('./config/db')

// Import Routes
const authRoutes = require('./routes/authRoutes')
const protectedRoutes = require('./routes/protectedRoutes')
const customerRoutes = require('./routes/customerRoutes')
const quotationRoutes = require('./routes/quotationRoutes')
const invoiceRoutes = require('./routes/invoiceRoutes')
const paymentRoutes = require('./routes/paymentRoutes')
const dashboardRoutes = require('./routes/dashboardRoutes')
const userRoutes = require('./routes/userRoutes')

const app = express()

// Middleware
app.use(cors())
app.use(express.json())

// Home Route
app.get('/', (req, res) => {
  res.status(200).json({
    message: 'Quotation and Invoice Management API is running!'
  })
})

// API Routes
app.use('/api/auth', authRoutes)
app.use('/api/protected', protectedRoutes)
app.use('/api/customers', customerRoutes)
app.use('/api/quotations', quotationRoutes)
app.use('/api/invoices', invoiceRoutes)
app.use('/api/payments', paymentRoutes)
app.use('/api/dashboard', dashboardRoutes)
app.use('/api/users', userRoutes)

// Server Configuration
const PORT = process.env.PORT || 5000

// Start Server
const startServer = async () => {
  try {
    await connectDB()

    app.listen(PORT, () => {
      console.log(`Server running on http://localhost:${PORT}`)
    })
  } catch (error) {
    console.error('Failed to start server:', error.message)
    process.exit(1)
  }
}

startServer()
