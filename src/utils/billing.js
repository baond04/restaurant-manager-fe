/** Giảm giá của voucher trên tạm tính; 0 nếu không đủ điều kiện. */
export function voucherDiscount(voucher, subtotal, now = new Date()) {
  if (!voucher || !voucher.isActive) return 0
  if (new Date(voucher.startAt) > now || new Date(voucher.endAt) < now) return 0
  if (voucher.usageLimit && voucher.usedCount >= voucher.usageLimit) return 0
  if (subtotal < (voucher.minOrderAmount || 0)) return 0
  const raw = voucher.type === 'PERCENT' ? Math.round((subtotal * voucher.value) / 100) : voucher.value
  return Math.min(raw, voucher.maxDiscount || raw, subtotal)
}

/**
 * Tính hóa đơn. lines: [{ qty, unitPrice, status }]; area: { serviceFeePercent, minSpend }.
 * Thứ tự: tạm tính → phụ thu khu vực → bù mức chi tối thiểu → voucher (giữ nguyên giá món, không cộng VAT).
 */
export function calcBill({ lines, area, voucher, now }) {
  const subtotal = lines.filter((l) => l.status !== 'CANCELLED').reduce((s, l) => s + l.qty * l.unitPrice, 0)
  const serviceFee = Math.round((subtotal * (area?.serviceFeePercent || 0)) / 100)
  const minSpendTopUp = Math.max(0, (area?.minSpend || 0) - subtotal)
  const discount = voucherDiscount(voucher, subtotal, now)
  const total = subtotal + serviceFee + minSpendTopUp - discount
  return { subtotal, serviceFee, minSpendTopUp, discount, tax: 0, total }
}
