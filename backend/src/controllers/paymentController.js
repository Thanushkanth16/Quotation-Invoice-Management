const mongoose = require('mongoose')
const crypto = require('crypto')

const Payment = require('../models/Payment')
const Invoice = require('../models/Invoice')
const Customer = require('../models/Customer')
const Quotation = require('../models/Quotation')
const ServiceRequest = require('../models/ServiceRequest')
const { notifyCustomer, notifyRole, audit } = require('../utils/workflowEvents')
const {
  addDocumentHeader,
  addTextBlock,
  addTotals,
  createFinancialPdf,
  formatDate,
  money
} = require('../utils/financialPdf')

const isValidReceipt = (file) => {
  if (!file) return false
  const bytes = file.buffer
  if (file.mimetype === 'application/pdf') {
    return bytes.subarray(0, 5).toString() === '%PDF-'
  }
  if (file.mimetype === 'image/png') {
    return bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  }
  if (file.mimetype === 'image/jpeg') {
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
  }
  return false
}

const getAuthorizedPayment = async (req, res) => {
  const payment = await Payment.findById(req.params.id)
    .populate('invoiceId', 'invoiceNumber total paidAmount balance status')
    .populate('customerId', 'name email')
  if (!payment) {
    res.status(404).json({ success: false, message: 'Payment not found' })
    return null
  }
  if (req.user.role === 'customer') {
    const customer = await Customer.findOne({ userId: req.user.id })
    if (!customer || payment.customerId._id.toString() !== customer._id.toString()) {
      res.status(403).json({ success: false, message: 'You are not authorized to access this payment' })
      return null
    }
  }
  return payment
}

const toCents = (value) => {
  const cents = Math.round(Number(value?.toString()) * 100)
  return Number.isSafeInteger(cents) ? cents : null
}

const parseFullUpfrontPayment = value => {
  if (value === undefined || value === false || value === 'false') return false
  if (value === true || value === 'true') return true
  return null
}

const getHalfInvoiceLimitCents = totalCents => Math.round(totalCents / 2)

const isServiceRequestComplete = async invoice => {
  if (!invoice.quotationId) return true
  const quotation = await Quotation.findById(invoice.quotationId).select('serviceRequestId')
  if (!quotation) return false
  if (!quotation.serviceRequestId) return true
  const serviceRequest = await ServiceRequest.findById(quotation.serviceRequestId).select('status')
  return serviceRequest?.status === 'completed'
}

const getAvailablePaymentCents = (invoice, serviceCompleted, fullUpfrontPayment = false) => {
  const totalCents = toCents(invoice.total)
  const paidCents = toCents(invoice.paidAmount || 0)
  const reservedCents = toCents(invoice.reservedAmount || 0)
  const balanceCents = toCents(invoice.balance)
  if ([totalCents, paidCents, reservedCents, balanceCents].some(value => value === null)) {
    return null
  }

  const availableBalanceCents = Math.max(0, balanceCents - reservedCents)
  if (serviceCompleted || fullUpfrontPayment) return availableBalanceCents

  const initialPaymentRemaining = Math.max(
    0,
    getHalfInvoiceLimitCents(totalCents) - paidCents - reservedCents
  )
  return Math.min(availableBalanceCents, initialPaymentRemaining)
}

const isAllowedCustomerPaymentAmount = (role, serviceCompleted, amountCents, availablePaymentCents) =>
  role !== 'customer' || !serviceCompleted || amountCents === availablePaymentCents

const md5 = value => crypto.createHash('md5').update(value).digest('hex').toUpperCase()

const createPayHereHash = ({ merchantId, orderId, amount, currency, merchantSecret }) => {
  const secretHash = md5(merchantSecret)
  return md5(`${merchantId}${orderId}${amount}${currency}${secretHash}`)
}

const verifyPayHereSignature = ({ merchantId, orderId, amount, currency, statusCode, merchantSecret, signature }) => {
  if (typeof signature !== 'string' || !/^[a-f0-9]{32}$/i.test(signature)) return false
  const secretHash = md5(merchantSecret)
  const expected = md5(`${merchantId}${orderId}${amount}${currency}${statusCode}${secretHash}`)
  const supplied = Buffer.from(signature.toUpperCase(), 'ascii')
  const calculated = Buffer.from(expected, 'ascii')
  return supplied.length === calculated.length && crypto.timingSafeEqual(supplied, calculated)
}

const getPayHereCredentials = () => {
  const merchantId = process.env.PAYHERE_MERCHANT_ID
  const merchantSecret = process.env.PAYHERE_MERCHANT_SECRET
  if (!merchantId || !merchantSecret) {
    throw new Error('PayHere merchant credentials are not configured')
  }
  return { merchantId, merchantSecret }
}

