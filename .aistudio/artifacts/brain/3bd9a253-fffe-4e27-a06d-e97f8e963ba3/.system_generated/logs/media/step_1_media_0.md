# AI SCHEDULER PRO – TECHNICAL AUDIT & LOCAL AI HANDOFF SPECIFICATION

> **Bối cảnh & Mục đích:** Tài liệu này phục vụ mục đích học tập, nghiên cứu và phát triển sản phẩm dự án **AI Scheduler Pro**. Nội dung bao gồm: (1) Phân tích các rủi ro kỹ thuật và thay đổi bắt buộc khi triển khai ứng dụng thành **trang web công khai trên Internet (Public Web)**; (2) Chỉ dẫn cấu trúc thư mục & yêu cầu kỹ thuật dành cho AI lập trình trên máy tính cá nhân; và (3) **Toàn bộ mã nguồn gốc (`AI_Scheduler_App.html`)** để AI tiếp nhận nâng cấp trực tiếp mà không làm mất logic cốt lõi.

---

## PHẦN 1: DỰ ĐOÁN CÁC VẤN ĐỀ & THAY ĐỔI BẮT BUỘC KHI PUBLIC LÊN INTERNET

Hiện tại, mã nguồn `AI_Scheduler_App.html` hoạt động ở mức **Interactive Prototype** (chạy tốt trên trình duyệt cục bộ). Khi đưa lên mạng công khai (ví dụ: *GitHub Pages*, *Vercel*, *Cloudflare Pages*) cho nhiều người dùng truy cập đồng thời, hệ thống sẽ gặp **7 điểm nghẽn nghiêm trọng** cần nâng cấp:

### 1. Bảo mật API Key của Gemini (Critical Security)
* **Hiện trạng:** Trong hàm `parseRawTxtToTasks()`, biến `const apiKey = "";` đang để trống. Nếu điền trực tiếp khóa API từ Google AI Studio vào file HTML tĩnh trên GitHub, bất kỳ người dùng nào nhấn `Ctrl + U` (View Source) hoặc mở DevTools đều có thể lấy cắp khóa API và sử dụng hết hạn mức (quota) của bạn.
* **Giải pháp bắt buộc:**
  * Tạo một **Serverless Proxy Function** (khuyên dùng *Supabase Edge Functions* hoặc *Cloudflare Workers*).
  * Trình duyệt chỉ gửi đoạn văn bản thô `.txt` lên Endpoint của Proxy; Proxy sẽ đọc biến môi trường bí mật `GEMINI_API_KEY` trên máy chủ, gọi Gemini API rồi trả kết quả JSON sạch về cho giao diện web.

### 2. Bổ sung Giao diện Đăng nhập (Supabase Auth) & Tự động Đồng bộ Database
* **Hiện trạng:** Tab 4 đã thiết kế sẵn cấu trúc 3 bảng SQL (`user_profiles`, `user_schedules`, `account_permissions`) và các luật **Row Level Security (RLS)** kiểm tra `auth.uid()`, nhưng giao diện web **chưa có màn hình Đăng ký / Đăng nhập** và chưa gọi hàm đồng bộ dữ liệu (`upsert` / `select`). Khi public lên mạng, nếu chưa đăng nhập, mọi truy vấn tới Supabase đều sẽ bị RLS từ chối.
* **Giải pháp bắt buộc:**
  * Bổ sung Modal **Đăng nhập / Đăng ký** (Email + Mật khẩu hoặc Google OAuth thông qua `supabase.auth.signInWithPassword` / `signInWithOAuth`).
  * Viết hàm `loadUserDataFromSupabase()` ngay khi đăng nhập thành công và `autoSaveToSupabase()` tự động lưu `appState` (`tasks`, `bufferBlocks`, `fixedBusySlots`, `aiBrain`, `lastRawTxt`) lên Cloud mỗi khi lịch thay đổi (tránh mất dữ liệu khi tải lại trang `F5`).

### 3. Gia cố Bảo mật Cầu nối Máy tính Cá nhân (`bridge-server.js`)
* **Hiện trạng:** File `bridge-server.js` hiện đang mở `Access-Control-Allow-Origin: *` và nhận lệnh `POST /sync` mà không kiểm tra mã xác thực. Khi bạn mở Cloudflare Tunnel công khai, nếu người lạ dò ra đường dẫn `https://xxx.trycloudflare.com`, họ có thể gửi dữ liệu rác ghi đè vào thư mục `ai_scheduler_data` trên máy tính của bạn.
* **Giải pháp bắt buộc:**
  * Thêm biến môi trường `BRIDGE_SECRET_TOKEN` trong `bridge-server.js` và yêu cầu header `x-bridge-token` từ giao diện Web (trả về lỗi `401 Unauthorized` nếu sai hoặc thiếu token).
  * Giới hạn `Access-Control-Allow-Origin` chỉ cho phép đúng tên miền trang web của bạn (ví dụ: `https://ten-tai-khoan.github.io`) thay vì dấu `*`.
  * Giới hạn kích thước payload nhận vào (`<= 200KB`) để chống tấn công làm đầy ổ cứng.

### 4. Hỗ trợ Kéo – Thả (Drag & Drop) trên Điện thoại & Máy tính bảng (Mobile UX)
* **Hiện trạng:** Lưới thời khóa biểu đang dùng sự kiện chuột HTML5 mặc định (`draggable="true"`, `ondragstart`, `ondrop`). Trên trình duyệt cảm ứng (iOS Safari, Android Chrome), thao tác kéo thả này **không hoạt động**.
* **Giải pháp bắt buộc:** Bổ sung cơ chế tương tác kép **"Chạm chọn nhiệm vụ ở Kho → Chạm vào ô giờ trên Lịch để xếp"** (Tap-to-Assign) chạy song song với thao tác kéo thả chuột trên máy tính.

### 5. Nhắc nhở Chạy ngầm & Xuất Lịch Chuẩn `.ics` (Calendar Integration)
* **Hiện trạng:** Bộ đếm Pomodoro và thông báo chuông chỉ chạy khi tab trình duyệt đang mở (`setInterval`). Khi người dùng đóng trình duyệt hoặc tắt màn hình điện thoại, thông báo sẽ ngừng hoạt động.
* **Giải pháp bắt buộc:**
  * Bổ sung nút **"Xuất file lịch `.ics` (iCalendar)"** để người dùng nhập trực tiếp toàn bộ thời khóa biểu tuần vào **Google Calendar** hoặc **Apple Calendar** thật trên điện thoại và nhận thông báo chuẩn từ hệ điều hành.
  * Tích hợp Web Notifications API (`Notification.requestPermission()`) kèm Service Worker cơ bản.

### 6. Kiểm soát Dung lượng Đầu vào, Loading State & Xử lý Lỗi Mạng
* **Hiện trạng:** Người dùng công khai có thể tải lên file `.txt` quá lớn hoặc bấm liên tục vào nút phân tích AI.
* **Giải pháp bắt buộc:** Giới hạn dung lượng file `.txt` tải lên tối đa `50KB` (hoặc `5.000 ký tự`), hiển thị **Loading Spinner** và khóa tạm nút bấm trong lúc chờ AI phản hồi, đồng thời giữ nguyên bộ phân tích dự phòng cục bộ (`deterministicTxtParser`) nếu mất kết nối mạng.

### 7. Chuẩn hóa Cấu trúc Thư mục Dự án trên Máy tính để Deploy
* **Hiện trạng:** Toàn bộ ứng dụng đang nằm trong 1 file duy nhất `AI_Scheduler_App.html`.
* **Giải pháp bắt buộc:** Khi đưa lên GitHub Pages / Vercel, cần đổi tên file chính thành `index.html`, bổ sung file `.gitignore` (chặn tuyệt đối việc đẩy file `.env` chứa khóa bí mật lên GitHub công khai) và tách các file hỗ trợ chạy cục bộ trên máy tính.

---

## PHẦN 2: CHỈ DẪN DÀNH CHO AI TRÊN MÁY TÍNH TIẾP NHẬN DỰ ÁN

> **Hướng dẫn sử dụng:** Hãy mở thư mục dự án trên máy tính của bạn (bằng Cursor, VS Code Copilot, Claude Code hoặc IDE có tích hợp AI), tạo hoặc mở file `.md` này và yêu cầu AI thực hiện theo đặc tả dưới đây.

### 1. Cấu trúc thư mục mục tiêu trên máy tính cần AI tạo ra
```text
AI-Scheduler-Pro/
├── index.html                                # Giao diện web chính (nâng cấp từ AI_Scheduler_App.html)
├── bridge-server.js                          # Server Node.js cục bộ đã gia cố bảo mật Token + CORS
├── .env.example                              # Mẫu biến môi trường (GEMINI_API_KEY, BRIDGE_SECRET_TOKEN)
├── .gitignore                                # Chặn commit .env và ai_scheduler_data/ lên GitHub
├── README_DEPLOY.md                          # Hướng dẫn chạy Local Bridge & Deploy GitHub Pages / Supabase
└── supabase/
    └── functions/
        └── parse-tasks/
            └── index.ts                      # Supabase Edge Function gọi Gemini API an toàn
```

### 2. Bốn trụ cột nghiệp vụ BẮT BUỘC GIỮ NGUYÊN từ mã nguồn gốc
1. **Hybrid `.TXT` Parser (`parseRawTxtToTasks` + `deterministicTxtParser`):** Bóc tách văn bản thô thành nhiệm vụ có đủ 5 thuộc tính: `title`, `subject`, `duration`, `load` (`high`/`medium`/`low`), và `technique`.
2. **Conflict-Free Auto-Scheduler (`runAutoScheduler`):** Khóa chặt các ô giờ bận cố định theo **Role**, ưu tiên xếp môn tải lượng nhận thức cao (`high`) vào **Khung Giờ Vàng**, tránh xếp môn nặng sau 21:00 khi `avoidLateNight = true`, và tự động chèn **2 khung Buffer Time (45 phút)**.
3. **Self-Training Feedback Loop (`handleFeedbackSubmit`):** Đọc báo cáo năng suất cuối ngày để tự động cập nhật `aiBrain.timeMultiplier`, `goldenSlot`, `avoidLateNight`, `bufferCount` và `subjectTechniques`.
4. **Supabase Schema & RLS:** Giữ nguyên cấu trúc 3 bảng (`user_profiles`, `user_schedules`, `account_permissions`) và luật phân quyền chia sẻ lịch (`read` / `edit`).

### 3. Danh sách nhiệm vụ cụ thể giao cho AI trên máy tính thực hiện
1. **Refactor `AI_Scheduler_App.html` thành `index.html`:**
   * Thêm nút **Đăng nhập / Đăng ký** trên thanh Header và Modal xác thực dùng Supabase Auth (sử dụng sẵn Project URL người dùng nhập và Publishable Key `sb_publishable_qWn1FTltnWkci6I2cGhMPw_LLyjogFw`).
   * Viết hàm `syncStateToSupabase()` và `loadStateFromSupabase()` đồng bộ tự động vào bảng `user_profiles` và `user_schedules`.
   * Cập nhật `parseRawTxtToTasks()` để gọi qua URL Supabase Edge Function (`/functions/v1/parse-tasks`) kèm loading spinner; nếu chưa cấu hình Edge Function thì tự động chuyển về `deterministicTxtParser()`.
   * Thêm chế độ **Tap-to-Assign** (chạm chọn thẻ nhiệm vụ ở cột trái, chạm vào ô trống trên bảng tuần để đặt lịch) để dùng mượt trên điện thoại.
   * Thêm nút **"Xuất file `.ics`"** chuyển đổi các nhiệm vụ đã xếp lịch trong tuần thành chuẩn `VCALENDAR` / `VEVENT` để nhập vào Google Calendar.
2. **Tạo file `supabase/functions/parse-tasks/index.ts`:** Nhận `{ rawText }`, kiểm tra độ dài `<= 5000` ký tự, lấy `Deno.env.get("GEMINI_API_KEY")`, gọi model `gemini-2.5-flash` với `responseSchema` JSON và trả về danh sách nhiệm vụ.
3. **Tạo file `bridge-server.js` bản nâng cấp bảo mật:** Bắt buộc kiểm tra header `x-bridge-token` khớp với `process.env.BRIDGE_SECRET_TOKEN`, giới hạn `Origin` và ghi an toàn vào thư mục `./ai_scheduler_data`.

---

## PHẦN 3: TOÀN BỘ MÃ NGUỒN HIỆN TẠI (`AI_Scheduler_App.html`)

