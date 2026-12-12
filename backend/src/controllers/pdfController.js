const mongoose = require('mongoose')
const Quotation = require('../models/Quotation')
const Invoice = require('../models/Invoice')
const Customer = require('../models/Customer')
const ServiceRequest = require('../models/ServiceRequest')
const {
  addDocumentHeader,
  addItemsTable,
  addTextBlock,
  addTotals,
  createFinancialPdf,
  formatDate,
  money
} = require('../utils/financialPdf')

const formatStatus = value => String(value || 'unknown')
  .replace(/_/g, ' ')
  .replace(/\b\w/g, character => character.toUpperCase())

const getQuotationPdf = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid quotation ID' })
    }
    const quotation = await Quotation.findById(req.params.id)
      .populate('customerId', 'name email address')
    if (!quotation) return res.status(404).json({ success: false, message: 'Quotation not found' })
    if (req.user.role === 'customer' && quotation.status === 'draft') {
      return res.status(404).json({ success: false, message: 'Quotation not found' })
    }
    if (req.user.role === 'customer') {
      const customer = await Customer.findOne({ userId: req.user.id })
      if (!customer || quotation.customerId._id.toString() !== customer._id.toString()) {
        return res.status(403).json({ success: false, message: 'You are not authorized to view this quotation' })
      }
    }

    const request = quotation.serviceRequestId
      ? await ServiceRequest.findById(quotation.serviceRequestId)
      : null
    res.setHeader('Content-Type', 'application/pdf')
    res.setHeader('Content-Disposition', `inline; filename="${quotation.quotationNumber}.pdf"`)
    const doc = createFinancialPdf()
    doc.pipe(res)
    addDocumentHeader(doc, {
      title: 'QUOTATION',
      customer: quotation.customerId,
      fields: [
        { label: 'Quotation no.', value: quotation.quotationNumber },
        { label: 'Issued date', value: formatDate(quotation.createdAt) },
        { label: 'Valid until', value: formatDate(quotation.validUntil) },
        { label: 'Status', value: formatStatus(quotation.status) },
        { label: 'Manager approval', value: formatStatus(quotation.managerApproval) }
      ]
    })

    if (request) {
      addTextBlock(
        doc,
        'Service request',
        [
          `${request.requestNumber} - ${request.serviceName}`,
          `Quantity requested: ${request.quantity}`,
          request.description && `Description: ${request.description}`,
          request.detailedRequirements && `Requirements: ${request.detailedRequirements}`,
          request.additionalNotes && `Additional notes: ${request.additionalNotes}`
        ].filter(Boolean).join('\n')
      )
    }
    addItemsTable(doc, quotation.items)
    addTotals(doc, {
      rows: [
        { label: 'Subtotal', value: quotation.subtotal },
        { label: 'Additional charges', value: quotation.additionalCharges },
        { label: `Discount (${money(quotation.discountRate)}%)`, value: quotation.discountAmount },
        { label: `Tax (${money(quotation.taxRate)}%)`, value: quotation.taxAmount }
      ],
      totalLabel: 'Quotation total',
      totalValue: quotation.total
    })
    addTextBlock(doc, 'Delivery time', quotation.deliveryTime)
    addTextBlock(doc, 'Payment terms', quotation.paymentTerms)
    doc.end()
  } catch (error) {
    console.error('Quotation PDF error:', error)
    return res.status(500).json({ success: false, message: 'Failed to generate quotation PDF' })
  }
}

const getInvoicePdf = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid invoice ID' })
    }
    const invoice = await Invoice.findById(req.params.id)
      .populate('customerId', 'name email address')
    if (!invoice) return res.status(404).json({ success: false, message: 'Invoice not found' })
    if (req.user.role === 'staff' && invoice.status === 'draft') {
      return res.status(404).json({ success: false, message: 'Invoice not found' })
    }
    if (req.user.role === 'customer') {
      const customer = await Customer.findOne({ userId: req.user.id })
      if (!customer || invoice.customerId._id.toString() !== customer._id.toString()) {
        return res.status(403).json({ success: false, message: 'You are not authorized to view this invoice' })
      }
      if (invoice.status === 'draft') {
        return res.status(404).json({ success: false, message: 'Invoice not found' })
      }
    }

    res.setHeader('Content-Type', 'application/pdf')
    res.setHeader('Content-Disposition', `inline; filename="${invoice.invoiceNumber}.pdf"`)
    const doc = createFinancialPdf()
    doc.pipe(res)
    addDocumentHeader(doc, {
      title: 'INVOICE',
      customer: invoice.customerId,
      fields: [
        { label: 'Invoice no.', value: invoice.invoiceNumber },
        { label: 'Invoice date', value: formatDate(invoice.invoiceDate || invoice.createdAt) },
        { label: 'Due date', value: formatDate(invoice.dueDate) },
        { label: 'Status', value: formatStatus(invoice.paymentStatus || invoice.status) }
      ]
    })
    addItemsTable(doc, invoice.items)
    addTotals(doc, {
      rows: [
        { label: 'Subtotal', value: invoice.subtotal },
        { label: 'Additional charges', value: invoice.additionalCharges },
        { label: `Discount (${money(invoice.discountRate)}%)`, value: invoice.discountAmount },
        { label: `Tax (${money(invoice.taxRate)}%)`, value: invoice.taxAmount },
        { label: 'Paid amount', value: invoice.paidAmount },
        { label: 'Outstanding balance', value: invoice.balance }
      ],
      totalLabel: 'Invoice total',
      totalValue: invoice.total
    })
    addTextBlock(doc, 'Payment details', invoice.paymentDetails)
    doc.end()
  } catch (error) {
    console.error('Invoice PDF error:', error)
    return res.status(500).json({ success: false, message: 'Failed to generate invoice PDF' })
  }
}

module.exports = { getQuotationPdf, getInvoicePdf }