const reserveInvoiceBalance = async (invoice, amountCents, maxPaidCents = null) => {
  const amount = mongoose.Types.Decimal128.fromString((amountCents / 100).toFixed(2))
  const zero = mongoose.Types.Decimal128.fromString('0.00')
  const expressions = [
    {
      $gte: [
        { $subtract: ['$balance', { $ifNull: ['$reservedAmount', zero] }] },
        amount
      ]
    }
  ]
  if (maxPaidCents !== null) {
    expressions.push({
      $lte: [
        {
          $add: [
            { $ifNull: ['$paidAmount', zero] },
            { $ifNull: ['$reservedAmount', zero] },
            amount
          ]
        },
        mongoose.Types.Decimal128.fromString((maxPaidCents / 100).toFixed(2))
      ]
    })
  }
  return Invoice.findOneAndUpdate(
    {
      _id: invoice._id,
      status: { $in: ['issued', 'partially_paid', 'overdue'] },
      $expr: { $and: expressions }
    },
    { $inc: { reservedAmount: amount } },
    { new: true }
  )
}

const releaseInvoiceReservation = async (invoiceId, amount) => Invoice.updateOne(
  { _id: invoiceId, reservedAmount: { $gte: amount } },
  { $inc: { reservedAmount: mongoose.Types.Decimal128.fromString(`-${amount.toString()}`) } }
)

const getPayments = async (req, res) => {
  try {
    const filter = {}

    if (req.user.role === 'customer') {
      const customer = await Customer.findOne({ userId: req.user.id })
      if (!customer) {
        return res.status(200).json({ success: true, count: 0, payments: [] })
      }
      filter.customerId = customer._id
    }

    const payments = await Payment.find(filter)
      .select('-receipt.data')
      .populate({
        path: 'invoiceId',
        select: 'invoiceNumber total paidAmount balance status quotationId',
        populate: {
          path: 'quotationId',
          select: 'quotationNumber serviceRequestId',
          populate: {
            path: 'serviceRequestId',
            select: 'requestNumber serviceName'
          }
        }
      })
      .populate('customerId', 'name email')
      .populate('recordedBy submittedBy verifiedBy', 'name email role')
      .sort({ createdAt: -1 })

    return res.status(200).json({ success: true, count: payments.length, payments })
  } catch (error) {
    console.error('Get payments error:', error)
    return res.status(500).json({ success: false, message: 'Failed to retrieve payments' })
  }
}

const getPaymentById = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid payment ID' })
    }

    const payment = await Payment.findById(req.params.id)
      .select('-receipt.data')
      .populate('invoiceId', 'invoiceNumber total paidAmount balance status')
      .populate('customerId', 'name email')
      .populate('recordedBy submittedBy verifiedBy', 'name email role')

    if (!payment) {
      return res.status(404).json({ success: false, message: 'Payment not found' })
    }

    if (req.user.role === 'customer') {
      const customer = await Customer.findOne({ userId: req.user.id })
      if (!customer || payment.customerId._id.toString() !== customer._id.toString()) {
        return res.status(403).json({ success: false, message: 'You are not authorized to view this payment' })
      }
    }

    return res.status(200).json({ success: true, payment })
  } catch (error) {
    console.error('Get payment by ID error:', error)
    return res.status(500).json({ success: false, message: 'Failed to retrieve payment' })
  }
}

