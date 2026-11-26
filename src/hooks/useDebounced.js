import { useEffect, useState } from 'react'

/** Giá trị trễ ms mili giây sau lần đổi cuối: ô tìm kiếm không gọi máy chủ ở mỗi phím gõ. */
export function useDebounced(value, ms = 300) {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}
