import { useQuery } from '@tanstack/react-query'
import { Printer } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { useParams } from 'react-router'
import { PageLoader } from '@/components/data/EmptyState'
import { PAY_METHOD } from '@/constants'
import { api } from '@/services/api'
import { fmtDateTime, money } from '@/utils/format'

/**
 * Hóa đơn tự sinh sau khi thanh toán, khổ in nhiệt 80 mm. "In / Lưu PDF" dùng hộp thoại in của trình duyệt (chọn "Lưu thành PDF").
 * /invoice/:token: tra cứu bằng mã in trên hóa đơn, không cần đăng nhập. Trong trang khác thì nhúng <Invoice data={...} />.
 */
export default function InvoicePage() {
  const { token } = useParams()
  const q = useQuery({ queryKey: ['invoice', token], queryFn: () => api.invoiceByToken(token), retry: false })
  if (q.isLoading) return <PageLoader />
  if (!q.data) return <p style={{ padding: 24, textAlign: 'center' }}>Không tìm thấy hóa đơn.</p>
  return <div style={{ background: '#f5f5f5', minHeight: '100dvh', padding: '24px 12px' }}><Invoice data={q.data} /></div>
}

export function Invoice({ data: i }) {
  const link = `${window.location.origin}/invoice/${i.lookupToken}`
  const rows = [['Tạm tính', i.subtotal], ['Phụ thu khu vực', i.serviceFee], ['Bù mức chi tối thiểu', i.minSpendTopUp], ['Voucher', -i.discount],
    [`Dùng ${i.pointsUsed} điểm`, -i.pointsAmount], ['VAT 8%', i.tax]].filter(([, v]) => v)
  return (
    <div className="invoice-80">
      <div className="bill-print invoice-paper">
        <div style={{ textAlign: 'center' }}>
          <b style={{ fontSize: 15 }}>{i.restaurantName}</b>
          <div>{i.address}</div>
          <div>ĐT {i.phone} · MST {i.taxCode}</div>
          <div style={{ margin: '8px 0 2px', fontSize: 14, fontWeight: 700 }}>HÓA ĐƠN THANH TOÁN</div>
          <div>Số: <b>{i.billNo}</b></div>
          {i.status === 'VOID' && <div style={{ fontWeight: 700, color: '#cf1322' }}>ĐÃ HỦY{i.voidReason ? `: ${i.voidReason}` : ''}</div>}
        </div>
        <hr />
        <div>Bàn: {i.tableCode}{i.areaName ? ` · ${i.areaName}` : ''} · {i.guestCount} khách</div>
        <div>Vào: {fmtDateTime(i.openedAt)}</div>
        <div>Ra: {fmtDateTime(i.paidAt)}</div>
        <div>Thu ngân: {i.cashierName}</div>
        {i.customerName && <div>Khách: {i.customerName}</div>}
        <hr />
        <table>
          <thead><tr><th style={{ textAlign: 'left' }}>Món</th><th>SL</th><th style={{ textAlign: 'right' }}>T.tiền</th></tr></thead>
          <tbody>
            {i.lines.map((l, k) => (
              <tr key={k}><td>{l.name}<div className="muted">{money(l.unitPrice)}</div></td><td style={{ textAlign: 'center' }}>{l.qty}</td><td style={{ textAlign: 'right' }}>{money(l.amount)}</td></tr>
            ))}
          </tbody>
        </table>
        <hr />
        {rows.map(([label, v]) => <div key={label} className="row-between"><span>{label}</span><span>{money(v)}</span></div>)}
        <div className="row-between" style={{ fontSize: 15, fontWeight: 700, marginTop: 4 }}><span>TỔNG CỘNG</span><span>{money(i.total)}</span></div>
        <div className="row-between"><span>Thanh toán</span><span>{PAY_METHOD[i.method]}</span></div>
        {i.pointsEarned > 0 && <div className="row-between"><span>Điểm tích lũy</span><span>+{i.pointsEarned}</span></div>}
        <hr />
        <div style={{ textAlign: 'center' }}>
          <QRCodeSVG value={link} size={96} />
          <div className="muted">Quét để xem lại hóa đơn</div>
          <div style={{ marginTop: 6 }}>Cảm ơn quý khách, hẹn gặp lại!</div>
        </div>
      </div>
      <button type="button" className="no-print invoice-print-btn" onClick={() => window.print()}><Printer size={16} aria-hidden="true" /> In / Lưu PDF</button>
    </div>
  )
}
