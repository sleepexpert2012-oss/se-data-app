import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],

  // App chạy ở https://sleepexpert2012-oss.github.io/se-data-app/ nên mọi
  // đường dẫn tài nguyên phải mang tiền tố này, không phải "/".
  base: '/se-data-app/',

  build: {
    // GitHub Pages của repo này lấy thẳng thư mục docs/ trên nhánh main.
    // Vì vậy bản build ĐƯỢC commit — khác thông lệ, nhưng đổi lại không cần
    // GitHub Actions (token đang dùng không có quyền workflow).
    outDir: 'docs',
    emptyOutDir: true,
  },
})
