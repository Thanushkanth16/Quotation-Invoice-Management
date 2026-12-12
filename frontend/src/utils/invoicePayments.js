const amountValue = value => Number(value?.$numberDecimal ?? value ?? 0)
const amountCents = value => Math.round(amountValue(value) * 100)

export const getBalance = invoice => Math.max(
  0,
  amountValue(invoice.balance ?? amountValue(invoice.total) - amountValue(invoice.paidAmount))
)

export const getAvailableBalance = invoice => Math.max(
  0,
  amountCents(invoice.balance ?? amountValue(invoice.total) - amountValue(invoice.paidAmount)) -
    amountCents(invoice.reservedAmount)
) / 100

export const isServiceCompleted = invoice => {
  const serviceRequest = invoice.quotationId?.serviceRequestId
  return !serviceRequest || serviceRequest.status === 'completed'
}

export const hasPartialPayment = invoice =>
  amountValue(invoice.paidAmount) > 0 && getBalance(invoice) > 0

export const getAvailablePaymentAmount = invoice => {
  const availableBalanceCents = amountCents(getAvailableBalance(invoice))
  if (isServiceCompleted(invoice)) return availableBalanceCents / 100

  const upfrontLimitCents = Math.round(amountCents(invoice.total) / 2)
  const usedUpfrontCents = amountCents(invoice.paidAmount) + amountCents(invoice.reservedAmount)
  return Math.min(
    availableBalanceCents,
    Math.max(0, upfrontLimitCents - usedUpfrontCents)
  ) / 100
}

export const getHalfPaymentAmount = invoice => {
  const availableBalanceCents = amountCents(getAvailableBalance(invoice))
  if (isServiceCompleted(invoice)) return Math.round(availableBalanceCents / 2) / 100

  const upfrontLimitCents = Math.round(amountCents(invoice.total) / 2)
  const usedUpfrontCents = amountCents(invoice.paidAmount) + amountCents(invoice.reservedAmount)
  return Math.min(
    availableBalanceCents,
    Math.max(0, upfrontLimitCents - usedUpfrontCents)
  ) / 100
}
