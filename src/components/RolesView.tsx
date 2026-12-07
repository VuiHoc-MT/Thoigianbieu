import { useState } from 'react';
import type { User } from 'firebase/auth';
import type {
  DayKey,
  RelaxTaskItem,
  RolePresetKey,
  SchedulerDataState,
  TimeSlot,
} from '../types/scheduler';
import {
  DAY_END_MIN,
  DAY_START_MIN,
  formatMinutes,
  GRID_STEP_MIN,
  parseSlotRange,
} from '../utils/schedulerEngine';
import { AccountBanner } from './AccountBanner';

interface RolesViewProps {
  state: SchedulerDataState;
  currentUser: User | null;
  isSyncingCloud: boolean;
  syncError: string | null;
  onOpenAuth: () => void;
  onApplyRolePreset: (role: RolePresetKey) => void;
  onUpdateGoldenSlot: (slot: TimeSlot) => void;
  onUpdateAllowedSlot: (slot: TimeSlot) => void;
  onUpdateBufferCount: (count: number) => void;
  onAddBusySlot: (days: DayKey[], slot: TimeSlot, label: string) => void;
  onRemoveBusySlot: (id: string) => void;
  onAddRelaxTask: (title: string, duration: number, preferredPeriod: RelaxTaskItem['preferredPeriod']) => void;
  onToggleRelaxTask: (id: string) => void;
  onRemoveRelaxTask: (id: string) => void;
}

const TIME_POINTS: string[] = Array.from(
  { length: (DAY_END_MIN - DAY_START_MIN) / GRID_STEP_MIN + 1 },
  (_, i) => formatMinutes(DAY_START_MIN + i * GRID_STEP_MIN)
);

const PERIOD_LABELS: Record<RelaxTaskItem['preferredPeriod'], string> = {
  any: 'Bất kỳ khung trống',
  morning: 'Buổi sáng (<12:00)',
  afternoon: 'Buổi chiều (12:00–18:00)',
  evening: 'Buổi tối (18:00–23:00)',
};

