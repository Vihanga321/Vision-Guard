import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { io } from 'socket.io-client';
import toast from 'react-hot-toast';
import {
  Activity,
  AlertTriangle,
  Bell,
  Camera,
  Check,
  Download,
  Edit3,
  FileText,
  History,
  Lock,
  LogOut,
  Network,
  Plus,
  RefreshCw,
  Save,
  Settings,
  Shield,
  Trash2,
  UserCog,
  Users,
  X
} from 'lucide-react';
import api from '../services/api';
import { getToken } from '../services/session';
import { useAuth } from '../context/AuthContext';

const SOCKET_URL = process.env.REACT_APP_SOCKET_URL || 'http://localhost:5000';

const blankCamera = { name: '', ip_address: '', location: '' };
const blankUser = { name: '', email: '', password: '', role: 'viewer' };

const severityColor = {
  CRITICAL: '#ef4444',
  HIGH: '#f97316',
  MEDIUM: '#eab308',
  LOW: '#22c55e'
};

function IconButton({ title, children, onClick, danger = false, disabled = false }) {
  return (
    <button
      title={title}
      aria-label={title}
      onClick={onClick}
      disabled={disabled}
      style={{ ...styles.iconButton, ...(danger ? styles.iconDanger : {}), ...(disabled ? styles.disabled : {}) }}
    >
      {children}
    </button>
  );
}

function StatTile({ icon: Icon, label, value, color }) {
  return (
    <div style={styles.statCard}>
      <div style={{ ...styles.statIcon, color }}><Icon size={20} /></div>
      <div>
        <div style={styles.statValue}>{value}</div>
        <div style={styles.statLabel}>{label}</div>
      </div>
    </div>
  );
}

function CameraCard({ camera, canOperate, isAdmin, onEdit, onDelete }) {
  const online = camera.status === 'ONLINE';
  return (
    <div style={{ ...styles.itemCard, borderColor: online ? '#22543d' : '#5b1f24' }}>
      <div style={styles.rowBetween}>
        <div style={styles.itemTitleWrap}>
          <Camera size={18} color={online ? '#22c55e' : '#ef4444'} />
          <span style={styles.itemTitle}>{camera.name}</span>
        </div>
        <span style={{ ...styles.statusPill, color: online ? '#22c55e' : '#ef4444' }}>{camera.status}</span>
      </div>
      <div style={styles.metaLine}>{camera.ip_address}</div>
      <div style={styles.metaLine}>{camera.location || 'Unassigned location'}</div>
      <div style={styles.subtleLine}>
        Last checked: {camera.last_checked ? new Date(camera.last_checked).toLocaleString() : 'Never'}
      </div>
      {(canOperate || isAdmin) && (
        <div style={styles.actions}>
          {canOperate && <IconButton title="Edit camera" onClick={() => onEdit(camera)}><Edit3 size={16} /></IconButton>}
          {isAdmin && <IconButton title="Delete camera" danger onClick={() => onDelete(camera.id)}><Trash2 size={16} /></IconButton>}
        </div>
      )}
    </div>
  );
}

function AlertRow({ alert, onAcknowledge }) {
  const color = severityColor[alert.severity] || '#94a3b8';
  return (
    <div style={{ ...styles.rowCard, borderLeftColor: color }}>
      <div style={styles.rowBetween}>
        <div style={styles.itemTitleWrap}>
          <AlertTriangle size={17} color={color} />
          <span style={styles.itemTitle}>{String(alert.type || '').replace(/_/g, ' ')}</span>
        </div>
        <span style={{ ...styles.statusPill, color }}>{alert.severity}</span>
      </div>
      <div style={styles.message}>{alert.message}</div>
      <div style={styles.rowBetween}>
        <div style={styles.subtleLine}>{new Date(alert.sent_at || alert.timestamp).toLocaleString()}</div>
        {!alert.acknowledged && (
          <button style={styles.smallButton} onClick={() => onAcknowledge(alert.id)}>
            <Check size={15} /> Acknowledge
          </button>
        )}
      </div>
    </div>
  );
}