const createPayHereCheckout = async (req, res) => {
  let invoice
  let amount
  let reservationCreated = false
  try {
    const { merchantId, merchantSecret } = getPayHereCredentials()
    const mode = process.env.PAYHERE_MODE || 'sandbox'
    const returnUrl = process.env.PAYHERE_RETURN_URL
    const cancelUrl = process.env.PAYHERE_CANCEL_URL
    const notifyUrl = process.env.PAYHERE_NOTIFY_URL
    if (!['sandbox', 'live'].includes(mode) || !returnUrl || !cancelUrl || !notifyUrl) {
      return res.status(503).json({ success: false, message: 'PayHere checkout is not fully configured' })
    }
    try {
      const returnProtocol = new URL(returnUrl).protocol
      const cancelProtocol = new URL(cancelUrl).protocol
      if (!['https:', 'http:'].includes(returnProtocol) ||
          !['https:', 'http:'].includes(cancelProtocol)) {
        throw new Error('Unsupported return URL protocol')
      }
      if (new URL(notifyUrl).protocol !== 'https:') throw new Error('HTTPS required')
    } catch {
      return res.status(503).json({ success: false, message: 'PayHere return, cancel and HTTPS notification URLs must be configured' })
    }

    const {
      invoiceId,
      amount: requestedAmount,
      billingAddress,
      city,
      phone,
      fullUpfrontPayment: requestedFullUpfrontPayment
    } = req.body
    const fullUpfrontPayment = parseFullUpfrontPayment(requestedFullUpfrontPayment)
    if (fullUpfrontPayment === null) {
      return res.status(400).json({ success: false, message: 'Invalid full-upfront payment selection' })
    }
    if (!mongoose.isValidObjectId(invoiceId)) {
      return res.status(400).json({ success: false, message: 'Valid invoice ID is required' })
    }
    invoice = await Invoice.findById(invoiceId)
    if (!invoice) {
      return res.status(404).json({ success: false, message: 'Invoice not found' })
    }
    if (!['issued', 'partially_paid', 'overdue'].includes(invoice.status)) {
      return res.status(400).json({ success: false, message: 'Payment is only allowed for issued invoices' })
    }
    const customer = await Customer.findOne({ userId: req.user.id })
    if (!customer || invoice.customerId.toString() !== customer._id.toString()) {
      return res.status(403).json({ success: false, message: 'You are not authorized to pay this invoice' })
    }
    const paymentAmount = Number(requestedAmount)
    const amountCents = Math.round(paymentAmount * 100)
    if (!Number.isFinite(paymentAmount) || paymentAmount <= 0 ||
        !Number.isSafeInteger(amountCents) || Math.abs(paymentAmount * 100 - amountCents) > 1e-7) {
      return res.status(400).json({ success: false, message: 'Payment amount must be a positive amount with at most two decimal places' })
    }
    amount = mongoose.Types.Decimal128.fromString((amountCents / 100).toFixed(2))
    const serviceCompleted = await isServiceRequestComplete(invoice)
    const availablePaymentCents = getAvailablePaymentCents(invoice, serviceCompleted, fullUpfrontPayment)
    if (availablePaymentCents === null) {
      return res.status(400).json({ success: false, message: 'Invoice payment totals are invalid' })
    }
    if (amountCents > availablePaymentCents) {
      return res.status(400).json({
        success: false,
        message: serviceCompleted || fullUpfrontPayment
          ? 'Payment amount exceeds the available invoice balance'
          : 'Before the service request is completed, customer payments are limited to 50% of the invoice total'
      })
    }
    if (!isAllowedCustomerPaymentAmount(req.user.role, serviceCompleted, amountCents, availablePaymentCents)) {
      return res.status(400).json({
        success: false,
        message: 'After the service request is completed, payment must cover the full available remaining balance'
      })
    }
    if (!serviceCompleted && fullUpfrontPayment && amountCents !== availablePaymentCents) {
      return res.status(400).json({
        success: false,
        message: 'Full-upfront payment must cover the entire available invoice balance'
      })
    }

    const safeText = value => typeof value === 'string' ? value.trim() : ''
    const address = safeText(billingAddress)
    const billingCity = safeText(city)
    const billingPhone = safeText(phone)
    if (
      !address ||
      address.length > 200 ||
      !billingCity ||
      billingCity.length > 100 ||
      !billingPhone ||
      billingPhone.length > 30 ||
      !/^(?=.*\d)[+0-9()\-\s]{7,30}$/.test(billingPhone)
    ) {
      return res.status(400).json({ success: false, message: 'Billing address, city and phone are required for card checkout' })
    }

    const totalCents = toCents(invoice.total)
    const reservedInvoice = await reserveInvoiceBalance(
      invoice,
      amountCents,
      serviceCompleted
        ? null
        : fullUpfrontPayment
          ? totalCents
          : getHalfInvoiceLimitCents(totalCents)
    )
    if (!reservedInvoice) {
      return res.status(400).json({
        success: false,
        message: serviceCompleted || fullUpfrontPayment
          ? 'Payment amount exceeds the available invoice balance'
          : 'Before the service request is completed, customer payments are limited to 50% of the invoice total'
      })
    }
    reservationCreated = true

    const paymentId = new mongoose.Types.ObjectId()
    const orderId = `QIM-${paymentId.toString()}`
    const amountText = (amountCents / 100).toFixed(2)
    const [firstName, ...lastNameParts] = customer.name.trim().split(/\s+/)
    const payment = await Payment.create({
      _id: paymentId,
      invoiceId: invoice._id,
      customerId: customer._id,
      recordedBy: req.user.id,
      submittedBy: req.user.id,
      amount: amountText,
      paymentMethod: 'card',
      fullUpfrontPayment: !serviceCompleted && fullUpfrontPayment,
      paymentDate: new Date(),
      notes: 'PayHere hosted card checkout',
      status: 'pending',
      reservationHeld: true,
      paymentGateway: 'payhere',
      gatewayOrderId: orderId,
      gatewayStatus: 'initiated'
    })

    const fields = {
      merchant_id: merchantId,
      return_url: returnUrl,
      cancel_url: cancelUrl,
      notify_url: notifyUrl,
      first_name: firstName || customer.name,
      last_name: lastNameParts.join(' ') || customer.name,
      email: customer.email,
      phone: billingPhone,
      address,
      city: billingCity,
      country: 'Sri Lanka',
      order_id: orderId,
      items: `Invoice ${invoice.invoiceNumber}`,
      currency: 'LKR',
      amount: amountText
    }
    fields.hash = createPayHereHash({
      merchantId,
      orderId,
      amount: amountText,
      currency: fields.currency,
      merchantSecret
    })

    try {
      await notifyRole('staff', {
        type: 'payment.submitted',
        title: 'Card payment awaiting confirmation',
        message: `A PayHere card payment for invoice ${invoice.invoiceNumber} was started.`,
        relatedType: 'payment',
        relatedId: payment._id
      })
      await audit(req, 'payment.payhere_checkout_started', 'payment', payment._id, { amount: amountText })
    } catch (sideEffectError) {
      console.error('PayHere checkout created but notification or audit logging failed:', sideEffectError)
    }

    return res.status(201).json({
      success: true,
      checkoutUrl: mode === 'live'
        ? 'https://www.payhere.lk/pay/checkout'
        : 'https://sandbox.payhere.lk/pay/checkout',
      fields
    })
  } catch (error) {
    if (reservationCreated && invoice && amount) {
      await releaseInvoiceReservation(invoice._id, amount)
    }
    console.error('Create PayHere checkout error:', error)
    if (error.message === 'PayHere merchant credentials are not configured') {
      return res.status(503).json({ success: false, message: error.message })
    }
    return res.status(500).json({ success: false, message: 'Unable to start PayHere checkout' })
  }
}