```html
<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>AI Scheduler Pro – Tự Phân Tích .TXT, Xếp Lịch & Tự Huấn Luyện</title>
  <!-- Tailwind CSS -->
  <script src="https://cdn.tailwindcss.com"></script>
  <!-- Supabase JS SDK -->
  <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>
  <!-- Fonts -->
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600;700&display=swap" rel="stylesheet">

  <style>
    :root {
      --bg-app: #f8fafc;
      --bg-card: #ffffff;
      --bg-subtle: #f1f5f9;
      --text-main: #0f172a;
      --text-muted: #475569;
      --border-color: #e2e8f0;
      --accent: #2563eb;
      --accent-hover: #1d4ed8;
    }

    body.theme-dark {
      --bg-app: #090d16;
      --bg-card: #111827;
      --bg-subtle: #1e293b;
      --text-main: #f8fafc;
      --text-muted: #94a3b8;
      --border-color: #334155;
    }

    body.theme-midnight {
      --bg-app: #0b1120;
      --bg-card: #0f172a;
      --bg-subtle: #1e293b;
      --text-main: #e2e8f0;
      --text-muted: #94a3b8;
      --border-color: #1e3a8a;
    }

    body {
      font-family: 'Be Vietnam Pro', -apple-system, BlinkMacSystemFont, sans-serif;
      background-color: var(--bg-app);
      color: var(--text-main);
      transition: background-color 0.2s ease, color 0.2s ease;
    }

    .font-mono-code {
      font-family: 'JetBrains Mono', monospace;
    }

    .app-card {
      background-color: var(--bg-card);
      border: 1px solid var(--border-color);
      border-radius: 12px;
      box-shadow: 0 2px 10px rgba(15, 23, 42, 0.04);
    }

    .app-subtle {
      background-color: var(--bg-subtle);
      border: 1px solid var(--border-color);
    }

    .app-input {
      background-color: var(--bg-card);
      border: 1px solid var(--border-color);
      color: var(--text-main);
      border-radius: 8px;
      padding: 8px 12px;
      font-size: 13px;
      outline: none;
      transition: border-color 0.15s ease;
    }

    .app-input:focus {
      border-color: var(--accent);
    }

    /* Drag & Drop Visual States */
    .drop-slot {
      transition: all 0.15s ease;
      min-height: 54px;
    }
    .drop-slot.drag-over {
      background-color: rgba(37, 99, 235, 0.16) !important;
      border: 2px dashed #2563eb !important;
    }
    .draggable-task {
      cursor: grab;
      transition: transform 0.12s ease, box-shadow 0.12s ease;
    }
    .draggable-task:active {
      cursor: grabbing;
      transform: scale(0.98);
    }

    /* Custom Scrollbar */
    ::-webkit-scrollbar {
      width: 6px;
      height: 6px;
    }
    ::-webkit-scrollbar-track {
      background: transparent;
    }
    ::-webkit-scrollbar-thumb {
      background: #94a3b8;
      border-radius: 999px;
    }
  </style>
</head>
<body class="min-h-screen flex flex-col">

  <!-- ==================== TOP NAVIGATION BAR ==================== -->
  <header class="app-card rounded-none border-x-0 border-t-0 sticky top-0 z-40 px-4 lg:px-6 py-3">
    <div class="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-3">
      <!-- Brand -->
      <div class="flex items-center gap-3">
        <div class="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600 to-emerald-500 flex items-center justify-center text-white font-extrabold text-lg shadow-md">
          AI
        </div>
        <div>
          <div class="flex items-center gap-2">
            <h1 class="font-extrabold text-base sm:text-lg tracking-tight">AI Scheduler Pro</h1>
            <span class="text-[11px] font-mono-code font-bold px-2 py-0.5 rounded-full bg-blue-600/15 text-blue-600">Self-Training v2.5</span>
          </div>
          <p class="text-xs opacity-75 hidden sm:block">Phân tích .TXT • Xếp lịch theo Role &amp; Giờ vàng • Tự học từ Feedback</p>
        </div>
      </div>

      <!-- Main Navigation Tabs -->
      <nav class="flex items-center gap-1.5 overflow-x-auto py-1">
        <button onclick="switchTab('workspace')" id="tab-btn-workspace" class="tab-btn px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold bg-blue-600 text-white transition">
          1. Lịch Biểu &amp; Nhập .TXT
        </button>
        <button onclick="switchTab('training')" id="tab-btn-training" class="tab-btn px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold opacity-80 hover:opacity-100 transition">
          2. Báo Cáo &amp; AI Tự Học
        </button>
        <button onclick="switchTab('roles')" id="tab-btn-roles" class="tab-btn px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold opacity-80 hover:opacity-100 transition">
          3. Role &amp; Giờ Bận Cố Định
        </button>
        <button onclick="switchTab('backend')" id="tab-btn-backend" class="tab-btn px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold opacity-80 hover:opacity-100 transition">
          4. Supabase, Share &amp; Local PC
        </button>
      </nav>

      <!-- Right Quick Actions: Focus Timer, Notifications, UI Settings -->
      <div class="flex items-center gap-2">
        <!-- Mini Focus Timer -->
        <div class="app-subtle px-3 py-1.5 rounded-lg flex items-center gap-2 text-xs">
          <span class="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
          <span id="timer-display" class="font-mono-code font-bold">25:00</span>
          <button onclick="toggleTimer()" id="timer-toggle-btn" class="px-2 py-0.5 rounded bg-emerald-600 text-white font-semibold hover:bg-emerald-700">Bắt đầu</button>
          <button onclick="resetTimer()" class="opacity-70 hover:opacity-100 font-bold" title="Đặt lại">↺</button>
        </div>

        <!-- Notification Bell -->
        <button onclick="toggleNotificationDrawer()" class="app-subtle p-2 rounded-lg relative hover:border-blue-500 transition" title="Hệ thống thông báo nhắc lịch">
          <span class="text-sm">🔔</span>
          <span id="notif-badge" class="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">2</span>
        </button>

        <!-- UI Appearance Button -->
        <button onclick="openModal('ui-modal')" class="app-subtle px-3 py-2 rounded-lg text-xs font-bold hover:border-blue-500 transition flex items-center gap-1.5">
          <span>🎨</span>
          <span class="hidden md:inline">Giao diện</span>
        </button>
      </div>
    </div>
  </header>

  <!-- ==================== MAIN CONTENT CONTAINER ==================== -->
  <main class="flex-1 max-w-[1440px] w-full mx-auto p-4 lg:p-6">

    <!-- ===================================================================== -->
    <!-- TAB 1: WORKSPACE (TXT PARSER + TASK BACKLOG + DRAG-DROP TIMETABLE)    -->
    <!-- ===================================================================== -->
    <section id="view-workspace" class="space-y-5">
      <!-- Top Action & AI Status Banner -->
      <div class="app-card p-4 flex flex-wrap items-center justify-between gap-4">
        <div class="flex flex-wrap items-center gap-3">
          <span class="px-3 py-1 rounded-full text-xs font-bold bg-blue-600/15 text-blue-600" id="active-role-pill">
            Role: Học sinh THPT (10A7)
          </span>
          <span class="px-3 py-1 rounded-full text-xs font-bold bg-amber-500/15 text-amber-600" id="golden-hours-pill">
            Giờ vàng: 19:00 – 21:00
          </span>
          <span class="px-3 py-1 rounded-full text-xs font-bold bg-emerald-600/15 text-emerald-600" id="ai-brain-pill">
            AI Brain: Đã học 39 phiên • Hệ số thời gian 1.10x
          </span>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <button onclick="openModal('txt-parser-modal')" class="px-4 py-2 rounded-lg text-xs sm:text-sm font-bold bg-slate-800 text-white hover:bg-slate-700 transition flex items-center gap-1.5">
            <span>📄</span> Nhập &amp; Phân tích file .TXT
          </button>
          <button onclick="runAutoScheduler()" class="px-4 py-2 rounded-lg text-xs sm:text-sm font-bold bg-gradient-to-r from-blue-600 to-emerald-600 text-white shadow hover:opacity-95 transition flex items-center gap-1.5">
            <span>⚡</span> Tự động xếp Thời Khóa Biểu AI
          </button>
          <button onclick="clearGeneratedSchedule()" class="app-subtle px-3 py-2 rounded-lg text-xs font-semibold hover:border-rose-500 hover:text-rose-600 transition">
            Xóa lịch tự xếp
          </button>
        </div>
      </div>

      <!-- Main 2-Column Workspace: Left Backlog (34%) + Right Timetable Grid (66%) -->
      <div class="grid grid-cols-1 xl:grid-cols-12 gap-5">

        <!-- LEFT: TASK & ASSIGNMENT BACKLOG (DRAGGABLE) -->
        <div class="xl:col-span-4 app-card p-4 flex flex-col gap-3 max-h-[780px]">
          <div class="flex items-center justify-between border-b pb-3" style="border-color: var(--border-color);">
            <div>
              <h2 class="font-extrabold text-base">Kho Nhiệm Vụ &amp; Bài Học</h2>
              <p class="text-xs opacity-75">Kéo thả vào ô lịch bên phải hoặc bấm "Xếp tự động"</p>
            </div>
            <button onclick="openModal('add-task-modal')" class="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-bold hover:bg-blue-700">
              + Thêm việc
            </button>
          </div>

          <!-- Filter Bar -->
          <div class="flex items-center gap-2">
            <select id="task-filter-status" onchange="renderTaskBacklog()" class="app-input text-xs flex-1">
              <option value="all">Tất cả nhiệm vụ</option>
              <option value="pending">Chưa xếp lịch (Backlog)</option>
              <option value="scheduled">Đã lên lịch</option>
            </select>
            <select id="task-filter-load" onchange="renderTaskBacklog()" class="app-input text-xs flex-1">
              <option value="all">Mọi mức độ khó</option>
              <option value="high">Tư duy nặng (Giờ vàng)</option>
              <option value="medium">Trung bình</option>
              <option value="low">Nhẹ nhàng</option>
            </select>
          </div>

          <!-- Task List Container -->
          <div id="task-backlog-list" class="flex-1 overflow-y-auto space-y-2.5 pr-1">
            <!-- Rendered dynamically via JS -->
          </div>

          <!-- Quick Legend -->
          <div class="app-subtle p-2.5 rounded-lg text-[11px] flex flex-wrap justify-between gap-2 opacity-90">
            <span>🔴 Tư duy nặng (Ưu tiên giờ vàng)</span>
            <span>🟡 Trung bình</span>
            <span>🟢 Nhẹ / Ôn tập</span>
          </div>
        </div>

        <!-- RIGHT: INTERACTIVE WEEKLY TIMETABLE GRID -->
        <div class="xl:col-span-8 app-card p-4 flex flex-col gap-3 overflow-hidden">
          <div class="flex flex-wrap items-center justify-between gap-2 border-b pb-3" style="border-color: var(--border-color);">
            <div>
              <h2 class="font-extrabold text-base">Khung Thời Gian Biểu Tuần (Tương Tác Kéo Thả)</h2>
              <p class="text-xs opacity-75">Tự động khóa giờ bận cố định theo Role &amp; chèn 2 khung Buffer Time (45p)</p>
            </div>
            <div class="flex items-center gap-2 text-xs">
              <span class="px-2.5 py-1 rounded bg-slate-500/15 font-semibold">🔒 Giờ bận Role</span>
              <span class="px-2.5 py-1 rounded bg-amber-500/15 text-amber-600 font-semibold">⭐ Giờ vàng</span>
              <span class="px-2.5 py-1 rounded bg-purple-500/15 text-purple-600 font-semibold">🛡️ Buffer Time</span>
            </div>
          </div>

          <!-- Scrollable Timetable Matrix -->
          <div class="overflow-x-auto flex-1">
            <table class="w-full border-collapse min-w-[760px] text-xs" id="timetable-grid">
              <!-- Generated dynamically by renderTimetable() -->
            </table>
          </div>
        </div>
      </div>
    </section>

    <!-- ===================================================================== -->
    <!-- TAB 2: DAILY PRODUCTIVITY REPORT & AI SELF-TRAINING LOOP              -->
    <!-- ===================================================================== -->
    <section id="view-training" class="hidden space-y-5">
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">

        <!-- Left: Daily Productivity & AI Evaluation Form -->
        <div class="lg:col-span-5 app-card p-5 space-y-4">
          <div class="border-b pb-3" style="border-color: var(--border-color);">
            <span class="text-[11px] font-bold uppercase tracking-wider text-emerald-600">Vòng lặp phản hồi cuối ngày</span>
            <h2 class="font-extrabold text-lg">Báo Cáo Năng Suất &amp; Đánh Giá Lịch AI</h2>
            <p class="text-xs opacity-75 mt-1">Dữ liệu bạn nhập sẽ huấn luyện lại bộ trọng số của AI để tối ưu lịch ngày mai.</p>
          </div>

          <form id="feedback-form" onsubmit="handleFeedbackSubmit(event)" class="space-y-3.5 text-xs">
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="font-bold block mb-1">Môn học / Phiên vừa học</label>
                <input type="text" id="fb-subject" required placeholder="VD: Hóa học / Toán" class="app-input w-full" value="Hóa học" />
              </div>
              <div>
                <label class="font-bold block mb-1">Khung giờ thực hiện</label>
                <select id="fb-slot" class="app-input w-full">
                  <option value="07:00-09:00">07:00 – 09:00 (Sáng)</option>
                  <option value="13:30-15:30">13:30 – 15:30 (Chiều)</option>
                  <option value="19:00-21:00" selected>19:00 – 21:00 (Tối sớm)</option>
                  <option value="21:00-23:00">21:00 – 23:00 (Tối muộn)</option>
                </select>
              </div>
            </div>

            <div class="grid grid-cols-3 gap-3">
              <div>
                <label class="font-bold block mb-1">Dự kiến (phút)</label>
                <input type="number" id="fb-planned" required min="10" max="300" value="45" class="app-input w-full" />
              </div>
              <div>
                <label class="font-bold block mb-1">Lãng phí (phút)</label>
                <input type="number" id="fb-wasted" required min="0" max="300" value="15" class="app-input w-full" />
              </div>
              <div>
                <label class="font-bold block mb-1">Hoàn thành (%)</label>
                <input type="number" id="fb-completion" required min="0" max="100" value="75" class="app-input w-full" />
              </div>
            </div>

            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="font-bold block mb-1">Mức độ tập trung (1–10)</label>
                <input type="range" id="fb-focus" min="1" max="10" value="6" oninput="document.getElementById('fb-focus-val').textContent = this.value + '/10'" class="w-full accent-blue-600" />
                <div class="text-right font-mono-code font-bold text-blue-600" id="fb-focus-val">6/10</div>
              </div>
              <div>
                <label class="font-bold block mb-1">Đánh giá lịch AI (1–5 ⭐)</label>
                <select id="fb-rating" class="app-input w-full">
                  <option value="5">⭐⭐⭐⭐⭐ Rất hợp lý</option>
                  <option value="4">⭐⭐⭐⭐ Khá tốt</option>
                  <option value="3" selected>⭐⭐⭐ Hơi dồn / Cần chỉnh</option>
                  <option value="2">⭐⭐ Quá tải / Khó theo</option>
                  <option value="1">⭐ Vỡ kế hoạch hoàn toàn</option>
                </select>
              </div>
            </div>

            <div>
              <label class="font-bold block mb-1">Nguyên nhân chính gây mất tập trung / trễ lịch</label>
              <select id="fb-cause" class="app-input w-full">
                <option value="none">Không có – Tập trung tốt</option>
                <option value="fatigue">Mệt mỏi / Cạn năng lượng cuối ngày</option>
                <option value="distraction">Thông báo Điện thoại / MXH / Game</option>
                <option value="unexpected">Phát sinh bài tập đột xuất trên lớp</option>
                <option value="underestimated">Bài khó hơn dự kiến (thiếu thời gian)</option>
              </select>
            </div>

            <div>
              <label class="font-bold block mb-1">Nhận xét chi tiết gửi AI tự huấn luyện</label>
              <textarea id="fb-note" rows="2" class="app-input w-full" placeholder="VD: Khung 21h hơi buồn ngủ, môn Hóa cần chia nhỏ theo Pomodoro 25/5 và tăng thêm 15 phút..."></textarea>
            </div>

            <button type="submit" class="w-full py-2.5 rounded-lg bg-gradient-to-r from-emerald-600 to-blue-600 text-white font-extrabold text-sm shadow hover:opacity-95 transition">
              🧠 Gửi Báo Cáo &amp; Huấn Luyện Lại AI Ngay
            </button>
          </form>
        </div>

        <!-- Right: AI Learned Weights Inspector & History -->
        <div class="lg:col-span-7 space-y-5">
          <!-- Learned Weights Card -->
          <div class="app-card p-5 space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-2 border-b pb-3" style="border-color: var(--border-color);">
              <div>
                <h2 class="font-extrabold text-lg">Bộ Nhớ &amp; Trọng Số Tự Huấn Luyện Của AI (AI Brain State)</h2>
                <p class="text-xs opacity-75">Các tham số này tự động biến đổi mỗi khi bạn nộp báo cáo năng suất</p>
              </div>
              <button onclick="exportLearnedBrain()" class="app-subtle px-3 py-1.5 rounded-lg text-xs font-bold hover:border-blue-500">
                💾 Xuất file ai_brain.json
              </button>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3" id="ai-weights-cards">
              <!-- Populated dynamically -->
            </div>

            <div class="app-subtle p-3.5 rounded-xl space-y-2">
              <div class="text-xs font-extrabold uppercase tracking-wider text-blue-600">Quy luật AI vừa rút ra từ phản hồi của bạn:</div>
              <ul id="ai-learned-rules-list" class="text-xs space-y-1.5 list-disc pl-5">
                <!-- Populated dynamically -->
              </ul>
            </div>
          </div>

          <!-- Feedback Logs History -->
          <div class="app-card p-5 space-y-3">
            <h3 class="font-extrabold text-base">Lịch Sử Báo Cáo Năng Suất Đã Dùng Để Train AI</h3>
            <div class="overflow-x-auto max-h-[260px]">
              <table class="w-full text-left border-collapse text-xs">
                <thead>
                  <tr class="border-b" style="border-color: var(--border-color);">
                    <th class="py-2 px-2">Phiên / Môn</th>
                    <th class="py-2 px-2">Khung giờ</th>
                    <th class="py-2 px-2">Tập trung</th>
                    <th class="py-2 px-2">Hoàn thành</th>
                    <th class="py-2 px-2">Tác nhân</th>
                    <th class="py-2 px-2">Điều chỉnh của AI</th>
                  </tr>
                </thead>
                <tbody id="feedback-history-tbody">
                  <!-- Rendered via JS -->
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- ===================================================================== -->
    <!-- TAB 3: USER ROLES, FIXED BUSY HOURS & GOLDEN HOURS SETUP              -->
    <!-- ===================================================================== -->
    <section id="view-roles" class="hidden space-y-5">
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <!-- Left: Role Preset & Golden Hours -->
        <div class="lg:col-span-5 app-card p-5 space-y-4">
          <div class="border-b pb-3" style="border-color: var(--border-color);">
            <h2 class="font-extrabold text-lg">1. Thiết Lập Role &amp; Khung Giờ Vàng</h2>
            <p class="text-xs opacity-75">Mỗi vai trò có lịch trình cố định và nhịp sinh học khác nhau</p>
          </div>

          <div class="space-y-3 text-xs">
            <div>
              <label class="font-bold block mb-1">Chọn Vai Trò (Role Preset)</label>
              <select id="role-select" onchange="applyRolePreset(this.value)" class="app-input w-full font-semibold">
                <option value="student_hs">Học sinh THPT (Học chính khóa Sáng &amp; Chiều)</option>
                <option value="student_uni">Sinh viên Đại học (Lịch tín chỉ linh hoạt)</option>
                <option value="worker">Nhân viên Văn phòng / Lập trình viên (08:30–17:30)</option>
                <option value="custom">Tùy chỉnh hoàn toàn (Custom Role)</option>
              </select>
            </div>

            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="font-bold block mb-1">Khung Giờ Vàng (Tập trung đỉnh cao)</label>
                <select id="golden-slot-select" onchange="updateGoldenHours()" class="app-input w-full">
                  <option value="07:00-09:00">07:00 – 09:00 (Sáng sớm)</option>
                  <option value="09:00-11:00">09:00 – 11:00 (Giữa sáng)</option>
                  <option value="19:00-21:00" selected>19:00 – 21:00 (Tối sớm)</option>
                  <option value="21:00-23:00">21:00 – 23:00 (Tối muộn)</option>
                </select>
              </div>
              <div>
                <label class="font-bold block mb-1">Số khung Buffer Time / Tuần</label>
                <select id="buffer-count-select" onchange="updateBufferSetting()" class="app-input w-full">
                  <option value="2" selected>2 khung (45p/khung – Khuyên dùng)</option>
                  <option value="3">3 khung (45p/khung – Lịch dày)</option>
                  <option value="1">1 khung (45p/khung)</option>
                </select>
              </div>
            </div>

            <div class="app-subtle p-3.5 rounded-xl space-y-2">
              <div class="font-bold text-blue-600">Nguyên tắc phân bổ tự động theo Role:</div>
              <p class="leading-relaxed opacity-85">
                Hệ thống sẽ <strong>tuyệt đối không xếp việc</strong> đè lên các ô <em>Giờ bận cố định</em> bên phải. Các môn có độ khó nhận thức cao sẽ được ưu tiên đặt vào <strong>Khung Giờ Vàng</strong>.
              </p>
            </div>
          </div>
        </div>

        <!-- Right: Fixed Busy Hours Manager -->
        <div class="lg:col-span-7 app-card p-5 space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-2 border-b pb-3" style="border-color: var(--border-color);">
            <div>
              <h2 class="font-extrabold text-lg">2. Danh Sách Khung Giờ Bận Cố Định Theo Role</h2>
              <p class="text-xs opacity-75">VD: Lịch học trên trường, ca làm việc, lịch học thêm cố định</p>
            </div>
          </div>

          <!-- Add New Busy Block Form -->
          <div class="grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs">
            <select id="busy-day" class="app-input">
              <option value="weekdays">Thứ 2 – Thứ 6</option>
              <option value="T2">Chỉ Thứ 2</option>
              <option value="T3">Chỉ Thứ 3</option>
              <option value="T4">Chỉ Thứ 4</option>
              <option value="T5">Chỉ Thứ 5</option>
              <option value="T6">Chỉ Thứ 6</option>
              <option value="T7">Thứ 7</option>
              <option value="CN">Chủ Nhật</option>
            </select>
            <select id="busy-slot" class="app-input">
              <option value="07:00-09:00">07:00 – 09:00</option>
              <option value="09:00-11:00">09:00 – 11:00</option>
              <option value="13:30-15:30">13:30 – 15:30</option>
              <option value="15:30-17:30">15:30 – 17:30</option>
              <option value="17:30-19:00">17:30 – 19:00</option>
              <option value="19:00-21:00">19:00 – 21:00</option>
            </select>
            <input type="text" id="busy-label" placeholder="Tên lịch bận (VD: Học thêm Toán)" class="app-input" />
            <button onclick="addFixedBusySlot()" class="px-3 py-2 rounded-lg bg-blue-600 text-white font-bold hover:bg-blue-700">
              + Thêm giờ bận
            </button>
          </div>

          <!-- Busy Blocks List -->
          <div id="fixed-busy-list" class="space-y-2 max-h-[320px] overflow-y-auto">
            <!-- Rendered dynamically -->
          </div>
        </div>
      </div>
    </section>

    <!-- ===================================================================== -->
    <!-- TAB 4: SUPABASE SQL/RLS, ACCOUNT SHARING & LOCAL PC / GITHUB BRIDGE   -->
    <!-- ===================================================================== -->
    <section id="view-backend" class="hidden space-y-5">
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">

        <!-- Column 1: Supabase Connection, Auth & Cross-Account Access Control -->
        <div class="lg:col-span-6 app-card p-5 space-y-4">
          <div class="border-b pb-3" style="border-color: var(--border-color);">
            <span class="text-[11px] font-bold uppercase tracking-wider text-blue-600">Cloud Database &amp; Multi-User Access</span>
            <h2 class="font-extrabold text-lg">Kết Nối Supabase &amp; Phân Quyền Tài Khoản</h2>
            <p class="text-xs opacity-75 mt-1">Đã tích hợp sẵn Publishable Key của bạn. Nhập Project URL để đồng bộ Cloud thật.</p>
          </div>

          <div class="space-y-3 text-xs">
            <div>
              <label class="font-bold block mb-1">Supabase Publishable / Anon Key (Đã cấu hình)</label>
              <input type="text" id="sb-anon-key" readonly value="sb_publishable_qWn1FTltnWkci6I2cGhMPw_LLyjogFw" class="app-input w-full font-mono-code text-[11px] opacity-80" />
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div class="sm:col-span-2">
                <label class="font-bold block mb-1">Supabase Project URL</label>
                <input type="url" id="sb-url" placeholder="https://your-project-id.supabase.co" class="app-input w-full font-mono-code" />
              </div>
              <div class="flex items-end">
                <button onclick="connectSupabase()" class="w-full py-2 rounded-lg bg-emerald-600 text-white font-bold hover:bg-emerald-700">
                  Kết nối Supabase
                </button>
              </div>
            </div>
            <div id="sb-status-banner" class="app-subtle p-2.5 rounded-lg font-semibold text-amber-600">
              Trạng thái: Đang chạy chế độ Cục bộ (Local Mode) – Nhập URL Supabase để bật Cloud Sync.
            </div>
          </div>

          <!-- Cross-User Permission Manager -->
          <div class="border-t pt-3 space-y-3 text-xs" style="border-color: var(--border-color);">
            <h3 class="font-extrabold text-sm">Cấp Quyền Truy Cập Giữa Các Tài Khoản (Share Schedule)</h3>
            <div class="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <input type="email" id="share-email" placeholder="Email bạn học / GV..." class="app-input sm:col-span-2" />
              <select id="share-permission" class="app-input">
                <option value="read">Chỉ xem (View)</option>
                <option value="edit">Chỉnh sửa (Edit)</option>
              </select>
              <button onclick="grantUserAccess()" class="px-3 py-2 rounded-lg bg-blue-600 text-white font-bold hover:bg-blue-700">
                Cấp quyền
              </button>
            </div>
            <div id="shared-users-list" class="space-y-1.5">
              <!-- Populated dynamically -->
            </div>
          </div>

          <!-- Supabase SQL Schema & RLS Rules -->
          <div class="border-t pt-3 space-y-2 text-xs" style="border-color: var(--border-color);">
            <div class="flex items-center justify-between">
              <h3 class="font-extrabold text-sm">Mã SQL &amp; RLS Rules Dán Vào Supabase SQL Editor</h3>
              <button onclick="copyTextById('supabase-sql-code')" class="px-2.5 py-1 rounded bg-slate-800 text-white font-bold text-[11px] hover:bg-slate-700">
                📋 Copy SQL
              </button>
            </div>
            <pre id="supabase-sql-code" class="app-subtle p-3 rounded-lg font-mono-code text-[11px] overflow-x-auto max-h-[210px] leading-relaxed select-all">-- 1. Bảng hồ sơ & Role người dùng
CREATE TABLE IF NOT EXISTS public.user_profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT UNIQUE NOT NULL,
  role_type TEXT DEFAULT 'student_hs',
  golden_hours TEXT DEFAULT '19:00-21:00',
  fixed_busy_slots JSONB DEFAULT '[]'::jsonb,
  ai_brain_weights JSONB DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Bảng nhiệm vụ & thời khóa biểu
CREATE TABLE IF NOT EXISTS public.user_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  tasks_data JSONB DEFAULT '[]'::jsonb,
  schedule_blocks JSONB DEFAULT '[]'::jsonb,
  raw_txt_logs TEXT,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Bảng phân quyền truy cập chéo giữa tài khoản
CREATE TABLE IF NOT EXISTS public.account_permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  grantee_email TEXT NOT NULL,
  permission_level TEXT CHECK (permission_level IN ('read', 'edit')) DEFAULT 'read',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(owner_id, grantee_email)
);

-- 4. Bật Row Level Security (RLS)
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.account_permissions ENABLE ROW LEVEL SECURITY;

-- Rule: Chủ sở hữu toàn quyền trên dữ liệu của mình
CREATE POLICY "Owner full access profiles" ON public.user_profiles
  FOR ALL USING (auth.uid() = id);

CREATE POLICY "Owner full access permissions" ON public.account_permissions
  FOR ALL USING (auth.uid() = owner_id);

-- Rule: Cho phép xem lịch nếu được chủ sở hữu cấp quyền 'read' hoặc 'edit'
CREATE POLICY "Shared read access schedules" ON public.user_schedules
  FOR SELECT USING (
    auth.uid() = owner_id OR EXISTS (
      SELECT 1 FROM public.account_permissions p
      WHERE p.owner_id = user_schedules.owner_id
        AND p.grantee_email = (auth.jwt() ->> 'email')
    )
  );

-- Rule: Cho phép sửa lịch nếu được cấp quyền 'edit'
CREATE POLICY "Shared edit access schedules" ON public.user_schedules
  FOR UPDATE USING (
    auth.uid() = owner_id OR EXISTS (
      SELECT 1 FROM public.account_permissions p
      WHERE p.owner_id = user_schedules.owner_id
        AND p.grantee_email = (auth.jwt() ->> 'email')
        AND p.permission_level = 'edit'
    )
  );</pre>
          </div>
        </div>

        <!-- Column 2: Save Data to Local Project Folder & GitHub-to-PC Network Bridge -->
        <div class="lg:col-span-6 app-card p-5 space-y-4">
          <div class="border-b pb-3" style="border-color: var(--border-color);">
            <span class="text-[11px] font-bold uppercase tracking-wider text-emerald-600">Local File Sync &amp; GitHub Pages Bridge</span>
            <h2 class="font-extrabold text-lg">Lưu Dữ Liệu Về Thư Mục Máy Tính &amp; Cầu Nối GitHub</h2>
            <p class="text-xs opacity-75 mt-1">Ghi trực tiếp file <code>.txt</code> và <code>ai_brain.json</code> vào thư mục dự án trên máy bạn.</p>
          </div>

          <!-- Direct Folder Binding (File System Access API) -->
          <div class="app-subtle p-4 rounded-xl space-y-3 text-xs">
            <div class="flex items-center justify-between">
              <span class="font-extrabold text-sm">Cách 1: Ghi trực tiếp vào thư mục dự án trên máy (Trình duyệt)</span>
              <span id="local-folder-status" class="px-2 py-0.5 rounded bg-slate-500/20 font-mono-code text-[11px]">Chưa chọn thư mục</span>
            </div>
            <p class="opacity-85 leading-relaxed">
              Bấm nút bên dưới để chọn thư mục dự án trên máy tính (VD: <code>LapThoiGianBieu</code>). Mọi file <code>.txt</code> bạn tải lên và dữ liệu AI tự học sẽ được lưu thẳng thành file thật trong thư mục đó.
            </p>
            <div class="flex flex-wrap gap-2">
              <button onclick="bindLocalProjectFolder()" class="px-3.5 py-2 rounded-lg bg-blue-600 text-white font-bold hover:bg-blue-700">
                📂 Chọn thư mục dự án trên máy
              </button>
              <button onclick="syncAllToLocalFolder()" class="px-3.5 py-2 rounded-lg bg-emerald-600 text-white font-bold hover:bg-emerald-700">
                💾 Lưu ngay (.txt + Lịch + AI Brain)
              </button>
            </div>
          </div>

          <!-- GitHub Pages to Local PC Network Bridge Architecture -->
          <div class="space-y-2.5 text-xs">
            <h3 class="font-extrabold text-sm text-blue-600">Cách 2: Khi đưa web lên GitHub Pages, làm sao truy cập vào máy tính qua mạng?</h3>
            <div class="app-subtle p-3.5 rounded-xl space-y-2 leading-relaxed">
              <p>Vì trình duyệt chặn trang HTTPS (<code>username.github.io</code>) ghi thẳng vào ổ cứng từ xa nếu không có cầu nối, bạn chỉ cần chạy <strong>1 file cầu nối nhỏ (Local Bridge)</strong> trên máy tính kèm <strong>Cloudflare Tunnel</strong> miễn phí:</p>
              <ol class="list-decimal pl-5 space-y-1">
                <li>Lưu đoạn mã <code>bridge-server.js</code> bên dưới vào thư mục dự án trên máy tính và chạy lệnh: <code class="font-mono-code bg-black/10 px-1.5 py-0.5 rounded">node bridge-server.js</code></li>
                <li>Mở đường hầm HTTPS miễn phí trỏ vào cổng 3456 bằng lệnh: <code class="font-mono-code bg-black/10 px-1.5 py-0.5 rounded">npx cloudflared tunnel --url http://localhost:3456</code></li>
                <li>Dán đường link <code>https://xxx.trycloudflare.com</code> vào ô bên dưới — web trên GitHub sẽ lưu thẳng file vào máy bạn từ mọi nơi!</li>
              </ol>

              <div class="flex gap-2 pt-1">
                <input type="url" id="bridge-tunnel-url" placeholder="https://xxxx.trycloudflare.com" class="app-input flex-1 font-mono-code" />
                <button onclick="testAndSaveBridgeUrl()" class="px-3 py-2 rounded-lg bg-slate-800 text-white font-bold hover:bg-slate-700">
                  Kết nối Bridge
                </button>
              </div>
            </div>

            <div class="flex items-center justify-between pt-1">
              <span class="font-bold">Mã nguồn file <code>bridge-server.js</code> đặt trong thư mục máy bạn:</span>
              <button onclick="copyTextById('local-bridge-code')" class="px-2.5 py-1 rounded bg-slate-800 text-white font-bold text-[11px] hover:bg-slate-700">
                📋 Copy Node.js Bridge
              </button>
            </div>
            <pre id="local-bridge-code" class="app-subtle p-3 rounded-lg font-mono-code text-[11px] overflow-x-auto max-h-[165px] leading-relaxed select-all">// Lưu file này tên là bridge-server.js trong thư mục dự án trên máy bạn
// Chạy: node bridge-server.js
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = 3456;
const DATA_DIR = path.join(__dirname, 'ai_scheduler_data');
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }

  if (req.method === 'POST' && req.url === '/sync') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      const payload = JSON.parse(body);
      if (payload.rawTxt) fs.writeFileSync(path.join(DATA_DIR, 'uploaded_tasks.txt'), payload.rawTxt, 'utf8');
      if (payload.aiBrain) fs.writeFileSync(path.join(DATA_DIR, 'ai_brain.json'), JSON.stringify(payload.aiBrain, null, 2));
      if (payload.schedule) fs.writeFileSync(path.join(DATA_DIR, 'schedule.json'), JSON.stringify(payload.schedule, null, 2));
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, savedTo: DATA_DIR }));
    });
  } else {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'AI Scheduler Local Bridge Running' }));
  }
}).listen(PORT, () => console.log('Local Bridge sẵn sàng tại http://localhost:' + PORT));</pre>
          </div>
        </div>
      </div>
    </section>

  </main>

  <!-- ==================== MODAL 1: .TXT FILE & RAW TEXT PARSER ==================== -->
  <div id="txt-parser-modal" class="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 hidden items-center justify-center p-4">
    <div class="app-card max-w-2xl w-full p-5 space-y-4 max-h-[90vh] overflow-y-auto">
      <div class="flex items-center justify-between border-b pb-3" style="border-color: var(--border-color);">
        <div>
          <h3 class="font-extrabold text-lg">Bộ Phân Tích Dữ Liệu .TXT Thành Nhiệm Vụ Có Cấu Trúc</h3>
          <p class="text-xs opacity-75">Tải file <code>.txt</code> từ máy hoặc dán ghi chú thô — hệ thống tự nhận diện môn, thời lượng &amp; kỹ thuật học</p>
        </div>
        <button onclick="closeModal('txt-parser-modal')" class="text-lg font-bold px-2 opacity-70 hover:opacity-100">✕</button>
      </div>

      <div class="space-y-3 text-xs">
        <div class="flex flex-wrap items-center gap-3">
          <label class="px-4 py-2 rounded-lg bg-blue-600 text-white font-bold cursor-pointer hover:bg-blue-700">
            📂 Chọn file .TXT từ máy tính
            <input type="file" id="txt-file-input" accept=".txt,.md,.csv" onchange="handleTxtFileUpload(event)" class="hidden" />
          </label>
          <button onclick="loadSampleTxtContent()" class="app-subtle px-3 py-2 rounded-lg font-semibold hover:border-blue-500">
            Nạp dữ liệu .TXT mẫu (Nhóm 7)
          </button>
          <span id="uploaded-filename-label" class="font-mono-code opacity-75">Chưa chọn file</span>
        </div>

        <div>
          <label class="font-bold block mb-1">Nội dung văn bản thô (.txt):</label>
          <textarea id="raw-txt-textarea" rows="6" class="app-input w-full font-mono-code text-xs leading-relaxed" placeholder="- Làm 1 đề thi thử Toán cuối HKI 60 phút, mức độ khó, gấp trước thứ 5&#10;- Ôn chương Este Hóa học 45p, dễ quên lý thuyết&#10;- Học 25 từ vựng Tiếng Anh Unit 5 30 phút, nhẹ nhàng&#10;- Viết dàn ý bài nghị luận Ngữ văn 45 phút"></textarea>
        </div>

        <div class="flex justify-end gap-2">
          <button onclick="parseRawTxtToTasks()" class="px-4 py-2 rounded-lg bg-emerald-600 text-white font-bold hover:bg-emerald-700">
            🔍 Phân tích văn bản &amp; Xem trước nhiệm vụ
          </button>
        </div>

        <!-- Parsed Tasks Preview -->
        <div id="parsed-preview-section" class="hidden space-y-2 border-t pt-3" style="border-color: var(--border-color);">
          <div class="flex items-center justify-between">
            <span class="font-extrabold text-emerald-600">Kết quả bóc tách tự động:</span>
            <button onclick="confirmAddParsedTasks()" class="px-3.5 py-1.5 rounded-lg bg-blue-600 text-white font-bold hover:bg-blue-700">
              ✅ Đưa tất cả vào Kho Nhiệm Vụ
            </button>
          </div>
          <div id="parsed-preview-list" class="space-y-2 max-h-[200px] overflow-y-auto"></div>
        </div>
      </div>
    </div>
  </div>

  <!-- ==================== MODAL 2: ADD SINGLE TASK ==================== -->
  <div id="add-task-modal" class="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 hidden items-center justify-center p-4">
    <div class="app-card max-w-md w-full p-5 space-y-4">
      <div class="flex items-center justify-between border-b pb-3" style="border-color: var(--border-color);">
        <h3 class="font-extrabold text-base">Thêm Nhiệm Vụ / Bài Học Mới</h3>
        <button onclick="closeModal('add-task-modal')" class="font-bold px-2 opacity-70 hover:opacity-100">✕</button>
      </div>
      <form onsubmit="handleManualAddTask(event)" class="space-y-3 text-xs">
        <div>
          <label class="font-bold block mb-1">Tên nhiệm vụ / bài học</label>
          <input type="text" id="new-task-title" required placeholder="VD: Giải 10 bài tập Vật lý chương Động lực học" class="app-input w-full" />
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="font-bold block mb-1">Môn học / Lĩnh vực</label>
            <input type="text" id="new-task-subject" required placeholder="VD: Vật lý" class="app-input w-full" />
          </div>
          <div>
            <label class="font-bold block mb-1">Thời lượng gốc (phút)</label>
            <input type="number" id="new-task-duration" required min="15" max="180" step="5" value="45" class="app-input w-full" />
          </div>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="font-bold block mb-1">Tải lượng nhận thức</label>
            <select id="new-task-load" class="app-input w-full">
              <option value="high">Tư duy nặng (Giờ vàng)</option>
              <option value="medium" selected>Trung bình</option>
              <option value="low">Nhẹ nhàng / Ôn tập</option>
            </select>
          </div>
          <div>
            <label class="font-bold block mb-1">Kỹ thuật học đề xuất</label>
            <select id="new-task-technique" class="app-input w-full">
              <option value="Deep Work (60p)">Deep Work (60p)</option>
              <option value="Feynman Technique">Feynman Technique</option>
              <option value="Active Recall">Active Recall</option>
              <option value="Spaced Repetition">Spaced Repetition</option>
              <option value="Pomodoro (25/5)">Pomodoro (25/5)</option>
            </select>
          </div>
        </div>
        <button type="submit" class="w-full py-2.5 rounded-lg bg-blue-600 text-white font-bold hover:bg-blue-700">
          Lưu nhiệm vụ vào kho
        </button>
      </form>
    </div>
  </div>

  <!-- ==================== MODAL 3: UI APPEARANCE CUSTOMIZER ==================== -->
  <div id="ui-modal" class="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 hidden items-center justify-center p-4">
    <div class="app-card max-w-md w-full p-5 space-y-4">
      <div class="flex items-center justify-between border-b pb-3" style="border-color: var(--border-color);">
        <h3 class="font-extrabold text-base">Thiết Lập Giao Diện &amp; Hiển Thị</h3>
        <button onclick="closeModal('ui-modal')" class="font-bold px-2 opacity-70 hover:opacity-100">✕</button>
      </div>
      <div class="space-y-3 text-xs">
        <div>
          <label class="font-bold block mb-1.5">Chế độ màu nền (Theme)</label>
          <div class="grid grid-cols-3 gap-2">
            <button onclick="setTheme('light')" class="p-2.5 rounded-lg border font-bold bg-slate-50 text-slate-900">☀️ Sáng (Light)</button>
            <button onclick="setTheme('dark')" class="p-2.5 rounded-lg border font-bold bg-gray-900 text-white">🌙 Tối (Dark)</button>
            <button onclick="setTheme('midnight')" class="p-2.5 rounded-lg border font-bold bg-slate-950 text-blue-200">🌌 Midnight</button>
          </div>
        </div>
        <div>
          <label class="font-bold block mb-1">Mật độ lưới thời gian biểu</label>
          <select id="ui-density-select" onchange="updateGridDensity(this.value)" class="app-input w-full">
            <option value="cozy" selected>Thoáng rộng (Dễ đọc trên Laptop/PC)</option>
            <option value="compact">Thu gọn (Xem toàn cảnh không cần cuộn)</option>
          </select>
        </div>
        <div>
          <label class="font-bold block mb-1">Chu kỳ bộ đếm tập trung mặc định</label>
          <select onchange="setTimerMinutes(parseInt(this.value, 10))" class="app-input w-full">
            <option value="25" selected>Pomodoro Chuẩn (25 phút)</option>
            <option value="40">Pomodoro Mở Rộng (40 phút)</option>
            <option value="45">1 Phiên Chuẩn AI Scheduler (45 phút)</option>
            <option value="60">Deep Work (60 phút)</option>
          </select>
        </div>
      </div>
    </div>
  </div>

  <!-- ==================== NOTIFICATION DRAWER ==================== -->
  <div id="notif-drawer" class="fixed top-16 right-4 w-80 app-card p-4 z-50 hidden space-y-3 shadow-2xl">
    <div class="flex items-center justify-between border-b pb-2" style="border-color: var(--border-color);">
      <span class="font-extrabold text-xs">🔔 Hệ Thống Thông Báo &amp; Nhắc Nhở</span>
      <button onclick="toggleNotificationDrawer()" class="text-xs font-bold opacity-70 hover:opacity-100">✕</button>
    </div>
    <div id="notif-list" class="space-y-2 text-xs max-h-60 overflow-y-auto">
      <!-- Populated dynamically -->
    </div>
    <button onclick="triggerTestNotification()" class="w-full py-1.5 rounded-lg bg-blue-600 text-white text-xs font-bold hover:bg-blue-700">
      🔊 Gửi thông báo nhắc phiên học thử
    </button>
  </div>

  <!-- ==================== TOAST NOTIFICATION ==================== -->
  <div id="toast-container" class="fixed bottom-4 right-4 z-50 space-y-2 max-w-sm"></div>

  <!-- ==================== APPLICATION LOGIC ==================== -->
  <script>
    // -------------------------------------------------------------------------
    // 1. IN-MEMORY APPLICATION STATE (NO localStorage USED)
    // -------------------------------------------------------------------------
    const DAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
    const DAY_LABELS = {
      T2: 'Thứ 2', T3: 'Thứ 3', T4: 'Thứ 4', T5: 'Thứ 5',
      T6: 'Thứ 6', T7: 'Thứ 7', CN: 'Chủ Nhật'
    };
    const TIME_SLOTS = [
      '07:00-09:00',
      '09:00-11:00',
      '13:30-15:30',
      '15:30-17:30',
      '17:30-19:00',
      '19:00-21:00',
      '21:00-23:00'
    ];

    const appState = {
      role: 'student_hs',
      roleName: 'Học sinh THPT (10A7)',
      goldenSlot: '19:00-21:00',
      bufferCount: 2,
      gridDensity: 'cozy',
      lastRawTxt: '',
      localDirHandle: null,
      bridgeUrl: '',
      supabaseClient: null,
      supabaseKey: 'sb_publishable_qWn1FTltnWkci6I2cGhMPw_LLyjogFw',
      sharedUsers: [
        { email: 'dang.ddh@vinschool.edu.vn', permission: 'edit' }
      ],
      // Fixed Busy Slots based on Role
      fixedBusySlots: [
        { id: 'b1', days: ['T2', 'T3', 'T4', 'T5', 'T6'], slot: '07:00-09:00', label: 'Học chính khóa Sáng' },
        { id: 'b2', days: ['T2', 'T3', 'T4', 'T5', 'T6'], slot: '09:00-11:00', label: 'Học chính khóa Sáng' },
        { id: 'b3', days: ['T2', 'T3', 'T4', 'T5', 'T6'], slot: '13:30-15:30', label: 'Học chính khóa Chiều' }
      ],
      // AI Self-Training Weights & Learned Rules
      aiBrain: {
        sessionsAnalyzed: 39,
        timeMultiplier: 1.10, // Adjusts estimated duration based on past delays
        avoidLateNight: true, // Learned from 20h-22h fatigue logs
        subjectTechniques: {
          'Hóa học': 'Feynman Technique',
          'Toán': 'Deep Work (60p)',
          'Tiếng Anh': 'Active Recall',
          'Ngữ văn': 'Spaced Repetition',
          'ICT': 'Pomodoro (25/5)'
        },
        learnedRules: [
          'Khung 21:00–23:00 có tỷ lệ suy giảm chú ý 66,7% -> Hạn chế xếp môn tư duy nặng.',
          'Tự động nhân hệ số 1.10x vào thời lượng ước tính để tránh ảo tưởng lập kế hoạch.',
          'Bắt buộc chèn 2 khung Buffer Time (45p) vào T4 và CN để hấp thụ bài tập đột xuất.'
        ]
      },
      // Task Backlog
      tasks: [
        { id: 't1', title: 'Giải trọn vẹn 1 đề thi thử Toán HKI', subject: 'Toán', duration: 60, load: 'high', technique: 'Deep Work (60p)', scheduledDay: null, scheduledSlot: null },
        { id: 't2', title: 'Hệ thống sơ đồ phản ứng & 3 bài tập Hóa', subject: 'Hóa học', duration: 45, load: 'high', technique: 'Feynman Technique', scheduledDay: null, scheduledSlot: null },
        { id: 't3', title: 'Thuộc 20 từ vựng mới & đặt câu Tiếng Anh', subject: 'Tiếng Anh', duration: 45, load: 'low', technique: 'Active Recall', scheduledDay: null, scheduledSlot: null },
        { id: 't4', title: 'Lập dàn ý nghị luận & thuộc dẫn chứng Văn', subject: 'Ngữ văn', duration: 45, load: 'medium', technique: 'Spaced Repetition', scheduledDay: null, scheduledSlot: null },
        { id: 't5', title: 'Hoàn thiện module code dự án ICT', subject: 'ICT', duration: 45, load: 'medium', technique: 'Pomodoro (25/5)', scheduledDay: null, scheduledSlot: null },
        { id: 't6', title: 'Ôn tập 10 bài Vật lý vận dụng cao', subject: 'Vật lý', duration: 60, load: 'high', technique: 'Deep Work (60p)', scheduledDay: null, scheduledSlot: null }
      ],
      // Buffer blocks placed on timetable
      bufferBlocks: [],
      // Feedback logs used to train AI
      feedbackLogs: [
        { subject: 'Tiếng Anh', slot: '07:00-09:00', focus: 3, completion: 40, cause: 'Thông báo MXH / Game', adjustment: 'Bật Pomodoro 25/5 & khóa thông báo' },
        { subject: 'Toán', slot: '19:00-21:00', focus: 9, completion: 100, cause: 'Tập trung tốt', adjustment: 'Xác nhận 19:00-21:00 là Giờ Vàng' }
      ],
      notifications: [
        { id: 'n1', time: 'Hôm nay', text: 'AI Brain đã sẵn sàng: 6 nhiệm vụ đang chờ tự động xếp lịch theo Giờ Vàng.' },
        { id: 'n2', time: 'Nhắc nhở', text: 'Đừng quên điền Báo cáo năng suất cuối ngày ở Tab 2 để AI tự huấn luyện.' }
      ]
    };

    let parsedTasksBuffer = [];
    let draggedTaskId = null;

    // -------------------------------------------------------------------------
    // 2. TOAST & MODAL UTILITIES (NO alert() OR confirm())
    // -------------------------------------------------------------------------
    function showToast(message, type = 'info') {
      const container = document.getElementById('toast-container');
      const toast = document.createElement('div');
      const colors = {
        success: 'bg-emerald-600 text-white',
        error: 'bg-rose-600 text-white',
        info: 'bg-slate-900 text-white border border-slate-700'
      };
      toast.className = `${colors[type] || colors.info} px-4 py-3 rounded-xl shadow-lg text-xs font-semibold flex items-center justify-between gap-3 transition-all`;
      toast.innerHTML = `<span>${message}</span><button onclick="this.parentElement.remove()" class="opacity-75 hover:opacity-100">✕</button>`;
      container.appendChild(toast);
      setTimeout(() => { if (toast.parentElement) toast.remove(); }, 4200);
    }

    function openModal(id) {
      const el = document.getElementById(id);
      if (el) { el.classList.remove('hidden'); el.classList.add('flex'); }
    }

    function closeModal(id) {
      const el = document.getElementById(id);
      if (el) { el.classList.add('hidden'); el.classList.remove('flex'); }
    }

    function switchTab(tabName) {
      ['workspace', 'training', 'roles', 'backend'].forEach(t => {
        document.getElementById(`view-${t}`).classList.add('hidden');
        const btn = document.getElementById(`tab-btn-${t}`);
        btn.classList.remove('bg-blue-600', 'text-white');
        btn.classList.add('opacity-80');
      });
      document.getElementById(`view-${tabName}`).classList.remove('hidden');
      const activeBtn = document.getElementById(`tab-btn-${tabName}`);
      activeBtn.classList.add('bg-blue-600', 'text-white');
      activeBtn.classList.remove('opacity-80');
    }

    // -------------------------------------------------------------------------
    // 3. .TXT FILE & RAW TEXT PARSER ENGINE (HYBRID NLP + GEMINI API)
    // -------------------------------------------------------------------------
    function handleTxtFileUpload(event) {
      const file = event.target.files?.[0];
      if (!file) return;
      document.getElementById('uploaded-filename-label').textContent = `Đã nạp: ${file.name}`;
      const reader = new FileReader();
      reader.onload = (e) => {
        const content = e.target.result || '';
        document.getElementById('raw-txt-textarea').value = content;
        appState.lastRawTxt = content;
        showToast(`Đã đọc xong file "${file.name}". Bấm "Phân tích văn bản" để bóc tách nhiệm vụ!`, 'success');
      };
      reader.readAsText(file, 'UTF-8');
    }

    function loadSampleTxtContent() {
      const sample = `- Ôn tập chuyên đề hàm số Toán 60 phút, mức độ khó, ưu tiên giờ vàng
