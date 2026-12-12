export function isValidMoney(value, allowZero = true) {
  if (value === '' || value === null || value === undefined) return false
  const amount = Number(value)
  const cents = Math.round(amount * 100)
  return Number.isFinite(amount) &&
    (allowZero ? amount >= 0 : amount > 0) &&
    Number.isSafeInteger(cents) &&
    Math.abs(amount * 100 - cents) < 1e-7
}

export function isValidRate(value) {
  const rate = Number(value)
  return Number.isFinite(rate) &&
    rate >= 0 &&
    rate <= 100 &&
    Math.abs(rate * 100 - Math.round(rate * 100)) < 1e-7
}

export function isValidQuantity(value) {
  const quantity = Number(value)
  return Number.isSafeInteger(quantity) && quantity > 0
}
