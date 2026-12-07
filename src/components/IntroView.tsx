import { ArrowRight, Calendar, BrainCircuit, ShieldCheck, Sliders } from 'lucide-react';
import type { User } from 'firebase/auth';
import type { ActiveTab } from '../types/scheduler';

interface IntroViewProps {
  currentUser: User | null;
  onNavigate: (tab: ActiveTab) => void;
  onOpenAuth: () => void;
}

export function IntroView({ currentUser, onNavigate, onOpenAuth }: IntroViewProps) {
  return (
    <div className="space-y-12 py-4">
      {/* Hero Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-7 flex flex-col justify-center space-y-5">
          <p className="text-xs font-semibold text-forest-accent">
            Hệ thống lập thời khóa biểu cá nhân hóa · Lưu trữ tự động theo tài khoản
          </p>
          <h1
            className="font-display glitch-text font-extrabold tracking-tight leading-[1.12] text-balance"
            style={{ fontSize: 'clamp(2.15rem, 3.8vw, 3.25rem)' }}
            data-glitch="Biến ghi chú thô thành thời gian biểu tự học theo nhịp sinh học riêng."
          >
            Biến ghi chú thô thành thời gian biểu tự học theo nhịp sinh học riêng.
          </h1>
          <p className="text-sm sm:text-base opacity-80 max-w-2xl leading-relaxed">
            AI Scheduler Pro phân tích danh sách bài tập từ tệp <span className="font-mono-code">.txt</span>, khóa
            khung giờ bận theo vai trò của bạn, ưu tiên môn tư duy nặng vào Giờ Vàng và tự điều chỉnh trọng số sau
            mỗi báo cáo năng suất cuối ngày.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => onNavigate('workspace')}
              className="btn-forest primary px-5 py-2.5 text-sm flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Mở Lịch biểu</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            {currentUser ? (
              <button
                type="button"
                onClick={onOpenAuth}
                className="surface-subtle px-4 py-2.5 rounded-lg text-sm font-semibold hover:border-forest-accent transition-colors whitespace-nowrap shrink-0 cursor-pointer text-forest-accent"
              >
                Tài khoản: {currentUser.email}
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                className="surface-subtle px-4 py-2.5 rounded-lg text-sm font-semibold hover:border-forest-accent transition-colors whitespace-nowrap shrink-0 cursor-pointer text-forest-accent"
              >
                Đăng nhập tài khoản riêng
              </button>
            )}
          </div>
        </div>

        {/* Right: Structured Workflow Summary */}
        <div className="lg:col-span-5 surface-card p-6 flex flex-col justify-between gap-5">
          <div className="border-b pb-3" style={{ borderColor: 'var(--border-color)' }}>
            <h2 className="font-bold text-base">Chu trình vận hành 4 bước</h2>
            <p className="text-xs opacity-75 mt-0.5">
              Lịch biểu, AI Tự học và Role được tách riêng và lưu tự động cho từng tài khoản
            </p>
          </div>

          <div className="divide-y text-xs" style={{ borderColor: 'var(--border-color)' }}>
            <div className="py-3 flex items-start justify-between gap-4">
              <div>
                <div className="font-bold">01. Nhập &amp; bóc tách tệp .TXT</div>
                <div className="opacity-75 mt-0.5">Tự nhận diện môn học, thời lượng, độ khó và kỹ thuật học.</div>
              </div>
              <span className="font-mono-code font-semibold text-forest-accent shrink-0">
                Tự động
              </span>
            </div>
            <div className="py-3 flex items-start justify-between gap-4" style={{ borderColor: 'var(--border-color)' }}>
              <div>
                <div className="font-bold">02. Xếp lịch không xung đột</div>
                <div className="opacity-75 mt-0.5">Khóa giờ bận Role, ưu tiên Giờ Vàng và chèn 45p Buffer Time.</div>
              </div>
              <span className="font-mono-code font-semibold text-amber-700 dark:text-amber-400 shrink-0">
                Giờ Vàng
              </span>
            </div>
            <div className="py-3 flex items-start justify-between gap-4" style={{ borderColor: 'var(--border-color)' }}>
              <div>
                <div className="font-bold">03. Tự huấn luyện cuối ngày</div>
                <div className="opacity-75 mt-0.5">Cập nhật hệ số thời gian và kỹ thuật học cho từng môn.</div>
              </div>
              <span className="font-mono-code font-semibold text-forest-accent shrink-0">
                Phản hồi
              </span>
            </div>
            <div className="py-3 flex items-start justify-between gap-4" style={{ borderColor: 'var(--border-color)' }}>
              <div>
                <div className="font-bold">04. Không gian riêng theo tài khoản</div>
                <div className="opacity-75 mt-0.5">Dữ liệu tự động đồng bộ an toàn, không lẫn giữa các người dùng.</div>
              </div>
              <span className="font-mono-code font-semibold opacity-80 shrink-0">Riêng tư</span>
            </div>
          </div>

          <div className="pt-1 flex items-center justify-between text-xs opacity-75">
            <span>Hỗ trợ kéo thả PC, chạm xếp trên Mobile và xuất file .ics</span>
          </div>
        </div>
      </section>

      {/* Capabilities Asymmetric Bento Grid */}
      <section className="space-y-4">
        <div>
          <h2 className="font-bold text-xl">Kiến trúc không gian cá nhân hóa</h2>
          <p className="text-xs opacity-75 mt-0.5">
            Mỗi tài khoản sở hữu bộ lịch, trọng số AI và cấu hình giờ bận độc lập
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="md:col-span-2 surface-card p-6 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-xs text-forest-accent">
                01. Lịch biểu &amp; Nhập .TXT riêng biệt
              </span>
              <Calendar className="w-4 h-4 opacity-60" />
            </div>
            <h3 className="font-bold text-lg">Kho nhiệm vụ và bảng tuần tương tác</h3>
            <p className="text-xs sm:text-sm opacity-80 leading-relaxed max-w-2xl">
              Tải lên tệp <span className="font-mono-code">.txt</span> (tối đa 50KB / 5.000 ký tự) hoặc thêm việc thủ
              công. Hệ thống xếp lịch tự động tránh toàn bộ giờ bận cố định, hỗ trợ kéo thả trên máy tính, chạm chọn
              để đặt lịch trên điện thoại và xuất file chuẩn <span className="font-mono-code">.ics</span> sang Google
              Calendar / Apple Calendar.
            </p>
              <button
                type="button"
                onClick={() => onNavigate('workspace')}
                className="text-xs font-bold text-forest-accent hover:underline cursor-pointer"
              >
                Đi tới trang Lịch biểu →
              </button>
          </div>

          <div className="surface-card p-6 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-xs text-forest-accent">
                02. AI Tự học theo tài khoản
              </span>
              <BrainCircuit className="w-4 h-4 opacity-60" />
            </div>
            <h3 className="font-bold text-lg">Vòng lặp phản hồi năng suất</h3>
            <p className="text-xs sm:text-sm opacity-80 leading-relaxed">
              Mỗi tài khoản lưu lịch sử báo cáo và bộ trọng số riêng: hệ số bù thời gian, giờ vàng cá nhân và kỹ
              thuật học tối ưu cho từng môn.
            </p>
              <button
                type="button"
                onClick={() => onNavigate('training')}
                className="text-xs font-bold text-forest-accent hover:underline cursor-pointer"
              >
                Mở trang AI Tự học →
              </button>
          </div>

          <div className="surface-card p-6 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-warn">
                03. Role &amp; Giờ bận cố định
              </span>
              <Sliders className="w-4 h-4 opacity-60" />
            </div>
            <h3 className="font-bold text-lg">Thiết lập vai trò cá nhân</h3>
            <p className="text-xs sm:text-sm opacity-80 leading-relaxed">
              Chọn nhanh mẫu Học sinh THPT, Sinh viên Đại học, Nhân viên Văn phòng hoặc tự định nghĩa các khung giờ
              bận cố định cho riêng tài khoản của bạn.
            </p>
              <button
                type="button"
                onClick={() => onNavigate('roles')}
                className="text-xs font-bold text-warn hover:underline cursor-pointer"
              >
                Cấu hình Role &amp; Giờ bận →
              </button>
          </div>

          <div className="md:col-span-2 surface-card p-6 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold opacity-80">04. Đồng bộ tự động &amp; Chia sẻ an toàn</span>
              <ShieldCheck className="w-4 h-4 opacity-60" />
            </div>
            <h3 className="font-bold text-lg">Dữ liệu riêng tư theo từng người dùng</h3>
            <p className="text-xs sm:text-sm opacity-80 leading-relaxed max-w-2xl">
              Mọi thay đổi về thời khóa biểu, báo cáo năng suất và lịch bận đều được lưu ngầm tự động theo tài khoản
              đăng nhập. Bạn có thể đăng nhập trên nhiều thiết bị mà không mất dữ liệu hoặc chia sẻ quyền xem/sửa cho
              bạn học và giáo viên.
            </p>
              <button
                type="button"
                onClick={onOpenAuth}
                className="text-xs font-bold text-forest-accent hover:underline cursor-pointer"
              >
                {currentUser ? 'Quản lý tài khoản & chia sẻ →' : 'Đăng nhập tài khoản ngay →'}
              </button>
          </div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer
        className="border-t pt-6 flex flex-wrap items-center justify-between gap-4 text-xs opacity-75"
        style={{ borderColor: 'var(--border-color)' }}
      >
        <span className="font-bold">AI Scheduler Pro</span>
        <div className="flex flex-wrap items-center gap-4">
          <button type="button" onClick={() => onNavigate('workspace')} className="hover:underline cursor-pointer">
            Lịch biểu
          </button>
          <button type="button" onClick={() => onNavigate('training')} className="hover:underline cursor-pointer">
            AI Tự học
          </button>
          <button type="button" onClick={() => onNavigate('roles')} className="hover:underline cursor-pointer">
            Role &amp; Giờ bận
          </button>
        </div>
      </footer>
    </div>
  );
}