function NetworkRow({ item }) {
  const color = severityColor[item.severity] || '#94a3b8';
  return (
    <div style={{ ...styles.rowCard, borderLeftColor: color }}>
      <div style={styles.rowBetween}>
        <div style={styles.itemTitleWrap}>
          <Network size={17} color={color} />
          <span style={styles.itemTitle}>{item.event_type}</span>
        </div>
        <span style={{ ...styles.statusPill, color }}>{item.severity}</span>
      </div>
      <div style={styles.metaLine}>Source: {item.source_ip || 'Unknown'}</div>
      {item.details && <div style={styles.message}>{item.details}</div>}
      <div style={styles.subtleLine}>{new Date(item.timestamp).toLocaleString()}</div>
    </div>
  );
}

function AuditRow({ item }) {
  let details = null;
  try {
    details = item.details ? JSON.parse(item.details) : null;
  } catch {
    details = null;
  }
  return (
    <div style={{ ...styles.rowCard, borderLeftColor: item.outcome === 'SUCCESS' ? '#22c55e' : '#ef4444' }}>
      <div style={styles.rowBetween}>
        <div style={styles.itemTitleWrap}>
          <History size={17} color="#00e5ff" />
          <span style={styles.itemTitle}>{item.action.replace(/_/g, ' ')}</span>
        </div>
        <span style={{ ...styles.statusPill, color: item.outcome === 'SUCCESS' ? '#22c55e' : '#ef4444' }}>
          {item.outcome}
        </span>
      </div>
      <div style={styles.metaLine}>{item.resource_type}{item.resource_id ? ` #${item.resource_id}` : ''} | {item.ip_address}</div>
      {details && <div style={styles.message}>{Object.keys(details).join(', ')}</div>}
      <div style={styles.subtleLine}>{new Date(item.performed_at).toLocaleString()}</div>
    </div>
  );
}

