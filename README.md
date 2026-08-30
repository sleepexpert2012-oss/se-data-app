# Sleep Expert — Data App

Bảng điều khiển vận hành & bán hàng. Bản dựng lại từ đầu, thay cho app đời trước
kế thừa của Vua Nệm.

**Link chạy thật:** https://sleepexpert2012-oss.github.io/se-data-app/

## Chạy ở máy

```bash
npm install
npm run dev
```

## Đưa bản mới lên link

```bash
npm run deploy
```

Lệnh này build vào `docs/` rồi commit và push. GitHub Pages của repo lấy thẳng
thư mục `docs/` trên nhánh `main`, nên **bản build được commit vào repo** — khác
thông lệ, nhưng đổi lại không phải dựng GitHub Actions.

## Dữ liệu đến từ đâu

App **chỉ đọc** Supabase qua PostgREST, không tự tính lại định nghĩa nào:

| Khung nhìn | Nội dung |
|---|---|
| `v2_sku_hien_hanh` | danh mục SKU của lô đang dùng |
| `v2_supplier_hien_hanh` | nhà cung cấp |
| `v2_po_hien_hanh` | đơn đặt hàng |
| `v2_fact_sale` | sự kiện bán hàng, mọi kênh |
| `v2_dq_van_de` | sổ vấn đề dữ liệu còn mở |
| `v2_nap_lo` | lô nạp master, để biết số liệu thuộc bản nào |

Doanh thu và giá vốn do `scripts/revenue_rules.py` quyết định — module đó nằm ở
repo `sleepexpert2012-oss/Report` cùng với tầng nạp dữ liệu, **cố ý không sao
chép sang đây** để hai app không bao giờ ra hai con số khác nhau.

## Khoá Supabase trong `.env`

`VITE_SUPABASE_ANON_KEY` là khoá **công khai**, nhúng vào trình duyệt là đúng
thiết kế. An toàn với các bảng `v2_` vì RLS chỉ cho `select`; đã kiểm chứng:
`insert` bằng khoá này trả 401.

> ⚠️ Các bảng của **app đời trước** (`sales_fact`, `dataset`, `snapshot`,
> `ads_plan`, `ads_keyword`, `product_design_plan`) thì **chưa** khoá — cùng khoá
> anon này ghi và xoá được. Xem `docs/` của repo `Report` để biết hiện trạng.

## Bố cục

```
src/
  App.tsx        vỏ ngoài + thanh điều hướng
  kho.ts         lớp đọc Supabase (có phân trang, chống hụt 1.000 dòng)
  ky.ts          logic kỳ phân tích, thuần, không dính giao diện
  ThanhKy.tsx    thanh kỳ phân tích dùng chung
  TongQuan.tsx   MasterData.tsx  NhaCungCap.tsx  MuaHang.tsx  HaTang.tsx
  styles.css     toàn bộ token màu/chữ/khoảng cách nằm trong một khối :root
```
