import { useState, useEffect } from 'react';
import { useAuth } from '../hooks/useAuth';

interface AdminStats {
  totalUsers: number;
  activeUsers: number;
  activeTextSessions: number;
  activeVideoSessions: number;
  pendingReports: number;
  suspendedUsers: number;
}

interface Report {
  id: string;
  reason: string;
  description: string | null;
  status: string;
  createdAt: string;
  reporter: { id: string; username: string };
  reported: { id: string; username: string };
}

interface UserAdmin {
  id: string;
  email: string;
  username: string;
  avatarUrl: string | null;
  country: string | null;
  status: string;
  role: string;
  isSuspended: boolean;
  createdAt: string;
}

export function AdminPage() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<'dashboard' | 'reports' | 'users'>('dashboard');
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [reports, setReports] = useState<Report[]>([]);
  const [users, setUsers] = useState<UserAdmin[]>([]);
  const [loading, setLoading] = useState(true);
  const [reportsLoading, setReportsLoading] = useState(false);
  const [usersLoading, setUsersLoading] = useState(false);
  const [selectedReport, setSelectedReport] = useState<Report | null>(null);

  const tabs = [
    { id: 'dashboard', label: 'Dashboard', icon: 'dashboard' },
    { id: 'reports', label: 'Reports', icon: 'flag' },
    { id: 'users', label: 'Users', icon: 'users' },
  ];

  useEffect(() => {
    fetchStats();
  }, []);

  useEffect(() => {
    if (activeTab === 'reports') fetchReports();
    if (activeTab === 'users') fetchUsers();
  }, [activeTab]);

  const fetchStats = async () => {
    try {
      const res = await fetch('/api/admin/stats', { credentials: 'include' });
      const data = await res.json();
      if (data.success) setStats(data.data);
    } catch (err) {
      console.error('Failed to fetch stats:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchReports = async () => {
    setReportsLoading(true);
    try {
      const res = await fetch('/api/admin/reports', { credentials: 'include' });
      const data = await res.json();
      if (data.success) setReports(data.data.reports);
    } catch (err) {
      console.error('Failed to fetch reports:', err);
    } finally {
      setReportsLoading(false);
    }
  };

  const fetchUsers = async () => {
    setUsersLoading(true);
    try {
      const res = await fetch('/api/admin/users', { credentials: 'include' });
      const data = await res.json();
      if (data.success) setUsers(data.data.users);
    } catch (err) {
      console.error('Failed to fetch users:', err);
    } finally {
      setUsersLoading(false);
    }
  };

  const handleResolveReport = async (reportId: string, status: 'REVIEWED' | 'RESOLVED' | 'DISMISSED', action?: 'suspend' | 'ban' | 'warn') => {
    try {
      const res = await fetch(`/api/admin/reports/${reportId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ status, action }),
      });
      const data = await res.json();
      if (data.success) {
        fetchReports();
        fetchStats();
        setSelectedReport(null);
      }
    } catch (err) {
      console.error('Failed to resolve report:', err);
    }
  };

  const handleSuspendUser = async (userId: string, suspended: boolean, reason?: string) => {
    try {
      const res = await fetch(`/api/admin/users/${userId}/suspend`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ suspended, reason }),
      });
      const data = await res.json();
      if (data.success) {
        fetchUsers();
        fetchStats();
      }
    } catch (err) {
      console.error('Failed to suspend user:', err);
    }
  };

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleString();
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'ONLINE': return 'text-green-400';
      case 'IN_TEXT_CHAT': return 'text-primary-400';
      case 'IN_VIDEO_CHAT': return 'text-pink-400';
      case 'PENDING': return 'text-yellow-400';
      case 'REVIEWED': return 'text-blue-400';
      case 'RESOLVED': return 'text-green-400';
      case 'DISMISSED': return 'text-gray-400';
      default: return 'text-dark-100';
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-dark-500">
        <div className="animate-spin-slow text-primary-400">
          <svg className="w-12 h-12 animate-spin" fill="none" viewBox="0 0 24 24" aria-hidden="true">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
          </svg>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto space-y-8">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-3xl font-bold">Admin Dashboard</h1>
          <p className="text-dark-100">Welcome, {user?.username} ({user?.role})</p>
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="card p-1">
        <div className="flex gap-1" role="tablist">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-sm font-medium transition-all duration-200 ${
                activeTab === tab.id
                  ? 'bg-gradient-to-r from-primary-500/20 to-pink-500/20 text-primary-400 shadow-neon-purple'
                  : 'text-dark-100 hover:text-white hover:bg-white/5'
              }`}
              role="tab"
              aria-selected={activeTab === tab.id}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Dashboard Tab */}
      {activeTab === 'dashboard' && stats && (
        <div className="space-y-8">
          {/* Stats Grid */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
            <StatCard label="Total Users" value={stats.totalUsers.toLocaleString()} icon="users" color="primary" />
            <StatCard label="Active Now" value={stats.activeUsers.toLocaleString()} icon="activity" color="green" />
            <StatCard label="Text Chats" value={stats.activeTextSessions.toLocaleString()} icon="message" color="primary" />
            <StatCard label="Video Calls" value={stats.activeVideoSessions.toLocaleString()} icon="video" color="pink" />
            <StatCard label="Pending Reports" value={stats.pendingReports.toLocaleString()} icon="flag" color="yellow" />
            <StatCard label="Suspended" value={stats.suspendedUsers.toLocaleString()} icon="ban" color="red" />
          </div>

          {/* Quick Actions */}
          <div className="card p-6">
            <h2 className="font-display text-xl font-bold mb-4">Quick Actions</h2>
            <div className="flex flex-wrap gap-3">
              <button onClick={() => setActiveTab('reports')} className="btn-primary">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                </svg>
                Review Reports ({stats.pendingReports})
              </button>
              <button onClick={() => setActiveTab('users')} className="btn-secondary">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                </svg>
                Manage Users
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reports Tab */}
      {activeTab === 'reports' && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl font-bold">User Reports</h2>
            <span className="text-dark-100">{reports.length} reports</span>
          </div>

          {reportsLoading ? (
            <div className="card p-8 text-center">
              <svg className="w-8 h-8 mx-auto animate-spin text-primary-400" fill="none" viewBox="0 0 24 24" aria-hidden="true">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
              </svg>
            </div>
          ) : reports.length === 0 ? (
            <div className="card p-12 text-center">
              <svg className="w-16 h-16 mx-auto mb-4 text-dark-200" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
              </svg>
              <h3 className="font-semibold text-lg mb-2">No pending reports</h3>
              <p className="text-dark-100">All caught up!</p>
            </div>
          ) : (
            <div className="space-y-3">
              {reports.map((report) => (
                <div key={report.id} className="card p-4 hover:shadow-card-hover transition-shadow">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-3 mb-2">
                        <span className={`px-2 py-1 rounded-full text-xs font-medium bg-${getStatusColor(report.status).replace('text-', 'bg-')}/20 ${getStatusColor(report.status)}`}>
                          {report.status}
                        </span>
                        <span className="text-sm text-dark-100">{report.reason.replace(/_/g, ' ')}</span>
                        <span className="text-xs text-dark-200">{formatDate(report.createdAt)}</span>
                      </div>
                      <p className="text-dark-100 text-sm mb-2">{report.description || 'No description provided'}</p>
                      <div className="flex items-center gap-4 text-xs text-dark-200">
                        <span>Reporter: <strong className="text-white">@{report.reporter.username}</strong></span>
                        <span>Reported: <strong className="text-white">@{report.reported.username}</strong></span>
                      </div>
                    </div>
                    <div className="flex gap-2 flex-shrink-0">
                      {report.status === 'PENDING' && (
                        <>
                          <button
                            onClick={() => setSelectedReport(report)}
                            className="btn-secondary text-sm px-3 py-1"
                          >
                            Review
                          </button>
                          <button
                            onClick={() => handleResolveReport(report.id, 'DISMISSED')}
                            className="btn-ghost text-sm px-3 py-1 text-gray-400 hover:text-white"
                          >
                            Dismiss
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Users Tab */}
      {activeTab === 'users' && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl font-bold">User Management</h2>
            <span className="text-dark-100">{users.length} users</span>
          </div>

          {usersLoading ? (
            <div className="card p-8 text-center">
              <svg className="w-8 h-8 mx-auto animate-spin text-primary-400" fill="none" viewBox="0 0 24 24" aria-hidden="true">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
              </svg>
            </div>
          ) : (
            <div className="card overflow-hidden">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-dark-300 text-left text-sm text-dark-100">
                    <th className="pb-3 px-4 font-semibold">User</th>
                    <th className="pb-3 px-4 font-semibold">Email</th>
                    <th className="pb-3 px-4 font-semibold">Status</th>
                    <th className="pb-3 px-4 font-semibold">Role</th>
                    <th className="pb-3 px-4 font-semibold">Joined</th>
                    <th className="pb-3 px-4 font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => (
                    <tr key={u.id} className="border-b border-dark-300/50 hover:bg-white/5">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          {u.avatarUrl ? (
                            <img src={u.avatarUrl} alt="" className="w-8 h-8 rounded-full" />
                          ) : (
                            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-primary-500 to-pink-500 flex items-center justify-center text-xs font-bold">
                              {u.username[0].toUpperCase()}
                            </div>
                          )}
                          <span className="font-medium">@{u.username}</span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-dark-100">{u.email}</td>
                      <td className="py-3 px-4">
                        <span className={`px-2 py-1 rounded-full text-xs font-medium ${u.isSuspended ? 'bg-red-500/20 text-red-400' : 'bg-green-500/20 text-green-400'}`}>
                          {u.isSuspended ? 'Suspended' : u.status}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <span className={`px-2 py-1 rounded-full text-xs font-medium ${u.role === 'ADMIN' ? 'bg-purple-500/20 text-purple-400' : u.role === 'MODERATOR' ? 'bg-blue-500/20 text-blue-400' : 'bg-dark-200 text-dark-100'}`}>
                          {u.role}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-dark-100 text-sm">{formatDate(u.createdAt)}</td>
                      <td className="py-3 px-4">
                        <div className="flex gap-2">
                          {u.isSuspended ? (
                            <button
                              onClick={() => handleSuspendUser(u.id, false)}
                              className="btn-secondary text-xs px-2 py-1"
                            >
                              Unsuspend
                            </button>
                          ) : (
                            <button
                              onClick={() => handleSuspendUser(u.id, true, 'Admin action')}
                              className="btn-danger text-xs px-2 py-1"
                            >
                              Suspend
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Report Detail Modal */}
      {selectedReport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm" onClick={() => setSelectedReport(null)}>
          <div className="card w-full max-w-2xl max-h-[80vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="p-6 border-b border-dark-300 flex items-center justify-between">
              <h2 className="font-display text-xl font-bold">Report Details</h2>
              <button onClick={() => setSelectedReport(null)} className="btn-ghost">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div className="flex items-center gap-3">
                <span className={`px-3 py-1 rounded-full text-sm font-medium bg-${getStatusColor(selectedReport.status).replace('text-', 'bg-')}/20 ${getStatusColor(selectedReport.status)}`}>
                  {selectedReport.status}
                </span>
                <span className="text-dark-100">{selectedReport.reason.replace(/_/g, ' ')}</span>
                <span className="text-xs text-dark-200">{formatDate(selectedReport.createdAt)}</span>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-dark-200 text-sm">Reporter</p>
                  <p className="font-medium">@{selectedReport.reporter.username} ({selectedReport.reporter.id})</p>
                </div>
                <div>
                  <p className="text-dark-200 text-sm">Reported</p>
                  <p className="font-medium">@{selectedReport.reported.username} ({selectedReport.reported.id})</p>
                </div>
              </div>
              <div>
                <p className="text-dark-200 text-sm mb-1">Description</p>
                <p className="text-dark-100">{selectedReport.description || 'No description provided'}</p>
              </div>
              {selectedReport.status === 'PENDING' && (
                <div className="flex gap-3 pt-4 border-t border-dark-300">
                  <button
                    onClick={() => handleResolveReport(selectedReport.id, 'RESOLVED', 'warn')}
                    className="btn-secondary flex-1"
                  >
                    Warn User
                  </button>
                  <button
                    onClick={() => handleResolveReport(selectedReport.id, 'RESOLVED', 'suspend')}
                    className="btn-danger flex-1"
                  >
                    Suspend User
                  </button>
                  <button
                    onClick={() => handleResolveReport(selectedReport.id, 'RESOLVED', 'ban')}
                    className="btn bg-red-600 hover:bg-red-700 text-white px-4 py-2 flex-1"
                  >
                    Ban User
                  </button>
                  <button
                    onClick={() => handleResolveReport(selectedReport.id, 'DISMISSED')}
                    className="btn-ghost flex-1"
                  >
                    Dismiss
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function StatCard({ label, value, icon, color }: { label: string; value: string; icon: string; color: string }) {
  const icons: Record<string, React.ReactNode> = {
    users: <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" /></svg>,
    activity: <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>,
    message: <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" /></svg>,
    video: <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>,
    flag: <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" /></svg>,
    ban: <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" /></svg>,
  };

  return (
    <div className="card-hover p-6">
      <div className="flex items-center gap-3 mb-3">
        <div className={`w-10 h-10 rounded-xl bg-${color}-500/20 flex items-center justify-center text-${color}-400`}>
          {icons[icon]}
        </div>
      </div>
      <p className="font-display text-3xl font-bold">{value}</p>
      <p className="text-dark-100 text-sm mt-1">{label}</p>
    </div>
  );
}