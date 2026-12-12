const test = require('node:test')
const assert = require('node:assert/strict')
const {
  formatDocumentNumber,
  formatWorkflowDocumentNumber,
  parseDocumentNumber
} = require('../src/utils/documentNumber')

test('document numbers retain their prefix and use exactly five sequence digits', () => {
  assert.equal(formatDocumentNumber('REQ', 1), 'REQ-00001')
  assert.equal(formatDocumentNumber('QUO', 42), 'QUO-00042')
  assert.equal(formatDocumentNumber('INV', 99999), 'INV-99999')
})

test('document number formatting rejects unsupported prefixes and out-of-range sequences', () => {
  assert.throws(() => formatDocumentNumber('PAY', 1), /Unsupported document number prefix/)
  assert.throws(() => formatDocumentNumber('INV', 0), /between 1 and 99999/)
  assert.throws(() => formatDocumentNumber('INV', 100000), /between 1 and 99999/)
})

test('workflow document numbers preserve a shared sequence and quotation revision', () => {
  assert.equal(formatWorkflowDocumentNumber('REQ', 12), 'REQ-00012')
  assert.equal(formatWorkflowDocumentNumber('QUO', 12), 'QUO-00012')
  assert.equal(formatWorkflowDocumentNumber('INV', 12, 2), 'INV-00012-R02')
  assert.deepEqual(parseDocumentNumber('QUO-00012-R02'), {
    prefix: 'QUO',
    sequence: 12,
    revision: 2
  })
  assert.equal(parseDocumentNumber('REQ-2026-001'), null)
  assert.throws(() => formatWorkflowDocumentNumber('INV', 12, 0), /revision must be between/)
})
