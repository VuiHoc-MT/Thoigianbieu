import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { ChevronLeft, ChevronRight, LogIn, Sparkles, X } from 'lucide-react';

type GuideTab = 'intro' | 'workspace' | 'training' | 'roles';

interface FlyPosition {
  bottom: number;
  right: number;
}

interface TourStep {
  title: string;
  description: string;
  tip?: string;
  tab?: GuideTab;
  pos: FlyPosition;
}

const FULL_TOUR_STEPS: TourStep[] = [
  {
    title: 'Bước 1: Thanh điều hướng chính',
    description:
      'Chào mừng bạn! Trên cùng là thanh chuyển đổi giữa 4 khu vực chính: Giới thiệu, Lịch biểu (nơi làm việc chính), AI Tự học và Role & Giờ bận.',
    tip: 'Bạn có thể quay lại đây bất cứ lúc nào để đổi trang.',
    tab: 'intro',
    pos: { bottom: 320, right: 240 },
  },
  {
    title: 'Bước 2: Thiết lập Vai trò & Giờ bận trước tiên',
    description:
      'Trước khi xếp lịch, hãy vào "Role & Giờ bận" để chọn vai trò (Học sinh, Sinh viên, Nhân viên...) và khóa các khung giờ bạn chắc chắn bận (đi học, đi làm).',
    tip: 'Hệ thống sẽ tự động né toàn bộ giờ bận khi xếp lịch cho bạn.',
    tab: 'roles',
    pos: { bottom: 280, right: 120 },
  },
  {
    title: 'Bước 3: Chọn Giờ Vàng & Nhiệm vụ Relax',
    description:
      'Cũng tại đây, hãy chọn "Giờ Vàng" (khung giờ bạn tỉnh táo nhất) để ưu tiên môn khó, và bật sẵn vài hoạt động Relax để lấp khoảng trống thư giãn.',
    tab: 'roles',
    pos: { bottom: 140, right: 220 },
  },
  {
    title: 'Bước 4: Nhập danh sách việc cần làm (.TXT hoặc thủ công)',
    description:
      'Chuyển sang "Lịch biểu". Ở cột Kho Nhiệm Vụ, bấm "Nhập & Phân tích .TXT" để dán danh sách bài tập/ghi chú, hoặc bấm "+ Thêm việc" để nhập từng việc.',
    tip: 'Dùng "Phân tích Offline" miễn phí không giới hạn nếu chưa kết nối AI.',
    tab: 'workspace',
    pos: { bottom: 260, right: 340 },
  },
  {
    title: 'Bước 5: Xếp lịch thủ công hoặc Tự động phân công',
    description:
      'Bạn có thể kéo thả (trên PC) hoặc chạm chọn (trên điện thoại) để đưa việc vào từng ô 30 phút. Hoặc bấm "Tự động phân công" để hệ thống tự xếp toàn bộ chỉ trong 1 giây!',
    tab: 'workspace',
    pos: { bottom: 220, right: 160 },
  },
  {
    title: 'Bước 6: Dùng Đồng hồ Tập trung & Nhắc lịch',
    description:
      'Ngay phía trên bảng lịch có đồng hồ đếm ngược (Pomodoro/Deep Work) và nút chuông Nhắc lịch giúp bạn giữ nhịp học tập đều đặn.',
    tab: 'workspace',
    pos: { bottom: 340, right: 80 },
  },
  {
    title: 'Bước 7: Huấn luyện AI theo thói quen của bạn',
    description:
      'Cuối ngày, hãy vào tab "AI Tự học" để chấm điểm độ tập trung và thời gian thực học. AI sẽ tự điều chỉnh hệ số thời gian cho lịch ngày mai chính xác hơn.',
    tab: 'training',
    pos: { bottom: 240, right: 200 },
  },
  {
    title: 'Bước 8: Đồng bộ đám mây & Chia sẻ lịch',
    description:
      'Mọi thay đổi đều được lưu tự động khi bạn đăng nhập tài khoản. Bạn còn có thể xuất file .ics sang Google Calendar hoặc chia sẻ lịch cho bạn bè!',
    tab: 'intro',
    pos: { bottom: 110, right: 40 },
  },
];

