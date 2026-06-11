// src/pages/Dashboard.js
import React, { useState, useEffect, useCallback } from 'react';
import { io } from 'socket.io-client';
import toast from 'react-hot-toast';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';

// ─── Sub-components ───────────────────────────────────────────────────────────

function CameraCard({ camera }) {
  const isOnline = camera.status === 'ONLINE';
  return (
    <div style={{ ...styles.card, borderColor: isOnline ? '#22c55e' : '#ef4444' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontWeight: 700, color: '#f0f4ff', fontSize: 15 }}>{camera.name}</span>
        <span style={{ ...styles.badge, background: isOnline ? '#14532d' : '#450a0a', color: isOnline ? '#22c55e' : '#ef4444' }}>
          {isOnline ? '● ONLINE' : '● OFFLINE'}
        </span>
      </div>
      <p style={{ color: '#4a5568', fontSize: 13, marginTop: 6, fontFamily: 'monospace' }}>{camera.ip_address}</p>
      {camera.location && <p style={{ color: '#6b7280', fontSize: 12, marginTop: 4 }}>📍 {camera.location}</p>}
      <p style={{ color: '#374151', fontSize: 11, marginTop: 8 }}>
        Last checked: {camera.last_checked ? new Date(camera.last_checked).toLocaleTimeString() : 'Never'}
      </p>
    </div>
  );
}

