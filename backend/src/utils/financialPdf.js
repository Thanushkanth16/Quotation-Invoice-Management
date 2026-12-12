const PDFDocument = require('pdfkit')

const colors = {
  accent: '#3269C6',
  accentDark: '#244F9C',
  ink: '#1C2A42',
  muted: '#64748B',
  border: '#DCE5F0',
  surface: '#F5F8FC',
  white: '#FFFFFF'
}

const money = value => Number(value?.$numberDecimal ?? value?.toString?.() ?? value ?? 0)
  .toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

const formatDate = value => value ? new Date(value).toLocaleDateString('en-LK') : '—'

const contentBounds = doc => ({
  left: doc.page.margins.left,
  width: doc.page.width - doc.page.margins.left - doc.page.margins.right,
  bottom: doc.page.height - doc.page.margins.bottom - 38
})

const drawFooter = doc => {
  const { left, width } = contentBounds(doc)
  const original = { x: doc.x, y: doc.y }
  const y = doc.page.height - doc.page.margins.bottom - 18
  doc.save()
  doc.moveTo(left, y - 9).lineTo(left + width, y - 9).lineWidth(0.6).strokeColor(colors.border).stroke()
  doc.font('Helvetica').fontSize(8).fillColor(colors.muted)
    .text('Q&I Workspace  |  Quotation and Invoice Management', left, y, { width, lineBreak: false })
  doc.restore()
  doc.x = original.x
  doc.y = original.y
}

const createFinancialPdf = () => {
  const doc = new PDFDocument({ size: 'A4', margin: 48 })
  doc.on('pageAdded', () => drawFooter(doc))
  drawFooter(doc)
  return doc
}

const addDocumentHeader = (doc, { title, customer, fields = [] }) => {
  const { left, width } = contentBounds(doc)
  const topHeight = 10
  doc.save()
  doc.rect(0, 0, doc.page.width, topHeight).fill(colors.accent)
  doc.font('Helvetica-Bold').fontSize(10).fillColor(colors.accentDark)
    .text('Q&I WORKSPACE', left, 31, { lineBreak: false })
  doc.font('Helvetica-Bold').fontSize(22).fillColor(colors.ink)
    .text(title, left, 51, { lineBreak: false })
  doc.font('Helvetica').fontSize(9).fillColor(colors.muted)
    .text('Quotation and Invoice Management', left, 79, { lineBreak: false })
  doc.restore()

  const cardTop = 108
  const padding = 13
  const leftWidth = width * 0.53 - padding * 2
  const rightWidth = width - width * 0.53 - padding * 2
  const rightX = left + width * 0.53 + padding
  const customerLines = [customer?.name || 'Customer', customer?.email, customer?.address]
    .filter(Boolean)
  let customerTextHeight = 0
  doc.font('Helvetica').fontSize(9)
  for (const line of customerLines) {
    customerTextHeight += doc.heightOfString(String(line), { width: leftWidth, fontSize: 9, lineGap: 1 }) + 2
  }
  const fieldsHeight = fields.length * 15
  const cardHeight = Math.max(70, 38 + customerTextHeight, 34 + fieldsHeight)

  doc.save()
  doc.roundedRect(left, cardTop, width, cardHeight, 9).fill(colors.surface)
  doc.font('Helvetica-Bold').fontSize(8).fillColor(colors.accentDark)
    .text('BILL TO', left + padding, cardTop + 12, { lineBreak: false })
  let customerY = cardTop + 27
  customerLines.forEach((line, index) => {
    doc.font(index === 0 ? 'Helvetica-Bold' : 'Helvetica')
      .fontSize(index === 0 ? 10 : 9)
      .fillColor(index === 0 ? colors.ink : colors.muted)
      .text(String(line), left + padding, customerY, { width: leftWidth, lineGap: 1 })
    customerY += doc.heightOfString(String(line), {
      width: leftWidth,
      font: index === 0 ? 'Helvetica-Bold' : 'Helvetica',
      fontSize: index === 0 ? 10 : 9,
      lineGap: 1
    }) + 2
  })

  let fieldY = cardTop + 12
  for (const field of fields) {
    doc.font('Helvetica').fontSize(8).fillColor(colors.muted)
      .text(field.label, rightX, fieldY, { width: rightWidth * 0.48, lineBreak: false })
    doc.font('Helvetica-Bold').fontSize(8).fillColor(colors.ink)
      .text(String(field.value ?? '—'), rightX + rightWidth * 0.48, fieldY, {
        width: rightWidth * 0.52,
        align: 'right',
        lineBreak: false,
        ellipsis: true
      })
    fieldY += 15
  }
  doc.restore()
  doc.y = cardTop + cardHeight + 20
  return doc.y
}

const ensurePageSpace = (doc, height) => {
  const { bottom } = contentBounds(doc)
  if (doc.y + height <= bottom) return false
  doc.addPage()
  doc.y = doc.page.margins.top + 16
  return true
}

