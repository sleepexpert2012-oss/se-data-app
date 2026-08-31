import { useEffect, useMemo, useState } from 'react'
import { docBanHang, docChiPhiAds, docSku, docVanDe, type BanHang, type ChiPhiAds, type VanDe } from './kho'
import type { Sku } from './types'
import { useDemLen } from './dem'
import ThanhKy from './ThanhKy'
import { CHI_SO, khoangSS, macDinh, nhanThang, type ChiSo, type TrangThaiKy } from './ky'
import { Delta, Duong, DuongChart } from './bieudo'

/**
 * Màn Tổng quan.
 *
 * Câu hỏi màn này trả lời không phải "doanh thu bao nhiêu" mà "tiền đang chảy
 * đi đâu mất" — vì gần một nửa GMV của công ty đang bị huỷ trước khi thành đơn.
 * Vì vậy cầu nối doanh thu là phần tử chính, đặt trên cả biểu đồ theo tháng.
 *
 * Mọi con số lấy từ v2_fact_sale, đã do revenue_rules.py quyết định. Màn này
 * chỉ cộng và chia — không định nghĩa lại bất cứ khái niệm nào.
 *
 * Kỳ phân tích do `ky.ts` + `ThanhKy.tsx` lo, dùng chung cho các màn sau.
 */

const KENH: Record<string, string> = { shopee: 'TMĐT Shopee', dai_ly: 'Đại Lý', online: 'Online', b2b: 'B2B' }
const KENH_CHUA_NOI = ['dai_ly', 'online', 'b2b']
const MAU_NGANH = ['var(--c1)', 'var(--c2)', 'var(--c3)', 'var(--c4)', 'var(--c5)']

const tr = (v: number) => (v / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: 1 })
const pc = (v: number) => (v * 100).toLocaleString('vi-VN', { maximumFractionDigits: 1 }) + '%'
const nguyen = (v: number) => Math.round(v).toLocaleString('vi-VN')
const soLe2 = (v: number) => v.toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

type Tong = { gmv: number; huy: number; giam: number; hoan: number; dt: number; cogs: number; sl: number; don: number; ma: number }
const rong = (): Tong => ({ gmv: 0, huy: 0, giam: 0, hoan: 0, dt: 0, cogs: 0, sl: 0, don: 0, ma: 0 })

function gop(rows: BanHang[]): Tong {
  const t = rong()
  const don = new Set<string>(), ma = new Set<string>()
  for (const r of rows) {
    t.gmv += r.gmv
    if (r.da_huy) t.huy += r.gmv
    else {
      t.giam += r.giam_gia; t.hoan += r.gia_tri_hoan
      t.dt += r.doanh_thu; t.cogs += r.cogs; t.sl += r.qty_thuan
      if (r.doanh_thu > 0) { don.add(r.order_id); if (r.sku) ma.add(r.sku) }
    }
  }
  t.don = don.size; t.ma = ma.size
  return t
}

export type Diem = { k: string; dt: number; gmv: number; huy: number; sl: number; cogs: number; don: number }

function theoThang(rows: BanHang[]): Diem[] {
  const m = new Map<string, Diem>()
  // Một đơn có nhiều dòng hàng nên phải đếm mã đơn riêng biệt, không đếm dòng —
  // đếm dòng thì AOV bị chia nhỏ đi và tháng nào bán combo sẽ tụt oan.
  const don = new Map<string, Set<string>>()
  for (const r of rows) {
    const k = (r.order_date ?? '').slice(0, 7)
    if (!k) continue
    const o = m.get(k) ?? { k, dt: 0, gmv: 0, huy: 0, sl: 0, cogs: 0, don: 0 }
    o.gmv += r.gmv
    if (r.da_huy) o.huy += r.gmv
    else {
      o.dt += r.doanh_thu; o.sl += r.qty_thuan; o.cogs += r.cogs
      if (r.doanh_thu > 0) {
        const t = don.get(k) ?? new Set<string>()
        t.add(r.order_id); don.set(k, t)
      }
    }
    m.set(k, o)
  }
  for (const [k, o] of m) o.don = don.get(k)?.size ?? 0
  return [...m.values()].sort((a, b) => a.k.localeCompare(b.k))
}

/** Giá trị trung bình một đơn. Trả 0 khi chưa có đơn nào để khỏi chia cho 0. */
const aov = (dt: number, don: number) => (don > 0 ? dt / don : 0)

