import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getNotifications, markRead } from '../api';

const baseLinks = [
  { to: '/dashboard', label: 'Dashboard' },
  { to: '/complaints', label: 'Cases' },
  { to: '/overlaps', label: 'Overlap Alerts' },
  { to: '/reports', label: 'Reports' },
];

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [notifs, setNotifs] = useState([]);
  const [showNotif, setShowNotif] = useState(false);

  useEffect(() => {
    if (user) getNotifications().then(r => setNotifs(r.data)).catch(() => {});
  }, [user, location.pathname]);

  const navLinks = user?.role === 'admin'
    ? [...baseLinks, { to: '/admin/institutions', label: 'Institutions' }, { to: '/admin/users', label: 'Users' }]
    : baseLinks;

  const unread = notifs.filter(n => !n.is_read).length;
  const overlapNotifs = notifs.filter(n => n.type === 'overlap' && !n.is_read).length;
  const escalationNotifs = notifs.filter(n => n.type === 'escalation' && !n.is_read).length;

  const handleBell = () => {
    setShowNotif(!showNotif);
    if (!showNotif && unread > 0) markRead().then(() => setNotifs(p => p.map(n => ({ ...n, is_read: true }))));
  };

  return (
    <nav className="bg-gradient-to-r from-indigo-600 via-indigo-700 to-violet-700 text-white px-6 py-3 flex items-center justify-between shadow-lg">
      <div className="flex items-center gap-6">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 bg-white/20 border border-white/30 rounded-lg flex items-center justify-center">
            <span className="text-white font-bold text-sm">A</span>
          </div>
          <span className="font-bold text-base">AICTE Case Tracker</span>
        </div>
        {user && (
          <div className="flex gap-1">
            {navLinks.map(l => (
              <Link key={l.to} to={l.to}
                className={`px-3 py-1.5 rounded text-sm font-medium transition relative
                  ${location.pathname.startsWith(l.to) ? 'bg-white/20 text-white' : 'text-indigo-200 hover:text-white hover:bg-white/10'}`}
              >
                {l.label}
                {l.to === '/overlaps' && overlapNotifs > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 bg-red-500 rounded-full text-xs flex items-center justify-center">{overlapNotifs}</span>
                )}
              </Link>
            ))}
          </div>
        )}
      </div>

      {user && (
        <div className="flex items-center gap-3">
          <div className="text-right hidden sm:block">
            <p className="text-sm font-medium">{user.name}</p>
            <p className="text-xs text-indigo-300">{user.bureau_cell || user.role.replace('_', ' ')}</p>
          </div>

          <div className="relative">
            <button onClick={handleBell} className="relative p-1.5 hover:bg-white/10 rounded transition">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6 6 0 10-12 0v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
              </svg>
              {unread > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 bg-red-500 text-white text-xs rounded-full flex items-center justify-center">{unread}</span>
              )}
            </button>
            {showNotif && (
              <div className="absolute right-0 mt-2 w-80 bg-white text-gray-800 rounded-xl shadow-2xl z-50 max-h-80 overflow-y-auto">
                <div className="p-3 border-b font-semibold text-sm text-gray-700">Notifications</div>
                {notifs.length === 0
                  ? <div className="p-4 text-sm text-gray-400 text-center">No notifications</div>
                  : notifs.map(n => (
                    <div key={n.id} className={`p-3 border-b text-sm ${
                      n.is_read ? '' :
                      n.type === 'escalation' ? 'bg-orange-50' :
                      n.type === 'sla_reminder' ? 'bg-yellow-50' :
                      'bg-indigo-50'}`}>
                      <p className={`${
                        n.type === 'overlap' ? 'text-red-600 font-medium' :
                        n.type === 'escalation' ? 'text-orange-600 font-medium' :
                        n.type === 'sla_reminder' ? 'text-yellow-700 font-medium' :
                        'text-gray-700'}`}>{n.message}</p>
                      <p className="text-xs text-gray-400 mt-0.5">{new Date(n.created_at).toLocaleString()}</p>
                    </div>
                  ))}
              </div>
            )}
          </div>

          <button onClick={() => { logout(); navigate('/login'); }}
            className="text-xs bg-red-600 hover:bg-red-700 px-3 py-1.5 rounded transition">
            Logout
          </button>
        </div>
      )}
    </nav>
  );
}
