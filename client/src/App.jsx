import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import Navbar from './components/Navbar';
import ProtectedRoute from './components/ProtectedRoute';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import ComplaintsList from './pages/ComplaintsList';
import NewComplaint from './pages/NewComplaint';
import ComplaintDetail from './pages/ComplaintDetail';
import OverlapAlerts from './pages/OverlapAlerts';
import Reports from './pages/Reports';
import InstitutionProfile from './pages/InstitutionProfile';
import UserManagement from './pages/UserManagement';
import InstitutionManagement from './pages/InstitutionManagement';

function Root() {
  const { user, loading } = useAuth();
  if (loading) return null;
  return <Navigate to={user ? '/dashboard' : '/login'} replace />;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Navbar />
        <Routes>
          <Route path="/" element={<Root />} />
          <Route path="/login" element={<Login />} />
          <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
          <Route path="/complaints" element={<ProtectedRoute><ComplaintsList /></ProtectedRoute>} />
          <Route path="/complaints/new" element={
            <ProtectedRoute roles={['admin','rb_officer','pgrc_officer','bureau_officer','regional_officer']}>
              <NewComplaint />
            </ProtectedRoute>
          } />
          <Route path="/complaints/:id" element={<ProtectedRoute><ComplaintDetail /></ProtectedRoute>} />
          <Route path="/overlaps" element={<ProtectedRoute><OverlapAlerts /></ProtectedRoute>} />
          <Route path="/reports" element={<ProtectedRoute><Reports /></ProtectedRoute>} />
          <Route path="/institutions/:id" element={<ProtectedRoute><InstitutionProfile /></ProtectedRoute>} />
          <Route path="/admin/users" element={
            <ProtectedRoute roles={['admin']}>
              <UserManagement />
            </ProtectedRoute>
          } />
          <Route path="/admin/institutions" element={
            <ProtectedRoute roles={['admin']}>
              <InstitutionManagement />
            </ProtectedRoute>
          } />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
