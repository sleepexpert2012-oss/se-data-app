import { useId, useState } from 'react'

/**
 * Bộ phần tử hiển thị số dùng chung: viên chênh lệch, đường tí hon, và biểu đồ
 * đường có con trỏ dò.
 *
 * Tách riêng vì trước đó mỗi màn tự vẽ SVG một kiểu — cùng một loại biểu đồ mà
 * nét dày mỏng, cỡ chữ, cách bắt chuột mỗi chỗ một khác.
 */

/* ---------- viên chênh lệch ---------- */

/**
 * `tot` = chiều nào là chiều tốt. 1 nghĩa là tăng thì tốt (doanh thu),
 * 0 nghĩa là tăng thì xấu (tỷ lệ huỷ).
 */
export function Delta({ d, tot = 1 }: { d: number | null; tot?: 0 | 1 }) {
  if (d === null || !Number.isFinite(d)) return null
  const len = d >= 0
  const lanh = len === !!tot
  return (
    <span className={'vien ' + (lanh ? 'vien-tot' : 'vien-xau')}>
      <svg width="9" height="9" viewBox="0 0 10 10" aria-hidden="true">
        <path d={len ? 'M5 1.5 L9 8 L1 8 Z' : 'M5 8.5 L1 2 L9 2 Z'} fill="currentColor" />
      </svg>
      {(Math.abs(d) * 100).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%
    </span>
  )
}

/* ---------- đường tí hon ---------- */

export function Duong({ v, cao = 42 }: { v: number[]; cao?: number }) {
  const id = useId()
  if (v.length < 2) return null
  const W = 220, H = cao, m = 3
  const min = Math.min(...v), max = Math.max(...v)
  const bien = max - min || 1
  const x = (i: number) => (i / (v.length - 1)) * W
  const y = (t: number) => m + (1 - (t - min) / bien) * (H - m * 2)
  const d = v.map((t, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(t).toFixed(1)}`).join(' ')
  return (
    <svg className="duong" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--accent)" stopOpacity=".22" />
          <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${d} L${W},${H} L0,${H} Z`} fill={`url(#${id})`} />
      <path d={d} fill="none" stroke="var(--accent)" strokeWidth="1.6"
            strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

/* ---------- biểu đồ đường có con trỏ dò ---------- */

export type Diem2 = { nhan: string; v: number }

/**
 * Rê chuột ngang biểu đồ thì hiện vạch dóng và bảng nhỏ ghi giá trị tháng đó.
 * Trước đây chỉ có `<title>` mặc định của trình duyệt — phải đứng im hai giây
 * mới hiện, và hiện ra một dòng chữ hệ thống xấu xí.
 */
export function DuongChart({
  ds, dinhDang, donVi, mau = 'var(--accent)', tran, moc, cao = 260, vung,
}: {
  ds: Diem2[]
  dinhDang: (v: number) => string
  donVi: string
  mau?: string
  tran?: number
  moc?: { v: number; nhan: string }
  cao?: number
  /** Khoảng chỉ số của kỳ đang chọn, tô nền để biết KPI ở trên tính đoạn nào. */
  vung?: [number, number]
}) {
  const id = useId()
  const [tro, setTro] = useState<number | null>(null)

  const W = 1000, H = cao, pl = { l: 54, r: 20, t: 22, b: 34 }
  const iw = W - pl.l - pl.r, ih = H - pl.t - pl.b
  const gt = ds.map((d) => d.v)
  const dinh = Math.max(...gt, 0)
  const bac = dinh > 0 ? Math.pow(10, Math.floor(Math.log10(dinh))) : 1
  const buoc = bac * (dinh / bac > 5 ? 2 : dinh / bac > 2 ? 1 : 0.5)
  const cao_ = tran ?? Math.max(buoc, Math.ceil(dinh / buoc) * buoc)

  const x = (i: number) => pl.l + (ds.length < 2 ? iw / 2 : (i / (ds.length - 1)) * iw)
  const y = (v: number) => pl.t + ih - (Math.max(0, v) / cao_) * ih
  const duong = ds.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(d.v).toFixed(1)}`).join(' ')
  const luoi = [0, 0.25, 0.5, 0.75, 1].map((f) => cao_ * f)

  const doChuot = (e: React.MouseEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const px = ((e.clientX - r.left) / r.width) * W
    if (px < pl.l - 12 || px > W - pl.r + 12) return setTro(null)
    const i = ds.length < 2 ? 0 : Math.round(((px - pl.l) / iw) * (ds.length - 1))
    setTro(Math.min(ds.length - 1, Math.max(0, i)))
  }

  const cuoi = ds.length - 1
  const noi = tro ?? cuoi

  return (
    <div className="dothi">
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" preserveAspectRatio="xMidYMid meet"
           onMouseMove={doChuot} onMouseLeave={() => setTro(null)}
           aria-label={`Biểu đồ ${donVi}, ${ds.length} mốc`}>
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={mau} stopOpacity=".20" />
            <stop offset="92%" stopColor={mau} stopOpacity="0" />
          </linearGradient>
        </defs>

        {vung && !(vung[0] === 0 && vung[1] === ds.length - 1) && (
          <g>
            <rect x={x(vung[0])} y={pl.t - 6} width={Math.max(2, x(vung[1]) - x(vung[0]))} height={ih + 6}
                  fill="var(--accent)" opacity=".055" />
            <line x1={x(vung[0])} y1={pl.t - 6} x2={x(vung[0])} y2={pl.t + ih}
                  stroke="var(--accent)" strokeWidth="1" opacity=".28" />
            <line x1={x(vung[1])} y1={pl.t - 6} x2={x(vung[1])} y2={pl.t + ih}
                  stroke="var(--accent)" strokeWidth="1" opacity=".28" />
          </g>
        )}

        {luoi.map((v) => (
          <g key={v}>
            <line x1={pl.l} y1={y(v)} x2={W - pl.r} y2={y(v)}
                  stroke="var(--line-soft)" strokeWidth="1" />
            <text x={pl.l - 12} y={y(v) + 4} textAnchor="end" className="dothi-truc">{dinhDang(v)}</text>
          </g>
        ))}

        {moc && (
          <g>
            <line x1={pl.l} y1={y(moc.v)} x2={W - pl.r} y2={y(moc.v)}
                  stroke="var(--crit)" strokeWidth="1.2" strokeDasharray="5 5" opacity=".5" />
            {/* viền sáng quanh chữ: nhãn mốc nằm giữa vùng vẽ nên rất dễ bị
                đường dữ liệu đè lên, tuỳ dữ liệu từng kỳ mà chỗ đè khác nhau */}
            <text x={pl.l + 4} y={y(moc.v) + 14} textAnchor="start" className="dothi-moc"
                  stroke="var(--surface)" strokeWidth="3.5" paintOrder="stroke">{moc.nhan}</text>
          </g>
        )}

        <path d={`${duong} L${x(cuoi)},${y(0)} L${x(0)},${y(0)} Z`} fill={`url(#${id})`} />
        <path d={duong} fill="none" stroke={mau} strokeWidth="2.4"
              strokeLinecap="round" strokeLinejoin="round" />

        {tro !== null && (
          <line x1={x(tro)} y1={pl.t - 6} x2={x(tro)} y2={pl.t + ih}
                stroke="var(--ink)" strokeWidth="1" strokeDasharray="3 3" opacity=".28" />
        )}

        {ds.map((d, i) => {
          const ro = i === noi
          return (
            <g key={d.nhan}>
              {ro && <circle cx={x(i)} cy={y(d.v)} r="8" fill={mau} opacity=".16" />}
              <circle cx={x(i)} cy={y(d.v)} r={ro ? 4.5 : 2.8}
                      fill={ro ? mau : 'var(--surface)'} stroke={mau} strokeWidth="2" />
              {(i % Math.ceil(ds.length / 7) === 0 || i === cuoi) && (
                <text x={x(i)} y={H - 12} textAnchor="middle"
                      className={'dothi-truc' + (i === noi ? ' ro' : '')}>{d.nhan}</text>
              )}
            </g>
          )
        })}
      </svg>

      {ds[noi] && (
        <div className="dothi-bang"
             style={{ left: `${(x(noi) / W) * 100}%`, transform: `translateX(${noi > ds.length / 2 ? -100 : 0}%)` }}>
          <span className="dothi-bang-k">{ds[noi].nhan}</span>
          <b>{dinhDang(ds[noi].v)}</b>
          <span className="dothi-bang-u">{donVi}</span>
        </div>
      )}
    </div>
  )
}
