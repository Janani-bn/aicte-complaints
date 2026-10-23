import axios from 'axios';

export const getDashboard = () => axios.get('/api/admin/dashboard');
export const getComplaints = (params) => axios.get('/api/complaints', { params });
export const getComplaintById = (id) => axios.get(`/api/complaints/${id}`);
export const createComplaint = (data) => axios.post('/api/complaints', data, { headers: { 'Content-Type': 'multipart/form-data' } });
export const updateStatus = (id, data) => axios.patch(`/api/complaints/${id}/status`, data);
export const addRemark = (id, data) => axios.post(`/api/complaints/${id}/remarks`, data, { headers: { 'Content-Type': 'multipart/form-data' } });
export const getOverlapAlerts = () => axios.get('/api/complaints/overlap-alerts');
export const resolveOverlap = (id, data) => axios.patch(`/api/complaints/overlap/${id}/resolve`, data);
export const getNotifications = () => axios.get('/api/complaints/notifications');
export const markRead = () => axios.patch('/api/complaints/notifications/read');
export const getInstitutions = (params) => axios.get('/api/complaints/institutions', { params });
export const createInstitution = (data) => axios.post('/api/complaints/institutions', data);
export const updateInstitution = (id, data) => axios.patch(`/api/complaints/institutions/${id}`, data);
export const getOfficers = () => axios.get('/api/auth/officers');

export const getInstitutionProfile = (id) => axios.get(`/api/complaints/institutions/${id}/profile`);
export const getBureauReport = (params) => axios.get('/api/reports/bureau', { params });
export const getRegionReport = (params) => axios.get('/api/reports/region', { params });
export const getInstitutionReport = (params) => axios.get('/api/reports/institution', { params });
export const getAgeingReport = (params) => axios.get('/api/reports/ageing', { params });
export const getOverlapReport = () => axios.get('/api/reports/overlap');

export const getAllUsers = () => axios.get('/api/admin/users');
export const registerUser = (data) => axios.post('/api/auth/register', data);
export const updateUser = (id, data) => axios.patch(`/api/admin/users/${id}`, data);
export const toggleUserActive = (id) => axios.patch(`/api/admin/users/${id}/toggle-active`);
export const resetUserPassword = (id, data) => axios.patch(`/api/admin/users/${id}/reset-password`, data);
