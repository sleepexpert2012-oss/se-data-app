const vn = new Intl.NumberFormat('vi-VN')

/** Số tiền đồng. Trống thì trả về null để chỗ gọi hiện dấu gạch, không hiện "0". */
export const tien = (v: number | null | undefined): string | null =>
  v === null || v === undefined || v === 0 ? null : vn.format(Math.round(v))

export const so = (v: number | null | undefined): string | null =>
  v === null || v === undefined ? null : vn.format(v)

/**
 * Số tiền rút gọn, dùng cho thẻ tóm tắt.
 *
 * Thẻ chỉ số rộng chừng 160px mà số nguyên đồng có tới 13 chữ số — nhét vào là
 * vỡ dòng, và người đọc cũng không đếm được ngần ấy chữ số. Bảng bên dưới vẫn
 * giữ số đầy đủ cho ai cần đối chiếu.
 */
export function tienGon(v: number | null | undefined): { so: string; donVi: string } | null {
  if (v === null || v === undefined || v === 0) return null
  const am = v < 0 ? '−' : ''
  const a = Math.abs(v)
  const lam = (chia: number, le: number, dv: string) => ({
    so: am + (a / chia).toLocaleString('vi-VN', { maximumFractionDigits: le }),
    donVi: dv,
  })
  if (a >= 1e9) return lam(1e9, 2, 'tỷ đồng')
  if (a >= 1e6) return lam(1e6, 1, 'triệu đồng')
  return { so: am + vn.format(Math.round(a)), donVi: 'đồng' }
}