export default function Dashboard() {
  const { user, logout } = useAuth();
  const isAdmin = user?.role === 'admin';
  const canOperate = user?.role === 'admin' || user?.role === 'operator';

  const [tab, setTab] = useState('cameras');
  const [loading, setLoading] = useState(false);
  const [summary, setSummary] = useState({});
  const [cameras, setCameras] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [network, setNetwork] = useState([]);
  const [users, setUsers] = useState([]);
  const [configs, setConfigs] = useState([]);
  const [securitySummary, setSecuritySummary] = useState({});
  const [auditLogs, setAuditLogs] = useState([]);
  const [loginAttempts, setLoginAttempts] = useState([]);

  const [showCameraForm, setShowCameraForm] = useState(false);
  const [editingCameraId, setEditingCameraId] = useState(null);
  const [cameraDraft, setCameraDraft] = useState(blankCamera);
  const [userDraft, setUserDraft] = useState(blankUser);

  const tabs = useMemo(() => {
    const base = [
      { id: 'cameras', label: 'Cameras', icon: Camera },
      { id: 'alerts', label: 'Alerts', icon: Bell },
      { id: 'network', label: 'Network', icon: Network }
    ];
    if (canOperate) base.push({ id: 'reports', label: 'Reports', icon: FileText });
    if (canOperate) base.push({ id: 'rules', label: 'Alert Rules', icon: Settings });
    if (canOperate) base.push({ id: 'security', label: 'Security', icon: Lock });
    if (isAdmin) base.push({ id: 'users', label: 'Users', icon: Users });
    return base;
  }, [canOperate, isAdmin]);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [camRes, alertRes, netRes, sumRes] = await Promise.all([
        api.get('/cameras'),
        api.get('/alerts?limit=50'),
        api.get('/network/activity?limit=50'),
        api.get('/reports/summary')
      ]);

      setCameras(camRes.data);
      setAlerts(alertRes.data);
      setNetwork(netRes.data);
      setSummary(sumRes.data);

      if (canOperate) {
        const [configRes, securityRes] = await Promise.all([
          api.get('/alerts/config'),
          api.get('/security/summary')
        ]);
        setConfigs(configRes.data);
        setSecuritySummary(securityRes.data);
      }

      if (isAdmin) {
        const [usersRes, auditRes, attemptsRes] = await Promise.all([
          api.get('/users'),
          api.get('/security/audit-logs?limit=50'),
          api.get('/security/login-attempts?limit=50')
        ]);
        setUsers(usersRes.data);
        setAuditLogs(auditRes.data);
        setLoginAttempts(attemptsRes.data);
      }
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to load dashboard data');
    } finally {
      setLoading(false);
    }
  }, [canOperate, isAdmin]);

  useEffect(() => { fetchData(); }, [fetchData]);

  useEffect(() => {
    const interval = setInterval(() => {
      api.get('/cameras').then((res) => setCameras(res.data)).catch(() => {});
    }, 6000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const socket = io(SOCKET_URL, {
      auth: { token: getToken() },
      transports: ['websocket', 'polling']
    });
    socket.on('new_alert', (alert) => {
      setAlerts((prev) => [alert, ...prev.slice(0, 49)]);
      toast.error(`${String(alert.type || '').replace(/_/g, ' ')}: ${alert.message}`, { duration: 6000 });
    });
    return () => socket.disconnect();
  }, []);

  const resetCameraForm = () => {
    setEditingCameraId(null);
    setCameraDraft(blankCamera);
    setShowCameraForm(false);
  };

  const saveCamera = async () => {
    try {
      if (editingCameraId) {
        await api.put(`/cameras/${editingCameraId}`, cameraDraft);
        toast.success('Camera updated');
      } else {
        await api.post('/cameras', cameraDraft);
        toast.success('Camera added');
      }
      resetCameraForm();
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Camera save failed');
    }
  };

  const editCamera = (camera) => {
    setEditingCameraId(camera.id);
    setCameraDraft({ name: camera.name, ip_address: camera.ip_address, location: camera.location || '' });
    setShowCameraForm(true);
  };

  const deleteCamera = async (id) => {
    if (!window.confirm('Delete this camera?')) return;
    try {
      await api.delete(`/cameras/${id}`);
      toast.success('Camera deleted');
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Delete failed');
    }
  };

  const acknowledgeAlert = async (id) => {
    try {
      await api.put(`/alerts/${id}/acknowledge`);
      setAlerts((prev) => prev.map((alert) => alert.id === id ? { ...alert, acknowledged: true } : alert));
    } catch (err) {
      toast.error(err.response?.data?.error || 'Could not acknowledge alert');
    }
  };

  const downloadReport = async (format) => {
    try {
      const res = await api.get(`/reports/export?format=${format}`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.download = `cctv-report.${format}`;
      link.click();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Report download failed');
    }
  };

  const createUser = async () => {
    try {
      await api.post('/users', userDraft);
      toast.success('User created');
      setUserDraft(blankUser);
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.error || 'User creation failed');
    }
  };

  const updateUser = async (id, updates) => {
    try {
      await api.put(`/users/${id}`, updates);
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.error || 'User update failed');
    }
  };

  const deleteUser = async (id) => {
    if (!window.confirm('Delete this user?')) return;
    try {
      await api.delete(`/users/${id}`);
      toast.success('User deleted');
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.error || 'User delete failed');
    }
  };

  const unlockUser = async (id) => {
    try {
      await api.put(`/users/${id}`, { unlock: true });
      toast.success('Account unlocked');
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Account unlock failed');
    }
  };

  const updateConfig = async (config, patch) => {
    try {
      await api.put(`/alerts/config/${config.alert_type}`, { ...config, ...patch });
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Alert rule update failed');
    }
  };

  return (
    <div style={styles.page}>
      <header style={styles.header}>
        <div style={styles.brand}>
          <Shield size={28} color="#00e5ff" />
          <div>
            <h1 style={styles.title}>Vision Guard</h1>
            <div style={styles.subtitle}>Smart CCTV Monitoring System</div>
          </div>
        </div>
        <div style={styles.headerActions}>
          <span style={styles.rolePill}>{user?.role}</span>
          <span style={styles.userName}>{user?.name}</span>
          <IconButton title="Refresh dashboard" onClick={fetchData} disabled={loading}><RefreshCw size={16} /></IconButton>
          <button style={styles.logoutButton} onClick={logout}><LogOut size={16} /> Logout</button>
        </div>
      </header>

      <main style={styles.main}>
        <section style={styles.stats}>
          <StatTile icon={Camera} label="Total Cameras" value={summary.totalCameras || 0} color="#00e5ff" />
          <StatTile icon={AlertTriangle} label="Offline Now" value={summary.offlineCameras || 0} color="#ef4444" />
          <StatTile icon={Bell} label="Total Alerts" value={summary.totalAlerts || 0} color="#f97316" />
          <StatTile icon={Activity} label="Critical Alerts" value={summary.criticalAlerts || 0} color="#dc2626" />
        </section>

        <nav style={styles.tabs}>
          {tabs.map(({ id, label, icon: Icon }) => (
            <button key={id} style={{ ...styles.tab, ...(tab === id ? styles.tabActive : {}) }} onClick={() => setTab(id)}>
              <Icon size={16} /> {label}
            </button>
          ))}
        </nav>

        <section style={styles.panel}>
          {tab === 'cameras' && (
            <>
              <div style={styles.sectionHead}>
                <h2 style={styles.sectionTitle}>Camera Status</h2>
                {canOperate && (
                  <button style={styles.primaryButton} onClick={() => { setShowCameraForm(true); setEditingCameraId(null); setCameraDraft(blankCamera); }}>
                    <Plus size={16} /> Add Camera
                  </button>
                )}
              </div>

              {showCameraForm && (
                <div style={styles.formBar}>
                  <input style={styles.input} placeholder="Camera name" value={cameraDraft.name} onChange={(e) => setCameraDraft({ ...cameraDraft, name: e.target.value })} />
                  <input style={styles.input} placeholder="IP address" value={cameraDraft.ip_address} onChange={(e) => setCameraDraft({ ...cameraDraft, ip_address: e.target.value })} />
                  <input style={styles.input} placeholder="Location" value={cameraDraft.location} onChange={(e) => setCameraDraft({ ...cameraDraft, location: e.target.value })} />
                  <button style={styles.primaryButton} onClick={saveCamera}><Save size={16} /> Save</button>
                  <IconButton title="Cancel" onClick={resetCameraForm}><X size={16} /></IconButton>
                </div>
              )}

              <div style={styles.grid}>
                {cameras.map((camera) => (
                  <CameraCard
                    key={camera.id}
                    camera={camera}
                    canOperate={canOperate}
                    isAdmin={isAdmin}
                    onEdit={editCamera}
                    onDelete={deleteCamera}
                  />
                ))}
              </div>
              {cameras.length === 0 && <div style={styles.empty}>No cameras found.</div>}
            </>
          )}

          {tab === 'alerts' && (
            <>
              <div style={styles.sectionHead}><h2 style={styles.sectionTitle}>Security Alerts</h2></div>
              {alerts.map((alert) => <AlertRow key={alert.id} alert={alert} onAcknowledge={acknowledgeAlert} />)}
              {alerts.length === 0 && <div style={styles.empty}>No alerts found.</div>}
            </>
          )}

          {tab === 'network' && (
            <>
              <div style={styles.sectionHead}><h2 style={styles.sectionTitle}>Network Activity</h2></div>
              {network.map((item) => <NetworkRow key={item.id} item={item} />)}
              {network.length === 0 && <div style={styles.empty}>No network activity found.</div>}
            </>
          )}

          {tab === 'reports' && canOperate && (
            <>
              <div style={styles.sectionHead}><h2 style={styles.sectionTitle}>Reports</h2></div>
              <div style={styles.reportGrid}>
                <button style={styles.reportButton} onClick={() => downloadReport('csv')}><Download size={18} /> Download CSV</button>
                <button style={styles.reportButton} onClick={() => downloadReport('pdf')}><Download size={18} /> Download PDF</button>
              </div>
            </>
          )}

          {tab === 'rules' && canOperate && (
            <>
              <div style={styles.sectionHead}><h2 style={styles.sectionTitle}>Alert Rules</h2></div>
              {configs.map((config) => (
                <div key={config.id} style={styles.ruleRow}>
                  <div>
                    <div style={styles.itemTitle}>{config.alert_type.replace(/_/g, ' ')}</div>
                    <div style={styles.metaLine}>Email {config.email_enabled ? 'on' : 'off'} | Live {config.socket_enabled ? 'on' : 'off'}</div>
                  </div>
                  <select style={styles.select} value={config.severity} disabled={!isAdmin} onChange={(e) => updateConfig(config, { severity: e.target.value })}>
                    {Object.keys(severityColor).map((severity) => <option key={severity} value={severity}>{severity}</option>)}
                  </select>
                  <label style={styles.toggle}><input type="checkbox" checked={config.enabled} disabled={!isAdmin} onChange={(e) => updateConfig(config, { enabled: e.target.checked })} /> Enabled</label>
                  <label style={styles.toggle}><input type="checkbox" checked={config.email_enabled} disabled={!isAdmin} onChange={(e) => updateConfig(config, { email_enabled: e.target.checked })} /> Email</label>
                  <label style={styles.toggle}><input type="checkbox" checked={config.socket_enabled} disabled={!isAdmin} onChange={(e) => updateConfig(config, { socket_enabled: e.target.checked })} /> Live</label>
                </div>
              ))}
            </>
          )}

          {tab === 'security' && canOperate && (
            <>
              <div style={styles.sectionHead}><h2 style={styles.sectionTitle}>Security Activity</h2></div>
              <div style={styles.stats}>
                <StatTile icon={Lock} label="Locked Accounts" value={securitySummary.lockedAccounts || 0} color="#ef4444" />
                <StatTile icon={AlertTriangle} label="Failed Logins (24h)" value={securitySummary.failedLogins || 0} color="#f97316" />
                <StatTile icon={Shield} label="Blocked Requests (24h)" value={securitySummary.blockedRequests || 0} color="#eab308" />
                <StatTile icon={History} label="Audit Events (24h)" value={securitySummary.auditEvents || 0} color="#00e5ff" />
              </div>

              {isAdmin && (
                <div style={styles.securityColumns}>
                  <div>
                    <h3 style={styles.columnTitle}>Audit Log</h3>
                    {auditLogs.map((item) => <AuditRow key={item.id} item={item} />)}
                    {auditLogs.length === 0 && <div style={styles.empty}>No audit events found.</div>}
                  </div>
                  <div>
                    <h3 style={styles.columnTitle}>Login Attempts</h3>
                    {loginAttempts.map((attempt) => (
                      <div key={attempt.id} style={{ ...styles.rowCard, borderLeftColor: attempt.success ? '#22c55e' : '#ef4444' }}>
                        <div style={styles.rowBetween}>
                          <div style={styles.itemTitle}>{attempt.email}</div>
                          <span style={{ ...styles.statusPill, color: attempt.success ? '#22c55e' : '#ef4444' }}>
                            {attempt.success ? 'SUCCESS' : attempt.reason}
                          </span>
                        </div>
                        <div style={styles.metaLine}>{attempt.ip_address}</div>
                        <div style={styles.subtleLine}>{new Date(attempt.attempted_at).toLocaleString()}</div>
                      </div>
                    ))}
                    {loginAttempts.length === 0 && <div style={styles.empty}>No login attempts found.</div>}
                  </div>
                </div>
              )}
            </>
          )}

          {tab === 'users' && isAdmin && (
            <>
              <div style={styles.sectionHead}><h2 style={styles.sectionTitle}>Users and Roles</h2></div>
              <div style={styles.formBar}>
                <input style={styles.input} placeholder="Name" value={userDraft.name} onChange={(e) => setUserDraft({ ...userDraft, name: e.target.value })} />
                <input style={styles.input} placeholder="Email" value={userDraft.email} onChange={(e) => setUserDraft({ ...userDraft, email: e.target.value })} />
                <input style={styles.input} type="password" placeholder="Password" value={userDraft.password} onChange={(e) => setUserDraft({ ...userDraft, password: e.target.value })} />
                <select style={styles.select} value={userDraft.role} onChange={(e) => setUserDraft({ ...userDraft, role: e.target.value })}>
                  <option value="viewer">viewer</option>
                  <option value="operator">operator</option>
                  <option value="admin">admin</option>
                </select>
                <button style={styles.primaryButton} onClick={createUser}><UserCog size={16} /> Create</button>
              </div>

              {users.map((account) => (
                <div key={account.id} style={styles.userRow}>
                  <div>
                    <div style={styles.itemTitle}>{account.name}</div>
                    <div style={styles.metaLine}>{account.email}</div>
                    {account.locked_until && new Date(account.locked_until) > new Date() && (
                      <div style={{ ...styles.metaLine, color: '#ef4444' }}>Locked</div>
                    )}
                  </div>
                  <select style={styles.select} value={account.role} onChange={(e) => updateUser(account.id, { role: e.target.value })}>
                    <option value="viewer">viewer</option>
                    <option value="operator">operator</option>
                    <option value="admin">admin</option>
                  </select>
                  <label style={styles.toggle}><input type="checkbox" checked={account.is_active} onChange={(e) => updateUser(account.id, { is_active: e.target.checked })} /> Active</label>
                  {account.locked_until && new Date(account.locked_until) > new Date() && (
                    <button style={styles.smallButton} onClick={() => unlockUser(account.id)}>Unlock</button>
                  )}
                  <IconButton title="Delete user" danger onClick={() => deleteUser(account.id)}><Trash2 size={16} /></IconButton>
                </div>
              ))}
            </>
          )}
        </section>
      </main>
    </div>
  );
}

