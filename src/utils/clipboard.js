import { toast } from 'sonner'

/** Sao chép văn bản vào clipboard và hiển thị thông báo ngắn gọn. */
export async function copyText(text, label) {
  try {
    await navigator.clipboard.writeText(text)
    toast.success(`Đã sao chép ${label}`)
  } catch {
    toast.error('Trình duyệt chưa cấp quyền sao chép')
  }
}

