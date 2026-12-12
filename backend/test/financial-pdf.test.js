const test = require('node:test')
const assert = require('node:assert/strict')
const {
  addDocumentHeader,
  addItemsTable,
  addTextBlock,
  addTotals,
  createFinancialPdf
} = require('../src/utils/financialPdf')

test('financial PDF layout wraps long descriptions and creates additional pages safely', async () => {
  const doc = createFinancialPdf()
  const output = new Promise((resolve, reject) => {
    const chunks = []
    doc.on('data', chunk => chunks.push(chunk))
    doc.on('end', () => resolve(Buffer.concat(chunks)))
    doc.on('error', reject)
  })

  addDocumentHeader(doc, {
    title: 'INVOICE',
    customer: {
      name: 'Customer with a name long enough to wrap across the customer panel',
      email: 'customer@example.com',
      address: 'A long business address that should wrap without overlapping document details.'
    },
    fields: [
      { label: 'Invoice no.', value: 'INV-2026-001' },
      { label: 'Invoice date', value: '11/12/2026' },
      { label: 'Due date', value: '31/12/2026' },
      { label: 'Status', value: 'Partially paid' }
    ]
  })
  addItemsTable(doc, Array.from({ length: 40 }, (_, index) => ({
    description: `Service line ${index + 1} with a longer description that wraps cleanly in its own column.`,
    quantity: index + 1,
    unitPrice: '1250.00',
    amount: String((index + 1) * 1250)
  })))
  addTotals(doc, {
    rows: [
      { label: 'Subtotal', value: '125000.00' },
      { label: 'Paid amount', value: '25000.00' },
      { label: 'Outstanding balance', value: '100000.00' }
    ],
    totalLabel: 'Invoice total',
    totalValue: '125000.00'
  })
  addTextBlock(doc, 'Payment details', 'Bank transfer details and payment instructions.')
  doc.end()

  const pdf = await output
  assert.equal(pdf.subarray(0, 5).toString(), '%PDF-')
  assert.ok((pdf.toString('latin1').match(/\/Type \/Page\b/g) || []).length > 1)
})
