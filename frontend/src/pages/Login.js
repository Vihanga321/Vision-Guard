// src/pages/Login.js
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import toast from 'react-hot-toast';

export default function Login() {
  const [email, setEmail]       = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading]   = useState(false);
  const { login } = useAuth();
  const navigate  = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await login(email, password);
      toast.success('Welcome back!');
      navigate('/');
    } catch (err) {
      toast.error(err.response?.data?.error || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={styles.page}>
      <div style={styles.card}>
        <div style={styles.logo}>🔒</div>
        <h1 style={styles.title}>CCTV Monitor</h1>
        <p style={styles.subtitle}>Smart Security Dashboard</p>
        <form onSubmit={handleSubmit} style={styles.form}>
          <input
            style={styles.input}
            type="email" placeholder="Email address"
            value={email} onChange={e => setEmail(e.target.value)} required
          />
          <input
            style={styles.input}
            type="password" placeholder="Password"
            value={password} onChange={e => setPassword(e.target.value)} required
          />
          <button style={styles.btn} type="submit" disabled={loading}>
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>
      </div>
    </div>
  );
}

const styles = {
  page: { minHeight: '100vh', background: '#0a0c10', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  card: { background: '#111318', border: '1px solid #1e2330', borderRadius: 12, padding: '48px 40px', width: 380, textAlign: 'center' },
  logo: { fontSize: 48, marginBottom: 16 },
  title: { color: '#f0f4ff', fontFamily: 'monospace', fontSize: 24, margin: 0 },
  subtitle: { color: '#4a5568', fontSize: 14, marginTop: 6, marginBottom: 32 },
  form: { display: 'flex', flexDirection: 'column', gap: 12 },
  input: { background: '#0a0c10', border: '1px solid #1e2330', borderRadius: 8, padding: '12px 16px', color: '#c9d1e0', fontSize: 14, outline: 'none' },
  btn: { background: '#00e5ff', color: '#0a0c10', border: 'none', borderRadius: 8, padding: '13px', fontSize: 15, fontWeight: 700, cursor: 'pointer', marginTop: 8 }
};
