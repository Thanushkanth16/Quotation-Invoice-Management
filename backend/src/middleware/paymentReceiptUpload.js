
const multer = require('multer')

const allowedTypes = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png'
])

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 1
  },
  fileFilter: (req, file, callback) => {
    if (!allowedTypes.has(file.mimetype)) {
      return callback(new Error('Receipt must be a PDF, JPG or PNG file'))
    }

    callback(null, true)
  }
})

const hasValidSignature = (file) => {
  const buffer = file.buffer

  if (file.mimetype === 'application/pdf') {
    return buffer.subarray(0, 5).toString() === '%PDF-'
  }

  if (file.mimetype === 'image/png') {
    const signature = Buffer.from([
      0x89, 0x50, 0x4E, 0x47,
      0x0D, 0x0A, 0x1A, 0x0A
    ])

    return buffer.subarray(0, 8).equals(signature)
  }

  if (file.mimetype === 'image/jpeg') {
    return buffer[0] === 0xFF &&
      buffer[1] === 0xD8 &&
      buffer[2] === 0xFF
  }

  return false
}

const uploadPaymentReceipt = (req, res, next) => {
  upload.single('receipt')(req, res, (error) => {
    if (error) {
      return res.status(400).json({
        success: false,
        message: error.message
      })
    }

    if (req.file && !hasValidSignature(req.file)) {
      return res.status(400).json({
        success: false,
        message: 'Receipt file content does not match its allowed file type'
      })
    }

    next()
  })
}

module.exports = uploadPaymentReceipt
