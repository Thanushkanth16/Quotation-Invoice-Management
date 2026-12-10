require('dotenv').config()

const mongoose = require('mongoose')
const bcrypt = require('bcryptjs')
const User = require('../src/models/User')

const users = [
  {
    name: 'System Admin',
    email: 'admin@qims.com',
    password: 'Admin@123456',
    role: 'admin'
  },
  {
    name: 'System Manager',
    email: 'manager@qims.com',
    password: 'Manager@123456',
    role: 'manager'
  },
  {
    name: 'System Staff',
    email: 'staff@qims.com',
    password: 'Staff@123456',
    role: 'staff'
  }
]

const createUsers = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI)

    console.log('MongoDB Connected')

    for (const userData of users) {
      const existingUser = await User.findOne({
        email: userData.email
      })

      if (existingUser) {
        console.log(`${userData.role} account already exists`)
        continue
      }

      const hashedPassword = await bcrypt.hash(
        userData.password,
        12
      )

      await User.create({
        ...userData,
        password: hashedPassword
      })

      console.log(`${userData.role} account created successfully`)
    }
  } catch (error) {
    console.error('Error:', error.message)
    process.exitCode = 1
  } finally {
    await mongoose.disconnect()
  }
}

createUsers()
