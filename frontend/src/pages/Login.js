import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Shield } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (event) => {
    event.preventDefault();
    setLoading(true);
    try {
      await login(email, password);
      toast.success('Welcome back');
      navigate('/');
    } catch (err) {
      toast.error(err.response?.data?.error || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={styles.page}>
      <main style={styles.card}>
        <div style={styles.logo}><Shield size={34} /></div>
        <h1 style={styles.title}>Vision Guard</h1>
        <p style={styles.subtitle}>Smart CCTV Monitoring System</p>
        <form onSubmit={handleSubmit} style={styles.form}>
          <input
            style={styles.input}
            type="email"
            placeholder="Email address"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
          <input
            style={styles.input}
            type="password"
            placeholder="Password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
          <button style={styles.button} type="submit" disabled={loading}>
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>
      </main>
    </div>
  );
}

const styles = {
  page: {
    minHeight: '100vh',
    background: '#0a0c10',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24
  },
  card: {
    background: '#111318',
    border: '1px solid #232838',
    borderRadius: 8,
    padding: '40px 34px',
    width: '100%',
    maxWidth: 390,
    textAlign: 'center'
  },
  logo: {
    width: 58,
    height: 58,
    margin: '0 auto 18px',
    display: 'grid',
    placeItems: 'center',
    borderRadius: 8,
    border: '1px solid #2b3347',
    color: '#00e5ff',
    background: '#0d1017'
  },
  title: { color: '#f8fbff', fontSize: 25, margin: 0, letterSpacing: 0 },
  subtitle: { color: '#8a94a7', fontSize: 14, marginTop: 8, marginBottom: 28 },
  form: { display: 'flex', flexDirection: 'column', gap: 12 },
  input: {
    background: '#0a0c10',
    border: '1px solid #2b3347',
    borderRadius: 7,
    padding: '12px 14px',
    color: '#d6deed',
    fontSize: 14,
    outline: 'none'
  },
  button: {
    background: '#00e5ff',
    color: '#061014',
    border: 0,
    borderRadius: 7,
    padding: '12px 14px',
    fontSize: 15,
    fontWeight: 800,
    cursor: 'pointer',
    marginTop: 4
  }
};