const MINI_TOURS: Record<'general' | 'core' | 'ai' | 'profile', TourStep[]> = {
  general: [
    {
      title: 'Tổng quan tính năng',
      description:
        'Thanh trên cùng giúp bạn chuyển nhanh giữa Giới thiệu, Lịch biểu, AI Tự học và Role & Giờ bận. Góc phải có nút Tài khoản để đồng bộ dữ liệu.',
      tab: 'intro',
      pos: { bottom: 260, right: 180 },
    },
  ],
  core: [
    {
      title: 'Kho Nhiệm Vụ & Nhập .TXT',
      description:
        'Bấm "Nhập & Phân tích .TXT" để dán nhanh danh sách việc cần làm, hoặc "+ Thêm việc" để tạo thủ công kèm độ khó và hạn chót.',
      tab: 'workspace',
      pos: { bottom: 260, right: 320 },
    },
    {
      title: 'Xếp lịch & Tự động phân công',
      description:
        'Kéo thả việc vào ô 30 phút trên bảng lịch, hoặc bấm "Tự động phân công" để hệ thống tự sắp xếp vào các khung giờ trống hợp lý nhất.',
      tab: 'workspace',
      pos: { bottom: 200, right: 120 },
    },
  ],
  ai: [
    {
      title: 'Báo cáo năng suất cuối ngày',
      description:
        'Chọn môn vừa học, nhập thời gian dự kiến, thời gian lãng phí và mức độ tập trung (1–10) rồi bấm gửi để huấn luyện AI.',
      tab: 'training',
      pos: { bottom: 240, right: 240 },
    },
    {
      title: 'Bộ trọng số AI',
      description:
        'Xem hệ số bù thời gian và khung giờ vàng mà AI vừa rút ra từ lịch sử học tập của bạn. Bạn cũng có thể xuất file ai_brain.json.',
      tab: 'training',
      pos: { bottom: 180, right: 80 },
    },
  ],
  profile: [
    {
      title: 'Vai trò & Khung giờ bận cố định',
      description:
        'Chọn Role phù hợp (Học sinh THPT, Sinh viên, Văn phòng...), thiết lập Giờ Vàng và khóa các khung giờ bận cố định để lịch không bị xếp đè.',
      tab: 'roles',
      pos: { bottom: 240, right: 160 },
    },
  ],
};

interface ButterflyGuideProps {
  currentUser: User | null;
  onOpenAuth: () => void;
  onNavigateTab?: (tab: GuideTab) => void;
}

