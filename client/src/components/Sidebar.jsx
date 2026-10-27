import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  LayoutDashboard,
  FileText,
  FilePlus,
  BarChart3,
  AlertTriangle,
  Building2,
  Users,
  PanelLeftClose,
  PanelLeft,
} from 'lucide-react';

const mainLinks = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/complaints', label: 'Cases', icon: FileText },
  { to: '/complaints/new', label: 'New Case', icon: FilePlus, roles: ['admin', 'rb_officer', 'pgrc_officer', 'bureau_officer', 'regional_officer'] },
  { to: '/reports', label: 'Reports', icon: BarChart3 },
  { to: '/overlaps', label: 'Overlap Alerts', icon: AlertTriangle },
];

const adminLinks = [
  { to: '/admin/institutions', label: 'Institutions', icon: Building2 },
  { to: '/admin/users', label: 'Users', icon: Users },
];

export default function Sidebar({ collapsed, onToggle }) {
  const { user } = useAuth();
  const location = useLocation();

  const isActive = (path) => {
    if (path === '/complaints') return location.pathname === '/complaints';
    return location.pathname.startsWith(path);
  };

  const filteredMain = mainLinks.filter(
    (l) => !l.roles || l.roles.includes(user?.role)
  );

  const NavLink = ({ item }) => (
    <Link
      to={item.to}
      className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-150 ${
        isActive(item.to)
          ? 'bg-white/15 text-white shadow-sm shadow-black/10'
          : 'text-indigo-200 hover:bg-white/10 hover:text-white'
      } ${collapsed ? 'justify-center px-2' : ''}`}
      title={collapsed ? item.label : undefined}
    >
      <item.icon size={20} className={isActive(item.to) ? 'text-white' : 'text-indigo-300'} />
      {!collapsed && <span>{item.label}</span>}
    </Link>
  );

  return (
    <aside
      className={`fixed top-0 left-0 h-full bg-gradient-to-b from-brand-950 via-brand-900 to-brand-950 z-30 flex flex-col transition-all duration-250 ${
        collapsed ? 'w-[68px]' : 'w-[240px]'
      }`}
    >
      <div className={`flex items-center h-16 px-4 border-b border-white/10 ${collapsed ? 'justify-center' : 'gap-3'}`}>
        <div className="w-8 h-8 bg-white/15 backdrop-blur-sm border border-white/20 rounded-lg flex items-center justify-center flex-shrink-0">
          <span className="text-white font-bold text-sm">A</span>
        </div>
        {!collapsed && (
          <span className="font-bold text-sm text-white truncate">AICTE Case Tracker</span>
        )}
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto scrollbar-thin">
        <div className={`mb-3 ${collapsed ? 'hidden' : ''}`}>
          <p className="px-3 text-[10px] font-semibold text-indigo-400 uppercase tracking-widest">Main</p>
        </div>
        {filteredMain.map((item) => (
          <NavLink key={item.to} item={item} />
        ))}

        {user?.role === 'admin' && (
          <>
            <div className={`mt-6 mb-3 ${collapsed ? 'hidden' : ''}`}>
              <p className="px-3 text-[10px] font-semibold text-indigo-400 uppercase tracking-widest">Admin</p>
            </div>
            {adminLinks.map((item) => (
              <NavLink key={item.to} item={item} />
            ))}
          </>
        )}
      </nav>

      <div className="px-3 py-3 border-t border-white/10">
        <button
          onClick={onToggle}
          className="flex items-center justify-center w-full p-2 rounded-lg text-indigo-300 hover:bg-white/10 hover:text-white transition-colors"
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <PanelLeft size={18} /> : <PanelLeftClose size={18} />}
        </button>
      </div>
    </aside>
  );
}