const handlePayHereNotification = async (req, res) => {
  try {
    const { merchantId, merchantSecret } = getPayHereCredentials()
    const {
      merchant_id: receivedMerchantId,
      order_id: orderId,
      payhere_amount: amountText,
      payhere_currency: currency,
      status_code: statusCode,
      md5sig: signature,
      payment_id: gatewayPaymentId
    } = req.body
    if (
      receivedMerchantId !== merchantId ||
      !orderId ||
      !amountText ||
      !currency ||
      !statusCode ||
      !verifyPayHereSignature({
        merchantId: receivedMerchantId,
        orderId,
        amount: amountText,
        currency,
        statusCode,
        merchantSecret,
        signature
      })
    ) {
      return res.status(400).send('Invalid PayHere notification')
    }

    const payment = await Payment.findOne({
      paymentGateway: 'payhere',
      gatewayOrderId: orderId
    })
    if (!payment) return res.status(404).send('Payment not found')
    const callbackCents = toCents(amountText)
    const paymentCents = toCents(payment.amount)
    if (
      currency !== 'LKR' ||
      callbackCents === null ||
      callbackCents !== paymentCents ||
      Math.abs(Number(amountText) * 100 - callbackCents) > 1e-7
    ) {
      return res.status(400).send('PayHere payment details do not match')
    }

    if (payment.status !== 'pending') {
      return res.status(200).send('OK')
    }
    payment.gatewayStatus = statusCode
    if (statusCode === '0') {
      await payment.save()
      return res.status(200).send('OK')
    }

    const transitioning = await Payment.findOneAndUpdate(
      { _id: payment._id, status: 'pending' },
      { $set: { status: 'verifying', gatewayStatus: statusCode } },
      { new: true }
    )
    if (!transitioning) return res.status(200).send('OK')

    if (statusCode === '2') {
      const invoice = await Invoice.findById(payment.invoiceId)
      const amount = mongoose.Types.Decimal128.fromString((paymentCents / 100).toFixed(2))
      const zero = mongoose.Types.Decimal128.fromString('0.00')
      const now = new Date()
      const updatedInvoice = invoice && await Invoice.collection.findOneAndUpdate(
        {
          _id: invoice._id,
          status: { $in: ['issued', 'partially_paid', 'overdue'] },
          balance: { $gte: amount },
          reservedAmount: { $gte: amount }
        },
        [
          {
            $set: {
              paidAmount: { $add: [{ $ifNull: ['$paidAmount', zero] }, amount] },
              balance: { $subtract: ['$balance', amount] },
              reservedAmount: { $subtract: ['$reservedAmount', amount] }
            }
          },
          {
            $set: {
              status: {
                $cond: [
                  { $eq: ['$balance', zero] },
                  'paid',
                  { $cond: [{ $lt: ['$dueDate', now] }, 'overdue', 'partially_paid'] }
                ]
              },
              paymentStatus: {
                $cond: [
                  { $eq: ['$balance', zero] },
                  'paid',
                  { $cond: [{ $lt: ['$dueDate', now] }, 'overdue', 'partially_paid'] }
                ]
              }
            }
          }
        ],
        { returnDocument: 'after' }
      )
      if (!updatedInvoice) {
        await Payment.updateOne({ _id: payment._id, status: 'verifying' }, { $set: { status: 'pending' } })
        return res.status(409).send('Unable to apply PayHere payment')
      }

      payment.status = 'verified'
      payment.reservationHeld = false
      payment.verifiedAt = now
      payment.transactionReference = safeGatewayReference(gatewayPaymentId)
      payment.verificationNotes = 'Confirmed by PayHere notification'
      await payment.save()
      await notifyCustomer(payment.customerId, {
        type: 'payment.verified',
        title: 'Card payment verified',
        message: `Your card payment for invoice ${invoice.invoiceNumber} was verified. Outstanding balance: LKR ${Number(updatedInvoice.balance.toString()).toFixed(2)}.`,
        relatedType: 'payment',
        relatedId: payment._id
      })
      await notifyRole('staff', {
        type: 'payment.verified',
        title: 'Card payment verified',
        message: `PayHere confirmed payment for invoice ${invoice.invoiceNumber}.`,
        relatedType: 'payment',
        relatedId: payment._id
      })
      await audit({ user: { id: payment.submittedBy } }, 'payment.payhere_verified', 'payment', payment._id, {
        invoiceId: invoice._id,
        gatewayPaymentId: payment.transactionReference
      })
      return res.status(200).send('OK')
    }

    if (['-1', '-2'].includes(statusCode)) {
      if (transitioning.reservationHeld) {
        const released = await releaseInvoiceReservation(transitioning.invoiceId, transitioning.amount)
        if (released.modifiedCount !== 1) {
          await Payment.updateOne({ _id: payment._id, status: 'verifying' }, { $set: { status: 'pending' } })
          return res.status(409).send('Unable to release PayHere payment reservation')
        }
      }
      transitioning.status = 'rejected'
      transitioning.reservationHeld = false
      transitioning.rejectionReason = `PayHere checkout failed with status ${statusCode}`
      transitioning.verifiedAt = new Date()
      await transitioning.save()
      await notifyCustomer(transitioning.customerId, {
        type: 'payment.rejected',
        title: 'Card payment was not completed',
        message: `Your card payment for invoice ${transitioning.invoiceId} was not completed. You can try again.`,
        relatedType: 'payment',
        relatedId: transitioning._id
      })
      await audit({ user: { id: transitioning.submittedBy } }, 'payment.payhere_failed', 'payment', transitioning._id, {
        statusCode
      })
      return res.status(200).send('OK')
    }

    transitioning.status = 'pending'
    await transitioning.save()
    return res.status(200).send('OK')
  } catch (error) {
    console.error('PayHere notification error:', error)
    if (error.message === 'PayHere merchant credentials are not configured') {
      return res.status(503).send(error.message)
    }
    return res.status(500).send('Unable to process PayHere notification')
  }
}