export function ButterflyGuide({ currentUser, onOpenAuth, onNavigateTab }: ButterflyGuideProps) {
  const storageKey = currentUser
    ? `butterfly_tour_seen_${currentUser.uid}`
    : 'butterfly_tour_seen_guest';

  const [mode, setMode] = useState<'greeting' | 'declined' | 'tour' | 'cta' | 'menu' | 'idle'>('idle');
  const [steps, setSteps] = useState<TourStep[]>(FULL_TOUR_STEPS);
  const [stepIndex, setStepIndex] = useState(0);
  const [pos, setPos] = useState<FlyPosition>({ bottom: 24, right: 24 });

  useEffect(() => {
    let seen = false;
    try {
      seen = localStorage.getItem(storageKey) === 'true';
    } catch {
      seen = false;
    }
    if (!seen) {
      setMode('greeting');
      setPos({ bottom: 96, right: 32 });
    } else {
      setMode('idle');
      setPos({ bottom: 24, right: 24 });
    }
  }, [storageKey]);

  const markSeen = () => {
    try {
      localStorage.setItem(storageKey, 'true');
    } catch {
      // Ignore storage errors in restricted environments
    }
  };

  const flyToRandomSpot = () => {
    const randomBottom = Math.floor(24 + Math.random() * 140);
    const randomRight = Math.floor(20 + Math.random() * 120);
    setPos({ bottom: randomBottom, right: randomRight });
  };

  const handleDecline = () => {
    markSeen();
    setMode('declined');
    setTimeout(() => {
      flyToRandomSpot();
      setMode('idle');
    }, 1800);
  };

  const flyToStep = (stepList: TourStep[], idx: number) => {
    const target = stepList[idx];
    if (!target) return;
    if (target.tab && onNavigateTab) {
      onNavigateTab(target.tab);
    }
    setPos(target.pos);
  };

  const handleStartFullTour = () => {
    setSteps(FULL_TOUR_STEPS);
    setStepIndex(0);
    setMode('tour');
    flyToStep(FULL_TOUR_STEPS, 0);
  };

  const handleStartMiniTour = (key: keyof typeof MINI_TOURS) => {
    const selected = MINI_TOURS[key];
    setSteps(selected);
    setStepIndex(0);
    setMode('tour');
    flyToStep(selected, 0);
  };

  const handleNextStep = () => {
    if (stepIndex + 1 < steps.length) {
      const next = stepIndex + 1;
      setStepIndex(next);
      flyToStep(steps, next);
    } else {
      markSeen();
      if (steps === FULL_TOUR_STEPS && !currentUser) {
        setMode('cta');
        setPos({ bottom: 96, right: 32 });
      } else {
        setMode('idle');
        setPos({ bottom: 24, right: 24 });
      }
    }
  };

  const handlePrevStep = () => {
    if (stepIndex > 0) {
      const prev = stepIndex - 1;
      setStepIndex(prev);
      flyToStep(steps, prev);
    }
  };

  const handleSkipTour = () => {
    markSeen();
    setMode('idle');
    setPos({ bottom: 24, right: 24 });
  };

  const currentStep = steps[stepIndex];

  return (
    <div
      className="fixed z-50 transition-all duration-700 ease-in-out"
      style={{ bottom: `${pos.bottom}px`, right: `${pos.right}px` }}
    >
      {/* Speech Bubble / Popover */}
      {mode !== 'idle' && (
        <div className="mb-3 w-80 max-w-[calc(100vw-2rem)] rounded-xl border-2 border-[#4ade80] bg-[#0d2918] p-4 text-sm text-white shadow-2xl">
          {mode === 'greeting' && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 font-bold text-[#4ade80]">
                <Sparkles className="w-4 h-4" />
                <span>Trợ lý Bướm Xanh</span>
              </div>
              <p className="text-xs leading-relaxed text-white/95">
                Chào bạn! Mình là Bướm Xanh. Bạn có muốn mình dẫn đi tham quan nhanh cách sử dụng ứng dụng không?
              </p>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={handleDecline} className="btn btn-secondary btn-sm">
                  Để sau nhé
                </button>
                <button type="button" onClick={handleStartFullTour} className="btn btn-primary btn-sm">
                  Có, hướng dẫn mình!
                </button>
              </div>
            </div>
          )}

          {mode === 'declined' && (
            <p className="text-xs text-[#4ade80] font-medium leading-relaxed">
              Không sao đâu! Cứ bấm vào mình bất cứ lúc nào bạn cần trợ giúp nhé.
            </p>
          )}

          {mode === 'tour' && currentStep && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-[#4ade80] text-xs">{currentStep.title}</span>
                <button
                  type="button"
                  onClick={handleSkipTour}
                  className="text-white/70 hover:text-white cursor-pointer"
                  aria-label="Đóng hướng dẫn"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs leading-relaxed text-white/90">{currentStep.description}</p>
              {currentStep.tip && (
                <div className="rounded-lg bg-[#143d24] border border-[#4ade80]/30 px-2.5 py-1.5 text-[11px] text-[#86efac]">
                  💡 Mẹo: {currentStep.tip}
                </div>
              )}
              <div className="flex items-center justify-between pt-1">
                <span className="text-[11px] text-white/60">
                  Bước {stepIndex + 1} / {steps.length}
                </span>
                <div className="flex gap-1.5">
                  {stepIndex > 0 && (
                    <button type="button" onClick={handlePrevStep} className="btn btn-secondary btn-sm">
                      <ChevronLeft className="w-3.5 h-3.5" />
                      Quay lại
                    </button>
                  )}
                  <button type="button" onClick={handleNextStep} className="btn btn-primary btn-sm">
                    {stepIndex + 1 < steps.length ? 'Tiếp theo' : 'Hoàn tất'}
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {mode === 'cta' && (
            <div className="space-y-3">
              <div className="font-bold text-[#4ade80]">Bạn đã sẵn sàng rồi!</div>
              <p className="text-xs leading-relaxed text-white/90">
                Hãy đăng nhập để lưu thời khóa biểu tự động, đồng bộ trên nhiều thiết bị và mở khóa tính năng AI tự học nhé.
              </p>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMode('idle');
                    setPos({ bottom: 24, right: 24 });
                  }}
                  className="btn btn-secondary btn-sm"
                >
                  Đã hiểu
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('idle');
                    onOpenAuth();
                  }}
                  className="btn btn-primary btn-sm"
                >
                  <LogIn className="w-3.5 h-3.5 mr-1" />
                  Đăng nhập ngay
                </button>
              </div>
            </div>
          )}

          {mode === 'menu' && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-[#4ade80] text-xs">
                  Bạn muốn mình hướng dẫn phần nào?
                </span>
                <button
                  type="button"
                  onClick={() => setMode('idle')}
                  className="text-white/70 hover:text-white cursor-pointer"
                  aria-label="Đóng menu"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid gap-1.5">
                <button
                  type="button"
                  onClick={() => handleStartMiniTour('general')}
                  className="w-full text-left px-3 py-2 rounded-lg bg-[#143d24] hover:bg-[#1a5230] border border-[#4ade80]/30 text-xs font-medium cursor-pointer"
                >
                  1. Tổng quan tính năng
                </button>
                <button
                  type="button"
                  onClick={() => handleStartMiniTour('core')}
                  className="w-full text-left px-3 py-2 rounded-lg bg-[#143d24] hover:bg-[#1a5230] border border-[#4ade80]/30 text-xs font-medium cursor-pointer"
                >
                  2. Chức năng chính (Nhập việc &amp; Xếp lịch)
                </button>
                <button
                  type="button"
                  onClick={() => handleStartMiniTour('ai')}
                  className="w-full text-left px-3 py-2 rounded-lg bg-[#143d24] hover:bg-[#1a5230] border border-[#4ade80]/30 text-xs font-medium cursor-pointer"
                >
                  3. Cài đặt AI Tự học
                </button>
                <button
                  type="button"
                  onClick={() => handleStartMiniTour('profile')}
                  className="w-full text-left px-3 py-2 rounded-lg bg-[#143d24] hover:bg-[#1a5230] border border-[#4ade80]/30 text-xs font-medium cursor-pointer"
                >
                  4. Hồ sơ, Vai trò &amp; Giờ bận
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Butterfly Character Button */}
      <button
        type="button"
        onClick={() => setMode((prev) => (prev === 'menu' ? 'idle' : 'menu'))}
        className="ml-auto flex h-12 w-12 items-center justify-center rounded-full border-2 border-[#4ade80] bg-[#143d24] shadow-lg hover:scale-110 transition-transform cursor-pointer butterfly-float"
        title="Trợ lý Bướm Xanh"
        aria-label="Trợ lý Bướm Xanh"
      >
        <svg viewBox="0 0 32 32" className="w-7 h-7 butterfly-wings" fill="none">
          <path
            d="M16 14C12 6 4 6 4 12C4 16 10 18 15 17C10 19 6 22 8 25C10 28 15 24 16 19Z"
            fill="#4ade80"
            fillOpacity="0.85"
          />
          <path
            d="M16 14C20 6 28 6 28 12C28 16 22 18 17 17C22 19 26 22 24 25C22 28 17 24 16 19Z"
            fill="#34d399"
            fillOpacity="0.85"
          />
          <rect x="15" y="10" width="2" height="13" rx="1" fill="#ecfdf5" />
        </svg>
      </button>
    </div>
  );
}
