import { useState, useEffect, type ChangeEvent, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import { getAuth } from 'firebase/auth';
import { CalendarClock, Cpu, Loader2, Sparkles, Upload, X } from 'lucide-react';
import type {
  CognitiveLoad,
  GridDensity,
  ImportanceLevel,
  NotificationItem,
  ParsedTaskDraft,
  SchedulerDataState,
  SharedUser,
  TaskItem,
  ThemeMode,
  TimeSlot,
} from '../types/scheduler';
import {
  MAX_TXT_BYTES,
  MAX_TXT_CHARS,
  deterministicTxtParser,
  parseTasksWithGeminiProxy,
} from '../utils/parser';
import { formatDeadlineDisplay, formatVietnameseToday, getTaskWeekKey } from '../utils/schedulerEngine';
import type {
  AiDailyQuota,
  AiMonthlyScheduleQuota,
  SharedScheduleSummary,
} from '../utils/firebaseClient';

interface AddTaskModalProps {
  open: boolean;
  onClose: () => void;
  onAdd: (
    title: string,
    subject: string,
    duration: number,
    load: CognitiveLoad,
    technique: string,
    importance: ImportanceLevel,
    deadline: string | null
  ) => void;
}

export function AddTaskModal({ open, onClose, onAdd }: AddTaskModalProps) {
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [duration, setDuration] = useState(45);
  const [load, setLoad] = useState<CognitiveLoad>('medium');
  const [importance, setImportance] = useState<ImportanceLevel>('medium');
  const [deadline, setDeadline] = useState('');
  const [technique, setTechnique] = useState('Deep Work (60p)');

  if (!open) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !subject.trim()) return;
    onAdd(
      title.trim(),
      subject.trim(),
      duration,
      load,
      technique,
      importance,
      deadline.trim() ? deadline.trim() : null
    );
    setTitle('');
    setSubject('');
    setDeadline('');
    setImportance('medium');
    onClose();
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3 className="modal-title">Thêm Nhiệm Vụ Mới</h3>
          <button type="button" onClick={onClose} className="modal-close" aria-label="Đóng">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-body space-y-4">
          <div className="form-group">
            <label className="form-label required" htmlFor="new-task-title">
              Tên nhiệm vụ / bài học
            </label>
            <input
              id="new-task-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="VD: Giải 10 bài tập Vật lý Động lực học"
              className="input"
              autoFocus
            />
          </div>

          <div className="field-row field-row-2">
            <div className="form-group">
              <label className="form-label required" htmlFor="new-task-subject">
                Môn học / Lĩnh vực
              </label>
              <input
                id="new-task-subject"
                type="text"
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="VD: Vật lý"
                className="input"
              />
            </div>
            <div className="form-group">
              <label className="form-label required" htmlFor="new-task-dur">
                Thời lượng gốc (phút)
              </label>
              <input
                id="new-task-dur"
                type="number"
                required
                min={15}
                max={180}
                step={5}
                value={duration}
                onChange={(e) => setDuration(Number(e.target.value) || 45)}
                className="input tabular-nums"
              />
            </div>
          </div>

          <div className="field-row field-row-2">
            <div className="form-group">
              <label className="form-label required" htmlFor="new-task-importance">
                Mức độ quan trọng
              </label>
              <select
                id="new-task-importance"
                value={importance}
                onChange={(e) => setImportance(e.target.value as ImportanceLevel)}
                className="input select"
              >
                <option value="critical">Rất quan trọng / Gấp</option>
                <option value="high">Quan trọng</option>
                <option value="medium">Bình thường</option>
                <option value="low">Thấp / Linh hoạt</option>
              </select>
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="new-task-deadline">
                Deadline (Để trống = tự xếp)
              </label>
              <input
                id="new-task-deadline"
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="input tabular-nums"
              />
            </div>
          </div>

          <div className="field-row field-row-2">
            <div className="form-group">
              <label className="form-label required" htmlFor="new-task-load">
                Tải lượng nhận thức
              </label>
              <select
                id="new-task-load"
                value={load}
                onChange={(e) => setLoad(e.target.value as CognitiveLoad)}
                className="input select"
              >
                <option value="high">Tư duy nặng (Giờ vàng)</option>
                <option value="medium">Trung bình</option>
                <option value="low">Nhẹ nhàng / Ôn tập</option>
              </select>
            </div>
            <div className="form-group">
              <label className="form-label required" htmlFor="new-task-tech">
                Kỹ thuật học đề xuất
              </label>
              <select
                id="new-task-tech"
                value={technique}
                onChange={(e) => setTechnique(e.target.value)}
                className="input select"
              >
                <option value="Deep Work (60p)">Deep Work (60p)</option>
                <option value="Feynman Technique">Feynman Technique</option>
                <option value="Active Recall">Active Recall</option>
                <option value="Spaced Repetition">Spaced Repetition</option>
                <option value="Pomodoro (25/5)">Pomodoro (25/5)</option>
              </select>
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" onClick={onClose} className="btn btn-secondary">
              Hủy
            </button>
            <button type="submit" className="btn btn-primary">
              Thêm nhiệm vụ
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface EditTaskModalProps {
  open: boolean;
  onClose: () => void;
  task: TaskItem | null;
  onUpdate: (
    id: string,
    updates: Partial<Pick<TaskItem, 'title' | 'subject' | 'duration' | 'load' | 'importance' | 'deadline' | 'technique'>>
  ) => void;
}

export function EditTaskModal({ open, onClose, task, onUpdate }: EditTaskModalProps) {
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [duration, setDuration] = useState(45);
  const [load, setLoad] = useState<CognitiveLoad>('medium');
  const [importance, setImportance] = useState<ImportanceLevel>('medium');
  const [deadline, setDeadline] = useState('');
  const [technique, setTechnique] = useState('Deep Work (60p)');

  useEffect(() => {
    if (task) {
      setTitle(task.title);
      setSubject(task.subject);
      setDuration(task.duration);
      setLoad(task.load);
      setImportance(task.importance ?? 'medium');
      setDeadline(task.deadline ?? '');
      setTechnique(task.technique);
    }
  }, [task]);

  if (!open || !task) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !subject.trim()) return;
    onUpdate(task.id, {
      title: title.trim(),
      subject: subject.trim(),
      duration,
      load,
      importance,
      technique,
      deadline: deadline.trim() ? deadline.trim() : null,
    });
    onClose();
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3 className="modal-title">Chỉnh Sửa Nhiệm Vụ</h3>
          <button type="button" onClick={onClose} className="modal-close" aria-label="Đóng">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-body space-y-4">
          <div className="form-group">
            <label className="form-label required" htmlFor="edit-task-title">
              Tên nhiệm vụ / bài học
            </label>
            <input
              id="edit-task-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="VD: Giải 10 bài tập Vật lý Động lực học"
              className="input"
              autoFocus
            />
          </div>

          <div className="field-row field-row-2">
            <div className="form-group">
              <label className="form-label required" htmlFor="edit-task-subject">
                Môn học / Lĩnh vực
              </label>
              <input
                id="edit-task-subject"
                type="text"
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="VD: Vật lý"
                className="input"
              />
            </div>
            <div className="form-group">
              <label className="form-label required" htmlFor="edit-task-dur">
                Thời lượng gốc (phút)
              </label>
              <input
                id="edit-task-dur"
                type="number"
                required
                min={15}
                max={180}
                step={5}
                value={duration}
                onChange={(e) => setDuration(Number(e.target.value) || 45)}
                className="input tabular-nums"
              />
            </div>
          </div>

          <div className="field-row field-row-2">
            <div className="form-group">
              <label className="form-label required" htmlFor="edit-task-importance">
                Mức độ quan trọng
              </label>
              <select
                id="edit-task-importance"
                value={importance}
                onChange={(e) => setImportance(e.target.value as ImportanceLevel)}
                className="input select"
              >
                <option value="critical">Rất quan trọng / Gấp</option>
                <option value="high">Quan trọng</option>
                <option value="medium">Bình thường</option>
                <option value="low">Thấp / Linh hoạt</option>
              </select>
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="edit-task-deadline">
                Deadline (Để trống = tự xếp)
              </label>
              <input
                id="edit-task-deadline"
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="input tabular-nums"
              />
            </div>
          </div>

          <div className="field-row field-row-2">
            <div className="form-group">
              <label className="form-label required" htmlFor="edit-task-load">
                Tải lượng nhận thức
              </label>
              <select
                id="edit-task-load"
                value={load}
                onChange={(e) => setLoad(e.target.value as CognitiveLoad)}
                className="input select"
              >
                <option value="high">Tư duy nặng (Giờ vàng)</option>
                <option value="medium">Trung bình</option>
                <option value="low">Nhẹ nhàng / Ôn tập</option>
              </select>
            </div>
            <div className="form-group">
              <label className="form-label required" htmlFor="edit-task-tech">
                Kỹ thuật học đề xuất
              </label>
              <select
                id="edit-task-tech"
                value={technique}
                onChange={(e) => setTechnique(e.target.value)}
                className="input select"
              >
                <option value="Deep Work (60p)">Deep Work (60p)</option>
                <option value="Feynman Technique">Feynman Technique</option>
                <option value="Active Recall">Active Recall</option>
                <option value="Spaced Repetition">Spaced Repetition</option>
                <option value="Pomodoro (25/5)">Pomodoro (25/5)</option>
              </select>
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" onClick={onClose} className="btn btn-secondary">
              Hủy
            </button>
            <button type="submit" className="btn btn-primary">
              Lưu thay đổi
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface TaskDetailModalProps {
  open: boolean;
  onClose: () => void;
  task: TaskItem | null;
  state: SchedulerDataState;
  onEdit?: (task: TaskItem) => void;
  onDelete?: (taskId: string) => void;
  onUnschedule?: (taskId: string) => void;
}

export function TaskDetailModal({ open, onClose, task, state, onEdit, onDelete, onUnschedule }: TaskDetailModalProps) {
  if (!open || !task) return null;

  const isScheduled = !!task.scheduledDay;
  const weekLabel = task.scheduledWeek
    ? `Tuần ${task.scheduledWeek} · `
    : '';
  const timeLabel = isScheduled
    ? `${weekLabel}${task.scheduledDay} · ${task.scheduledSlot}`
    : 'Chưa lên lịch';

  const loadLabel =
    task.load === 'high' ? 'Tư duy nặng (Giờ Vàng)' :
    task.load === 'low' ? 'Nhẹ nhàng / Ôn tập' : 'Trung bình';
  const loadColor =
    task.load === 'high' ? 'text-red' :
    task.load === 'low' ? 'text-neon' : 'text-cyan';
  const loadBg =
    task.load === 'high' ? 'bg-red-dim border-red' :
    task.load === 'low' ? 'bg-neon-dim border-neon' : 'bg-cyan-dim border-cyan';

  const impLabel =
    task.importance === 'critical' ? 'Rất quan trọng / Gấp' :
    task.importance === 'high' ? 'Quan trọng' :
    task.importance === 'low' ? 'Thấp / Linh hoạt' : 'Bình thường';
  const impColor =
    task.importance === 'critical' ? 'text-red' :
    task.importance === 'high' ? 'text-amber' :
    task.importance === 'low' ? 'text-muted' : 'text-cyan';

  const deadlineText = task.deadline
    ? `Hạn: ${task.deadline} (${formatDeadlineDisplay(task.deadline)})`
    : 'Không có deadline';

  const techniqueText = task.technique || '—';

  const scheduledTasks = state.tasks.filter(
    t => t.scheduledDay === task.scheduledDay &&
    getTaskWeekKey(t, task.scheduledWeek || '') === task.scheduledWeek
  ).length;

  const feedbackLogs = state.feedbackLogs.filter(f => f.subject === task.subject);

  const feedbackLogsJSX = feedbackLogs.length > 0 ? (
    <div className="card border-cyan/30">
      <div className="card-body">
        <div className="font-semibold text-cyan mb-2 flex items-center gap-1">
          <span>📊</span> Phản hồi cho {task.subject}
        </div>
        <div className="space-y-1.5 max-h-40 overflow-y-auto">
          {feedbackLogs.slice(-3).map((f, idx) => (
            <div key={idx} className="text-xs text-secondary card p-2 rounded border border-cyan/20">
              <div className="font-semibold text-cyan">{f.slot} · Focus: {f.focus}/10 · Hoàn thành: {f.completion}%</div>
              <div className="text-muted mt-0.5">{f.cause}</div>
              {f.adjustment && <div className="text-neon text-xs mt-0.5">⚡ {f.adjustment}</div>}
            </div>
          ))}
        </div>
      </div>
    </div>
  ) : null;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3 className="modal-title">Chi Tiết Nhiệm Vụ</h3>
          <button type="button" onClick={onClose} className="modal-close" aria-label="Đóng">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="modal-body space-y-4">
          {/* Title & Subject */}
          <div className="card">
            <div className="card-body">
              <h4 className="font-bold text-lg text-primary truncate">{task.title}</h4>
              <div className="flex items-center gap-2 mt-1 text-xs text-secondary">
                <span className="chip chip-primary">{task.subject}</span>
                <span className="font-mono tabular-nums">{task.duration}p</span>
              </div>
            </div>
          </div>

          {/* Schedule Status */}
          <div className="card">
            <div className="card-body">
              <div className="font-semibold text-secondary mb-2">Trạng thái lịch</div>
              <div className="flex items-center gap-2 text-sm">
                {isScheduled ? (
                  <>
                    <span className="chip chip-primary">{timeLabel}</span>
                    <span className="text-muted">({scheduledTasks} nhiệm vụ cùng khung)</span>
                  </>
                ) : (
                  <span className="chip bg-amber-dim border-amber text-amber">Chưa xếp lịch</span>
                )}
              </div>
            </div>
          </div>

          {/* Details Grid */}
          <div className="field-row field-row-2">
            <div className="card">
              <div className="card-body">
                <div className="font-semibold text-secondary mb-2">Tải lượng</div>
                <div className={`chip ${loadBg}`}>{loadLabel}</div>
              </div>
            </div>
            <div className="card">
              <div className="card-body">
                <div className="font-semibold text-secondary mb-2">Mức độ quan trọng</div>
                <div className={`chip ${impColor} border-current bg-transparent`}>{impLabel}</div>
              </div>
            </div>
            <div className="card">
              <div className="card-body">
                <div className="font-semibold text-secondary mb-2">Deadline</div>
                <div className="text-sm font-mono text-primary">{deadlineText}</div>
              </div>
            </div>
            <div className="card">
              <div className="card-body">
                <div className="font-semibold text-secondary mb-2">Kỹ thuật học</div>
                <div className="text-sm text-primary truncate">{techniqueText}</div>
              </div>
            </div>
          </div>

          {/* Feedback Logs for this subject */}
          {feedbackLogsJSX}
            <div className="modal-footer flex-wrap">
            {isScheduled && onUnschedule && (
              <button
                type="button"
                onClick={() => { onUnschedule(task.id); onClose(); }}
                className="btn btn-danger flex-1 min-w-[120px]"
              >
                Gỡ khỏi lịch
              </button>
            )}
            {onEdit && (
              <button
                type="button"
                onClick={() => { onClose(); onEdit(task); }}
                className="btn btn-cyan flex-1 min-w-[120px]"
              >
                Chỉnh sửa
              </button>
            )}
            {onDelete && (
              <button
                type="button"
                onClick={() => { onDelete(task.id); onClose(); }}
                className="btn btn-danger flex-1 min-w-[120px]"
              >
                Xóa nhiệm vụ
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="btn btn-secondary flex-1 min-w-[120px]"
            >
              Đóng
            </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

interface AutoScheduleModalProps {
  open: boolean;
  now: Date;
  allowedSlot: TimeSlot;
  goldenSlot: TimeSlot;
  relaxCountEnabled: number;
  currentUser: User | null;
  isCloudConfigured: boolean;
  aiServiceAvailable: boolean;
  aiScheduleQuota: AiMonthlyScheduleQuota;
  isAiRunning: boolean;
  onRequestAuth: () => void;
  onRunSystem: () => void;
  onRunAi: () => void;
  onClose: () => void;
}

export function AutoScheduleModal({
  open,
  now,
  allowedSlot,
  goldenSlot,
  relaxCountEnabled,
  currentUser,
  isCloudConfigured,
  aiServiceAvailable,
  aiScheduleQuota,
  isAiRunning,
  onRequestAuth,
  onRunSystem,
  onRunAi,
  onClose,
}: AutoScheduleModalProps) {
  const mode = aiScheduleQuota.remaining > 0 ? 'ai' : 'system';

  if (!open) return null;

  const formatTimer = (secs: number) => {
    const m = String(Math.floor(secs / 60)).padStart(2, '0');
    const s = String(secs % 60).padStart(2, '0');
    return `${m}:${s}`;
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal max-w-lg" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3 className="modal-title">Tự Động Phân Công</h3>
          <button type="button" onClick={onClose} className="modal-close" aria-label="Đóng">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="modal-body space-y-5">
          {/* Mode Selector */}
          <div className="card">
            <div className="card-body">
              <div className="font-semibold text-secondary mb-3">Chế độ phân công</div>
              <div className="tabs" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'system'}
                  className={`tab ${mode === 'system' ? 'tab-active' : ''}`}
                  onClick={() => {}}
                >
                  <Cpu className="w-4 h-4" aria-hidden="true" />
                  Bộ Máy Hệ Thống
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'ai'}
                  className={`tab ${mode === 'ai' ? 'tab-active' : ''}`}
                  onClick={() => {}}
                >
                  <Sparkles className="w-4 h-4" aria-hidden="true" />
                  Phân Công Bằng AI
                </button>
              </div>
            </div>
          </div>

          {/* Context Info */}
          <div className="card">
            <div className="card-body">
              <div className="font-semibold text-secondary mb-3">Thông tin khung giờ</div>
              <div className="field-row field-row-2">
                <div className="form-group">
                  <label className="form-label">Khung giờ cho phép</label>
                  <div className="input bg-input/50">{allowedSlot}</div>
                </div>
                <div className="form-group">
                  <label className="form-label">Giờ Vàng (ưu tiên)</label>
                  <div className="input bg-input/50">{goldenSlot}</div>
                </div>
              </div>
              <div className="field-row field-row-2 mt-3">
                <div className="form-group">
                  <label className="form-label">Nhiệm vụ Relax bật</label>
                  <div className="input bg-input/50 tabular-nums">{relaxCountEnabled}</div>
                </div>
                <div className="form-group">
                  <label className="form-label">Hôm nay</label>
                  <div className="input bg-input/50">{formatVietnameseToday(now)}</div>
                </div>
              </div>
            </div>
          </div>

          {/* Quota Info */}
          <div className="card border-cyan/30">
            <div className="card-body">
              <div className="font-semibold text-cyan mb-2 flex items-center gap-1">
                <Sparkles className="w-4 h-4" aria-hidden="true" />
                Hạn mức AI tháng này
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm text-secondary">Còn lại</div>
                  <div className="font-bold text-2xl text-cyan tabular-nums">{aiScheduleQuota.remaining}</div>
                </div>
                <div className="text-right text-sm text-muted">
                  <div>Đã dùng {aiScheduleQuota.used}/{aiScheduleQuota.limit}</div>
                  <div>Tháng {aiScheduleQuota.month}</div>
                </div>
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="space-y-3">
            <button
              type="button"
              onClick={onRunSystem}
              className="btn btn-secondary w-full py-3 text-base font-bold"
              disabled={isAiRunning}
            >
              <Cpu className="w-4 h-4 mr-2" aria-hidden="true" />
              Chạy Bộ Máy Hệ Thống (Miễn phí, không giới hạn)
            </button>

            <button
              type="button"
              onClick={onRunAi}
              className="btn btn-primary w-full py-3 text-base font-bold"
              disabled={!aiServiceAvailable || aiScheduleQuota.remaining <= 0 || isAiRunning}
            >
              {isAiRunning ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" aria-hidden="true" />
                  Đang chạy AI...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4 mr-2" aria-hidden="true" />
                  Phân Công Bằng AI
                  {aiScheduleQuota.remaining > 0 ? ` (Còn {aiScheduleQuota.remaining} lượt)` : ''}
                </>
              )}
              </button>

              {!currentUser && !isCloudConfigured && (
                <button
                  type="button"
                  onClick={onRequestAuth}
                  className="btn btn-ghost w-full text-sm"
                >
                  Đăng nhập để sử dụng AI
                </button>
              )}

              {!aiServiceAvailable && isCloudConfigured && (
                <div className="text-center text-xs text-muted p-2 bg-amber-dim border border-amber/30 rounded">
                  AI chưa được cấu hình (cần API Key). Dùng Bộ Máy Hệ Thống.
                </div>
              )}
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" onClick={onClose} className="btn btn-secondary">
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
}

interface AuthModalProps {
  open: boolean;
  isCloudConfigured: boolean;
  currentUser: User | null;
  sharedUsers: SharedUser[];
  sharedWithMe: SharedScheduleSummary[];
  syncError: string | null;
  onSignIn: (email: string, password: string) => void;
  onSignUp: (email: string, password: string) => void;
  onGoogleOAuth: () => void;
  onSignOut: () => void;
  onGrantAccess: (email: string, permission: 'read' | 'edit') => void;
  onRevokeAccess: (email: string) => void;
  onClose: () => void;
  onRequestWebNotification?: () => void;
  onTriggerTestNotification?: () => void;
}

export function AuthModal({
  open,
  isCloudConfigured,
  currentUser,
  sharedUsers,
  sharedWithMe,
  syncError,
  onSignIn,
  onSignUp,
  onGoogleOAuth,
  onSignOut,
  onGrantAccess,
  onRevokeAccess,
  onClose,
  onRequestWebNotification,
  onTriggerTestNotification,
}: AuthModalProps) {
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [shareEmail, setShareEmail] = useState('');
  const [sharePermission, setSharePermission] = useState<'read' | 'edit'>('read');
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password.trim()) return;
    if (isSignUp) onSignUp(email.trim(), password);
    else onSignIn(email.trim(), password);
  };

  const handleGrant = (e: FormEvent) => {
    e.preventDefault();
    if (!shareEmail.trim()) return;
    onGrantAccess(shareEmail.trim(), sharePermission);
    setShareEmail('');
  };

  if (!isCloudConfigured) {
    return (
      <div className="modal-overlay" onClick={onClose}>
        <div className="modal max-w-md" onClick={(e) => e.stopPropagation()}>
          <div className="modal-header">
            <h3 className="modal-title">Đăng nhập / Đăng ký</h3>
            <button type="button" onClick={onClose} className="modal-close" aria-label="Đóng">
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="modal-body text-center py-8">
            <div className="text-6xl mb-4">☁️</div>
            <h3 className="font-bold text-lg mb-2">Chưa cấu hình Firebase</h3>
            <p className="text-secondary text-sm mb-6">
              Thêm biến môi trường Firebase vào <code className="font-mono text-xs bg-input px-1 rounded">.env</code>
              để bật đồng bộ đám mây và chia sẻ lịch.
            </p>
            <button type="button" onClick={onClose} className="btn btn-secondary">
              Đóng
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleSignOut = () => {
    onSignOut();
    setEmail('');
    setPassword('');
    setError(null);
  };

  const handleShareSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!shareEmail.trim()) return;
    onGrantAccess(shareEmail.trim(), sharePermission);
    setShareEmail('');
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal max-w-lg max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3 className="modal-title">{currentUser ? 'Tài khoản & Chia sẻ' : 'Đăng nhập / Đăng ký'}</h3>
          <button type="button" onClick={onClose} className="modal-close" aria-label="Đóng">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="modal-body space-y-5">
          {!currentUser ? (
            <div>
              <div className="tabs" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={!isSignUp}
                  className={`tab ${!isSignUp ? 'tab-active' : ''}`}
                  onClick={() => { setIsSignUp(false); setError(null); }}
                >
                  Đăng nhập
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={isSignUp}
                  className={`tab ${isSignUp ? 'tab-active' : ''}`}
                  onClick={() => { setIsSignUp(true); setError(null); }}
                >
                  Đăng ký
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-3">
                <div className="form-group">
                  <label className="form-label required" htmlFor="auth-email">
                    Email
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="input"
                    autoFocus
                  />
                </div>

                <div className="form-group">
                  <label className="form-label required" htmlFor="auth-password">
                    Mật khẩu
                  </label>
                  <input
                    id="auth-password"
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Ít nhất 6 ký tự"
                    className="input"
                  />
                </div>

                {error && (
                  <div className="text-sm text-red bg-red-dim border border-red/30 p-2 rounded">
                    {error}
                  </div>
                )}

                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setIsSignUp(!isSignUp)}
                    className="btn btn-ghost text-sm"
                  >
                    {isSignUp ? 'Đã có tài khoản? Đăng nhập' : 'Chưa có tài khoản? Đăng ký'}
                  </button>
                </div>

                <div className="divider-text">Hoặc</div>

                <button
                  type="button"
                  onClick={onGoogleOAuth}
                  className="btn btn-secondary w-full flex items-center justify-center gap-2"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                    <path fill="currentColor" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                    <path fill="currentColor" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                    <path fill="currentColor" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                    <path fill="currentColor" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                  </svg>
                  <span>Tiếp tục với Google</span>
                </button>
              </form>
            </div>
          ) : (
            <>
              <div className="card">
                <div className="card-body">
                  <div className="flex items-center gap-3">
                    <div className="avatar-lg">{currentUser.email?.charAt(0).toUpperCase()}</div>
                    <div>
                      <div className="font-bold text-primary">{currentUser.email}</div>
                      <div className="text-sm text-secondary">Đã đăng nhập</div>
                    </div>
                  </div>
                </div>

                <div className="card">
                  <div className="card-header">
                    <h4 className="font-semibold">Thông báo trình duyệt (Web Notifications)</h4>
                  </div>
                  <div className="card-body space-y-3">
                    <button
                      type="button"
                      onClick={onRequestWebNotification}
                      className="btn btn-primary w-full"
                    >
                      Cho phép thông báo
                    </button>
                    <button
                      type="button"
                      onClick={onTriggerTestNotification}
                      className="btn btn-secondary w-full"
                    >
                      Gửi thông báo thử
                    </button>
                  </div>
                </div>

                <div className="card">
                  <div className="card-header">
                    <h4 className="font-semibold">Chia sẻ lịch của bạn</h4>
                  </div>
                  <div className="card-body space-y-3">
                    <form onSubmit={handleShareSubmit} className="field-row field-row-2">
                      <div className="form-group flex-1">
                        <label className="form-label required" htmlFor="share-email">
                          Email người nhận
                        </label>
                        <input
                          id="share-email"
                          type="email"
                          required
                          value={shareEmail}
                          onChange={(e) => setShareEmail(e.target.value)}
                          placeholder="friend@example.com"
                          className="input"
                        />
                      </div>
                      <div className="form-group">
                        <label className="form-label required" htmlFor="share-permission">
                          Quyền
                        </label>
                        <select
                          id="share-permission"
                          value={sharePermission}
                          onChange={(e) => setSharePermission(e.target.value as 'read' | 'edit')}
                          className="input select"
                        >
                          <option value="read">Chỉ xem</option>
                          <option value="edit">Chỉnh sửa</option>
                        </select>
                      </div>
                    <div className="modal-footer">
                      <button type="submit" className="btn btn-primary">Chia sẻ</button>
                    </div>
                  </form>
                  {sharedUsers.length > 0 && (
                    <div className="space-y-2">
                      <div className="font-semibold text-secondary text-xs">Người được chia sẻ</div>
                      {sharedUsers.map((u) => (
                        <div key={u.email} className="flex items-center justify-between p-2 bg-subtle rounded">
                          <span className="text-sm font-mono">{u.email}</span>
                          <div className="flex items-center gap-2">
                            <span className={`chip ${u.permission === 'edit' ? 'chip-amber' : 'chip'}`}>
                              {u.permission === 'edit' ? 'Chỉnh sửa' : 'Chỉ xem'}
                            </span>
                            <button
                              type="button"
                              onClick={() => onRevokeAccess(u.email)}
                              className="action-btn action-btn-danger"
                              aria-label={`Thu hồi quyền ${u.email}`}
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  </div>
                </div>

                <div className="card">
                  <div className="card-header">
                    <h4 className="font-semibold">Bạn được chia sẻ</h4>
                  </div>
                  <div className="card-body">
                    {sharedWithMe.length === 0 ? (
                      <p className="text-sm text-muted">Chưa có lịch nào được chia sẻ cho bạn.</p>
                    ) : (
                      <div className="space-y-2">
                        {sharedWithMe.map((s) => (
                          <div key={s.ownerId} className="p-2 bg-subtle rounded border border-dim/50">
                            <div className="font-medium text-sm">{s.ownerId}</div>
                            <div className="text-xs text-muted">
                              Quyền: {s.permission === 'edit' ? 'Chỉnh sửa' : 'Chỉ xem'} · {s.tasksCount} nhiệm vụ
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="modal-footer">
                  <button type="button" onClick={handleSignOut} className="btn btn-danger">
                    Đăng xuất
                  </button>
                </div>
                </div>
              </>
            )}
        </div>

        <div className="modal-footer">
          <button type="button" onClick={onClose} className="btn btn-secondary">
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
}

interface UiSettingsModalProps {
  open: boolean;
  theme: ThemeMode;
  gridDensity: GridDensity;
  timerMinutes: number;
  notifPermission: string;
  onClose: () => void;
  onSetTheme: (theme: ThemeMode) => void;
  onSetDensity: (density: GridDensity) => void;
  onSetTimerMinutes: (mins: number) => void;
  onRequestWebNotification: () => void;
}

export function UiSettingsModal({
  open,
  theme,
  gridDensity,
  timerMinutes,
  notifPermission,
  onClose,
  onSetTheme,
  onSetDensity,
  onSetTimerMinutes,
  onRequestWebNotification,
}: UiSettingsModalProps) {
  if (!open) return null;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal max-w-md" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3 className="modal-title">Cài đặt Giao diện</h3>
          <button type="button" onClick={onClose} className="modal-close" aria-label="Đóng">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="modal-body space-y-6">
          {/* Theme */}
          <div className="card">
            <div className="card-body space-y-4">
              <div className="font-semibold text-secondary">Chế độ màu</div>
              <div className="tabs" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={theme === 'light'}
                  className={`tab ${theme === 'light' ? 'tab-active' : ''}`}
                  onClick={() => onSetTheme('light')}
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M17.657 17.657l-.707.707M3 12h1m16 0h1"/></svg>
                  <span>Sáng</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={theme === 'dark'}
                  className={`tab ${theme === 'dark' ? 'tab-active' : ''}`}
                  onClick={() => onSetTheme('dark')}
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z"/></svg>
                  <span>Tối</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={theme === 'midnight'}
                  className={`tab ${theme === 'midnight' ? 'tab-active' : ''}`}
                  onClick={() => onSetTheme('midnight')}
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M17.657 17.657l-.707.707M3 12H3m16 0h1"/></svg>
                  <span>Đêm</span>
                </button>
              </div>
            </div>
          </div>

          {/* Grid Density */}
          <div className="card">
            <div className="card-body space-y-4">
              <div className="font-semibold text-secondary">Mật độ lưới</div>
              <div className="tabs" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={gridDensity === 'cozy'}
                  className={`tab ${gridDensity === 'cozy' ? 'tab-active' : ''}`}
                  onClick={() => onSetDensity('cozy')}
                >
                  Thoáng
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={gridDensity === 'compact'}
                  className={`tab ${gridDensity === 'compact' ? 'tab-active' : ''}`}
                  onClick={() => onSetDensity('compact')}
                >
                  Gọn
                </button>
              </div>
            </div>
          </div>

          {/* Timer Default */}
          <div className="card">
            <div className="card-body space-y-4">
              <div className="font-semibold text-secondary">Thời gian Pomodoro mặc định</div>
              <div className="field-row field-row-2">
                <div className="form-group">
                  <label className="form-label required" htmlFor="timer-minutes">
                    Phút
                  </label>
                  <input
                    id="timer-minutes"
                    type="number"
                    min={5}
                    max={120}
                    step={5}
                    value={timerMinutes}
                    onChange={(e) => onSetTimerMinutes(Number(e.target.value) || 25)}
                    className="input tabular-nums"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Notifications */}
          <div className="card">
            <div className="card-body space-y-4">
              <div className="font-semibold text-secondary">Thông báo trình duyệt</div>
              <div className="text-sm text-secondary mb-3">
                Quyền hiện tại: <span className="font-mono capitalize">{notifPermission}</span>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={onRequestWebNotification}
                  className="btn btn-primary flex-1"
                >
                  Yêu cầu quyền thông báo
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" onClick={onClose} className="btn btn-secondary">
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
}

interface NotificationDrawerProps {
  open: boolean;
  notifications: NotificationItem[];
  onClose: () => void;
  onTriggerTest: () => void;
}

export function NotificationDrawer({
  open,
  notifications,
  onClose,
  onTriggerTest,
}: NotificationDrawerProps) {
  if (!open) return null;

  return (
    <div className="notification-drawer" onClick={(e) => e.stopPropagation()}>
      <div className="notification-drawer-header">
        <span className="font-bold text-xs">Hệ Thống Thông Báo &amp; Nhắc Nhở</span>
        <button type="button" onClick={onClose} className="p-1 opacity-70 hover:opacity-100 cursor-pointer" aria-label="Đóng">
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="notification-list">
        {notifications.map((n) => (
          <div key={n.id} className="notification-item">
            <div className="notification-icon notification-icon-info">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
            </div>
            <div className="notification-content">
              <div className="notification-time">{n.time}</div>
              <div className="notification-title">{n.text}</div>
            </div>
          </div>
        ))}
        {notifications.length === 0 && (
          <div className="text-center py-6 text-secondary text-sm">
            Chưa có thông báo nào.
          </div>
        )}
      </div>
      <button
        type="button"
        onClick={onTriggerTest}
        className="btn btn-primary w-full py-2 text-xs font-bold"
      >
        Gửi thông báo nhắc phiên học thử
      </button>
    </div>
  );
}

interface TxtParserModalProps {
  open: boolean;
  timeMultiplier: number;
  subjectTechniques: Record<string, string>;
  currentUser: User | null;
  isCloudConfigured: boolean;
  aiServiceAvailable: boolean;
  aiQuota: AiDailyQuota | null;
  onAiQuotaChange: (quota: AiDailyQuota) => void;
  onRequestAuth: () => void;
  onClose: () => void;
  onAddParsedTasks: (drafts: ParsedTaskDraft[], rawText: string) => void;
  onNotify: (message: string, type?: 'info' | 'success' | 'error') => void;
}

export function TxtParserModal({
  open,
  timeMultiplier,
  subjectTechniques,
  currentUser,
  aiServiceAvailable,
  onRequestAuth,
  onClose,
  onAddParsedTasks,
  onNotify,
}: TxtParserModalProps) {
  const [rawText, setRawText] = useState('');
  const [isParsing, setIsParsing] = useState(false);

  if (!open) return null;

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_TXT_BYTES) {
      onNotify(`File vượt quá giới hạn ${Math.round(MAX_TXT_BYTES / 1024)}KB.`, 'error');
      return;
    }
    const text = await file.text();
    setRawText(text.slice(0, MAX_TXT_CHARS));
  };

  const handleParseOffline = () => {
    if (!rawText.trim()) {
      onNotify('Vui lòng nhập hoặc tải nội dung văn bản.', 'error');
      return;
    }
    const drafts = deterministicTxtParser(rawText);
    onAddParsedTasks(drafts, rawText);
    onNotify(`Đã phân tích ${drafts.length} nhiệm vụ (Offline NLP).`, 'success');
    onClose();
  };

  const handleParseAi = async () => {
    if (!rawText.trim()) {
      onNotify('Vui lòng nhập hoặc tải nội dung văn bản.', 'error');
      return;
    }
    if (!currentUser) {
      onRequestAuth();
      return;
    }
    setIsParsing(true);
    try {
      const token = await getAuth().currentUser?.getIdToken();
      const result = await parseTasksWithGeminiProxy(rawText, token);
      onAddParsedTasks(result.tasks, rawText);
      onNotify(`Đã phân tích ${result.tasks.length} nhiệm vụ bằng AI.`, 'success');
      onClose();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Lỗi khi phân tích bằng AI.', 'error');
    } finally {
      setIsParsing(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal max-w-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title flex items-center gap-2">
            <Upload className="w-5 h-5" />
            <span>Nhập & Phân tích văn bản (.txt)</span>
          </div>
          <button type="button" onClick={onClose} className="btn btn-ghost btn-sm" aria-label="Đóng">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="modal-body space-y-4">
          <input type="file" accept=".txt,.md,.csv" onChange={handleFileChange} className="input" />
          <textarea
            rows={8}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder="Dán danh sách công việc hoặc ghi chú học tập vào đây..."
            className="input w-full"
          />
        </div>
        <div className="modal-footer flex justify-end gap-2">
          <button type="button" onClick={handleParseOffline} className="btn btn-secondary">
            <Cpu className="w-4 h-4 mr-1" />
            Phân tích Offline
          </button>
          {aiServiceAvailable && (
            <button type="button" onClick={handleParseAi} disabled={isParsing} className="btn btn-primary">
              {isParsing ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <Sparkles className="w-4 h-4 mr-1" />}
              Phân tích bằng AI
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
