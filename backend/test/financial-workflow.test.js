const test = require('node:test')
const assert = require('node:assert/strict')
const { calculateTotals: calculateQuotationTotals } = require('../src/controllers/quotationController')
const { hasStrongRegistrationPassword } = require('../src/controllers/authController')
const {
  calculateTotals: calculateInvoiceTotals,
  invoiceMatchesQuotation
} = require('../src/controllers/invoiceController')
const Payment = require('../src/models/Payment')
const Invoice = require('../src/models/Invoice')
const ServiceRequest = require('../src/models/ServiceRequest')
const Quotation = require('../src/models/Quotation')
const User = require('../src/models/User')
const Customer = require('../src/models/Customer')
const quotationPdfController = require('../src/controllers/pdfController')
const {
  createPayHereHash,
  verifyPayHereSignature,
  getAvailablePaymentCents,
  isAllowedCustomerPaymentAmount
} = require('../src/controllers/paymentController')

test('quotation totals include quantity, additional charges, discount and tax', () => {
  const result = calculateQuotationTotals(
    [
      { description: 'Design work', quantity: 2, unitPrice: 1000 },
      { description: 'Consultation', quantity: 1, unitPrice: 500 }
    ],
    10,
    15,
    100
  )

  assert.equal(result.subtotal, '2500.00')
  assert.equal(result.additionalCharges, '100.00')
  assert.equal(result.discountAmount, '260.00')
  assert.equal(result.taxAmount, '351.00')
  assert.equal(result.total, '2691.00')
})

test('registration passwords require mixed case, a number, and at least eight characters', () => {
  assert.equal(hasStrongRegistrationPassword('SecurePass1'), true)
  assert.equal(hasStrongRegistrationPassword('securepass1'), false)
  assert.equal(hasStrongRegistrationPassword('SECUREPASS1'), false)
  assert.equal(hasStrongRegistrationPassword('SecurePass'), false)
  assert.equal(hasStrongRegistrationPassword('Short1'), false)
})

test('quotation and invoice discounts accept only rates from 0 to 100', () => {
  const items = [{ description: 'Service', quantity: 1, unitPrice: 100 }]

  assert.equal(calculateQuotationTotals(items, 0).total, '100.00')
  assert.equal(calculateQuotationTotals(items, 100).total, '0.00')
  assert.throws(() => calculateQuotationTotals(items, 100.01), /Discount rate must be between 0 and 100/)

  assert.equal(calculateInvoiceTotals(items, 0).total, '100.00')
  assert.equal(calculateInvoiceTotals(items, 100).total, '0.00')
  assert.throws(() => calculateInvoiceTotals(items, 100.01), /Invalid discount or tax rate/)
})

test('invoice calculations use quotation additional charges and reject invalid rates', () => {
  const result = calculateInvoiceTotals(
    [{ description: 'Service', quantity: 3, unitPrice: 400 }],
    10,
    15,
    100
  )
  assert.equal(result.subtotal, '1200.00')
  assert.equal(result.additionalCharges, '100.00')
  assert.equal(result.total, '1345.50')
  assert.throws(() => calculateInvoiceTotals(
    [{ description: 'Service', quantity: 1, unitPrice: 10 }],
    0,
    101
  ), /Invalid discount or tax rate/)
  assert.throws(() => calculateInvoiceTotals(
    [{ description: 'Service', quantity: 1, unitPrice: 10 }],
    1.001,
    0
  ), /Invalid discount or tax rate/)
  assert.throws(() => calculateInvoiceTotals(
    [{ description: 'Service', quantity: 1, unitPrice: 10.001 }],
    0,
    0
  ), /Invalid invoice item details/)
  assert.throws(() => calculateInvoiceTotals(
    [{ description: 'Service', quantity: 1, unitPrice: 10 }],
    0,
    0,
    1.001
  ), /Additional charges must be a valid non-negative amount/)
  assert.throws(() => calculateQuotationTotals(
    [{ description: 'Service', quantity: Number.MAX_SAFE_INTEGER, unitPrice: 90071992547409.91 }],
    0,
    0
  ), /supported limit/)
})