const safeGatewayReference = value =>
  typeof value === 'string' && /^[a-zA-Z0-9._-]{1,100}$/.test(value) ? value : null

const createPayment = async (req, res) => {
  try {
    const {
      invoiceId,
      amount,
      paymentMethod,
      transactionReference,
      paymentDate,
      notes
    } = req.body
    const fullUpfrontPayment = parseFullUpfrontPayment(req.body.fullUpfrontPayment)
    if (fullUpfrontPayment === null) {
      return res.status(400).json({ success: false, message: 'Invalid full-upfront payment selection' })
    }
    if (fullUpfrontPayment && req.user.role !== 'customer') {
      return res.status(400).json({ success: false, message: 'Only customers may select full-upfront payment' })
    }

    if (
      (notes !== undefined && (typeof notes !== 'string' || notes.length > 1000)) ||
      (transactionReference !== undefined &&
        (typeof transactionReference !== 'string' || transactionReference.length > 100))
    ) {
      return res.status(400).json({ success: false, message: 'Payment notes or reference is invalid' })
    }

    if (!mongoose.isValidObjectId(invoiceId)) {
      return res.status(400).json({ success: false, message: 'Valid invoice ID is required' })
    }

    const invoice = await Invoice.findById(invoiceId)
    if (!invoice) {
      return res.status(404).json({ success: false, message: 'Invoice not found' })
    }
    if (!['issued', 'partially_paid', 'overdue'].includes(invoice.status)) {
      return res.status(400).json({ success: false, message: 'Payment is only allowed for issued invoices' })
    }

    let customer
    if (req.user.role === 'customer') {
      customer = await Customer.findOne({ userId: req.user.id })
    } else if (req.body.customerId) {
      if (!mongoose.isValidObjectId(req.body.customerId)) {
        return res.status(400).json({ success: false, message: 'Invalid customer ID' })
      }
      customer = await Customer.findById(req.body.customerId)
    }

    if (!customer || invoice.customerId.toString() !== customer._id.toString()) {
      return res.status(403).json({ success: false, message: 'Customer does not match invoice customer' })
    }

    const paymentAmount = Number(amount)
    const roundedCents = Math.round(paymentAmount * 100)
    if (!Number.isFinite(paymentAmount) || paymentAmount <= 0 ||
        !Number.isSafeInteger(roundedCents) ||
        Math.abs(paymentAmount * 100 - roundedCents) > 1e-7) {
      return res.status(400).json({ success: false, message: 'Payment amount must be positive with at most two decimal places' })
    }

    if (req.user.role === 'customer' && paymentMethod === 'card') {
      return res.status(400).json({ success: false, message: 'Card payments must use the hosted PayHere checkout' })
    }
    if (!['cash', 'bank_transfer'].includes(paymentMethod)) {
      return res.status(400).json({ success: false, message: 'Invalid payment method' })
    }
    if (req.user.role === 'customer' && paymentMethod !== 'bank_transfer') {
      return res.status(400).json({ success: false, message: 'Customers can submit bank transfers or use hosted PayHere card checkout' })
    }
    if (req.user.role === 'staff' && !['cash', 'bank_transfer'].includes(paymentMethod)) {
      return res.status(400).json({ success: false, message: 'Staff may record cash or bank transfer payments' })
    }
    if (req.user.role === 'customer' && paymentMethod === 'bank_transfer' &&
        (!req.file || !isValidReceipt(req.file))) {
      return res.status(400).json({ success: false, message: 'Bank transfers require a valid receipt file' })
    }
    if (req.file && !isValidReceipt(req.file)) {
      return res.status(400).json({ success: false, message: 'Receipt file content does not match its allowed file type' })
    }

    const totalCents = toCents(invoice.total)
    const paidCents = toCents(invoice.paidAmount)
    const paymentCents = roundedCents
    if (totalCents === null || paidCents === null || !Number.isSafeInteger(paymentCents)) {
      return res.status(400).json({ success: false, message: 'Invalid payment amount' })
    }
    const serviceCompleted = await isServiceRequestComplete(invoice)
    const availablePaymentCents = getAvailablePaymentCents(invoice, serviceCompleted, fullUpfrontPayment)
    if (availablePaymentCents === null) {
      return res.status(400).json({ success: false, message: 'Invoice payment totals are invalid' })
    }
    if (paymentCents > availablePaymentCents) {
      return res.status(400).json({
        success: false,
        message: serviceCompleted || fullUpfrontPayment
          ? 'Payment amount exceeds the available invoice balance'
          : 'Before the service request is completed, customer payments are limited to 50% of the invoice total'
      })
    }
    if (!isAllowedCustomerPaymentAmount(req.user.role, serviceCompleted, paymentCents, availablePaymentCents)) {
      return res.status(400).json({
        success: false,
        message: 'After the service request is completed, payment must cover the full available remaining balance'
      })
    }
    if (!serviceCompleted && fullUpfrontPayment && paymentCents !== availablePaymentCents) {
      return res.status(400).json({
        success: false,
        message: 'Full-upfront payment must cover the entire available invoice balance'
      })
    }
    const date = paymentDate ? new Date(paymentDate) : new Date()
    if (Number.isNaN(date.getTime()) || date.getTime() > Date.now()) {
      return res.status(400).json({ success: false, message: 'Invalid or future payment date' })
    }

    const reservedInvoice = await reserveInvoiceBalance(
      invoice,
      paymentCents,
      serviceCompleted
        ? null
        : fullUpfrontPayment
          ? totalCents
          : getHalfInvoiceLimitCents(totalCents)
    )
    if (!reservedInvoice) {
      return res.status(400).json({
        success: false,
        message: serviceCompleted || fullUpfrontPayment
          ? 'Payment amount exceeds the available invoice balance'
          : 'Before the service request is completed, customer payments are limited to 50% of the invoice total'
      })
    }

    let payment
    try {
      payment = await Payment.create({
      invoiceId: invoice._id,
      customerId: customer._id,
      recordedBy: req.user.id,
      submittedBy: req.user.id,
      amount: (paymentCents / 100).toFixed(2),
      paymentMethod,
      fullUpfrontPayment: !serviceCompleted && fullUpfrontPayment,
      transactionReference: req.user.role === 'staff' ? transactionReference?.trim() || null : null,
      paymentDate: date,
      notes: notes?.trim() || '',
      receipt: req.file ? {
        data: req.file.buffer,
        contentType: req.file.mimetype,
        fileName: req.file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 100)
      } : undefined,
      status: 'pending',
      reservationHeld: true
      })
    } catch (error) {
      await Invoice.updateOne(
        { _id: invoice._id },
        { $inc: { reservedAmount: mongoose.Types.Decimal128.fromString(`-${(paymentCents / 100).toFixed(2)}`) } }
      )
      throw error
    }

    await notifyRole('staff', {
      type: 'payment.submitted',
      title: 'Payment awaiting verification',
      message: `A ${paymentMethod.replace('_', ' ')} payment for invoice ${invoice.invoiceNumber} was submitted.`,
      relatedType: 'payment',
      relatedId: payment._id
    })
    await notifyRole('manager', {
      type: 'payment.submitted',
      title: 'Payment submitted',
      message: `A payment for invoice ${invoice.invoiceNumber} is awaiting verification.`,
      relatedType: 'payment',
      relatedId: payment._id
    })
    await notifyCustomer(customer._id, {
      type: 'payment.submitted',
      title: 'Payment submitted',
      message: `Your payment for invoice ${invoice.invoiceNumber} was submitted and is awaiting verification.`,
      relatedType: 'payment',
      relatedId: payment._id
    })
    await audit(req, 'payment.submitted', 'payment', payment._id, { amount: (paymentCents / 100).toFixed(2) })

    return res.status(201).json({
      success: true,
      message: 'Payment submitted for verification',
      payment
    })
  } catch (error) {
    console.error('Create payment error:', error)
    return res.status(500).json({ success: false, message: 'Failed to submit payment' })
  }
}

