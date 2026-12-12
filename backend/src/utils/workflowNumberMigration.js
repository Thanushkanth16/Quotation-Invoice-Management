const {
  formatWorkflowDocumentNumber,
  parseDocumentNumber
} = require('./documentNumber')

const referenceId = value => String(value?._id || value || '')

const sortByCreatedAt = (left, right) => {
  const dateOrder = new Date(left.createdAt || 0) - new Date(right.createdAt || 0)
  return dateOrder || referenceId(left._id).localeCompare(referenceId(right._id))
}

const planWorkflowNumbers = ({ requests, quotations, invoices }) => {
  const requestNumbers = new Map()
  const quotationNumbers = new Map()
  const usedRequestNumbers = new Set()
  const usedQuotationNumbers = new Set()
  const usedInvoiceNumbers = new Set()
  const requestPlan = []
  const quotationPlan = []
  const invoicePlan = []

  const allocate = (prefix, used, start = 1) => {
    for (let sequence = start; sequence <= 99999; sequence += 1) {
      const number = formatWorkflowDocumentNumber(prefix, sequence)
      if (!used.has(number)) {
        used.add(number)
        return number
      }
    }
    throw new RangeError(`The ${prefix} document number sequence has reached its 5-digit limit`)
  }

  for (const request of [...requests].sort(sortByCreatedAt)) {
    const parsed = parseDocumentNumber(request.requestNumber)
    if (parsed?.prefix === 'REQ' && !usedRequestNumbers.has(request.requestNumber)) {
      requestNumbers.set(referenceId(request._id), request.requestNumber)
      usedRequestNumbers.add(request.requestNumber)
      requestPlan.push({ record: request, number: request.requestNumber })
    }
  }
  for (const request of [...requests].sort(sortByCreatedAt)) {
    if (requestNumbers.has(referenceId(request._id))) continue
    const number = allocate('REQ', usedRequestNumbers)
    requestNumbers.set(referenceId(request._id), number)
    requestPlan.push({ record: request, number })
  }

  const linkedQuotations = []
  const standaloneQuotations = []
  for (const quotation of quotations) {
    const requestNumber = requestNumbers.get(referenceId(quotation.serviceRequestId))
    if (requestNumber) linkedQuotations.push({ quotation, requestNumber })
    else standaloneQuotations.push(quotation)
  }
  const quotationsByRequest = new Map()
  for (const linked of linkedQuotations) {
    const key = referenceId(linked.quotation.serviceRequestId)
    const group = quotationsByRequest.get(key) || []
    group.push(linked)
    quotationsByRequest.set(key, group)
  }
  for (const group of quotationsByRequest.values()) {
    group.sort((left, right) => sortByCreatedAt(left.quotation, right.quotation))
    const requestNumber = parseDocumentNumber(group[0].requestNumber)
    for (let index = 0; index < group.length; index += 1) {
      const number = formatWorkflowDocumentNumber('QUO', requestNumber.sequence, index + 1)
      if (usedQuotationNumbers.has(number)) {
        throw new Error(`Quotation number collision found while planning ${number}`)
      }
      usedQuotationNumbers.add(number)
      quotationNumbers.set(referenceId(group[index].quotation._id), number)
      quotationPlan.push({ record: group[index].quotation, number })
    }
  }

  const pendingStandaloneQuotations = []
  for (const quotation of standaloneQuotations.sort(sortByCreatedAt)) {
    const parsed = parseDocumentNumber(quotation.quotationNumber)
    if (parsed?.prefix === 'QUO' && !usedQuotationNumbers.has(quotation.quotationNumber)) {
      usedQuotationNumbers.add(quotation.quotationNumber)
      quotationNumbers.set(referenceId(quotation._id), quotation.quotationNumber)
      quotationPlan.push({ record: quotation, number: quotation.quotationNumber })
    } else {
      pendingStandaloneQuotations.push(quotation)
    }
  }
  for (const quotation of pendingStandaloneQuotations) {
    const number = allocate('QUO', usedQuotationNumbers)
    quotationNumbers.set(referenceId(quotation._id), number)
    quotationPlan.push({ record: quotation, number })
  }

  const linkedInvoices = []
  const standaloneInvoices = []
  for (const invoice of invoices) {
    const quotationNumber = quotationNumbers.get(referenceId(invoice.quotationId))
    if (quotationNumber) linkedInvoices.push({ invoice, quotationNumber })
    else standaloneInvoices.push(invoice)
  }
  for (const { invoice, quotationNumber } of linkedInvoices.sort((left, right) => (
    sortByCreatedAt(left.invoice, right.invoice)
  ))) {
    const quotation = parseDocumentNumber(quotationNumber)
    const number = formatWorkflowDocumentNumber('INV', quotation.sequence, quotation.revision)
    if (usedInvoiceNumbers.has(number)) {
      throw new Error(`Invoice number collision found while planning ${number}`)
    }
    usedInvoiceNumbers.add(number)
    invoicePlan.push({ record: invoice, number })
  }

  const pendingStandaloneInvoices = []
  for (const invoice of standaloneInvoices.sort(sortByCreatedAt)) {
    const parsed = parseDocumentNumber(invoice.invoiceNumber)
    if (parsed?.prefix === 'INV' && !usedInvoiceNumbers.has(invoice.invoiceNumber)) {
      usedInvoiceNumbers.add(invoice.invoiceNumber)
      invoicePlan.push({ record: invoice, number: invoice.invoiceNumber })
    } else {
      pendingStandaloneInvoices.push(invoice)
    }
  }
  for (const invoice of pendingStandaloneInvoices) {
    const number = allocate('INV', usedInvoiceNumbers)
    invoicePlan.push({ record: invoice, number })
  }

  const highestSequence = (plan, prefix) => plan.reduce((highest, item) => {
    const parsed = parseDocumentNumber(item.number)
    return parsed?.prefix === prefix ? Math.max(highest, parsed.sequence) : highest
  }, 0)

  return {
    requests: requestPlan,
    quotations: quotationPlan,
    invoices: invoicePlan,
    sequences: {
      REQ: highestSequence(requestPlan, 'REQ'),
      QUO: highestSequence(quotationPlan, 'QUO'),
      INV: highestSequence(invoicePlan, 'INV')
    }
  }
}

module.exports = { planWorkflowNumbers }