const addItemsTable = (doc, items = []) => {
  const { left, width } = contentBounds(doc)
  const columns = [
    { label: 'SERVICE / DESCRIPTION', width: width * 0.49, align: 'left' },
    { label: 'QTY', width: width * 0.10, align: 'right' },
    { label: 'UNIT PRICE', width: width * 0.18, align: 'right' },
    { label: 'AMOUNT', width: width * 0.23, align: 'right' }
  ]
  const drawTableHeader = () => {
    const y = doc.y
    doc.save()
    doc.roundedRect(left, y, width, 25, 5).fill(colors.accent)
    let x = left + 9
    for (const column of columns) {
      doc.font('Helvetica-Bold').fontSize(7.5).fillColor(colors.white)
        .text(column.label, x, y + 8, {
          width: column.width - 14,
          align: column.align,
          lineBreak: false
        })
      x += column.width
    }
    doc.restore()
    doc.y = y + 25
  }

  doc.font('Helvetica-Bold').fontSize(13).fillColor(colors.ink)
  ensurePageSpace(doc, 48)
  doc.text('Service breakdown', left, doc.y, { lineBreak: false })
  doc.y += 21
  drawTableHeader()

  items.forEach((item, index) => {
    const description = String(item.description || 'Service')
    doc.font('Helvetica').fontSize(9)
    const descriptionHeight = doc.heightOfString(description, {
      width: columns[0].width - 18,
      fontSize: 9,
      lineGap: 2
    })
    const rowHeight = Math.max(30, descriptionHeight + 14)
    if (ensurePageSpace(doc, rowHeight + 25)) drawTableHeader()

    const y = doc.y
    if (index % 2 === 0) {
      doc.save()
      doc.rect(left, y, width, rowHeight).fill('#F8FAFD')
      doc.restore()
    }
    let x = left + 9
    doc.font('Helvetica').fontSize(9).fillColor(colors.ink)
      .text(description, x, y + 7, { width: columns[0].width - 18, lineGap: 2 })
    x += columns[0].width
    doc.fillColor(colors.ink).text(String(item.quantity ?? 0), x, y + 7, {
      width: columns[1].width - 14,
      align: 'right',
      lineBreak: false
    })
    x += columns[1].width
    doc.text(`LKR ${money(item.unitPrice)}`, x, y + 7, {
      width: columns[2].width - 14,
      align: 'right',
      lineBreak: false
    })
    x += columns[2].width
    doc.font('Helvetica-Bold').text(`LKR ${money(item.amount)}`, x, y + 7, {
      width: columns[3].width - 14,
      align: 'right',
      lineBreak: false
    })
    doc.save()
    doc.moveTo(left, y + rowHeight).lineTo(left + width, y + rowHeight)
      .lineWidth(0.5).strokeColor(colors.border).stroke()
    doc.restore()
    doc.y = y + rowHeight
  })
  return doc.y
}

const addTotals = (doc, { rows = [], totalLabel = 'Total', totalValue }) => {
  const { left, width } = contentBounds(doc)
  const blockWidth = Math.min(260, width * 0.58)
  const blockLeft = left + width - blockWidth
  const blockHeight = rows.length * 19 + 34
  ensurePageSpace(doc, blockHeight + 10)
  let y = doc.y + 10
  for (const row of rows) {
    doc.font('Helvetica').fontSize(9).fillColor(colors.muted)
      .text(row.label, blockLeft, y, { width: blockWidth * 0.58, lineBreak: false })
    doc.font('Helvetica-Bold').fontSize(9).fillColor(colors.ink)
      .text(`LKR ${money(row.value)}`, blockLeft + blockWidth * 0.58, y, {
        width: blockWidth * 0.42,
        align: 'right',
        lineBreak: false
      })
    y += 19
  }
  doc.save()
  doc.roundedRect(blockLeft, y + 3, blockWidth, 31, 6).fill(colors.accentDark)
  doc.font('Helvetica-Bold').fontSize(10).fillColor(colors.white)
    .text(totalLabel, blockLeft + 10, y + 12, { width: blockWidth * 0.55, lineBreak: false })
    .text(`LKR ${money(totalValue)}`, blockLeft + blockWidth * 0.55, y + 12, {
      width: blockWidth * 0.45 - 10,
      align: 'right',
      lineBreak: false
    })
  doc.restore()
  doc.y = y + 45
}

const addTextBlock = (doc, label, value) => {
  if (!value) return
  const { left, width } = contentBounds(doc)
  const text = String(value)
  doc.font('Helvetica').fontSize(9)
  const textHeight = doc.heightOfString(text, { width: width - 24, fontSize: 9, lineGap: 2 })
  const blockHeight = textHeight + 35
  ensurePageSpace(doc, blockHeight + 8)
  const y = doc.y + 8
  doc.save()
  doc.roundedRect(left, y, width, blockHeight, 7).fill(colors.surface)
  doc.font('Helvetica-Bold').fontSize(8).fillColor(colors.accentDark)
    .text(label.toUpperCase(), left + 12, y + 9, { lineBreak: false })
  doc.font('Helvetica').fontSize(9).fillColor(colors.ink)
    .text(text, left + 12, y + 22, { width: width - 24, lineGap: 2 })
  doc.restore()
  doc.y = y + blockHeight + 7
}

module.exports = {
  addDocumentHeader,
  addItemsTable,
  addTextBlock,
  addTotals,
  createFinancialPdf,
  formatDate,
  money
}