const verifyPayment = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid payment ID' })
    }
    if (req.body.notes !== undefined &&
        (typeof req.body.notes !== 'string' || req.body.notes.length > 1000)) {
      return res.status(400).json({ success: false, message: 'Verification notes must be 1,000 characters or fewer' })
    }

    const pendingPayment = await Payment.findById(req.params.id)
    if (!pendingPayment) {
      return res.status(404).json({ success: false, message: 'Payment not found' })
    }
    if (pendingPayment.status !== 'pending') {
      return res.status(400).json({ success: false, message: 'Only pending payments can be verified' })
    }
    if (pendingPayment.paymentGateway === 'payhere') {
      return res.status(400).json({ success: false, message: 'PayHere payments are verified automatically by the payment gateway' })
    }

    const invoice = await Invoice.findById(pendingPayment.invoiceId)
    if (!invoice || !['issued', 'partially_paid', 'overdue'].includes(invoice.status)) {
      return res.status(400).json({ success: false, message: 'Invoice is not available for payment verification' })
    }

    const paymentCents = toCents(pendingPayment.amount)
    if (paymentCents === null) {
      return res.status(400).json({ success: false, message: 'Invalid payment amount' })
    }
    const serviceCompleted = await isServiceRequestComplete(invoice)
    if (!serviceCompleted && !pendingPayment.fullUpfrontPayment) {
      const totalCents = toCents(invoice.total)
      const paidCents = toCents(invoice.paidAmount || 0)
      if (totalCents === null || paidCents === null ||
          paidCents + paymentCents > getHalfInvoiceLimitCents(totalCents)) {
        return res.status(400).json({
          success: false,
          message: 'The first 50% payment limit applies until the service request is completed'
        })
      }
    }

    const payment = await Payment.findOneAndUpdate(
      { _id: pendingPayment._id, status: 'pending' },
      { $set: { status: 'verifying' } },
      { new: true }
    )
    if (!payment) {
      return res.status(409).json({ success: false, message: 'Payment is already being reviewed' })
    }

    const amount = mongoose.Types.Decimal128.fromString((paymentCents / 100).toFixed(2))
    const zero = mongoose.Types.Decimal128.fromString('0.00')
    const now = new Date()
    const updatedInvoice = await Invoice.collection.findOneAndUpdate(
      {
        _id: invoice._id,
        status: { $in: ['issued', 'partially_paid', 'overdue'] },
        balance: { $gte: amount },
        ...(payment.reservationHeld
          ? { reservedAmount: { $gte: amount } }
          : {})
      },
      [
        {
          $set: {
            paidAmount: { $add: [{ $ifNull: ['$paidAmount', zero] }, amount] },
            balance: { $subtract: ['$balance', amount] },
            reservedAmount: {
              $subtract: [
                { $ifNull: ['$reservedAmount', zero] },
                payment.reservationHeld ? amount : zero
              ]
            }
          }
        },
        {
          $set: {
            status: {
              $cond: [
                { $eq: ['$balance', zero] },
                'paid',
                { $cond: [{ $lt: ['$dueDate', now] }, 'overdue', 'partially_paid'] }
              ]
            },
            paymentStatus: {
              $cond: [
                { $eq: ['$balance', zero] },
                'paid',
                { $cond: [{ $lt: ['$dueDate', now] }, 'overdue', 'partially_paid'] }
              ]
            }
          }
        }
      ],
      { returnDocument: 'after' }
    )

    if (!updatedInvoice) {
      await Payment.findOneAndUpdate(
        { _id: payment._id, status: 'verifying' },
        { $set: { status: 'pending' } }
      )
      return res.status(400).json({ success: false, message: 'Payment would exceed the current invoice balance' })
    }

    payment.status = 'verified'
    payment.reservationHeld = false
    payment.verifiedBy = req.user.id
    payment.verifiedAt = new Date()
    payment.verificationNotes = req.body.notes?.trim() || ''
    await payment.save()

    await notifyCustomer(payment.customerId, {
      type: 'payment.verified',
      title: 'Payment verified',
      message: `Your payment for invoice ${invoice.invoiceNumber} was verified. Outstanding balance: LKR ${Number(updatedInvoice.balance.toString()).toFixed(2)}.`,
      relatedType: 'payment',
      relatedId: payment._id
    })
    await notifyRole('manager', {
      type: 'payment.verified',
      title: 'Payment verified',
      message: `Payment ${payment._id} for invoice ${invoice.invoiceNumber} has been verified.`,
      relatedType: 'payment',
      relatedId: payment._id
    })
    await audit(req, 'payment.verified', 'payment', payment._id, {
      invoiceId: invoice._id,
      notes: payment.verificationNotes
    })

    return res.status(200).json({
      success: true,
      message: 'Payment verified successfully',
      payment,
      invoice: await Invoice.findById(invoice._id)
    })
  } catch (error) {
    console.error('Verify payment error:', error)
    return res.status(500).json({ success: false, message: 'Failed to verify payment' })
  }
}