const styles = {
  page: { minHeight: '100vh', background: '#0a0c10', color: '#d6deed', fontFamily: 'Inter, system-ui, sans-serif' },
  header: { minHeight: 72, padding: '14px 28px', background: '#111318', borderBottom: '1px solid #232838', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 20, flexWrap: 'wrap' },
  brand: { display: 'flex', alignItems: 'center', gap: 12 },
  title: { margin: 0, fontSize: 22, letterSpacing: 0, color: '#f8fbff' },
  subtitle: { color: '#8a94a7', fontSize: 13, marginTop: 2 },
  headerActions: { display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  rolePill: { border: '1px solid #2b3347', borderRadius: 6, padding: '5px 9px', color: '#00e5ff', fontSize: 12, textTransform: 'uppercase' },
  userName: { color: '#aeb8ca', fontSize: 14 },
  logoutButton: { display: 'inline-flex', alignItems: 'center', gap: 7, background: '#191e2b', color: '#d6deed', border: '1px solid #2b3347', borderRadius: 7, padding: '9px 12px', cursor: 'pointer' },
  main: { padding: 28, maxWidth: 1320, margin: '0 auto' },
  stats: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 14, marginBottom: 22 },
  statCard: { background: '#111318', border: '1px solid #232838', borderRadius: 8, padding: 16, display: 'flex', alignItems: 'center', gap: 13 },
  statIcon: { width: 38, height: 38, border: '1px solid #2b3347', borderRadius: 8, display: 'grid', placeItems: 'center', background: '#0d1017' },
  statValue: { color: '#f8fbff', fontSize: 25, fontWeight: 800 },
  statLabel: { color: '#8a94a7', fontSize: 13, marginTop: 2 },
  tabs: { display: 'flex', gap: 4, borderBottom: '1px solid #232838', marginBottom: 22, overflowX: 'auto' },
  tab: { display: 'inline-flex', alignItems: 'center', gap: 7, background: 'transparent', border: 0, borderBottom: '2px solid transparent', color: '#8a94a7', padding: '12px 15px', cursor: 'pointer', whiteSpace: 'nowrap' },
  tabActive: { color: '#00e5ff', borderBottomColor: '#00e5ff' },
  panel: { minHeight: 360 },
  sectionHead: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 14, marginBottom: 16, flexWrap: 'wrap' },
  sectionTitle: { margin: 0, color: '#f8fbff', fontSize: 18 },
  grid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 14 },
  itemCard: { background: '#111318', border: '1px solid #232838', borderRadius: 8, padding: 16 },
  rowCard: { background: '#111318', border: '1px solid #232838', borderLeft: '3px solid #374151', borderRadius: 8, padding: 14, marginBottom: 10 },
  rowBetween: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  itemTitleWrap: { display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 },
  itemTitle: { color: '#f8fbff', fontSize: 14, fontWeight: 700, overflowWrap: 'anywhere' },
  statusPill: { fontSize: 11, fontWeight: 800, border: '1px solid #2b3347', borderRadius: 6, padding: '4px 8px', whiteSpace: 'nowrap' },
  metaLine: { color: '#8a94a7', fontSize: 13, marginTop: 7, overflowWrap: 'anywhere' },
  subtleLine: { color: '#667085', fontSize: 12, marginTop: 9 },
  message: { color: '#b7c0d1', fontSize: 13, marginTop: 8, lineHeight: 1.45 },
  actions: { display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 14 },
  formBar: { background: '#111318', border: '1px solid #232838', borderRadius: 8, padding: 14, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10, marginBottom: 18 },
  input: { minWidth: 0, background: '#0a0c10', border: '1px solid #2b3347', borderRadius: 7, padding: '10px 12px', color: '#d6deed', outline: 'none' },
  select: { minWidth: 130, background: '#0a0c10', border: '1px solid #2b3347', borderRadius: 7, padding: '9px 10px', color: '#d6deed', outline: 'none' },
  primaryButton: { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 7, background: '#00e5ff', color: '#061014', border: 0, borderRadius: 7, padding: '10px 13px', fontWeight: 800, cursor: 'pointer', whiteSpace: 'nowrap' },
  smallButton: { display: 'inline-flex', alignItems: 'center', gap: 6, background: '#192131', color: '#d6deed', border: '1px solid #2b3347', borderRadius: 7, padding: '7px 10px', cursor: 'pointer' },
  iconButton: { width: 36, height: 36, display: 'inline-grid', placeItems: 'center', background: '#191e2b', color: '#d6deed', border: '1px solid #2b3347', borderRadius: 7, cursor: 'pointer' },
  iconDanger: { color: '#fb7185' },
  disabled: { opacity: 0.55, cursor: 'not-allowed' },
  empty: { color: '#8a94a7', textAlign: 'center', padding: 42, border: '1px dashed #2b3347', borderRadius: 8, background: '#0d1017' },
  reportGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 },
  reportButton: { minHeight: 92, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 10, background: '#111318', color: '#f8fbff', border: '1px solid #2b3347', borderRadius: 8, cursor: 'pointer', fontWeight: 800 },
  ruleRow: { background: '#111318', border: '1px solid #232838', borderRadius: 8, padding: 14, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 12, alignItems: 'center', marginBottom: 10 },
  userRow: { background: '#111318', border: '1px solid #232838', borderRadius: 8, padding: 14, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 12, alignItems: 'center', marginBottom: 10 },
  toggle: { color: '#b7c0d1', fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 7, whiteSpace: 'nowrap' },
  securityColumns: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 18 },
  columnTitle: { color: '#f8fbff', fontSize: 15, margin: '0 0 12px' }
};
