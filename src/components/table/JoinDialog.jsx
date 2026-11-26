import { Dialog, DialogContent } from '@/components/ui/dialog'
import { JoinPanel } from '@/components/table/JoinPanel'

/** Hộp "Vào bàn" ở đầu trang: nhập tên bàn, chờ nhân viên xác nhận (không gửi kèm giỏ; gửi giỏ ở trang Giỏ món). */
export default function JoinDialog({ open, onOpenChange }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Vào bàn" description="Chọn bàn bạn đang ngồi (tên bàn in trên bàn)." className="max-w-md font-sans">
        <JoinPanel onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  )
}
