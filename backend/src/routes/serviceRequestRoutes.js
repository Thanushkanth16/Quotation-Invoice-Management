const express = require('express')
const router = express.Router()
const { protect, authorize } = require('../middleware/authMiddleware')
const {
  getServiceRequests,
  createServiceRequest,
  updateServiceRequestStatus,
  cancelServiceRequest,
  getServiceRequestFile
} = require('../controllers/serviceRequestController')
const uploadServiceRequestFiles = require('../middleware/serviceRequestUpload')

router.get('/', protect, authorize('admin', 'manager', 'staff', 'customer'), getServiceRequests)
router.get('/:id/files/:fileId', protect, authorize('admin', 'manager', 'staff', 'customer'), getServiceRequestFile)
router.post('/', protect, authorize('customer'), uploadServiceRequestFiles, createServiceRequest)
router.patch('/:id/status', protect, authorize('admin', 'manager', 'staff'), updateServiceRequestStatus)
router.patch('/:id/cancel', protect, authorize('customer'), cancelServiceRequest)

module.exports = router
