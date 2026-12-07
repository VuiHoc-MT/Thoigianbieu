import type { User } from 'firebase/auth';
import { AlertCircle, CheckCircle, RefreshCw } from 'lucide-react';

interface AccountBannerProps {
  sectionTitle: string;
  currentUser: User | null;
  isSyncingCloud: boolean;
  syncError?: string | null;
  onOpenAuth: () => void;
}

export function AccountBanner({
  sectionTitle,
  currentUser,
  isSyncingCloud,
  syncError,
  onOpenAuth,
}: AccountBannerProps) {
  return (
    <div className="card mb-4">
      <div className="card-header">
        <div className="flex items-center gap-2">
          <span className="font-bold text-base">{sectionTitle}</span>
          <span aria-hidden="true" className="text-muted">·</span>
          {currentUser ? (
            <span className="text-success font-semibold flex items-center gap-1">
              <CheckCircle className="w-3.5 h-3.5" aria-hidden="true" />
              Không gian riêng: <span className="font-mono text-xs">{currentUser.email}</span>
            </span>
          ) : (
            <span className="text-warning font-semibold flex items-center gap-1">
              <span className="w-3.5 h-3.5" aria-hidden="true" />
              Đang dùng phiên tạm (đăng nhập để tự động lưu dữ liệu riêng theo tài khoản)
            </span>
          )}
        </div>

        <div className="flex items-center gap-3">
          {currentUser && (
            <span
              className={`font-mono text-xs ${
                syncError
                  ? 'text-error font-semibold'
                  : 'text-muted'
              }`}
              title={syncError || undefined}
            >
              {isSyncingCloud
                ? <><RefreshCw className="w-3.5 h-3.5 animate-spin mr-1" />Đang lưu tự động...</>
                : syncError
                  ? <><AlertCircle className="w-3.5 h-3.5 mr-1" />Chưa lưu được (kiểm tra kết nối)</>
                  : <><CheckCircle className="w-3.5 h-3.5 mr-1" />Đã lưu tự động</>}
            </span>
          )}
          <button
            type="button"
            onClick={onOpenAuth}
            className="btn btn-secondary btn-sm shrink-0"
          >
            {currentUser ? 'Tài khoản' : 'Đăng nhập'}
          </button>
        </div>
      </div>
    </div>
  );
}