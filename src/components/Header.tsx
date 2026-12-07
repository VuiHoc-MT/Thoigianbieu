import type { User } from 'firebase/auth';
import type { ActiveTab } from '../types/scheduler';
import { Leaf, Sun, Menu, X } from 'lucide-react';

interface HeaderProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  currentUser: User | null;
  onOpenAuth: () => void;
  onToggleSidebar?: () => void;
}

const NAV_ITEMS: Array<{ id: ActiveTab; label: string; icon: React.ReactNode }> = [
  { id: 'intro', label: 'Giới thiệu', icon: <Sun className="w-4 h-4" /> },
  { id: 'workspace', label: 'Lịch biểu', icon: <Leaf className="w-4 h-4" /> },
  { id: 'training', label: 'AI Tự học', icon: <Sun className="w-4 h-4" /> },
  { id: 'roles', label: 'Role & Giờ bận', icon: <Leaf className="w-4 h-4" /> },
];

export function Header({ activeTab, onSelectTab, currentUser, onOpenAuth, onToggleSidebar }: HeaderProps) {
  return (
    <header className="app-header" role="banner">
      <div className="header-inner">
        {/* Mobile menu button */}
        <button
          type="button"
          className="btn btn-ghost btn-icon hide-desktop"
          onClick={onToggleSidebar}
          aria-label="Mở menu"
          aria-expanded="false"
        >
          <Menu className="w-5 h-5" aria-hidden="true" />
        </button>

        {/* Brand */}
        <a href="#" className="header-brand" onClick={(e) => { e.preventDefault(); onSelectTab('intro'); }}>
          <Leaf className="brand-icon" aria-hidden="true" />
          <span className="hide-mobile">Forest Scheduler</span>
        </a>

        {/* Navigation */}
        <nav className="header-nav" aria-label="Điều hướng chính">
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`nav-item ${isActive ? 'nav-item-active' : ''}`}
                aria-current={isActive ? 'page' : undefined}
              >
                <span className="nav-item-icon" aria-hidden="true">{item.icon}</span>
                <span className="hide-mobile">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Actions */}
        <div className="header-actions">
          <div className="hide-mobile" style={{ width: '1px', height: '24px', background: 'var(--cp-border-dim)' }} aria-hidden="true" />
          
          <button
            type="button"
            onClick={onOpenAuth}
            className="btn btn-primary btn-sm max-w-[200px] truncate"
            aria-label={currentUser?.email ? `Tài khoản: ${currentUser.email}` : 'Đăng nhập'}
          >
            <span className="btn-content flex items-center gap-1.5">
              {currentUser ? (
                <>
                  <span className="avatar-sm">{currentUser.email?.charAt(0).toUpperCase()}</span>
                  <span className="truncate">{currentUser.email}</span>
                </>
              ) : (
                <>
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 01-7 7h14a7 7 0 01-7-7z" />
                  </svg>
                  <span>Đăng nhập</span>
                </>
              )}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}