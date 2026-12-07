import { useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import { Download } from 'lucide-react';
import type { SchedulerDataState, TimeSlot } from '../types/scheduler';
import type { FeedbackSubmission } from '../utils/schedulerEngine';
import { AccountBanner } from './AccountBanner';

interface TrainingViewProps {
  state: SchedulerDataState;
  currentUser: User | null;
  isSyncingCloud: boolean;
  syncError: string | null;
  onOpenAuth: () => void;
  onSubmitFeedback: (submission: FeedbackSubmission) => void;
  onExportBrain: () => void;
}

export function TrainingView({
  state,
  currentUser,
  isSyncingCloud,
  syncError,
  onOpenAuth,
  onSubmitFeedback,
  onExportBrain,
}: TrainingViewProps) {
  const [subject, setSubject] = useState('Hóa học');
  const [slot, setSlot] = useState<TimeSlot>('19:00-21:00');
  const [planned, setPlanned] = useState(45);
  const [wasted, setWasted] = useState(15);
  const [completion, setCompletion] = useState(75);
  const [focus, setFocus] = useState(6);
  const [rating, setRating] = useState(3);
  const [cause, setCause] = useState('none');
  const [note, setNote] = useState('');

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!subject.trim()) return;
    onSubmitFeedback({
      subject: subject.trim(),
      slot,
      planned,
      wasted,
      completion,
      focus,
      rating,
      cause,
      note: note.trim(),
    });
    setNote('');
  };

  return (
    <div className="space-y-5">
      <AccountBanner
        sectionTitle="AI Tự học riêng biệt"
        currentUser={currentUser}
        isSyncingCloud={isSyncingCloud}
        syncError={syncError}
        onOpenAuth={onOpenAuth}
      />
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Left: Daily Productivity Report Form */}
      <div className="lg:col-span-5 surface-card p-5 space-y-4">
        <div className="border-b pb-3" style={{ borderColor: 'var(--border-color)' }}>
          <p className="text-xs font-semibold text-forest-accent">Vòng lặp phản hồi cuối ngày</p>
          <h2 className="font-bold text-lg mt-0.5">Báo Cáo Năng Suất &amp; Đánh Giá Lịch AI</h2>
          <p className="text-xs opacity-75 mt-1">
            Thông số bạn nhập sẽ cập nhật trực tiếp trọng số xếp lịch và kỹ thuật học cho ngày tiếp theo.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-semibold block mb-1" htmlFor="fb-subject">
                Môn học / Phiên vừa học
              </label>
              <input
                id="fb-subject"
                type="text"
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="VD: Hóa học / Toán"
                className="app-input w-full"
              />
            </div>
            <div>
              <label className="font-semibold block mb-1" htmlFor="fb-slot">
                Khung giờ thực hiện
              </label>
              <select
                id="fb-slot"
                value={slot}
                onChange={(e) => setSlot(e.target.value as TimeSlot)}
                className="app-input w-full"
              >
                <option value="07:00-09:00">07:00 – 09:00 (Sáng sớm)</option>
                <option value="09:00-11:00">09:00 – 11:00 (Giữa sáng)</option>
                <option value="13:30-15:30">13:30 – 15:30 (Đầu chiều)</option>
                <option value="15:30-17:30">15:30 – 17:30 (Cuối chiều)</option>
                <option value="19:00-21:00">19:00 – 21:00 (Tối sớm)</option>
                <option value="21:00-23:00">21:00 – 23:00 (Tối muộn)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="font-semibold block mb-1" htmlFor="fb-planned">
                Dự kiến (phút)
              </label>
              <input
                id="fb-planned"
                type="number"
                required
                min={10}
                max={300}
                value={planned}
                onChange={(e) => setPlanned(Number(e.target.value) || 45)}
                className="app-input w-full tabular-nums"
              />
            </div>
            <div>
              <label className="font-semibold block mb-1" htmlFor="fb-wasted">
                Lãng phí (phút)
              </label>
              <input
                id="fb-wasted"
                type="number"
                required
                min={0}
                max={300}
                value={wasted}
                onChange={(e) => setWasted(Number(e.target.value) || 0)}
                className="app-input w-full tabular-nums"
              />
            </div>
            <div>
              <label className="font-semibold block mb-1" htmlFor="fb-completion">
                Hoàn thành (%)
              </label>
              <input
                id="fb-completion"
                type="number"
                required
                min={0}
                max={100}
                value={completion}
                onChange={(e) => setCompletion(Number(e.target.value) || 0)}
                className="app-input w-full tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-semibold block mb-1" htmlFor="fb-focus">
                Mức độ tập trung (1–10)
              </label>
              <input
                id="fb-focus"
                type="range"
                min={1}
                max={10}
                value={focus}
                onChange={(e) => setFocus(Number(e.target.value))}
                className="w-full accent-forest-accent"
              />
              <div className="text-right font-mono-code font-bold text-forest-accent tabular-nums">
                {focus}/10
              </div>
            </div>
            <div>
              <label className="font-semibold block mb-1" htmlFor="fb-rating">
                Đánh giá lịch AI (1–5)
              </label>
              <select
                id="fb-rating"
                value={rating}
                onChange={(e) => setRating(Number(e.target.value))}
                className="app-input w-full"
              >
                <option value={5}>5/5 — Rất hợp lý</option>
                <option value={4}>4/5 — Khá tốt</option>
                <option value={3}>3/5 — Hơi dồn / Cần chỉnh</option>
                <option value={2}>2/5 — Quá tải / Khó theo</option>
                <option value={1}>1/5 — Vỡ kế hoạch hoàn toàn</option>
              </select>
            </div>
          </div>

          <div>
            <label className="font-semibold block mb-1" htmlFor="fb-cause">
              Nguyên nhân gây mất tập trung / trễ lịch
            </label>
            <select
              id="fb-cause"
              value={cause}
              onChange={(e) => setCause(e.target.value)}
              className="app-input w-full"
            >
              <option value="none">Không có – Tập trung tốt</option>
              <option value="fatigue">Mệt mỏi / Cạn năng lượng cuối ngày</option>
              <option value="distraction">Thông báo Điện thoại / MXH / Game</option>
              <option value="unexpected">Phát sinh bài tập đột xuất trên lớp</option>
              <option value="underestimated">Bài khó hơn dự kiến (thiếu thời gian)</option>
            </select>
          </div>

          <div>
            <label className="font-semibold block mb-1" htmlFor="fb-note">
              Nhận xét chi tiết gửi AI tự huấn luyện
            </label>
            <textarea
              id="fb-note"
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="app-input w-full"
              placeholder="VD: Khung 21h hơi buồn ngủ, môn Hóa cần chia nhỏ theo Pomodoro 25/5 và tăng thêm 15 phút..."
            />
          </div>

          <button
            type="submit"
            className="btn-forest primary w-full py-2.5 px-4 text-sm font-bold cursor-pointer"
          >
            Gửi báo cáo &amp; Huấn luyện AI
          </button>
        </form>
      </div>

      {/* Right: AI Learned Weights & Feedback History */}
      <div className="lg:col-span-7 space-y-5">
        <div className="surface-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3" style={{ borderColor: 'var(--border-color)' }}>
            <div>
              <h2 className="font-bold text-lg">Bộ Trọng Số Tự Huấn Luyện Của AI</h2>
              <p className="text-xs opacity-75">Cập nhật tự động sau mỗi lần nộp báo cáo năng suất</p>
            </div>
            <button
              type="button"
              onClick={onExportBrain}
              className="surface-subtle px-3 py-1.5 rounded-lg text-xs font-bold hover:border-forest-accent flex items-center gap-1.5 cursor-pointer text-forest-accent"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Xuất ai_brain.json</span>
            </button>
          </div>

          <div
            className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x rounded-xl border"
            style={{ borderColor: 'var(--border-color)' }}
          >
            <div className="p-4">
              <div className="text-xs opacity-75 font-semibold">Số phiên đã học</div>
              <div className="text-xl font-extrabold font-mono-code text-forest-accent mt-1 tabular-nums">
                {state.aiBrain.sessionsAnalyzed} phiên
              </div>
            </div>
            <div className="p-4" style={{ borderColor: 'var(--border-color)' }}>
              <div className="text-xs opacity-75 font-semibold">Hệ số bù thời gian</div>
              <div className="text-xl font-extrabold font-mono-code text-forest-accent mt-1 tabular-nums">
                {state.aiBrain.timeMultiplier}x
              </div>
            </div>
            <div className="p-4" style={{ borderColor: 'var(--border-color)' }}>
              <div className="text-xs opacity-75 font-semibold">Khung giờ vàng hiện tại</div>
              <div className="text-base font-extrabold font-mono-code text-amber-700 dark:text-amber-400 mt-1.5 tabular-nums">
                {state.goldenSlot}
              </div>
            </div>
          </div>

          <div className="space-y-2 pt-1">
            <div className="text-xs font-bold text-forest-accent">
              Quy luật AI vừa rút ra từ phản hồi:
            </div>
            <ul className="text-xs space-y-1.5 list-disc pl-5 opacity-90">
              {state.aiBrain.learnedRules.map((rule, idx) => (
                <li key={idx}>{rule}</li>
              ))}
            </ul>
          </div>
        </div>

        <div className="surface-card p-5 space-y-3">
          <h3 className="font-bold text-base">Lịch Sử Báo Cáo Năng Suất</h3>
          <div className="overflow-x-auto max-h-[280px]">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b" style={{ borderColor: 'var(--border-color)' }}>
                  <th className="py-2 px-2 font-semibold">Phiên / Môn</th>
                  <th className="py-2 px-2 font-semibold">Khung giờ</th>
                  <th className="py-2 px-2 font-semibold text-right">Tập trung</th>
                  <th className="py-2 px-2 font-semibold text-right">Hoàn thành</th>
                  <th className="py-2 px-2 font-semibold">Tác nhân</th>
                  <th className="py-2 px-2 font-semibold">Điều chỉnh của AI</th>
                </tr>
              </thead>
              <tbody>
                {state.feedbackLogs.map((log, idx) => (
                  <tr
                    key={idx}
                    className="border-b hover:bg-forest-bg-subtle/40"
                    style={{ borderColor: 'var(--border-color)' }}
                  >
                    <td className="py-2.5 px-2 font-semibold">{log.subject}</td>
                    <td className="py-2.5 px-2 font-mono-code text-[11px]">{log.slot}</td>
                    <td className="py-2.5 px-2 text-right font-mono-code font-bold text-forest-accent tabular-nums">
                      {log.focus}/10
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono-code font-bold text-forest-accent tabular-nums">
                      {log.completion}%
                    </td>
                    <td className="py-2.5 px-2">{log.cause}</td>
                    <td className="py-2.5 px-2 text-warn font-medium">{log.adjustment}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
    </div>
  );
}