function AlertRow({ alert }) {
  const colors = { CRITICAL: '#ef4444', HIGH: '#f97316', MEDIUM: '#eab308', LOW: '#22c55e' };
  const color  = colors[alert.severity] || '#6b7280';
  return (
    <div style={{ ...styles.row, borderLeft: `3px solid ${color}` }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
        <span style={{ color: '#f0f4ff', fontSize: 14, fontWeight: 600 }}>{alert.type.replace(/_/g, ' ')}</span>
        <span style={{ color, fontSize: 12, fontFamily: 'monospace', whiteSpace: 'nowrap' }}>{alert.severity}</span>
      </div>
      <p style={{ color: '#9ca3af', fontSize: 13, marginTop: 4 }}>{alert.message}</p>
      <p style={{ color: '#374151', fontSize: 11, marginTop: 4 }}>{new Date(alert.sent_at).toLocaleString()}</p>
    </div>
  );
}

function NetworkRow({ item }) {
  const colors = { HIGH: '#f97316', CRITICAL: '#ef4444', MEDIUM: '#eab308', LOW: '#22c55e' };
  return (
    <div style={styles.row}>
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <span style={{ color: '#f0f4ff', fontSize: 14, fontFamily: 'monospace' }}>{item.event_type}</span>
        <span style={{ color: colors[item.severity], fontSize: 12 }}>{item.severity}</span>
      </div>
      <p style={{ color: '#6b7280', fontSize: 12, marginTop: 4 }}>Source: {item.source_ip || 'Unknown'}</p>
      {item.details && <p style={{ color: '#4b5563', fontSize: 12 }}>{item.details}</p>}
    </div>
  );
}

// ─── Main Dashboard ───────────────────────────────────────────────────────────
export default function Dashboard() {
  const { user, logout }          = useAuth();
  const [tab, setTab]             = useState('cameras');
  const [cameras, setCameras]     = useState([]);
  const [alerts, setAlerts]       = useState([]);
  const [network, setNetwork]     = useState([]);
  const [summary, setSummary]     = useState({});
  const [loading, setLoading]     = useState(false);
  const [showAddCam, setShowAddCam] = useState(false);
  const [newCam, setNewCam]       = useState({ name: '', ip_address: '', location: '' });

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
    } catch (err) {
      toast.error('Failed to load data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
    // Refresh camera statuses every 6 seconds
    const interval = setInterval(() => { api.get('/cameras').then(r => setCameras(r.data)).catch(() => {}); }, 6000);
    return () => clearInterval(interval);
  }, [fetchData]);

  // Real-time alerts via WebSocket
  useEffect(() => {
    const socket = io('http://localhost:5000');
    socket.on('new_alert', (alert) => {
      setAlerts(prev => [alert, ...prev.slice(0, 49)]);
      const color = { CRITICAL: '🔴', HIGH: '🟠', MEDIUM: '🟡', LOW: '🟢' }[alert.severity] || '🔔';
      toast.error(`${color} ${alert.type.replace(/_/g, ' ')}: ${alert.message}`, { duration: 6000 });
    });
    return () => socket.disconnect();
  }, []);

  const addCamera = async () => {
    try {
      await api.post('/cameras', newCam);
      toast.success('Camera added!');
      setShowAddCam(false);
      setNewCam({ name: '', ip_address: '', location: '' });
      fetchData();
    } catch (err) { toast.error(err.response?.data?.error || 'Failed to add camera'); }
  };

  const downloadReport = (format) => {
    const token = localStorage.getItem('token');
    window.open(`/api/reports/export?format=${format}`, '_blank');
  };

  const TABS = [
    { id: 'cameras',  label: '📷 Cameras' },
    { id: 'alerts',   label: '🚨 Alerts' },
    { id: 'network',  label: '🌐 Network' },
    { id: 'reports',  label: '📊 Reports' },
  ];

  return (
    <div style={styles.page}>
      {/* Header */}
      <header style={styles.header}>
        <div>
          <h1 style={styles.headerTitle}>🔒 CCTV Monitor</h1>
          <p style={styles.headerSub}>Smart Security Dashboard</p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <span style={styles.userBadge}>{user?.role?.toUpperCase()}</span>
          <span style={{ color: '#9ca3af', fontSize: 14 }}>{user?.name}</span>
          <button style={styles.logoutBtn} onClick={logout}>Logout</button>
        </div>
      </header>

      {/* Summary Stats */}
      <div style={styles.statsRow}>
        {[
          { label: 'Total Cameras',  value: summary.totalCameras   || 0, color: '#00e5ff' },
          { label: 'Offline Now',    value: summary.offlineCameras  || 0, color: '#ef4444' },
          { label: 'Total Alerts',   value: summary.totalAlerts    || 0, color: '#f97316' },
          { label: 'Critical Alerts',value: summary.criticalAlerts || 0, color: '#dc2626' },
        ].map(s => (
          <div key={s.label} style={styles.statCard}>
            <div style={{ ...styles.statNum, color: s.color }}>{s.value}</div>
            <div style={styles.statLabel}>{s.label}</div>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div style={styles.tabs}>
        {TABS.map(t => (
          <button key={t.id} style={{ ...styles.tab, ...(tab === t.id ? styles.tabActive : {}) }}
            onClick={() => setTab(t.id)}>{t.label}
          </button>
        ))}
      </div>

      {/* Content */}
      <div style={styles.content}>

        {/* CAMERAS TAB */}
        {tab === 'cameras' && (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <h2 style={styles.sectionTitle}>Camera Status</h2>
              {(user?.role === 'admin' || user?.role === 'operator') && (
                <button style={styles.addBtn} onClick={() => setShowAddCam(!showAddCam)}>+ Add Camera</button>
              )}
            </div>
            {showAddCam && (
              <div style={styles.addForm}>
                <input style={styles.input} placeholder="Camera name" value={newCam.name} onChange={e => setNewCam({...newCam, name: e.target.value})} />
                <input style={styles.input} placeholder="IP Address (e.g. 192.168.1.10)" value={newCam.ip_address} onChange={e => setNewCam({...newCam, ip_address: e.target.value})} />
                <input style={styles.input} placeholder="Location (optional)" value={newCam.location} onChange={e => setNewCam({...newCam, location: e.target.value})} />
                <div style={{ display: 'flex', gap: 8 }}>
                  <button style={styles.addBtn} onClick={addCamera}>Save</button>
                  <button style={styles.cancelBtn} onClick={() => setShowAddCam(false)}>Cancel</button>
                </div>
              </div>
            )}
            {cameras.length === 0 ? (
              <p style={{ color: '#4a5568', textAlign: 'center', padding: 40 }}>No cameras added yet. Click "+ Add Camera" to start.</p>
            ) : (
              <div style={styles.grid}>
                {cameras.map(c => <CameraCard key={c.id} camera={c} />)}
              </div>
            )}
          </div>
        )}

        {/* ALERTS TAB */}
        {tab === 'alerts' && (
          <div>
            <h2 style={styles.sectionTitle}>Recent Alerts ({alerts.length})</h2>
            {alerts.length === 0
              ? <p style={{ color: '#4a5568', padding: 40, textAlign: 'center' }}>No alerts found.</p>
              : alerts.map((a, i) => <AlertRow key={i} alert={a} />)
            }
          </div>
        )}

        {/* NETWORK TAB */}
        {tab === 'network' && (
          <div>
            <h2 style={styles.sectionTitle}>Network Activity ({network.length})</h2>
            {network.length === 0
              ? <p style={{ color: '#4a5568', padding: 40, textAlign: 'center' }}>No suspicious activity detected.</p>
              : network.map((n, i) => <NetworkRow key={i} item={n} />)
            }
          </div>
        )}

        {/* REPORTS TAB */}
        {tab === 'reports' && (
          <div>
            <h2 style={styles.sectionTitle}>Export Reports</h2>
            <div style={styles.reportCards}>
              <div style={styles.reportCard}>
                <h3 style={{ color: '#f0f4ff' }}>📄 CSV Report</h3>
                <p style={{ color: '#6b7280', fontSize: 14, marginTop: 8 }}>Download all alerts as a spreadsheet (Excel compatible)</p>
                <button style={styles.addBtn} onClick={() => downloadReport('csv')} >Download CSV</button>
              </div>
              <div style={styles.reportCard}>
                <h3 style={{ color: '#f0f4ff' }}>📋 PDF Report</h3>
                <p style={{ color: '#6b7280', fontSize: 14, marginTop: 8 }}>Download a formatted PDF report of all alerts and events</p>
                <button style={styles.addBtn} onClick={() => downloadReport('pdf')}>Download PDF</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

const styles = {
  page:         { minHeight: '100vh', background: '#0a0c10', color: '#c9d1e0', fontFamily: 'system-ui, sans-serif' },
  header:       { background: '#111318', borderBottom: '1px solid #1e2330', padding: '16px 32px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' },
  headerTitle:  { color: '#f0f4ff', margin: 0, fontSize: 20, fontFamily: 'monospace' },
  headerSub:    { color: '#4a5568', margin: 0, fontSize: 12 },
  userBadge:    { background: '#1e2330', color: '#00e5ff', padding: '3px 10px', borderRadius: 4, fontSize: 11, fontFamily: 'monospace' },
  logoutBtn:    { background: 'transparent', border: '1px solid #374151', color: '#9ca3af', borderRadius: 6, padding: '6px 14px', cursor: 'pointer', fontSize: 13 },
  statsRow:     { display: 'flex', gap: 16, padding: '24px 32px', flexWrap: 'wrap' },
  statCard:     { background: '#111318', border: '1px solid #1e2330', borderRadius: 10, padding: '16px 24px', flex: 1, minWidth: 120 },
  statNum:      { fontSize: 32, fontWeight: 800, fontFamily: 'monospace' },
  statLabel:    { color: '#4a5568', fontSize: 13, marginTop: 4 },
  tabs:         { display: 'flex', gap: 4, padding: '0 32px', borderBottom: '1px solid #1e2330' },
  tab:          { background: 'transparent', border: 'none', borderBottom: '2px solid transparent', color: '#6b7280', padding: '12px 20px', cursor: 'pointer', fontSize: 14, transition: 'all 0.2s' },
  tabActive:    { color: '#00e5ff', borderBottomColor: '#00e5ff' },
  content:      { padding: '28px 32px' },
  sectionTitle: { color: '#f0f4ff', fontSize: 18, marginBottom: 20, fontFamily: 'monospace' },
  grid:         { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 16 },
  card:         { background: '#111318', border: '1px solid', borderRadius: 10, padding: '16px 18px' },
  row:          { background: '#111318', border: '1px solid #1e2330', borderRadius: 8, padding: '14px 18px', marginBottom: 10, borderLeft: '3px solid #374151' },
  badge:        { fontSize: 11, padding: '3px 10px', borderRadius: 4, fontFamily: 'monospace' },
  addBtn:       { background: '#00e5ff', color: '#0a0c10', border: 'none', borderRadius: 6, padding: '8px 18px', cursor: 'pointer', fontWeight: 700, fontSize: 13, marginTop: 12 },
  cancelBtn:    { background: 'transparent', color: '#6b7280', border: '1px solid #374151', borderRadius: 6, padding: '8px 18px', cursor: 'pointer', fontSize: 13, marginTop: 12 },
  addForm:      { background: '#111318', border: '1px solid #1e2330', borderRadius: 10, padding: 20, marginBottom: 24, display: 'flex', flexDirection: 'column', gap: 10, maxWidth: 420 },
  input:        { background: '#0a0c10', border: '1px solid #1e2330', borderRadius: 6, padding: '10px 14px', color: '#c9d1e0', fontSize: 14, outline: 'none' },
  reportCards:  { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16 },
  reportCard:   { background: '#111318', border: '1px solid #1e2330', borderRadius: 10, padding: '24px' },
};