test('customers may pay half or the full invoice before service completion', () => {
  const invoice = {
    total: '100.00',
    paidAmount: '0.00',
    reservedAmount: '0.00',
    balance: '100.00'
  }
  assert.equal(getAvailablePaymentCents(invoice, false), 5000)
  assert.equal(getAvailablePaymentCents(invoice, false, true), 10000)
  assert.equal(getAvailablePaymentCents(invoice, true), 10000)
  assert.equal(getAvailablePaymentCents({
    ...invoice,
    paidAmount: '50.00',
    balance: '50.00'
  }, false), 0)
  assert.equal(getAvailablePaymentCents({
    ...invoice,
    paidAmount: '50.00',
    balance: '50.00'
  }, false, true), 5000)
  assert.equal(getAvailablePaymentCents({
    ...invoice,
    paidAmount: '50.00',
    balance: '50.00'
  }, true), 5000)
  assert.equal(getAvailablePaymentCents({
    ...invoice,
    reservedAmount: '50.00'
  }, false), 0)
  assert.equal(getAvailablePaymentCents({
    ...invoice,
    reservedAmount: '50.00'
  }, false, true), 5000)
})

test('customers must pay the full available balance after service completion', () => {
  const remainingBalanceCents = 4250

  assert.equal(isAllowedCustomerPaymentAmount('customer', true, remainingBalanceCents, remainingBalanceCents), true)
  assert.equal(isAllowedCustomerPaymentAmount('customer', true, 2000, remainingBalanceCents), false)
  assert.equal(isAllowedCustomerPaymentAmount('customer', false, 2000, remainingBalanceCents), true)
  assert.equal(isAllowedCustomerPaymentAmount('staff', true, 2000, remainingBalanceCents), true)
})

test('invoice issue review requires invoice details to match the approved quotation', () => {
  const quotation = {
    customerId: 'customer-1',
    items: [{ description: 'Service', quantity: 2, unitPrice: '50.00' }],
    subtotal: '100.00',
    additionalCharges: '10.00',
    discountRate: '5.00',
    discountAmount: '5.50',
    taxRate: '10.00',
    taxAmount: '10.45',
    total: '114.95'
  }
  const totals = calculateInvoiceTotals(
    quotation.items,
    quotation.discountRate,
    quotation.taxRate,
    quotation.additionalCharges
  )
  const invoice = {
    customerId: quotation.customerId,
    ...totals
  }

  assert.equal(invoiceMatchesQuotation(invoice, quotation), true)
  assert.equal(invoiceMatchesQuotation({
    ...invoice,
    items: [{ ...invoice.items[0], unitPrice: '49.00' }]
  }, quotation), false)
  assert.equal(invoiceMatchesQuotation({
    ...invoice,
    customerId: 'another-customer'
  }, quotation), false)
})

test('payment and request models constrain workflow states and request fields', async () => {
  const payment = new Payment({
    invoiceId: '507f1f77bcf86cd799439011',
    customerId: '507f1f77bcf86cd799439012',
    recordedBy: '507f1f77bcf86cd799439013',
    amount: '25.00',
    paymentMethod: 'bank_transfer',
    status: 'pending'
  })
  await payment.validate()
  payment.status = 'settled_without_review'
  await assert.rejects(payment.validate(), /status/)

  const request = new ServiceRequest({
    requestNumber: 'REQ-TEST-1',
    customerId: '507f1f77bcf86cd799439012',
    serviceName: 'Installation',
    quantity: 2,
    description: 'Install equipment'
  })
  await request.validate()
  request.quantity = 0
  await assert.rejects(request.validate(), /quantity/)
})

