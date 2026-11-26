import { App, Button, Upload } from 'antd'
import { ImagePlus, X } from 'lucide-react'
import { useState } from 'react'
import { api } from '@/services/api'

const MAX_MB = 2
const MAX_SIDE = 1200

/** Thu nhỏ ảnh ở trình duyệt (cạnh dài 1200px, JPEG 85%) để tải nhanh; ảnh nhỏ hơn giữ nguyên kích thước. */
function shrink(file) {
  return new Promise((ok, fail) => {
    const img = new Image()
    img.onload = () => {
      const k = Math.min(1, MAX_SIDE / Math.max(img.width, img.height))
      const c = Object.assign(document.createElement('canvas'), { width: Math.round(img.width * k), height: Math.round(img.height * k) })
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
      URL.revokeObjectURL(img.src)
      c.toBlob((b) => (b ? ok(new File([b], 'anh.jpg', { type: 'image/jpeg' })) : fail(new Error('Không đọc được ảnh'))), 'image/jpeg', 0.85)
    }
    img.onerror = () => fail(new Error('Không đọc được ảnh'))
    img.src = URL.createObjectURL(file)
  })
}

/** Ô chọn ảnh món, dùng trong Form.Item (value là đường dẫn ảnh). Ảnh được tải lên máy chủ ngay khi chọn. */
export default function ImageInput({ value, onChange }) {
  const { message } = App.useApp()
  const [busy, setBusy] = useState(false)
  const pick = (file) => {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) message.error('Chỉ nhận ảnh jpg, png, webp')
    else if (file.size > MAX_MB * 1024 * 1024) message.error(`Ảnh tối đa ${MAX_MB} MB`)
    else {
      setBusy(true)
      shrink(file).then(api.uploadImage).then((r) => onChange(r.url), (e) => message.error(e.message)).finally(() => setBusy(false))
    }
    return false // tự tải bằng api.uploadImage, không dùng cơ chế upload của antd
  }
  return (
    <div className="row-gap">
      {value && <img src={value} alt="Ảnh món" width={72} height={72} className="thumb" style={{ objectFit: 'cover' }} />}
      <Upload accept="image/jpeg,image/png,image/webp" showUploadList={false} beforeUpload={pick} disabled={busy}>
        <Button icon={<ImagePlus size={16} />} loading={busy}>{value ? 'Đổi ảnh' : 'Chọn ảnh'}</Button>
      </Upload>
      {value && <Button type="text" aria-label="Bỏ ảnh" icon={<X size={16} />} onClick={() => onChange('')} />}
      <span className="muted">jpg, png, webp, tối đa {MAX_MB} MB</span>
    </div>
  )
}
