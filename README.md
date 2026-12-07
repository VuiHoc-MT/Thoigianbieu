# AI Scheduler Pro

Ứng dụng lập thời gian biểu học tập và làm việc thông minh theo **Role**, **Giờ Vàng**, **Deadline & Mức độ quan trọng**, hỗ trợ cuộn ngang liên tuần liền mạch, tự huấn luyện từ phản hồi năng suất và đồng bộ đa thiết bị qua Firebase.

## Tính năng chính
- **Lịch biểu liên tuần liền mạch**: Cuộn ngang mượt mà giữa nhiều tuần, giữ thanh nút **Tuần trước / Tuần sau / Hôm nay** ở trên cùng kèm nhãn đồng bộ tuần đang xem; hỗ trợ kéo thả (PC), chạm chọn (Mobile) và xuất file `.ics`.
- **Phân công tự động 2 chế độ**:
  - **Bộ Máy Hệ Thống (Cục bộ)**: Miễn phí, không giới hạn; tự nhận diện ngày & giờ thực tế, xếp lịch từ hôm nay qua hết tuần tiếp theo theo Deadline và Độ quan trọng, tránh giờ bận Role và tự lấp ô trống bằng **Nhiệm vụ Relax cố định**.
  - **Phân Công Bằng AI**: Giới hạn 1 lượt/tháng cho mỗi tài khoản (khóa đồng bộ phía máy chủ/Firebase).
- **Nhập & Bóc tách `.TXT`**: Hỗ trợ cả NLP cục bộ (Offline miễn phí) và AI API (OpenRouter / Gemini, giới hạn theo ngày/tài khoản).
- **AI Tự học & Phản hồi**: Cập nhật hệ số thời gian, khung Giờ Vàng và kỹ thuật học cho từng môn sau mỗi báo cáo năng suất.
- **Kiểm tra chất lượng tự động (`npm run check`)**: Kiểm tra kiểu TypeScript (`tsc --noEmit`), phát hiện vòng lặp/đệ quy vô hạn, fetch thiếu timeout/rò rỉ listener, lỗi console trên host tĩnh và nguy cơ lộ API key/secret.

## Cấu trúc mã nguồn
```text
├── src/
│   ├── components/         # Giao diện các tab & modal (Workspace, Training, Roles, Modals)
│   ├── types/              # Định nghĩa TypeScript dùng chung (scheduler.ts)
│   ├── utils/              # Bộ máy xếp lịch, parser .TXT, xuất .ics, Firebase client
│   ├── App.tsx             # Điều phối state tài khoản & đồng bộ Cloud
│   └── index.css           # Tailwind CSS v4 & biến giao diện Light/Dark/Midnight
├── server.ts               # Máy chủ Express local/Node + proxy AI API bảo mật + Firebase Admin quota
├── scripts/code-audit.ts   # Công cụ tự động quét lỗi cú pháp, runtime host & secret leak
├── firebase/               # Firebase Functions (parse-tasks, auto-schedule) cho static host
└── .github/workflows/      # CI/CD kiểm tra code & deploy GitHub Pages tự động
```

## Chạy trên máy cá nhân (Local)
```bash
cp .env.example .env
# Để trống OPENROUTER_API_KEY="" ở local để không lưu khóa bí mật trên máy; chỉ điền VITE_FIREBASE_* nếu cần test đồng bộ
npm install
npm run check
npm run dev
```
Mở trình duyệt tại `http://localhost:3000`.

## Quy trình trước khi push code phát triển tiếp lên GitHub
```bash
npm run check   # Chạy tsc --noEmit + code-audit.ts
npm run build   # Kiểm tra đóng gói production trong dist/
```
Xem chi tiết cấu hình Firebase & GitHub Pages tại [README_DEPLOY.md](./README_DEPLOY.md).