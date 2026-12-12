const multer = require('multer')

const allowedTypes = new Set(['application/pdf', 'image/jpeg', 'image/png'])
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024, files: 5 },
  fileFilter: (req, file, callback) => {
    if (!allowedTypes.has(file.mimetype)) {
      return callback(new Error('Reference files must be PDF, JPG or PNG files'))
    }
    callback(null, true)
  }
})

const hasValidSignature = (file) => {
  if (file.mimetype === 'application/pdf') return file.buffer.subarray(0, 5).toString() === '%PDF-'
  if (file.mimetype === 'image/png') {
    return file.buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  }
  if (file.mimetype === 'image/jpeg') {
    return file.buffer[0] === 0xff && file.buffer[1] === 0xd8 && file.buffer[2] === 0xff
  }
  return false
}

const uploadServiceRequestFiles = (req, res, next) => {
  upload.array('referenceFiles', 5)(req, res, (error) => {
    if (error) return res.status(400).json({ success: false, message: error.message })
    if ((req.files || []).some(file => !hasValidSignature(file))) {
      return res.status(400).json({ success: false, message: 'Reference file content does not match its allowed file type' })
    }
    next()
  })
}

module.exports = uploadServiceRequestFiles
