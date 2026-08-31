/** Đọc dữ liệu từ kho Supabase.
 *
 * Luôn đọc qua KHUNG NHÌN `v2_*_hien_hanh` chứ không đọc thẳng bảng — khung
 * nhìn tự lọc theo lô đang được kích hoạt, nên đổi lô là app đổi theo, không
 * phải sửa code và không phải build lại.
 */
import type { Sku } from './types'

const URL = import.meta.env.VITE_SUPABASE_URL
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY

async function doc<T>(khungNhin: string, cot = '*'): Promise<T[]> {
  if (!URL || !KEY) throw new Error('Thiếu VITE_SUPABASE_URL hoặc VITE_SUPABASE_ANON_KEY trong .env')
  // PostgREST chặn cứng ở 1.000 dòng mỗi lần trả và KHÔNG báo lỗi khi cắt bớt —
  // cứ thế mà tin thì mọi con số phía sau đều sai. Vì vậy luôn phân trang, và
  // đối chiếu tổng số dòng máy chủ khai báo với số dòng thực nhận.
  const BUOC = 1000
  const ra: T[] = []
  for (let tu = 0; ; tu += BUOC) {
    const r = await fetch(`${URL}/rest/v1/${khungNhin}?select=${cot}`, {
      headers: {
        apikey: KEY, Authorization: `Bearer ${KEY}`,
        Range: `${tu}-${tu + BUOC - 1}`, 'Range-Unit': 'items', Prefer: 'count=exact',
      },
    })
    if (!r.ok && r.status !== 206) throw new Error(`Kho trả về ${r.status} khi đọc ${khungNhin}`)
    const trang = (await r.json()) as T[]
    ra.push(...trang)
    const tong = Number((r.headers.get('content-range') ?? '').split('/')[1])
    if (trang.length < BUOC) {
      if (Number.isFinite(tong) && tong !== ra.length) {
        throw new Error(`Đọc thiếu ${khungNhin}: máy chủ báo ${tong} dòng, nhận được ${ra.length}`)
      }
      return ra
    }
  }
}

export type LoNap = {
  id: number
  nguon: string
  so_dong_nhan: number
  so_dong_loai: number
  nguoi_nap: string | null
  tao_luc: string
}

export const docSku = () => doc<Sku>('v2_sku_hien_hanh')

export async function docLoDangDung(): Promise<LoNap | null> {
  const r = await doc<LoNap>('v2_nap_lo', 'id,nguon,so_dong_nhan,so_dong_loai,nguoi_nap,tao_luc')
  return r.find(() => true) ?? null
}

/** Đếm số dòng của một bảng mà không tải dữ liệu về. */
export async function demDong(bang: string): Promise<number | null> {
  if (!URL || !KEY) return null
  const r = await fetch(`${URL}/rest/v1/${bang}?select=*`, {
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, Prefer: 'count=exact', Range: '0-0' },
  })
  const cr = r.headers.get('content-range')
  return cr ? Number(cr.split('/')[1]) : null
}

/** Toàn bộ lô nạp, mới nhất trước. */
export async function docCacLo(): Promise<(LoNap & { dang_dung: boolean })[]> {
  const r = await doc<LoNap & { dang_dung: boolean }>(
    'v2_nap_lo', 'id,nguon,so_dong_nhan,so_dong_loai,nguoi_nap,tao_luc,dang_dung')
  return r.sort((a, b) => b.id - a.id)
}

/** Snapshot của app đời trước — dùng để biết pipeline chạy lần cuối lúc nào. */
export async function docSnapshot(): Promise<{ created_at: string; bytes: number } | null> {
  const r = await doc<{ created_at: string; bytes: number }>('snapshot', 'created_at,bytes')
  return r[0] ?? null
}

export type Ncc = {
  supplier_code: string
  supplier_name: string
  lead_time_nguon: string | null
  lead_time_ngay: number | null
  moq: number | null
  payment_terms: number | null
  giao_hang: string | null
  dia_diem: string | null
  so_sku: number
}