const rejectPayment = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid payment ID' })
    }

    const pendingPayment = await Payment.findById(req.params.id)
    if (!pendingPayment) {
      return res.status(404).json({ success: false, message: 'Payment not found' })
    }
    if (pendingPayment.status !== 'pending') {
      return res.status(400).json({ success: false, message: 'Only pending payments can be rejected' })
    }
    if (pendingPayment.paymentGateway === 'payhere') {
      return res.status(400).json({ success: false, message: 'PayHere payments cannot be manually rejected' })
    }
    const reason = typeof req.body.reason === 'string' ? req.body.reason.trim() : ''
    if (!reason || reason.length > 1000 ||
        (req.body.notes !== undefined &&
          (typeof req.body.notes !== 'string' || req.body.notes.length > 1000))) {
      return res.status(400).json({ success: false, message: 'A payment rejection reason is required' })
    }

    const payment = await Payment.findOneAndUpdate(
      { _id: pendingPayment._id, status: 'pending' },
      { $set: { status: 'verifying' } },
      { new: true }
    )
    if (!payment) {
      return res.status(409).json({ success: false, message: 'Payment is already being reviewed' })
    }
    if (payment.reservationHeld) {
      const released = await Invoice.updateOne(
        { _id: payment.invoiceId, reservedAmount: { $gte: payment.amount } },
        { $inc: { reservedAmount: mongoose.Types.Decimal128.fromString(`-${payment.amount.toString()}`) } }
      )
      if (released.modifiedCount !== 1) {
        await Payment.findOneAndUpdate(
          { _id: payment._id, status: 'verifying' },
          { $set: { status: 'pending' } }
        )
        return res.status(409).json({ success: false, message: 'Unable to release payment balance reservation' })
      }
    }

    payment.status = 'rejected'
    payment.reservationHeld = false
    payment.verifiedBy = req.user.id
    payment.verifiedAt = new Date()
    payment.rejectionReason = reason
    payment.verificationNotes = req.body.notes?.trim() || ''
    await payment.save()

    await notifyCustomer(payment.customerId, {
      type: 'payment.rejected',
      title: 'Payment rejected',
      message: `Your payment for invoice ${payment.invoiceId} was rejected. Reason: ${payment.rejectionReason}`,
      relatedType: 'payment',
      relatedId: payment._id
    })
    await notifyRole('manager', {
      type: 'payment.rejected',
      title: 'Payment rejected',
      message: `Payment ${payment._id} was rejected.`,
      relatedType: 'payment',
      relatedId: payment._id
    })
    await audit(req, 'payment.rejected', 'payment', payment._id, {
      reason: payment.rejectionReason,
      notes: payment.verificationNotes
    })
    return res.status(200).json({ success: true, message: 'Payment rejected', payment })
  } catch (error) {
    console.error('Reject payment error:', error)
    return res.status(500).json({ success: false, message: 'Failed to reject payment' })
  }
}