test('user and customer models validate account data and optional profile fields', async () => {
  const invalidUser = new User({
    name: 'A',
    email: 'not-an-email',
    password: 'short'
  })
  await assert.rejects(invalidUser.validate())

  const validUser = new User({
    name: 'Sample Customer',
    email: 'customer@example.com',
    password: 'secure1'
  })
  await validUser.validate()

  const customer = new Customer({
    userId: '507f1f77bcf86cd799439013',
    name: 'Sample Customer',
    email: 'customer@example.com'
  })
  await customer.validate()
  customer.phone = '0771234567'
  await customer.validate()
  customer.phone = '123'
  await assert.rejects(customer.validate())
  customer.phone = '07712345678'
  await assert.rejects(customer.validate())

  const phoneIndex = Customer.schema.indexes().find(([fields]) => fields.phone === 1)
  assert.equal(phoneIndex?.[1].unique, true)
  assert.deepEqual(phoneIndex?.[1].partialFilterExpression, {
    phone: { $type: 'string', $gt: '' }
  })
})

test('online payments and uploaded request reference metadata are valid workflow records', async () => {
  const payment = new Payment({
    invoiceId: '507f1f77bcf86cd799439011',
    customerId: '507f1f77bcf86cd799439012',
    recordedBy: '507f1f77bcf86cd799439013',
    amount: '25.00',
    paymentMethod: 'online',
    status: 'pending'
  })

  await payment.validate()

  const request = new ServiceRequest({
    requestNumber: 'REQ-TEST-2',
    customerId: '507f1f77bcf86cd799439012',
    serviceName: 'Installation',
    quantity: 1,
    description: 'Install equipment',
    requiredDate: new Date(Date.now() + 86400000),
    referenceFiles: [{
      data: Buffer.from('%PDF-1.7'),
      contentType: 'application/pdf',
      fileName: 'requirements.pdf'
    }]
  })
  await request.validate()
  assert.equal(request.referenceFiles[0].fileName, 'requirements.pdf')
})

test('PayHere checkout and notification signatures follow the merchant hash format', () => {
  const checkout = {
    merchantId: '123',
    orderId: 'QIM-1',
    amount: '100.00',
    currency: 'LKR',
    merchantSecret: 'secret'
  }
  assert.equal(createPayHereHash(checkout), '06F549E24EC0A2D7E21BFCDFD1A40CC2')

  const notification = {
    ...checkout,
    statusCode: '2',
    signature: '853AD187A39A7218B580E5084A54FC7F'
  }
  assert.equal(verifyPayHereSignature(notification), true)
  assert.equal(verifyPayHereSignature({ ...notification, signature: 'invalid' }), false)

  const payment = new Payment({
    invoiceId: '507f1f77bcf86cd799439011',
    customerId: '507f1f77bcf86cd799439012',
    recordedBy: '507f1f77bcf86cd799439013',
    amount: '100.00',
    paymentMethod: 'card',
    paymentGateway: 'payhere',
    gatewayOrderId: 'QIM-1',
    reservationHeld: true
  })
  return payment.validate()
})

test('quotation and invoice PDF endpoints are loadable by the API server', () => {
  assert.equal(typeof quotationPdfController.getQuotationPdf, 'function')
  assert.equal(typeof quotationPdfController.getInvoicePdf, 'function')
})

test('quotation and invoice models retain their customer-facing terms and dates', async () => {
  const userId = '507f1f77bcf86cd799439013'
  const customerId = '507f1f77bcf86cd799439012'
  const quotation = new Quotation({
    quotationNumber: 'QUO-TEST-1',
    customerId,
    createdBy: userId,
    items: [{ description: 'Service', quantity: 1, unitPrice: '50.00', amount: '50.00' }],
    subtotal: '50.00',
    total: '50.00',
    deliveryTime: '5 business days',
    paymentTerms: 'Due on delivery'
  })
  await quotation.validate()

  const invoice = new Invoice({
    invoiceNumber: 'INV-TEST-1',
    customerId,
    createdBy: userId,
    items: [{ description: 'Service', quantity: 1, unitPrice: '50.00', amount: '50.00' }],
    subtotal: '50.00',
    total: '50.00',
    balance: '50.00',
    invoiceDate: new Date(),
    dueDate: new Date(Date.now() + 86400000),
    paymentDetails: 'Bank transfer or online payment'
  })
  await invoice.validate()
  assert.equal(quotation.paymentTerms, 'Due on delivery')
  assert.equal(invoice.paymentDetails, 'Bank transfer or online payment')
})
