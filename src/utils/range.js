/** Khoảng ngày [đầu ngày bắt đầu, đầu ngày sau ngày kết thúc) để gửi máy chủ; range null thì không lọc. */
export const dayRange = (range) => (range?.[0] && range?.[1] ? { from: range[0].startOf('day'), to: range[1].add(1, 'day').startOf('day') } : {})