export function RolesView({
  state,
  currentUser,
  isSyncingCloud,
  syncError,
  onOpenAuth,
  onApplyRolePreset,
  onUpdateGoldenSlot,
  onUpdateAllowedSlot,
  onUpdateBufferCount,
  onAddBusySlot,
  onRemoveBusySlot,
  onAddRelaxTask,
  onToggleRelaxTask,
  onRemoveRelaxTask,
}: RolesViewProps) {
  const [busyDay, setBusyDay] = useState<'weekdays' | DayKey>('weekdays');
  const [startTime, setStartTime] = useState('07:00');
  const [endTime, setEndTime] = useState('09:00');
  const [busyLabel, setBusyLabel] = useState('');

  const [relaxTitle, setRelaxTitle] = useState('');
  const [relaxDuration, setRelaxDuration] = useState(30);
  const [relaxPeriod, setRelaxPeriod] = useState<RelaxTaskItem['preferredPeriod']>('any');

  const allowedParsed = parseSlotRange(state.allowedSlot || '07:00-23:00');
  const allowedStartStr = formatMinutes(allowedParsed.startMin);
  const allowedEndStr = formatMinutes(allowedParsed.endMin);

  const handleAddBusy = () => {
    const startIdx = TIME_POINTS.indexOf(startTime);
    const endIdx = TIME_POINTS.indexOf(endTime);
    if (startIdx < 0 || endIdx <= startIdx) return;

    const days: DayKey[] = busyDay === 'weekdays' ? ['T2', 'T3', 'T4', 'T5', 'T6'] : [busyDay];
    onAddBusySlot(days, `${startTime}-${endTime}`, busyLabel.trim() || 'Lịch bận cố định');
    setBusyLabel('');
  };

  const handleAddRelax = () => {
    if (!relaxTitle.trim()) return;
    onAddRelaxTask(relaxTitle.trim(), Math.min(120, Math.max(15, relaxDuration)), relaxPeriod);
    setRelaxTitle('');
  };

  const validEndTimes = TIME_POINTS.filter((_, idx) => idx > TIME_POINTS.indexOf(startTime));
  const validAllowedEndTimes = TIME_POINTS.filter((_, idx) => idx > TIME_POINTS.indexOf(allowedStartStr));

  return (
    <div className="space-y-5">
      <AccountBanner
        sectionTitle="Role, Giờ bận cố định & Nhiệm vụ Relax"
        currentUser={currentUser}
        isSyncingCloud={isSyncingCloud}
        syncError={syncError}
        onOpenAuth={onOpenAuth}
      />

      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Role Preset, Golden Hours & Allowed Hours */}
        <div className="lg:col-span-5 surface-card p-5 space-y-4">
          <div className="border-b pb-3" style={{ borderColor: 'var(--border-color)' }}>
            <h2 className="font-bold text-lg">01. Thiết Lập Role, Giờ Vàng &amp; Giờ Cho Phép</h2>
            <p className="text-xs opacity-75">Mỗi vai trò có lịch trình cố định và khung giờ cho phép xếp lịch khác nhau</p>
          </div>

          <div className="space-y-3.5 text-xs">
            <div>
              <label className="font-semibold block mb-1" htmlFor="role-select">
                Chọn Vai Trò (Role Preset)
              </label>
              <select
                id="role-select"
                value={state.role}
                onChange={(e) => onApplyRolePreset(e.target.value as RolePresetKey)}
                className="app-input w-full font-semibold"
              >
                <option value="student_hs">Học sinh THPT (Học chính khóa Sáng &amp; Chiều)</option>
                <option value="student_uni">Sinh viên Đại học (Lịch tín chỉ linh hoạt)</option>
                <option value="worker">Nhân viên Văn phòng / Lập trình viên (08:30–17:30)</option>
                <option value="custom">Tùy chỉnh hoàn toàn (Custom Role)</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-semibold block mb-1" htmlFor="golden-slot-select">
                  Khung Giờ Vàng
                </label>
                <select
                  id="golden-slot-select"
                  value={state.goldenSlot}
                  onChange={(e) => onUpdateGoldenSlot(e.target.value)}
                  className="app-input w-full"
                >
                  <option value="07:00-09:00">07:00 – 09:00 (Sáng sớm)</option>
                  <option value="09:00-11:00">09:00 – 11:00 (Giữa sáng)</option>
                  <option value="13:30-15:30">13:30 – 15:30 (Đầu chiều)</option>
                  <option value="19:00-21:00">19:00 – 21:00 (Tối sớm)</option>
                  <option value="21:00-23:00">21:00 – 23:00 (Tối muộn)</option>
                </select>
              </div>

              <div>
                <label className="font-semibold block mb-1" htmlFor="buffer-count-select">
                  Số khung Buffer Time / Tuần
                </label>
                <select
                  id="buffer-count-select"
                  value={state.bufferCount}
                  onChange={(e) => onUpdateBufferCount(Number(e.target.value))}
                  className="app-input w-full"
                >
                  <option value={2}>2 khung (45p/khung – Khuyên dùng)</option>
                  <option value={3}>3 khung (45p/khung – Lịch dày)</option>
                  <option value={1}>1 khung (45p/khung)</option>
                </select>
              </div>
            </div>

            <div>
              <div className="font-semibold mb-1">Khung Giờ Cho Phép Tự Động Xếp Lịch</div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] opacity-75 block mb-1" htmlFor="allowed-start-select">
                    Từ giờ
                  </label>
                  <select
                    id="allowed-start-select"
                    value={allowedStartStr}
                    onChange={(e) => {
                      const nextStart = e.target.value;
                      const endCandidate =
                        TIME_POINTS.indexOf(allowedEndStr) > TIME_POINTS.indexOf(nextStart)
                          ? allowedEndStr
                          : TIME_POINTS[Math.min(TIME_POINTS.length - 1, TIME_POINTS.indexOf(nextStart) + 4)];
                      onUpdateAllowedSlot(`${nextStart}-${endCandidate}`);
                    }}
                    className="app-input w-full font-mono-code"
                  >
                    {TIME_POINTS.slice(0, -2).map((tp) => (
                      <option key={tp} value={tp}>
                        {tp}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[11px] opacity-75 block mb-1" htmlFor="allowed-end-select">
                    Đến giờ
                  </label>
                  <select
                    id="allowed-end-select"
                    value={allowedEndStr}
                    onChange={(e) => onUpdateAllowedSlot(`${allowedStartStr}-${e.target.value}`)}
                    className="app-input w-full font-mono-code"
                  >
                    {validAllowedEndTimes.map((tp) => (
                      <option key={tp} value={tp}>
                        {tp}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="surface-subtle p-3.5 rounded-xl space-y-1.5">
              <div className="font-bold text-forest-accent">Nguyên tắc phân bổ theo ngày thực:</div>
              <p className="leading-relaxed opacity-85">
                Hệ thống kiểm tra ngày &amp; thứ hôm nay, chỉ xếp từ hiện tại sang tuần tiếp theo trong khung{' '}
                <strong className="font-mono-code">{state.allowedSlot || '07:00-23:00'}</strong>, ưu tiên{' '}
                <strong>Deadline gần nhất → Mức độ quan trọng → Giờ Vàng</strong>. Các ô trống còn lại tự động điền{' '}
                <strong>Nhiệm vụ Relax cố định</strong>.
              </p>
            </div>
          </div>
        </div>

        {/* Right: Fixed Busy Hours Manager */}
        <div className="lg:col-span-7 surface-card p-5 space-y-4">
          <div className="border-b pb-3" style={{ borderColor: 'var(--border-color)' }}>
            <h2 className="font-bold text-lg">02. Danh Sách Khung Giờ Bận Cố Định</h2>
            <p className="text-xs opacity-75">Chọn giờ bắt đầu – kết thúc theo từng mốc 30 phút</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 text-xs">
            <select
              value={busyDay}
              onChange={(e) => setBusyDay(e.target.value as 'weekdays' | DayKey)}
              className="app-input sm:col-span-3"
              aria-label="Chọn ngày bận"
            >
              <option value="weekdays">Thứ 2 – Thứ 6</option>
              <option value="T2">Chỉ Thứ 2</option>
              <option value="T3">Chỉ Thứ 3</option>
              <option value="T4">Chỉ Thứ 4</option>
              <option value="T5">Chỉ Thứ 5</option>
              <option value="T6">Chỉ Thứ 6</option>
              <option value="T7">Thứ 7</option>
              <option value="CN">Chủ Nhật</option>
            </select>

            <select
              value={startTime}
              onChange={(e) => {
                const nextStart = e.target.value;
                setStartTime(nextStart);
                if (TIME_POINTS.indexOf(endTime) <= TIME_POINTS.indexOf(nextStart)) {
                  const nextIdx = Math.min(TIME_POINTS.length - 1, TIME_POINTS.indexOf(nextStart) + 2);
                  setEndTime(TIME_POINTS[nextIdx]);
                }
              }}
              className="app-input sm:col-span-2 font-mono-code"
              aria-label="Giờ bắt đầu"
            >
              {TIME_POINTS.slice(0, -1).map((tp) => (
                <option key={tp} value={tp}>
                  {tp}
                </option>
              ))}
            </select>

            <select
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              className="app-input sm:col-span-2 font-mono-code"
              aria-label="Giờ kết thúc"
            >
              {validEndTimes.map((tp) => (
                <option key={tp} value={tp}>
                  {tp}
                </option>
              ))}
            </select>

            <input
              type="text"
              value={busyLabel}
              onChange={(e) => setBusyLabel(e.target.value)}
              placeholder="Tên lịch bận (VD: Học thêm)"
              className="app-input sm:col-span-3"
            />

              <button
                type="button"
                onClick={handleAddBusy}
                className="btn-forest primary sm:col-span-2 px-3 py-2 font-bold cursor-pointer"
              >
                + Khóa giờ
              </button>
          </div>

          <div className="space-y-2 max-h-[300px] overflow-y-auto">
            {state.fixedBusySlots.length === 0 ? (
              <div className="text-xs opacity-60 py-6 text-center">Chưa có khung giờ bận cố định nào.</div>
            ) : (
              state.fixedBusySlots.map((b) => (
                <div
                  key={b.id}
                  className="surface-subtle p-3 rounded-lg flex items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <span className="font-semibold">{b.label}</span>
                    <div className="text-[11px] font-mono-code opacity-75">
                      {b.days.join(', ')} · {b.slot}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveBusySlot(b.id)}
                    className="text-alert font-semibold px-2.5 py-1 hover:bg-alert-10 rounded cursor-pointer"
                  >
                    Xóa
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      {/* Section 03: Fixed Relax Tasks */}
      <section className="surface-card p-5 space-y-4">
        <div className="border-b pb-3" style={{ borderColor: 'var(--border-color)' }}>
          <h2 className="font-bold text-lg">03. Danh Sách Nhiệm Vụ Relax Cố Định</h2>
          <p className="text-xs opacity-75">
            Khi tự động xếp lịch, các khoảng thời gian trống còn lại trong khung cho phép sẽ được tự động lấp thêm
            bằng những hoạt động thư giãn bên dưới.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 text-xs">
          <input
            type="text"
            value={relaxTitle}
            onChange={(e) => setRelaxTitle(e.target.value)}
            placeholder="Tên hoạt động relax (VD: Nghe nhạc lofi, Đi bộ, Ngủ trưa 30p...)"
            className="app-input sm:col-span-5"
            aria-label="Tên nhiệm vụ relax"
          />

          <select
            value={relaxDuration}
            onChange={(e) => setRelaxDuration(Number(e.target.value))}
            className="app-input sm:col-span-2 font-mono-code"
            aria-label="Thời lượng relax"
          >
            <option value={15}>15 phút</option>
            <option value={30}>30 phút</option>
            <option value={45}>45 phút</option>
            <option value={60}>60 phút</option>
            <option value={90}>90 phút</option>
          </select>

          <select
            value={relaxPeriod}
            onChange={(e) => setRelaxPeriod(e.target.value as RelaxTaskItem['preferredPeriod'])}
            className="app-input sm:col-span-3"
            aria-label="Buổi ưu tiên relax"
          >
            <option value="any">Bất kỳ khung trống</option>
            <option value="morning">Buổi sáng (&lt;12:00)</option>
            <option value="afternoon">Buổi chiều (12:00–18:00)</option>
            <option value="evening">Buổi tối (18:00–23:00)</option>
          </select>

          <button
            type="button"
            onClick={handleAddRelax}
            className="btn-cyber solid sm:col-span-2 px-3 py-2 font-bold cursor-pointer"
          >
            + Thêm Relax
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {state.relaxTasks.length === 0 ? (
            <div className="col-span-full text-xs opacity-60 py-6 text-center">
              Chưa có nhiệm vụ relax cố định nào. Hãy thêm hoạt động thư giãn để tự động điền vào ô trống.
            </div>
          ) : (
            state.relaxTasks.map((item) => (
              <div
                key={item.id}
                className={`surface-subtle p-3.5 rounded-xl flex items-start justify-between gap-3 text-xs transition-opacity ${
                  item.enabled ? '' : 'opacity-55'
                }`}
              >
                <div className="space-y-1 min-w-0">
                  <div className="font-semibold leading-snug">{item.title}</div>
                  <div className="text-[11px] opacity-75">
                    <span className="font-mono-code tabular-nums">{item.duration}p</span>
                    <span aria-hidden="true"> · </span>
                    <span>{PERIOD_LABELS[item.preferredPeriod]}</span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onToggleRelaxTask(item.id)}
                    className={`px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer ${
                      item.enabled
                        ? 'bg-forest-accent-dim text-forest-accent'
                        : 'bg-forest-bg-subtle/60 opacity-80'
                    }`}
                  >
                    {item.enabled ? 'Đang bật' : 'Tắt'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveRelaxTask(item.id)}
                    className="text-alert font-semibold px-2 py-1 hover:bg-alert-10 rounded cursor-pointer"
                  >
                    Xóa
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