const getPaymentReceipt = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid payment ID' })
    }
    const payment = await getAuthorizedPayment(req, res)
    if (!payment) return
    if (!payment.receipt?.data) {
      return res.status(404).json({ success: false, message: 'No receipt was uploaded for this payment' })
    }
    res.setHeader('Content-Type', payment.receipt.contentType)
    const fileName = (payment.receipt.fileName || 'payment-receipt')
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .slice(0, 100)
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`)
    return res.send(payment.receipt.data)
  } catch (error) {
    console.error('Get payment receipt error:', error)
    return res.status(500).json({ success: false, message: 'Failed to retrieve receipt' })
  }
}

const getPaymentReceiptPdf = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid payment ID' })
    }
    const payment = await getAuthorizedPayment(req, res)
    if (!payment) return
    res.setHeader('Content-Type', 'application/pdf')
    res.setHeader('Content-Disposition', `attachment; filename="payment-${payment._id}.pdf"`)
    const doc = createFinancialPdf()
    doc.pipe(res)
    addDocumentHeader(doc, {
      title: 'PAYMENT RECEIPT',
      customer: payment.customerId,
      fields: [
        { label: 'Receipt no.', value: payment._id.toString() },
        { label: 'Invoice no.', value: payment.invoiceId?.invoiceNumber || '—' },
        { label: 'Payment date', value: formatDate(payment.paymentDate) },
        { label: 'Status', value: payment.status.replace(/_/g, ' ') }
      ]
    })
    addTotals(doc, {
      totalLabel: 'Payment amount',
      totalValue: payment.amount
    })
    addTextBlock(doc, 'Payment details', [
      `Payment method: ${payment.paymentMethod.replace(/_/g, ' ')}`,
      `Transaction reference: ${payment.transactionReference || 'N/A'}`,
      `Verification status: ${payment.status.replace(/_/g, ' ')}`,
      payment.verifiedAt && `Verified at: ${new Date(payment.verifiedAt).toLocaleString('en-LK')}`,
      payment.rejectionReason && `Rejection reason: ${payment.rejectionReason}`
    ].filter(Boolean).join('\n'))
    doc.end()
  } catch (error) {
    console.error('Payment receipt PDF error:', error)
    return res.status(500).json({ success: false, message: 'Failed to generate payment receipt' })
  }
}

module.exports = {
  getPayments,
  getPaymentById,
  createPayment,
  createPayHereCheckout,
  handlePayHereNotification,
  verifyPayment,
  rejectPayment,
  getPaymentReceipt,
  getPaymentReceiptPdf,
  createPayHereHash,
  verifyPayHereSignature,
  getAvailablePaymentCents,
  isAllowedCustomerPaymentAmount
}