- Giải 4 bài tập tính toán Hóa học 45p, dễ quên công thức
- Học thuộc 25 từ vựng Tiếng Anh Unit 6 30 phút, nhẹ nhàng
- Tổng hợp mốc sự kiện Lịch Sử 45 phút, hay bị trì hoãn
- Hoàn thiện giao diện web Tin học 60 phút`;
      document.getElementById('raw-txt-textarea').value = sample;
      document.getElementById('uploaded-filename-label').textContent = 'Mẫu: nhiem_vu_nhom7.txt';
      appState.lastRawTxt = sample;
    }

    async function parseRawTxtToTasks() {
      const rawText = document.getElementById('raw-txt-textarea').value.trim();
      if (!rawText) {
        showToast('Vui lòng nhập nội dung hoặc tải file .txt trước!', 'error');
        return;
      }
      appState.lastRawTxt = rawText;

      // Try Gemini Structured Extraction first if runtime provides API key, else deterministic NLP parser
      let extracted = null;
      try {
        const apiKey = "";
        const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3-flash-preview:generateContent?key=${apiKey}`;
        const payload = {
          contents: [{
            parts: [{
              text: `Phân tích đoạn ghi chú tiếng Việt sau thành danh sách nhiệm vụ học tập có cấu trúc JSON:\n${rawText}`
            }]
          }],
          generationConfig: {
            responseMimeType: "application/json",
            responseSchema: {
              type: "ARRAY",
              items: {
                type: "OBJECT",
                properties: {
                  title: { type: "STRING" },
                  subject: { type: "STRING" },
                  duration: { type: "NUMBER" },
                  load: { type: "STRING", enum: ["high", "medium", "low"] },
                  technique: { type: "STRING" }
                },
                required: ["title", "subject", "duration", "load", "technique"]
              }
            }
          }
        };
        const res = await fetch(apiUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        if (res.ok) {
          const data = await res.json();
          const jsonText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
          if (jsonText) extracted = JSON.parse(jsonText);
        }
      } catch (err) {
        // Silent fallback to deterministic local NLP parser
      }

      if (!extracted || !Array.isArray(extracted) || extracted.length === 0) {
        extracted = deterministicTxtParser(rawText);
      }

      parsedTasksBuffer = extracted.map((item, idx) => ({
        id: 'txt_' + Date.now() + '_' + idx,
        title: item.title,
        subject: item.subject,
        duration: Math.round((item.duration || 45) * appState.aiBrain.timeMultiplier),
        load: item.load || 'medium',
        technique: appState.aiBrain.subjectTechniques[item.subject] || item.technique || 'Pomodoro (25/5)',
        scheduledDay: null,
        scheduledSlot: null
      }));

      renderParsedPreview();
      showToast(`Đã bóc tách thành công ${parsedTasksBuffer.length} nhiệm vụ từ văn bản!`, 'success');
    }

    // Deterministic Vietnamese/English .TXT Heuristic Engine (Never fails offline)
    function deterministicTxtParser(text) {
      const lines = text.split(/\r?\n/).map(l => l.replace(/^[-*•\d.)]+\s*/, '').trim()).filter(l => l.length > 2);
      const subjectDict = [
        { keys: ['toán', 'math', 'hình học', 'đại số'], name: 'Toán', defaultLoad: 'high', tech: 'Deep Work (60p)' },
        { keys: ['hóa', 'chemistry', 'phản ứng', 'este'], name: 'Hóa học', defaultLoad: 'high', tech: 'Feynman Technique' },
        { keys: ['lý', 'vật lý', 'physics', 'động lực'], name: 'Vật lý', defaultLoad: 'high', tech: 'Deep Work (60p)' },
        { keys: ['anh', 'english', 'từ vựng', 'ngữ pháp'], name: 'Tiếng Anh', defaultLoad: 'low', tech: 'Active Recall' },
        { keys: ['văn', 'ngữ văn', 'nghị luận', 'tác phẩm'], name: 'Ngữ văn', defaultLoad: 'medium', tech: 'Spaced Repetition' },
        { keys: ['sử', 'lịch sử', 'địa', 'địa lý'], name: 'Lịch Sử', defaultLoad: 'medium', tech: 'Spaced Repetition' },
        { keys: ['tin', 'ict', 'code', 'lập trình', 'web'], name: 'ICT', defaultLoad: 'medium', tech: 'Pomodoro (25/5)' },
        { keys: ['sinh', 'sinh học'], name: 'Sinh học', defaultLoad: 'medium', tech: 'Feynman Technique' }
      ];

      return lines.map(line => {
        const lower = line.toLowerCase();
        // Detect subject
        let matchedSub = { name: 'Tự học chung', defaultLoad: 'medium', tech: 'Pomodoro (25/5)' };
        for (const s of subjectDict) {
          if (s.keys.some(k => lower.includes(k))) {
            matchedSub = s;
            break;
          }
        }
        // Detect duration (e.g., 60p, 45 phút, 1.5h, 2 tiếng)
        let duration = 45;
        const minMatch = lower.match(/(\d+)\s*(p|phút|min)/);
        const hrMatch = lower.match(/(\d+(?:[.,]\d+)?)\s*(h|giờ|tiếng)/);
        if (minMatch) duration = parseInt(minMatch[1], 10);
        else if (hrMatch) duration = Math.round(parseFloat(hrMatch[1].replace(',', '.')) * 60);

        // Detect cognitive load
        let load = matchedSub.defaultLoad;
        if (lower.includes('khó') || lower.includes('gấp') || lower.includes('đề thi') || lower.includes('vận dụng cao')) load = 'high';
        else if (lower.includes('nhẹ') || lower.includes('từ vựng') || lower.includes('chép')) load = 'low';

        return {
          title: line.split(',')[0].trim(),
          subject: matchedSub.name,
          duration,
          load,
          technique: matchedSub.tech
        };
      });
    }

    function renderParsedPreview() {
      const section = document.getElementById('parsed-preview-section');
      const list = document.getElementById('parsed-preview-list');
      section.classList.remove('hidden');
      list.innerHTML = parsedTasksBuffer.map(t => `
        <div class="app-subtle p-2.5 rounded-lg flex flex-wrap items-center justify-between gap-2 text-xs">
          <div>
            <span class="font-bold">${t.title}</span>
            <div class="text-[11px] opacity-75">Môn: <strong>${t.subject}</strong> • Thời lượng (đã nhân hệ số AI): <strong>${t.duration}p</strong> • Kỹ thuật: <strong>${t.technique}</strong></div>
          </div>
          <span class="px-2 py-0.5 rounded font-bold text-[10px] ${t.load === 'high' ? 'bg-rose-600/15 text-rose-600' : t.load === 'low' ? 'bg-emerald-600/15 text-emerald-600' : 'bg-amber-500/15 text-amber-600'}">
            ${t.load === 'high' ? 'Tư duy nặng' : t.load === 'low' ? 'Nhẹ nhàng' : 'Trung bình'}
          </span>
        </div>
      `).join('');
    }

    function confirmAddParsedTasks() {
      appState.tasks.push(...parsedTasksBuffer);
      parsedTasksBuffer = [];
      document.getElementById('parsed-preview-section').classList.add('hidden');
      closeModal('txt-parser-modal');
      renderTaskBacklog();
      showToast('Đã thêm toàn bộ nhiệm vụ từ file .TXT vào Kho Nhiệm Vụ!', 'success');
    }

    // -------------------------------------------------------------------------
    // 4. CONFLICT-FREE AUTO-SCHEDULER & DRAG-AND-DROP ENGINE
    // -------------------------------------------------------------------------
    function isSlotBusyByRole(day, slot) {
      return appState.fixedBusySlots.find(b => b.days.includes(day) && b.slot === slot);
    }

    function getScheduledTaskAt(day, slot) {
      return appState.tasks.find(t => t.scheduledDay === day && t.scheduledSlot === slot);
    }

    function getBufferAt(day, slot) {
      return appState.bufferBlocks.find(b => b.day === day && b.slot === slot);
    }

    function runAutoScheduler() {
      // Reset previous auto-placements
      appState.tasks.forEach(t => { t.scheduledDay = null; t.scheduledSlot = null; });
      appState.bufferBlocks = [];

      // 1. Place Agile Buffer Time slots first (prefer Wednesday & Sunday evening/afternoon)
      const bufferCandidates = [
        { day: 'T4', slot: '21:00-23:00' },
        { day: 'CN', slot: '15:30-17:30' },
        { day: 'T6', slot: '21:00-23:00' }
      ];
      let placedBuffers = 0;
      for (const cand of bufferCandidates) {
        if (placedBuffers >= appState.bufferCount) break;
        if (!isSlotBusyByRole(cand.day, cand.slot)) {
          appState.bufferBlocks.push({ day: cand.day, slot: cand.slot, label: 'Buffer Time (45p Dự phòng)' });
          placedBuffers++;
        }
      }

      // 2. Sort tasks: High cognitive load first
      const loadRank = { high: 3, medium: 2, low: 1 };
      const sortedTasks = [...appState.tasks].sort((a, b) => loadRank[b.load] - loadRank[a.load]);

      // 3. Build ranked candidate slots for each task respecting Role Busy Hours, Golden Hours, and AI Brain late-night rule
      for (const task of sortedTasks) {
        let bestSlot = null;

        // Pass 1: If high load, search Golden Hours first
        if (task.load === 'high') {
          for (const day of DAYS) {
            if (!isSlotBusyByRole(day, appState.goldenSlot) &&
                !getScheduledTaskAt(day, appState.goldenSlot) &&
                !getBufferAt(day, appState.goldenSlot)) {
              bestSlot = { day, slot: appState.goldenSlot };
              break;
            }
          }
        }

        // Pass 2: Search all open slots avoiding late night (21:00-23:00) for heavy tasks
        if (!bestSlot) {
          outer: for (const day of DAYS) {
            for (const slot of TIME_SLOTS) {
              if (appState.aiBrain.avoidLateNight && task.load === 'high' && slot === '21:00-23:00') continue;
              if (!isSlotBusyByRole(day, slot) && !getScheduledTaskAt(day, slot) && !getBufferAt(day, slot)) {
                bestSlot = { day, slot };
                break outer;
              }
            }
          }
        }

        if (bestSlot) {
          task.scheduledDay = bestSlot.day;
          task.scheduledSlot = bestSlot.slot;
          // Apply AI Brain learned study technique override if available
          if (appState.aiBrain.subjectTechniques[task.subject]) {
            task.technique = appState.aiBrain.subjectTechniques[task.subject];
          }
        }
      }

      renderTaskBacklog();
      renderTimetable();
      showToast('⚡ AI đã tự động xếp lịch tối ưu theo Role, Giờ Vàng và Buffer Time!', 'success');
    }

    function clearGeneratedSchedule() {
      appState.tasks.forEach(t => { t.scheduledDay = null; t.scheduledSlot = null; });
      appState.bufferBlocks = [];
      renderTaskBacklog();
      renderTimetable();
      showToast('Đã xóa lịch tự xếp, đưa toàn bộ nhiệm vụ về Kho.', 'info');
    }

    // Drag & Drop Handlers
    function handleDragStart(event, taskId) {
      draggedTaskId = taskId;
      event.dataTransfer.setData('text/plain', taskId);
    }

    function handleDragOver(event) {
      event.preventDefault();
      event.currentTarget.classList.add('drag-over');
    }

    function handleDragLeave(event) {
      event.currentTarget.classList.remove('drag-over');
    }

    function handleDropOnSlot(event, day, slot) {
      event.preventDefault();
      event.currentTarget.classList.remove('drag-over');
      const taskId = event.dataTransfer.getData('text/plain') || draggedTaskId;
      if (!taskId) return;

      if (isSlotBusyByRole(day, slot)) {
        showToast('Không thể xếp vào khung giờ bận cố định của Role!', 'error');
        return;
      }

      const task = appState.tasks.find(t => t.id === taskId);
      if (task) {
        // Remove buffer if user explicitly drops a task there
        appState.bufferBlocks = appState.bufferBlocks.filter(b => !(b.day === day && b.slot === slot));
        // Unassign any existing task at target slot
        const existing = getScheduledTaskAt(day, slot);
        if (existing) { existing.scheduledDay = null; existing.scheduledSlot = null; }

        task.scheduledDay = day;
        task.scheduledSlot = slot;
        renderTaskBacklog();
        renderTimetable();
        showToast(`Đã xếp "${task.subject}" vào ${DAY_LABELS[day]} (${slot})`, 'success');
      }
    }

    function unscheduleTask(taskId) {
      const task = appState.tasks.find(t => t.id === taskId);
      if (task) {
        task.scheduledDay = null;
        task.scheduledSlot = null;
        renderTaskBacklog();
        renderTimetable();
      }
    }

    // -------------------------------------------------------------------------
    // 5. SELF-TRAINING FEEDBACK LOOP ENGINE
    // -------------------------------------------------------------------------
    async function handleFeedbackSubmit(event) {
      event.preventDefault();
      const subject = document.getElementById('fb-subject').value.trim();
      const slot = document.getElementById('fb-slot').value;
      const planned = parseInt(document.getElementById('fb-planned').value, 10);
      const wasted = parseInt(document.getElementById('fb-wasted').value, 10);
      const completion = parseInt(document.getElementById('fb-completion').value, 10);
      const focus = parseInt(document.getElementById('fb-focus').value, 10);
      const rating = parseInt(document.getElementById('fb-rating').value, 10);
      const cause = document.getElementById('fb-cause').value;
      const note = document.getElementById('fb-note').value.trim();

      appState.aiBrain.sessionsAnalyzed += 1;
      let adjustmentSummary = [];

      // 1. Update Time Estimation Multiplier if user ran out of time
      if (completion < 80 || wasted >= 15 || cause === 'underestimated') {
        appState.aiBrain.timeMultiplier = Math.min(1.5, +(appState.aiBrain.timeMultiplier + 0.05).toFixed(2));
        adjustmentSummary.push(`Tăng hệ số thời lượng lên ${appState.aiBrain.timeMultiplier}x`);
      }

      // 2. Update Golden / Fatigue Slot rules
      if (focus <= 5 && slot === '21:00-23:00') {
        appState.aiBrain.avoidLateNight = true;
        adjustmentSummary.push('Cấm xếp môn nặng sau 21:00');
      } else if (focus >= 8 && rating >= 4) {
        appState.goldenSlot = slot;
        document.getElementById('golden-slot-select').value = slot;
        adjustmentSummary.push(`Cập nhật Giờ Vàng mới: ${slot}`);
      }

      // 3. Subject Technique Adaptation
      if (cause === 'distraction' || focus <= 5) {
        appState.aiBrain.subjectTechniques[subject] = 'Pomodoro (25/5)';
        adjustmentSummary.push(`Ép môn ${subject} dùng Pomodoro 25/5`);
      }

      // 4. Buffer Time Adaptation
      if (cause === 'unexpected' && appState.bufferCount < 3) {
        appState.bufferCount += 1;
        document.getElementById('buffer-count-select').value = String(appState.bufferCount);
        adjustmentSummary.push(`Tăng Buffer Time lên ${appState.bufferCount} khung/tuần`);
      }

      const finalRuleText = adjustmentSummary.length > 0
        ? adjustmentSummary.join('; ')
        : `Duy trì chiến lược hiện tại cho ${subject} (Hiệu suất tốt)`;

      appState.aiBrain.learnedRules.unshift(
        `[Phiên #${appState.aiBrain.sessionsAnalyzed} – ${subject}]: ${finalRuleText}${note ? ' ("' + note + '")' : ''}`
      );
      if (appState.aiBrain.learnedRules.length > 5) appState.aiBrain.learnedRules.pop();

      const causeLabels = {
        none: 'Tập trung tốt',
        fatigue: 'Mệt mỏi cuối ngày',
        distraction: 'MXH / Điện thoại',
        unexpected: 'Bài tập đột xuất',
        underestimated: 'Thiếu thời gian'
      };

      appState.feedbackLogs.unshift({
        subject,
        slot,
        focus,
        completion,
        cause: causeLabels[cause] || cause,
        adjustment: finalRuleText
      });

      // Re-scale existing unscheduled tasks with new timeMultiplier
      appState.tasks.forEach(t => {
        if (!t.scheduledDay) {
          t.duration = Math.round(45 * appState.aiBrain.timeMultiplier);
        }
      });

      renderAIBrainDashboard();
      renderTaskBacklog();
      updateTopPills();
      showToast('🧠 AI đã đọc báo cáo và tự cập nhật bộ trọng số xếp lịch mới!', 'success');
    }

    // -------------------------------------------------------------------------
    // 6. ROLES & FIXED BUSY HOURS MANAGEMENT
    // -------------------------------------------------------------------------
    function applyRolePreset(roleKey) {
      appState.role = roleKey;
      if (roleKey === 'student_hs') {
        appState.roleName = 'Học sinh THPT (10A7)';
        appState.goldenSlot = '19:00-21:00';
        appState.fixedBusySlots = [
          { id: 'b1', days: ['T2', 'T3', 'T4', 'T5', 'T6'], slot: '07:00-09:00', label: 'Học chính khóa Sáng' },
          { id: 'b2', days: ['T2', 'T3', 'T4', 'T5', 'T6'], slot: '09:00-11:00', label: 'Học chính khóa Sáng' },
          { id: 'b3', days: ['T2', 'T3', 'T4', 'T5', 'T6'], slot: '13:30-15:30', label: 'Học chính khóa Chiều' }
        ];
      } else if (roleKey === 'student_uni') {
        appState.roleName = 'Sinh viên Đại học';
        appState.goldenSlot = '09:00-11:00';
        appState.fixedBusySlots = [
          { id: 'u1', days: ['T2', 'T4', 'T6'], slot: '07:00-09:00', label: 'Giảng đường Tín chỉ' },
          { id: 'u2', days: ['T3', 'T5'], slot: '13:30-15:30', label: 'Thực hành Lab' }
        ];
      } else if (roleKey === 'worker') {
        appState.roleName = 'Nhân viên / Developer';
        appState.goldenSlot = '21:00-23:00';
        appState.fixedBusySlots = [
          { id: 'w1', days: ['T2', 'T3', 'T4', 'T5', 'T6'], slot: '09:00-11:00', label: 'Giờ làm việc hành chính' },
          { id: 'w2', days: ['T2', 'T3', 'T4', 'T5', 'T6'], slot: '13:30-15:30', label: 'Giờ làm việc hành chính' },
          { id: 'w3', days: ['T2', 'T3', 'T4', 'T5', 'T6'], slot: '15:30-17:30', label: 'Họp Sprint / Dự án' }
        ];
      } else {
        appState.roleName = 'Tùy chỉnh (Custom Role)';
        appState.fixedBusySlots = [];
      }
      document.getElementById('golden-slot-select').value = appState.goldenSlot;
      renderFixedBusyList();
      renderTimetable();
      updateTopPills();
      showToast(`Đã áp dụng cấu hình Role: ${appState.roleName}`, 'info');
    }

    function updateGoldenHours() {
      appState.goldenSlot = document.getElementById('golden-slot-select').value;
      renderTimetable();
      updateTopPills();
      showToast(`Đã cập nhật Khung Giờ Vàng: ${appState.goldenSlot}`, 'success');
    }

    function updateBufferSetting() {
      appState.bufferCount = parseInt(document.getElementById('buffer-count-select').value, 10);
      showToast(`Đã đặt ${appState.bufferCount} khung Buffer Time mỗi tuần.`, 'info');
    }

    function addFixedBusySlot() {
      const dayVal = document.getElementById('busy-day').value;
      const slot = document.getElementById('busy-slot').value;
      const label = document.getElementById('busy-label').value.trim() || 'Lịch bận cố định';
      const days = dayVal === 'weekdays' ? ['T2', 'T3', 'T4', 'T5', 'T6'] : [dayVal];

      appState.fixedBusySlots.push({
        id: 'busy_' + Date.now(),
        days,
        slot,
        label
      });
      document.getElementById('busy-label').value = '';
      renderFixedBusyList();
      renderTimetable();
      showToast(`Đã khóa khung giờ bận: ${label}`, 'success');
    }

    function removeFixedBusySlot(id) {
      appState.fixedBusySlots = appState.fixedBusySlots.filter(b => b.id !== id);
      renderFixedBusyList();
      renderTimetable();
    }

    // -------------------------------------------------------------------------
    // 7. SUPABASE CONNECTION, ACCOUNT SHARING & LOCAL PC / GITHUB BRIDGE
    // -------------------------------------------------------------------------
    function connectSupabase() {
      const url = document.getElementById('sb-url').value.trim();
      const key = document.getElementById('sb-anon-key').value.trim();
      if (!url) {
        showToast('Vui lòng nhập Supabase Project URL (https://xxx.supabase.co)!', 'error');
        return;
      }
      try {
        appState.supabaseClient = window.supabase.createClient(url, key);
        const banner = document.getElementById('sb-status-banner');
        banner.textContent = `✅ Đã khởi tạo kết nối Supabase tới ${url} với Publishable Key!`;
        banner.classList.remove('text-amber-600');
        banner.classList.add('text-emerald-600');
        showToast('Kết nối Supabase thành công!', 'success');
      } catch (err) {
        showToast('Lỗi khởi tạo Supabase: ' + err.message, 'error');
      }
    }

    function grantUserAccess() {
      const email = document.getElementById('share-email').value.trim();
      const permission = document.getElementById('share-permission').value;
      if (!email || !email.includes('@')) {
        showToast('Vui lòng nhập địa chỉ email hợp lệ!', 'error');
        return;
      }
      appState.sharedUsers.push({ email, permission });
      document.getElementById('share-email').value = '';
      renderSharedUsers();
      showToast(`Đã cấp quyền "${permission === 'edit' ? 'Chỉnh sửa' : 'Chỉ xem'}" cho ${email}`, 'success');
    }

    function revokeUserAccess(email) {
      appState.sharedUsers = appState.sharedUsers.filter(u => u.email !== email);
      renderSharedUsers();
    }

    // File System Access API: Direct Save to Local Project Folder
    async function bindLocalProjectFolder() {
      if (!('showDirectoryPicker' in window)) {
        showToast('Trình duyệt hiện tại không hỗ trợ chọn thư mục trực tiếp (hoặc đang chạy trong iframe). Hãy dùng nút "Lưu ngay" để tải file về thư mục dự án!', 'info');
        return;
      }
      try {
        appState.localDirHandle = await window.showDirectoryPicker({ mode: 'readwrite' });
        const statusEl = document.getElementById('local-folder-status');
        statusEl.textContent = `📂 Đã gắn: ${appState.localDirHandle.name}`;
        statusEl.classList.add('text-emerald-600');
        showToast(`Đã liên kết thư mục "${appState.localDirHandle.name}" trên máy tính!`, 'success');
      } catch (err) {
        showToast('Đã hủy chọn thư mục.', 'info');
      }
    }

    async function syncAllToLocalFolder() {
      const bundle = {
        exportedAt: new Date().toISOString(),
        role: appState.roleName,
        goldenSlot: appState.goldenSlot,
        aiBrain: appState.aiBrain,
        tasks: appState.tasks,
        bufferBlocks: appState.bufferBlocks
      };

      // Option A: If Network Bridge (GitHub -> Local PC) is configured
      if (appState.bridgeUrl) {
        try {
          const res = await fetch(`${appState.bridgeUrl.replace(/\/$/, '')}/sync`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              rawTxt: appState.lastRawTxt,
              aiBrain: appState.aiBrain,
              schedule: bundle
            })
          });
          if (res.ok) {
            showToast('🌐 Đã gửi dữ liệu từ Web qua mạng vào thư mục máy tính qua Local Bridge!', 'success');
            return;
          }
        } catch (e) {
          showToast('Không kết nối được Local Bridge, chuyển sang lưu file trực tiếp...', 'info');
        }
      }

      // Option B: Direct File System Access API Handle
      if (appState.localDirHandle) {
        try {
          const brainFile = await appState.localDirHandle.getFileHandle('ai_brain.json', { create: true });
          const w1 = await brainFile.createWritable();
          await w1.write(JSON.stringify(appState.aiBrain, null, 2));
          await w1.close();

          const schedFile = await appState.localDirHandle.getFileHandle('ai_schedule.json', { create: true });
          const w2 = await schedFile.createWritable();
          await w2.write(JSON.stringify(bundle, null, 2));
          await w2.close();

          if (appState.lastRawTxt) {
            const txtFile = await appState.localDirHandle.getFileHandle('uploaded_tasks.txt', { create: true });
            const w3 = await txtFile.createWritable();
            await w3.write(appState.lastRawTxt);
            await w3.close();
          }

          showToast('💾 Đã ghi trực tiếp ai_brain.json, ai_schedule.json và uploaded_tasks.txt vào thư mục máy!', 'success');
          return;
        } catch (err) {
          // Fallback to download
        }
      }

      // Option C: Reliable File Download Fallback
      downloadJsonFile('AI_Scheduler_Project_Backup.json', bundle);
      showToast('💾 Đã xuất file dữ liệu dự án (AI_Scheduler_Project_Backup.json) về máy bạn!', 'success');
    }

    function testAndSaveBridgeUrl() {
      const url = document.getElementById('bridge-tunnel-url').value.trim();
      if (!url) {
        showToast('Vui lòng nhập URL Tunnel (VD: https://xxx.trycloudflare.com)', 'error');
        return;
      }
      appState.bridgeUrl = url;
      showToast(`Đã lưu địa chỉ Local Bridge: ${url}`, 'success');
    }

    function exportLearnedBrain() {
      downloadJsonFile('ai_brain_weights.json', appState.aiBrain);
      showToast('Đã tải xuống bộ trọng số AI (ai_brain_weights.json)!', 'success');
    }

    function downloadJsonFile(filename, dataObj) {
      const blob = new Blob([JSON.stringify(dataObj, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
    }

    function copyTextById(id) {
      const el = document.getElementById(id);
      const range = document.createRange();
      range.selectNode(el);
      window.getSelection().removeAllRanges();
      window.getSelection().addRange(range);
      document.execCommand('copy');
      window.getSelection().removeAllRanges();
      showToast('📋 Đã sao chép mã vào bộ nhớ tạm!', 'success');
    }

    // -------------------------------------------------------------------------
    // 8. UI RENDERING FUNCTIONS
    // -------------------------------------------------------------------------
    function updateTopPills() {
      document.getElementById('active-role-pill').textContent = `Role: ${appState.roleName}`;
      document.getElementById('golden-hours-pill').textContent = `Giờ vàng: ${appState.goldenSlot}`;
      document.getElementById('ai-brain-pill').textContent =
        `AI Brain: Đã học ${appState.aiBrain.sessionsAnalyzed} phiên • Hệ số thời gian ${appState.aiBrain.timeMultiplier}x`;
    }

    function renderTaskBacklog() {
      const listEl = document.getElementById('task-backlog-list');
      const statusFilter = document.getElementById('task-filter-status').value;
      const loadFilter = document.getElementById('task-filter-load').value;

      const filtered = appState.tasks.filter(t => {
        if (statusFilter === 'pending' && t.scheduledDay) return false;
        if (statusFilter === 'scheduled' && !t.scheduledDay) return false;
        if (loadFilter !== 'all' && t.load !== loadFilter) return false;
        return true;
      });

      if (filtered.length === 0) {
        listEl.innerHTML = `<div class="text-center text-xs opacity-60 py-8">Không có nhiệm vụ nào phù hợp bộ lọc.</div>`;
        return;
      }

      listEl.innerHTML = filtered.map(t => {
        const badgeColor = t.load === 'high'
          ? 'bg-rose-600/15 text-rose-600'
          : t.load === 'low'
            ? 'bg-emerald-600/15 text-emerald-600'
            : 'bg-amber-500/15 text-amber-600';
        const statusBadge = t.scheduledDay
          ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-600 text-white">${DAY_LABELS[t.scheduledDay]} • ${t.scheduledSlot}</span>`
          : `<span class="text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-500/15">Chưa xếp</span>`;

        return `
          <div draggable="true" ondragstart="handleDragStart(event, '${t.id}')" class="draggable-task app-subtle p-3 rounded-xl space-y-1.5 border-l-4 ${t.load === 'high' ? 'border-l-rose-600' : t.load === 'low' ? 'border-l-emerald-600' : 'border-l-amber-500'}">
            <div class="flex items-start justify-between gap-2">
              <span class="font-bold text-xs leading-snug">${t.title}</span>
              ${statusBadge}
            </div>
            <div class="flex flex-wrap items-center justify-between gap-1 text-[11px] opacity-80">
              <span>📚 <strong>${t.subject}</strong> • ⏱️ ${t.duration}p</span>
              <span class="px-1.5 py-0.5 rounded font-semibold ${badgeColor}">${t.technique}</span>
            </div>
          </div>
        `;
      }).join('');
    }

    function renderTimetable() {
      const table = document.getElementById('timetable-grid');
      const padClass = appState.gridDensity === 'compact' ? 'p-1.5' : 'p-2.5';

      let html = `
        <thead>
          <tr>
            <th class="border p-2 text-left w-28" style="border-color: var(--border-color);">Khung giờ</th>
            ${DAYS.map(d => `<th class="border p-2 text-center" style="border-color: var(--border-color);">${DAY_LABELS[d]}</th>`).join('')}
          </tr>
        </thead>
        <tbody>
      `;

      for (const slot of TIME_SLOTS) {
        const isGolden = slot === appState.goldenSlot;
        html += `<tr>`;
        html += `
          <td class="border ${padClass} font-mono-code font-bold text-[11px] ${isGolden ? 'bg-amber-500/10 text-amber-600' : ''}" style="border-color: var(--border-color);">
            ${slot}
            ${isGolden ? '<div class="text-[10px] font-sans font-bold">⭐ Giờ Vàng</div>' : ''}
          </td>
        `;

        for (const day of DAYS) {
          const busy = isSlotBusyByRole(day, slot);
          const task = getScheduledTaskAt(day, slot);
          const buffer = getBufferAt(day, slot);

          if (busy) {
            html += `
              <td class="border ${padClass} bg-slate-500/10 text-center opacity-75" style="border-color: var(--border-color);">
                <div class="text-[11px] font-semibold">🔒 ${busy.label}</div>
              </td>
            `;
          } else if (task) {
            const cardBg = task.load === 'high'
              ? 'bg-rose-600/15 border-rose-500/40'
              : task.load === 'low'
                ? 'bg-emerald-600/15 border-emerald-500/40'
                : 'bg-blue-600/15 border-blue-500/40';
            html += `
              <td ondragover="handleDragOver(event)" ondragleave="handleDragLeave(event)" ondrop="handleDropOnSlot(event, '${day}', '${slot}')"
                  class="drop-slot border ${padClass} align-top" style="border-color: var(--border-color);">
                <div draggable="true" ondragstart="handleDragStart(event, '${task.id}')"
                     class="draggable-task ${cardBg} border rounded-lg p-2 space-y-1 relative group">
                  <div class="flex items-center justify-between gap-1">
                    <span class="font-extrabold text-[11px]">${task.subject} (${task.duration}p)</span>
                    <button onclick="unscheduleTask('${task.id}')" class="opacity-60 hover:opacity-100 text-[10px] font-bold" title="Gỡ khỏi lịch">✕</button>
                  </div>
                  <div class="text-[10px] leading-tight line-clamp-2 opacity-90">${task.title}</div>
                  <div class="text-[9.5px] font-mono-code font-bold text-blue-600">${task.technique}</div>
                </div>
              </td>
            `;
          } else if (buffer) {
            html += `
              <td ondragover="handleDragOver(event)" ondragleave="handleDragLeave(event)" ondrop="handleDropOnSlot(event, '${day}', '${slot}')"
                  class="drop-slot border ${padClass} align-middle text-center" style="border-color: var(--border-color);">
                <div class="bg-purple-600/15 border border-purple-500/40 text-purple-600 rounded-lg p-2 text-[10.5px] font-bold">
                  🛡️ ${buffer.label}
                </div>
              </td>
            `;
          } else {
            html += `
              <td ondragover="handleDragOver(event)" ondragleave="handleDragLeave(event)" ondrop="handleDropOnSlot(event, '${day}', '${slot}')"
                  class="drop-slot border ${padClass} ${isGolden ? 'bg-amber-500/5' : ''} text-center opacity-40 hover:opacity-90" style="border-color: var(--border-color);">
                <span class="text-[10px]">+ Thả việc</span>
              </td>
            `;
          }
        }
        html += `</tr>`;
      }

      html += `</tbody>`;
      table.innerHTML = html;
    }

    function renderAIBrainDashboard() {
      const cardsEl = document.getElementById('ai-weights-cards');
      cardsEl.innerHTML = `
        <div class="app-subtle p-3 rounded-xl">
          <div class="text-[11px] opacity-75 font-bold">Số phiên đã học</div>
          <div class="text-xl font-extrabold font-mono-code text-blue-600 mt-1">${appState.aiBrain.sessionsAnalyzed} Phiên</div>
        </div>
        <div class="app-subtle p-3 rounded-xl">
          <div class="text-[11px] opacity-75 font-bold">Hệ số bù thời gian</div>
          <div class="text-xl font-extrabold font-mono-code text-emerald-600 mt-1">${appState.aiBrain.timeMultiplier}x</div>
        </div>
        <div class="app-subtle p-3 rounded-xl">
          <div class="text-[11px] opacity-75 font-bold">Khung giờ vàng hiện tại</div>
          <div class="text-base font-extrabold font-mono-code text-amber-600 mt-1.5">${appState.goldenSlot}</div>
        </div>
      `;

      const rulesEl = document.getElementById('ai-learned-rules-list');
      rulesEl.innerHTML = appState.aiBrain.learnedRules.map(r => `<li>${r}</li>`).join('');

      const tbody = document.getElementById('feedback-history-tbody');
      tbody.innerHTML = appState.feedbackLogs.map(log => `
        <tr class="border-b" style="border-color: var(--border-color);">
          <td class="py-2 px-2 font-bold">${log.subject}</td>
          <td class="py-2 px-2 font-mono-code text-[11px]">${log.slot}</td>
          <td class="py-2 px-2 font-bold text-blue-600">${log.focus}/10</td>
          <td class="py-2 px-2 font-bold text-emerald-600">${log.completion}%</td>
          <td class="py-2 px-2">${log.cause}</td>
          <td class="py-2 px-2 text-amber-600 font-semibold">${log.adjustment}</td>
        </tr>
      `).join('');
    }

    function renderFixedBusyList() {
      const el = document.getElementById('fixed-busy-list');
      if (appState.fixedBusySlots.length === 0) {
        el.innerHTML = `<div class="text-xs opacity-60 py-4 text-center">Chưa có khung giờ bận cố định nào.</div>`;
        return;
      }
      el.innerHTML = appState.fixedBusySlots.map(b => `
        <div class="app-subtle p-3 rounded-lg flex items-center justify-between text-xs">
          <div>
            <span class="font-bold">${b.label}</span>
            <div class="text-[11px] font-mono-code opacity-75">${b.days.join(', ')} • ${b.slot}</div>
          </div>
          <button onclick="removeFixedBusySlot('${b.id}')" class="text-rose-600 font-bold px-2 py-1 hover:bg-rose-600/10 rounded">Xóa</button>
        </div>
      `).join('');
    }

    function renderSharedUsers() {
      const el = document.getElementById('shared-users-list');
      el.innerHTML = appState.sharedUsers.map(u => `
        <div class="app-subtle p-2.5 rounded-lg flex items-center justify-between text-xs">
          <div>
            <span class="font-bold">${u.email}</span>
            <span class="ml-2 px-2 py-0.5 rounded text-[10px] font-bold ${u.permission === 'edit' ? 'bg-emerald-600/15 text-emerald-600' : 'bg-blue-600/15 text-blue-600'}">
              ${u.permission === 'edit' ? 'Quyền Chỉnh Sửa' : 'Quyền Chỉ Xem'}
            </span>
          </div>
          <button onclick="revokeUserAccess('${u.email}')" class="text-rose-600 font-bold text-[11px]">Thu hồi</button>
        </div>
      `).join('');
    }

    function handleManualAddTask(event) {
      event.preventDefault();
      const title = document.getElementById('new-task-title').value.trim();
      const subject = document.getElementById('new-task-subject').value.trim();
      const rawDur = parseInt(document.getElementById('new-task-duration').value, 10);
      const load = document.getElementById('new-task-load').value;
      const technique = document.getElementById('new-task-technique').value;

      appState.tasks.push({
        id: 'task_' + Date.now(),
        title,
        subject,
        duration: Math.round(rawDur * appState.aiBrain.timeMultiplier),
        load,
        technique,
        scheduledDay: null,
        scheduledSlot: null
      });

      document.getElementById('new-task-title').value = '';
      closeModal('add-task-modal');
      renderTaskBacklog();
      showToast(`Đã thêm "${title}" vào kho nhiệm vụ!`, 'success');
    }

    // -------------------------------------------------------------------------
    // 9. FOCUS TIMER, NOTIFICATIONS & UI THEME CONTROLS
    // -------------------------------------------------------------------------
    let timerSeconds = 25 * 60;
    let timerInterval = null;

    function setTimerMinutes(mins) {
      clearInterval(timerInterval);
      timerInterval = null;
      timerSeconds = mins * 60;
      document.getElementById('timer-toggle-btn').textContent = 'Bắt đầu';
      updateTimerDisplay();
    }

    function updateTimerDisplay() {
      const m = String(Math.floor(timerSeconds / 60)).padStart(2, '0');
      const s = String(timerSeconds % 60).padStart(2, '0');
      document.getElementById('timer-display').textContent = `${m}:${s}`;
    }

    function toggleTimer() {
      const btn = document.getElementById('timer-toggle-btn');
      if (timerInterval) {
        clearInterval(timerInterval);
        timerInterval = null;
        btn.textContent = 'Tiếp tục';
      } else {
        btn.textContent = 'Tạm dừng';
        timerInterval = setInterval(() => {
          if (timerSeconds > 0) {
            timerSeconds--;
            updateTimerDisplay();
          } else {
            clearInterval(timerInterval);
            timerInterval = null;
            btn.textContent = 'Bắt đầu';
            playGentleChime();
            showToast('🎉 Hoàn thành phiên tập trung! Hãy nghỉ ngơi 5 phút.', 'success');
          }
        }, 1000);
      }
    }

    function resetTimer() {
      setTimerMinutes(25);
    }

    function playGentleChime() {
      try {
        const ctx = new (window.AudioContext || window.webkitAudioContext)();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
        gain.gain.setValueAtTime(0.15, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.8);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.8);
      } catch (e) {}
    }

    function toggleNotificationDrawer() {
      const drawer = document.getElementById('notif-drawer');
      drawer.classList.toggle('hidden');
      renderNotifications();
    }

    function renderNotifications() {
      const list = document.getElementById('notif-list');
      document.getElementById('notif-badge').textContent = String(appState.notifications.length);
      list.innerHTML = appState.notifications.map(n => `
        <div class="app-subtle p-2.5 rounded-lg">
          <div class="text-[10px] font-bold text-blue-600">${n.time}</div>
          <div class="mt-0.5 leading-snug">${n.text}</div>
        </div>
      `).join('');
    }

    function triggerTestNotification() {
      playGentleChime();
      const msg = `⏰ Nhắc lịch học: Đã đến khung Giờ Vàng (${appState.goldenSlot}). Hãy bật chế độ Focus Mode!`;
      appState.notifications.unshift({ id: 'n_' + Date.now(), time: 'Vừa xong', text: msg });
      renderNotifications();
      showToast(msg, 'info');
    }

    function setTheme(mode) {
      document.body.classList.remove('theme-dark', 'theme-midnight');
      if (mode === 'dark') document.body.classList.add('theme-dark');
      if (mode === 'midnight') document.body.classList.add('theme-midnight');
      showToast(`Đã đổi giao diện sang chế độ ${mode.toUpperCase()}`, 'info');
    }

    function updateGridDensity(density) {
      appState.gridDensity = density;
      renderTimetable();
    }

    // -------------------------------------------------------------------------
    // 10. INITIALIZATION
    // -------------------------------------------------------------------------
    window.addEventListener('DOMContentLoaded', () => {
      updateTopPills();
      renderTaskBacklog();
      renderTimetable();
      renderAIBrainDashboard();
      renderFixedBusyList();
      renderSharedUsers();
      renderNotifications();
    });
  </script>
</body>
</html>
```