/** Một điểm dữ liệu tháng quy về con số của chỉ số đang chọn. */
export function giaTri(d: Diem, c: ChiSo): number {
  if (c === 'sl') return d.sl
  if (c === 'lg') return (d.dt - d.cogs) / 1e6
  if (c === 'gm') return d.dt ? ((d.dt - d.cogs) / d.dt) * 100 : 0
  return d.dt / 1e6
}

export default function TongQuan() {
  const [ban, setBan] = useState<BanHang[] | null>(null)
  const [sku, setSku] = useState<Sku[]>([])
  const [vd, setVd] = useState<VanDe[]>([])
  const [ads, setAds] = useState<ChiPhiAds[]>([])
  const [loi, setLoi] = useState<string | null>(null)
  const [k, setK] = useState<TrangThaiKy | null>(null)

  useEffect(() => {
    Promise.all([docBanHang(), docSku(), docVanDe(), docChiPhiAds()])
      .then(([b, s, v, a]) => { setBan(b); setSku(s); setVd(v); setAds(a) })
      .catch((e) => setLoi(String(e.message ?? e)))
  }, [])

  const thang = useMemo(
    () => [...new Set((ban ?? []).map((r) => (r.order_date ?? '').slice(0, 7)).filter(Boolean))].sort(),
    [ban],
  )

  useEffect(() => { if (thang.length && !k) setK(macDinh(thang)) }, [thang, k])

  const { nay, truoc, soNay, soTruoc, thangNay, thangTruoc } = useMemo(() => {
    if (!ban || !thang.length || !k)
      return { nay: [] as BanHang[], truoc: [] as BanHang[], soNay: 0, soTruoc: 0,
               thangNay: [] as string[], thangTruoc: [] as string[] }
    const r = khoangSS(thang, k)
    const dsNay = thang.slice(k.m0, k.m1 + 1)
    const dsTruoc = r ? thang.slice(r[0], r[1] + 1) : []
    const tNay = new Set(dsNay), tTruoc = new Set(dsTruoc)
    const th = (x: BanHang) => (x.order_date ?? '').slice(0, 7)
    return {
      nay: ban.filter((x) => tNay.has(th(x))),
      truoc: ban.filter((x) => tTruoc.has(th(x))),
      soNay: tNay.size, soTruoc: tTruoc.size,
      thangNay: dsNay, thangTruoc: dsTruoc,
    }
  }, [ban, thang, k])

  /**
   * Chi phí quảng cáo của một khoảng tháng, kèm hai điều người đọc phải biết:
   * tháng nào KHÔNG có chi phí, và tháng nào là số gõ tay.
   */
  const chiPhi = useMemo(() => {
    const bang = new Map(ads.map((a) => [a.thang, a]))
    return (ds: string[]) => {
      let tien = 0
      const khuyet: string[] = [], tay: string[] = []
      for (const t of ds) {
        const a = bang.get(t)
        if (!a || a.chi_phi <= 0) khuyet.push(t)
        else { tien += a.chi_phi; if (a.go_tay) tay.push(t) }
      }
      return { tien, khuyet, tay }
    }
  }, [ads])

  const adsA = useMemo(() => chiPhi(thangNay), [chiPhi, thangNay])
  const adsB = useMemo(() => chiPhi(thangTruoc), [chiPhi, thangTruoc])

  const A = useMemo(() => gop(nay), [nay])
  const B = useMemo(() => gop(truoc), [truoc])
  // Hai kỳ khác độ dài thì so thẳng là sai. Quy kỳ so sánh về cùng số tháng
  // trước khi tính tăng giảm — đúng bài học rút từ app đời trước.
  const heSo = soTruoc > 0 ? soNay / soTruoc : 1

  // mNay = chỉ kỳ đang chọn, dùng cho các con số KPI và đường trong thẻ dẫn đầu.
  // mTatCa = toàn bộ lịch sử, dùng cho ba biểu đồ lớn. Biểu đồ đường mà cắt
  // theo kỳ thì chọn 3 tháng chỉ còn ba điểm — thành hình tam giác, không đọc
  // ra xu hướng gì. Kỳ đang chọn được tô nền ngay trên biểu đồ.
  const mNay = useMemo(() => theoThang(nay), [nay])
  const mTatCa = useMemo(() => theoThang(ban ?? []), [ban])
  const chuoi = useMemo(() => {
    const m = new Map(mTatCa.map((d) => [d.k, d.dt]))
    return thang.map((t) => m.get(t) ?? 0)
  }, [mTatCa, thang])

  /** Vị trí kỳ đang chọn bên trong chuỗi toàn thời gian, dò theo NHÃN tháng
   *  chứ không giả định hai mảng cùng chỉ số. */
  const vung = useMemo((): [number, number] | undefined => {
    if (!k || !mNay.length) return undefined
    const a = mTatCa.findIndex((d) => d.k === mNay[0].k)
    const b = mTatCa.findIndex((d) => d.k === mNay[mNay.length - 1].k)
    return a >= 0 && b >= 0 ? [a, b] : undefined
  }, [k, mNay, mTatCa])

  const tenSku = useMemo(() => Object.fromEntries(sku.map((s) => [s.sku, s])), [sku])

  const nganh = useMemo(() => {
    const m = new Map<string, { dt: number; cogs: number; sl: number }>()
    const gomKy = (rows: BanHang[]) => {
      const x = new Map<string, number>()
      for (const r of rows) {
        if (r.da_huy || !r.sku) continue
        const n = tenSku[r.sku]?.nganh_hang ?? '(chưa khai báo)'
        x.set(n, (x.get(n) ?? 0) + r.doanh_thu)
      }
      return x
    }
    for (const r of nay) {
      if (r.da_huy || !r.sku) continue
      const n = tenSku[r.sku]?.nganh_hang ?? '(chưa khai báo)'
      const o = m.get(n) ?? { dt: 0, cogs: 0, sl: 0 }
      o.dt += r.doanh_thu; o.cogs += r.cogs; o.sl += r.qty_thuan
      m.set(n, o)
    }
    const cu = gomKy(truoc)
    return [...m.entries()]
      .map(([ten, v]) => ({ ten, ...v, cu: cu.get(ten) ?? 0 }))
      .sort((a, b) => b.dt - a.dt)
  }, [nay, truoc, tenSku])

  const top10 = useMemo(() => {
    const m = new Map<string, { dt: number; cogs: number; sl: number }>()
    for (const r of nay) {
      if (r.da_huy || !r.sku) continue
      const o = m.get(r.sku) ?? { dt: 0, cogs: 0, sl: 0 }
      o.dt += r.doanh_thu; o.cogs += r.cogs; o.sl += r.qty_thuan
      m.set(r.sku, o)
    }
    const tong = [...m.values()].reduce((s, v) => s + v.dt, 0)
    return {
      ds: [...m.entries()].map(([s, v]) => ({ sku: s, ...v })).sort((a, b) => b.dt - a.dt).slice(0, 10),
      tong, soMa: m.size,
    }
  }, [nay])

  const kenh = useMemo(() => {
    const m = new Map<string, number>()
    for (const r of nay) if (!r.da_huy) m.set(r.channel, (m.get(r.channel) ?? 0) + r.doanh_thu)
    return [...m.entries()].sort((a, b) => b[1] - a[1])
  }, [nay])

  const sanSang = !!ban
  const dtDem = useDemLen(A.dt, sanSang)
  const gmDem = useDemLen(A.dt ? (A.dt - A.cogs) / A.dt : 0, sanSang)

  const delta = (a: number, b: number) => (soTruoc > 0 && b > 0 ? a / (b * heSo) - 1 : null)
  // Doanh thu tách riêng làm ô dẫn đầu: sáu ô bằng nhau thì người đọc không
  // biết nhìn con số nào trước.
  const DAN = {
    k: 'Doanh thu', v: tr(dtDem), u: 'triệu đồng, chưa VAT',
    d: delta(A.dt, B.dt), tot: 1 as const,
    phu: B.dt ? `kỳ so sánh ${tr(B.dt)} tr` : 'chưa có kỳ so sánh',
  }
  const aovA = aov(A.dt, A.don), aovB = aov(B.dt, B.don)
  // ROAS toàn kênh = doanh thu chia chi phí quảng cáo. CỐ Ý không dùng doanh số
  // Shopee quy cho quảng cáo: cả năm 2025 cột đó bằng 0 nên kỳ nào chạm 2025 là
  // ra số vô nghĩa.
  const roasA = adsA.tien > 0 ? A.dt / adsA.tien : 0
  const roasB = adsB.tien > 0 ? B.dt / adsB.tien : 0
  const KPI = [
    { k: 'GMV', v: tr(A.gmv), u: 'triệu đồng · giá trị đơn đặt', d: delta(A.gmv, B.gmv), tot: 1 as const },
    { k: 'AOV', v: A.don ? soLe2(aovA / 1e6) : '—', u: A.don ? `triệu đồng/đơn · ${nguyen(A.don)} đơn` : 'chưa có đơn nào', d: delta(aovA, aovB), tot: 1 as const },
    {
      k: 'ROAS', v: roasA ? soLe2(roasA) : '—',
      u: roasA
        ? `đồng doanh thu / 1 đồng quảng cáo · chi ${tr(adsA.tien)} tr`
        : 'kỳ này chưa có chi phí quảng cáo',
      d: roasA && roasB ? roasA / roasB - 1 : null, tot: 1 as const,
      // Tỷ số thì KHÔNG quy về bình quân tháng: nó đã là phép chia rồi, quy
      // thêm lần nữa là sai. Vì vậy dùng thẳng roasA/roasB, không qua delta().
      canh: adsA.khuyet.length
        ? `${adsA.khuyet.length}/${soNay} tháng trong kỳ không có chi phí — ROAS đang cao hơn thực tế`
        : adsA.tay.length
          ? `${adsA.tay.length}/${soNay} tháng là chi phí gõ tay, chưa phải số Shopee trả về`
          : null,
    },
    { k: 'Lãi gộp', v: tr(A.dt - A.cogs), u: 'triệu đồng', d: delta(A.dt - A.cogs, B.dt - B.cogs), tot: 1 as const },
    { k: 'Biên lợi nhuận', v: pc(gmDem), u: B.dt ? `kỳ SS ${pc((B.dt - B.cogs) / B.dt)}` : 'chưa có kỳ SS', d: null, tot: 1 as const },
    { k: 'Sản lượng', v: nguyen(A.sl), u: 'sản phẩm', d: delta(A.sl, B.sl), tot: 1 as const },
    // Giảm giá và Tỷ lệ huỷ: tăng là XẤU, nên tot = 0 để viên đổi màu cho đúng chiều.
    { k: 'Giảm giá', v: tr(A.giam), u: A.gmv ? `triệu đồng · ${pc(A.giam / A.gmv)} GMV` : 'triệu đồng', d: delta(A.giam, B.giam), tot: 0 as const },
    { k: 'Tỷ lệ huỷ', v: pc(A.gmv ? A.huy / A.gmv : 0), u: B.gmv ? `kỳ SS ${pc(B.huy / B.gmv)}` : 'chưa có kỳ SS', d: null, tot: 0 as const },
    // Rỗng vì TẦNG NẠP chưa lấy được, KHÔNG phải vì Shopee không trả.
    // Nguyên nhân chi tiết ghi ở khối "Số liệu này còn khuyết chỗ nào" cuối màn.
    { k: 'Hoàn trả', v: A.hoan ? tr(A.hoan) : '—', u: A.hoan ? 'triệu đồng' : 'tầng nạp chưa lấy được — xem ghi chú cuối màn', d: A.hoan ? delta(A.hoan, B.hoan) : null, tot: 0 as const },
    { k: 'Mã có bán', v: nguyen(A.ma), u: `trên ${sku.length} mã danh mục`, d: null, tot: 1 as const },
  ]


  return (
    <>
      <div className="eyebrow">Bán hàng</div>
      <h1>Tổng quan</h1>
      <p className="sub">
        Mọi con số trên màn lấy từ bảng sự kiện bán hàng, đã do <code>revenue_rules.py</code> quyết định —
        cùng một công thức với màn Tài chính, nên hai màn không thể ra hai kết quả.
      </p>

      {loi && <div className="state"><b>Không đọc được kho</b>{loi}</div>}
      {!ban && !loi && <div className="state">Đang đọc dữ liệu bán hàng…</div>}

      {ban && k && (
        <>
          <ThanhKy thang={thang} k={k} doi={setK} chuoi={chuoi} />

          <article className="kpi kpi-dan">
            <div className="kpi-dan-so">
              <span className="kpi-nhan">{DAN.k}</span>
              <span className="kpi-v">{DAN.v}</span>
              <span className="kpi-u">{DAN.u}</span>
              <span className="kpi-chan">
                <Delta d={DAN.d} tot={DAN.tot} />
                <span className="kpi-phu">{DAN.phu}</span>
              </span>
            </div>
            <div className="kpi-dan-ve">
              <Duong v={mNay.map((d) => d.dt)} cao={88} />
              <span className="kpi-ve-nhan">
                {mNay.length > 1 && `${nhanThang(mNay[0].k)} → ${nhanThang(mNay[mNay.length - 1].k)}`}
              </span>
            </div>
          </article>

          <div className="kpis">
            {KPI.map((x) => (
              <article className="kpi" key={x.k}>
                <span className="kpi-nhan">{x.k}</span>
                <span className="kpi-v">{x.v}</span>
                <span className="kpi-u">{x.u}</span>
                {'canh' in x && x.canh && <span className="kpi-canh">⚠ {x.canh}</span>}
                <span className="kpi-chan"><Delta d={x.d} tot={x.tot} /></span>
              </article>
            ))}
          </div>

          <div className="hai-cot" style={{ marginBottom: 'var(--sp-4)' }}>
            <div className="tablecard">
              <div className="card-hd"><h2>Kênh bán</h2><p className="card-sub">Doanh thu theo kênh</p></div>
              <div className="khoi">
                {kenh.map(([c, v]) => (
                  <div className="doi" key={c}>
                    <span className="doi-k">{KENH[c] ?? c}</span>
                    <span className="doi-v">
                      <span className="dai"><i style={{ width: `${(v / (A.dt || 1)) * 100}%` }} /></span>
                      <b className="mono"> {pc(v / (A.dt || 1))}</b> · {tr(v)} tr
                    </span>
                  </div>
                ))}
                <p className="khoi-note">
                  Chưa nối: {KENH_CHUA_NOI.map((c) => KENH[c]).join(' · ')}. Bảng sự kiện đã có sẵn cột kênh
                  nên khi dữ liệu về, dải này tự tách — không phải sửa màn hình.
                </p>
              </div>
            </div>

            <div className="tablecard">
              <div className="card-hd"><h2>Cơ cấu ngành hàng</h2><p className="card-sub">Tỷ trọng doanh thu kỳ chọn</p></div>
              <div className="khoi">
                <div className="xepchong">
                  {nganh.map((n, i) => (
                    <i key={n.ten} style={{ width: `${(n.dt / (A.dt || 1)) * 100}%`, background: MAU_NGANH[i % 5] }}>
                      <title>{n.ten} · {pc(n.dt / (A.dt || 1))}</title>
                    </i>
                  ))}
                </div>
                <div className="chugiai">
                  {nganh.map((n, i) => (
                    <span key={n.ten}><i style={{ background: MAU_NGANH[i % 5] }} />{n.ten} <b>{pc(n.dt / (A.dt || 1))}</b></span>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <ThangChart data={mTatCa} chiSo={k.chiSo} vung={vung} />

          <AovChart data={mTatCa} vung={vung} />

          <HuyChart data={mTatCa} vung={vung} />

          <div className="tablecard" style={{ marginBottom: 'var(--sp-4)' }}>
            <div className="card-hd">
              <h2>Top 10 SKU bán chạy nhất</h2>
              <p className="card-sub">
                Doanh thu · sản lượng · biên lợi nhuận từng mã — chiếm{' '}
                <b>{pc(top10.ds.reduce((s, x) => s + x.dt, 0) / (top10.tong || 1))}</b> doanh thu
                {' '}trong {top10.soMa} mã có bán
              </p>
            </div>
            <div className="top10">
              {top10.ds.map((x, i) => {
                const m = tenSku[x.sku]
                const nh = m?.nganh_hang ?? '(chưa khai báo)'
                const idx = nganh.findIndex((n) => n.ten === nh)
                const gm = x.dt ? (x.dt - x.cogs) / x.dt : 0
                return (
                  <div className="t10" key={x.sku} style={{ ['--i' as string]: i }}>
                    <span className="t10-h mono">{i + 1}</span>
                    <span className="t10-ten">
                      <span className="mono">{x.sku}</span>{' '}
                      <span className="dim">{(m?.ten_san_pham ?? '(chưa có trong danh mục)').slice(0, 44)}</span>
                    </span>
                    <span className="t10-thanh">
                      <i style={{ width: `${(x.dt / (top10.ds[0]?.dt || 1)) * 100}%`,
                                  background: MAU_NGANH[(idx < 0 ? 4 : idx) % 5] }}>
                        <title>{x.sku} · {tr(x.dt)} triệu · {nguyen(x.sl)} cái · GM {pc(gm)}</title>
                      </i>
                    </span>
                    <span className="t10-so mono">{tr(x.dt)}</span>
                    <span className="t10-sl mono dim">{nguyen(x.sl)} cái</span>
                    <span className="t10-gm mono" style={{ color: gm < 0.22 ? 'var(--warn)' : 'var(--ink-soft)' }}>
                      GM {pc(gm)}
                    </span>
                  </div>
                )
              })}
            </div>
          </div>


          <div className="tablecard">
            <div className="card-hd">
              <h2>Doanh thu theo ngành hàng</h2>
              <p className="card-sub">So kỳ chọn với kỳ so sánh · triệu đồng</p>
            </div>
            <div className="tscroll" style={{ maxHeight: 'none' }}>
              <table>
                <thead>
                  <tr>{['Ngành hàng', 'Kỳ SS', 'Kỳ chọn', 'Δ', '%Δ', 'GM%', 'Sản lượng', 'Tỷ trọng']
                    .map((h, i) => <th key={h} className={i ? 'num' : ''} style={{ cursor: 'default' }}>{h}</th>)}</tr>
                </thead>
                <tbody>
                  {nganh.map((n) => {
                    const d = n.dt - n.cu
                    const p = n.cu > 0 ? d / n.cu : null
                    return (
                      <tr key={n.ten}>
                        <td>{n.ten}</td>
                        <td className="num mono">{n.cu ? tr(n.cu) : <span className="empty-val">—</span>}</td>
                        <td className="num mono">{tr(n.dt)}</td>
                        <td className="num mono" style={{ color: d >= 0 ? 'var(--good)' : 'var(--crit)' }}>
                          {d >= 0 ? '+' : '−'}{tr(Math.abs(d))}
                        </td>
                        <td className="num mono" style={{ color: (p ?? 0) >= 0 ? 'var(--good)' : 'var(--crit)' }}>
                          {p === null ? <span className="pill">Mới</span> : (p >= 0 ? '+' : '−') + pc(Math.abs(p))}
                        </td>
                        <td className="num mono">{n.dt ? pc((n.dt - n.cogs) / n.dt) : <span className="empty-val">—</span>}</td>
                        <td className="num mono">{nguyen(n.sl)}</td>
                        <td className="num mono">{pc(n.dt / (A.dt || 1))}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {vd.filter((v) => v.trang_thai === 'mo').length > 0 && (
            <div className="tablecard canh-bao" style={{ marginTop: 'var(--sp-4)' }}>
              <div className="card-hd">
                <h2>Số liệu này còn khuyết chỗ nào</h2>
                <p className="card-sub">Đọc từ sổ vấn đề dữ liệu, không phải chữ gõ tay</p>
              </div>
              <div className="khoi">
                <div className="doi">
                  <span className="doi-k">Mã thiếu danh mục</span>
                  <span className="doi-v">
                    <b>{vd.filter((v) => v.trang_thai === 'mo').length}</b> mã bán ra không có trong danh mục SKU,
                    tổng <b>{tr(vd.reduce((s, v) => s + (v.gmv_treo ?? 0), 0))} triệu</b> doanh thu.
                    Giá vốn của chúng đang tính bằng 0 nên <b>biên lợi nhuận đang cao hơn thực tế một chút</b>.
                    Bổ sung vào master là hết.
                  </span>
                </div>
                <div className="doi">
                  <span className="doi-k">Chi phí quảng cáo</span>
                  <span className="doi-v">
                    Cả năm 2025 chi phí là <b>số gõ tay, tổng tháng chia đều cho từng ngày</b> — tổng
                    tháng dùng được, số theo ngày thì không. Ba tháng <b>T2, T3, T4/2025</b> không có
                    chi phí nào, nên ROAS của kỳ nào chạm vào đó sẽ <b>cao hơn thực tế</b>.
                    Doanh số Shopee quy cho quảng cáo cũng bằng 0 suốt 2025, vì vậy ROAS ở đây là
                    <b> ROAS toàn kênh</b> (doanh thu ÷ chi phí), không phải ROAS quy cho quảng cáo.
                  </span>
                </div>
                <div className="doi">
                  <span className="doi-k">Hoàn trả</span>
                  <span className="doi-v">
                    Bằng 0 là do <b>tầng nạp, không phải do Shopee</b>. Shopee Returns API có trả
                    số tiền hoàn (<span className="mono">refund_amount</span>), nhưng hàm đồng bộ
                    không đọc trường đó, và đếm số lượng hoàn bằng ba tên trường không khớp API
                    (<span className="mono">refund_quantity</span> ·{' '}
                    <span className="mono">quantity</span> ·{' '}
                    <span className="mono">model_quantity_purchased</span>), nên luôn ra 0.
                    Công thức doanh thu lại chỉ trừ hoàn trả theo số lượng đó.
                    <b> Hệ quả: đơn đã được duyệt trả vẫn đang tính đủ doanh thu.</b>
                    {' '}Hiện có 1 đơn như vậy. Chi tiết và cách sửa: xem báo cáo trong{' '}
                    <span className="mono">knowledge/</span> của repo Report.
                  </span>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </>
  )
}

/* ---------- biểu đồ ---------- */

type Vung = [number, number]

const soVN = (v: number, le = 1) => v.toLocaleString('vi-VN', { maximumFractionDigits: le })

/** Ba biểu đồ lớn luôn vẽ toàn thời gian, nên phải nói rõ kẻo tưởng lọc hỏng. */
const GHI_TOAN_KY = 'Vẽ toàn bộ lịch sử · vùng tô đậm là kỳ đang chọn ở thanh trên'

/** Biểu đồ theo tháng của kỳ đang chọn, đổi theo công tắc chỉ số. */
function ThangChart({ data, chiSo, vung }: { data: Diem[]; chiSo: ChiSo; vung?: Vung }) {
  const cs = CHI_SO.find((c) => c.id === chiSo)!
  const ds = data.map((d) => ({ nhan: nhanThang(d.k), v: giaTri(d, chiSo) }))
  return (
    <section className="tablecard" style={{ marginBottom: 'var(--sp-4)' }}>
      <div className="card-hd">
        <h2>{cs.nhan} theo tháng</h2>
        <p className="card-sub">{GHI_TOAN_KY} · {cs.donVi}</p>
      </div>
      <DuongChart ds={ds} donVi={cs.donVi} vung={vung}
                  tran={chiSo === 'gm' ? 100 : undefined}
                  dinhDang={(v) => soVN(v, chiSo === 'sl' ? 0 : 1)} />
    </section>
  )
}

/**
 * Giá trị trung bình một đơn.
 *
 * Đọc kèm biểu đồ doanh thu ở trên thì mới biết doanh thu đổi là do BÁN ĐƯỢC
 * NHIỀU ĐƠN HƠN hay do MỖI ĐƠN TO HƠN — hai chuyện phải xử lý khác nhau.
 */
function AovChart({ data, vung }: { data: Diem[]; vung?: Vung }) {
  const ds = data.map((d) => ({ nhan: nhanThang(d.k), v: aov(d.dt, d.don) / 1e6 }))
  const co = data.some((d) => d.don > 0)
  return (
    <section className="tablecard" style={{ marginBottom: 'var(--sp-4)' }}>
      <div className="card-hd">
        <h2>AOV — giá trị trung bình một đơn</h2>
        <p className="card-sub">Doanh thu chia số đơn riêng biệt · {GHI_TOAN_KY}</p>
      </div>
      {co
        ? <DuongChart ds={ds} donVi="triệu đồng/đơn" mau="var(--c2)" cao={220} vung={vung}
                      dinhDang={(v) => soVN(v, 2)} />
        : <div className="state">Kỳ này chưa có đơn nào có doanh thu</div>}
    </section>
  )
}

/** Tỷ lệ huỷ đơn — thang cố định 0–100% và có mốc 50% để mắt bám vào. */
function HuyChart({ data, vung }: { data: Diem[]; vung?: Vung }) {
  const ds = data.map((d) => ({ nhan: nhanThang(d.k), v: d.gmv ? (d.huy / d.gmv) * 100 : 0 }))
  return (
    <section className="tablecard" style={{ marginBottom: 'var(--sp-4)' }}>
      <div className="card-hd">
        <h2>Tỷ lệ huỷ đơn theo tháng</h2>
        <p className="card-sub">Phần trăm GMV bị huỷ trước khi thành đơn · {GHI_TOAN_KY}</p>
      </div>
      <DuongChart ds={ds} donVi="% GMV bị huỷ" mau="var(--crit)" tran={100} cao={220} vung={vung}
                  moc={{ v: 50, nhan: 'một nửa GMV' }}
                  dinhDang={(v) => soVN(v, 1) + '%'} />
    </section>
  )
}
