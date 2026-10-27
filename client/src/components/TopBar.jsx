import { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getNotifications, markRead } from '../api';
import { Bell, LogOut, Menu, Search, X } from 'lucide-react';

export default function TopBar({ onMenuClick }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [notifs, setNotifs] = useState([]);
  const [showNotif, setShowNotif] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const notifRef = useRef(null);

  useEffect(() => {
    if (user) getNotifications().then((r) => setNotifs(r.data)).catch(() => {});
  }, [user, location.pathname]);

  useEffect(() => {
    const handleClick = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) setShowNotif(false);
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const unread = notifs.filter((n) => !n.is_read).length;

  const handleBell = () => {
    setShowNotif(!showNotif);
    if (!showNotif && unread > 0) {
      markRead().then(() => setNotifs((p) => p.map((n) => ({ ...n, is_read: true }))));
    }
  };

  const handleSearch = (e) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      navigate(`/complaints?search=${encodeURIComponent(searchQuery.trim())}`);
      setSearchQuery('');
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const notifTypeStyles = {
    overlap: { bg: 'bg-red-50', text: 'text-red-700', dot: 'bg-red-500' },
    escalation: { bg: 'bg-orange-50', text: 'text-orange-700', dot: 'bg-orange-500' },
    sla_reminder: { bg: 'bg-amber-50', text: 'text-amber-700', dot: 'bg-amber-500' },
  };

  return (
    <header className="h-16 bg-white/80 backdrop-blur-md border-b border-slate-200/60 flex items-center justify-between px-4 lg:px-6 sticky top-0 z-20">
      <div className="flex items-center gap-3">
        <button
          onClick={onMenuClick}
          className="lg:hidden p-2 rounded-lg text-slate-500 hover:bg-slate-100 transition-colors"
          aria-label="Open menu"
        >
          <Menu size={20} />
        </button>

        <form onSubmit={handleSearch} className="hidden sm:flex items-center">
          <div className="relative">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search cases..."
              className="w-64 pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 bg-slate-50 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500/40 focus:border-brand-500 focus:bg-white transition-colors"
            />
          </div>
        </form>
      </div>

      <div className="flex items-center gap-2">
        <div ref={notifRef} className="relative">
          <button
            onClick={handleBell}
            className="relative p-2 rounded-lg text-slate-500 hover:bg-slate-100 transition-colors"
            aria-label={`Notifications${unread > 0 ? ` (${unread} unread)` : ''}`}
          >
            <Bell size={20} />
            {unread > 0 && (
              <span className="absolute top-1 right-1 w-4 h-4 bg-red-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center">
                {unread > 9 ? '9+' : unread}
              </span>
            )}
          </button>

          {showNotif && (
            <div className="absolute right-0 mt-2 w-80 bg-white rounded-card border border-slate-200 shadow-modal z-50 animate-scale-in overflow-hidden">
              <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
                <span className="text-sm font-semibold text-slate-800">Notifications</span>
                <button
                  onClick={() => setShowNotif(false)}
                  className="p-1 rounded text-slate-400 hover:text-slate-600"
                >
                  <X size={14} />
                </button>
              </div>
              <div className="max-h-72 overflow-y-auto scrollbar-thin">
                {notifs.length === 0 ? (
                  <div className="p-6 text-center text-sm text-slate-400">No notifications</div>
                ) : (
                  notifs.map((n) => {
                    const style = notifTypeStyles[n.type] || { bg: '', text: 'text-slate-700', dot: 'bg-slate-400' };
                    return (
                      <div
                        key={n.id}
                        className={`px-4 py-3 border-b border-slate-50 last:border-0 ${
                          n.is_read ? '' : style.bg
                        }`}
                      >
                        <div className="flex items-start gap-2">
                          {!n.is_read && (
                            <span className={`w-2 h-2 rounded-full mt-1.5 flex-shrink-0 ${style.dot}`} />
                          )}
                          <div>
                            <p className={`text-sm ${n.is_read ? 'text-slate-600' : style.text + ' font-medium'}`}>
                              {n.message}
                            </p>
                            <p className="text-xs text-slate-400 mt-0.5">
                              {new Date(n.created_at).toLocaleString()}
                            </p>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>

        <div className="hidden sm:flex items-center gap-3 ml-2 pl-3 border-l border-slate-200">
          <div className="text-right">
            <p className="text-sm font-medium text-slate-800">{user?.name}</p>
            <p className="text-xs text-slate-500">{user?.bureau_cell || user?.role?.replace('_', ' ')}</p>
          </div>
          <button
            onClick={handleLogout}
            className="p-2 rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 transition-colors"
            aria-label="Logout"
            title="Logout"
          >
            <LogOut size={18} />
          </button>
        </div>
      </div>
    </header>
  );
}