export type DongPo = {
  stt: number
  po: string
  sku: string
  mo_ta: string | null
  supplier_code: string | null
  supplier_name: string
  don_vi: string | null
  sl_dat: number | null
  sl_xac_nhan: number | null
  gia_mua: number | null
  thanh_tien: number | null
  thanh_tien_vat: number | null
  ngay_dat: string | null
  ngay_nhan: string | null
  leadtime_nguon: number | null
  thang: number | null
  nam: number | null
  trang_thai_nhan: string | null
  ngay_hoa_don: string | null
  han_tt_ngay: number | null
  ngay_den_han: string | null
  trang_thai_tt: string | null
  so_ngay_qua_han: number | null
  da_tra: number | null
  con_no: number | null
}

export const docNcc = () => doc<Ncc>('v2_supplier_hien_hanh')
export const docPo = () => doc<DongPo>('v2_po_hien_hanh')

export type BanHang = {
  channel: string
  order_id: string
  order_date: string | null
  sku: string | null
  da_huy: boolean
  qty_thuan: number
  gmv: number
  giam_gia: number
  gia_tri_hoan: number
  doanh_thu: number
  cogs: number
}

export type VanDe = { loai: string; khoa: string; mo_ta: string; gmv_treo: number | null; trang_thai: string }

export const docBanHang = () =>
  doc<BanHang>('v2_fact_sale', 'channel,order_id,order_date,sku,da_huy,qty_thuan,gmv,giam_gia,gia_tri_hoan,doanh_thu,cogs')
export const docVanDe = () => doc<VanDe>('v2_dq_van_de')

/* ---------- chi phí quảng cáo ---------- */

export type ChiPhiAds = {
  /** "2026-08" */
  thang: string
  chi_phi: number
  /** true khi tháng đó là số gõ tay, không phải Shopee trả về */
  go_tay: boolean
}

type DongAds = {
  nam: string | null; thang: string | null
  chi_phi: string | null; ten_dich_vu_hien_thi: string | null
}

/**
 * Chi phí quảng cáo gom theo tháng.
 *
 * NGOẠI LỆ CÓ CHỦ Ý: đây là bảng thô của app đời trước, không phải khung nhìn
 * `v2_*`. Chi phí quảng cáo chưa đi qua tầng nạp v2 nên chưa có khung nhìn cho
 * nó. Chấp nhận đọc thẳng vì đây thuần tuý là phép CỘNG — không có định nghĩa
 * nghiệp vụ nào để hai app hiểu lệch nhau, khác hẳn doanh thu và giá vốn.
 * Khi ads được đưa vào tầng nạp thì đổi một dòng ở đây là xong.
 *
 * Hai điều bảng này bắt phải cẩn thận:
 *  1. Mọi cột đều là CHỮ, kể cả số tiền — phải tự ép kiểu.
 *  2. Dữ liệu 2025 mang nhãn "Nhap tay - tong thang chia deu ngay": tổng tháng
 *     gõ tay rồi chia đều cho từng ngày. Tổng THÁNG thì dùng được, còn số theo
 *     NGÀY là bịa. Vì vậy trả kèm cờ `go_tay` để màn hình nói thật với người đọc.
 */
export async function docChiPhiAds(): Promise<ChiPhiAds[]> {
  const tho = await doc<DongAds>('ads_fact', 'nam,thang,chi_phi,ten_dich_vu_hien_thi')
  const m = new Map<string, { chi_phi: number; go_tay: boolean }>()
  for (const r of tho) {
    if (!r.nam || !r.thang) continue
    const k = `${r.nam}-${String(r.thang).padStart(2, '0')}`
    const v = Number(String(r.chi_phi ?? '').replace(/[^\d.-]/g, ''))
    const o = m.get(k) ?? { chi_phi: 0, go_tay: false }
    o.chi_phi += Number.isFinite(v) ? v : 0
    if ((r.ten_dich_vu_hien_thi ?? '').toLowerCase().startsWith('nhap tay')) o.go_tay = true
    m.set(k, o)
  }
  return [...m.entries()]
    .map(([thang, v]) => ({ thang, ...v }))
    .sort((a, b) => a.thang.localeCompare(b.thang))
}
