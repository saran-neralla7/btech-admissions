import React, { useState, useEffect } from 'react';
import AdminPanel from './pages/AdminPanel';
import DirectorDashboard from './pages/DirectorDashboard';
import StudentPortal from './pages/StudentPortal';
import OfficePortal from './pages/OfficePortal';
import AccountsPortal from './pages/AccountsPortal';
import CoordinatorPortal from './pages/CoordinatorPortal';

// Automatically intercept all fetch requests and inject JWT auth token if available
const originalFetch = window.fetch;
window.fetch = async (url, options = {}) => {
  const token = localStorage.getItem('token');
  const headers = { ...options.headers };
  if (token && url.toString().includes('/api')) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  
  const response = await originalFetch(url, { ...options, headers });
  
  if ((response.status === 401 || response.status === 403) && !url.toString().includes('/api/auth/login')) {
    localStorage.removeItem('token');
    window.dispatchEvent(new Event('auth-logout'));
  }
  return response;
};

export default function App() {
  const [user, setUser] = useState(null);
  const [usernameInput, setUsernameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  
  // Academic Years state
  const [academicYears, setAcademicYears] = useState([]);
  const [selectedYearId, setSelectedYearId] = useState('');

  // Toast notifications state
  const [toast, setToast] = useState(null);

  const showToast = (message, type = 'info') => {
    setToast({ message, type });
    setTimeout(() => {
      setToast(null);
    }, 4000);
  };

  const fetchConfig = async () => {
    try {
      const res = await fetch('/api/config');
      const data = await res.json();
      if (data.success) {
        setAcademicYears(data.academicYears || []);
        const active = (data.academicYears || []).find(y => y.is_active === 1);
        if (active) {
          setSelectedYearId(active.id.toString());
        } else if (data.academicYears && data.academicYears.length > 0) {
          setSelectedYearId(data.academicYears[0].id.toString());
        }
      }
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    fetchConfig();
    
    // Load remembered staff username if set
    const savedUsername = localStorage.getItem('rememberedUsername');
    if (savedUsername) {
      setUsernameInput(savedUsername);
      setRememberMe(true);
    }
    
    const handleAuthLogout = () => {
      setUser(null);
      showToast('Session expired. Please log in again.', 'danger');
    };
    window.addEventListener('auth-logout', handleAuthLogout);
    return () => window.removeEventListener('auth-logout', handleAuthLogout);
  }, []);

  const handleStaffLogin = async (e) => {
    e.preventDefault();
    if (!usernameInput || !passwordInput) return;
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: usernameInput.trim(), password: passwordInput })
      });
      const data = await res.json();
      if (data.success) {
        localStorage.setItem('token', data.token);
        if (rememberMe) {
          localStorage.setItem('rememberedUsername', usernameInput.trim());
        } else {
          localStorage.removeItem('rememberedUsername');
        }
        setUser({ role: data.role, name: data.name, username: data.username });
        showToast(`Logged in as ${data.name}`, 'success');
        setUsernameInput('');
        setPasswordInput('');
      } else {
        showToast(data.message || 'Invalid credentials', 'danger');
      }
    } catch (err) {
      showToast('Error connecting to authentication service', 'danger');
    }
  };

  const selectStudentRole = () => {
    setUser({ role: 'student', name: 'Student Portal' });
    showToast('Redirected to Student Allotment Login', 'info');
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    setUser(null);
    showToast('Logged out successfully', 'info');
  };

  return (
    <div className="app-container">
      {/* Dev Role Quick Switcher (available when logged in for testing convenience) */}
      {user && (
        <div style={{ background: '#f8fafc', padding: '0.5rem 1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', borderBottom: '1px solid var(--border-medium)', gap: '0.5rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 'bold', color: 'var(--primary)', letterSpacing: '0.05em' }}>
              🛠️ DEV WORKFLOW SWITCHER:
            </span>
            <div className="role-bar">
              <button className={`role-btn ${user.role === 'admin' ? 'active' : ''}`} onClick={() => setUser({ role: 'admin', name: 'Administrator' })}>Admin</button>
              <button className={`role-btn ${user.role === 'student' ? 'active' : ''}`} onClick={() => setUser({ role: 'student', name: 'Student Portal' })}>Student</button>
              <button className={`role-btn ${user.role === 'office' ? 'active' : ''}`} onClick={() => setUser({ role: 'office', name: 'Office Staff' })}>Office</button>
              <button className={`role-btn ${user.role === 'accounts' ? 'active' : ''}`} onClick={() => setUser({ role: 'accounts', name: 'Accounts Officer' })}>Accounts</button>
              <button className={`role-btn ${user.role === 'coordinator' ? 'active' : ''}`} onClick={() => setUser({ role: 'coordinator', name: 'Admissions Coordinator' })}>Coordinator</button>
              <button className={`role-btn ${user.role === 'director' ? 'active' : ''}`} onClick={() => setUser({ role: 'director', name: 'Director' })}>Director Dashboard</button>
            </div>
          </div>
          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
            Switch roles instantly to test verification desk stages.
          </span>
        </div>
      )}

      {/* Main Top Header */}
      <header className="top-nav">
        <div className="brand-section">
          <img src="/logo.png" className="brand-logo-img" alt="GVP Logo" />
          <div className="brand-title">
            <h1>GVP College for Degree and PG Courses (A)</h1>
            <p>Admissions Management & Verification System</p>
          </div>
        </div>

        {user && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            {/* Academic Year Selection */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <label style={{ fontSize: '0.8rem', fontWeight: 'bold', color: 'var(--text-secondary)' }}>Year:</label>
              <select 
                className="form-control" 
                style={{ padding: '0.35rem 0.75rem', width: '130px', fontSize: '0.8rem', height: 'auto' }}
                value={selectedYearId}
                onChange={(e) => {
                  setSelectedYearId(e.target.value);
                  showToast(`Switched view to academic year: ${academicYears.find(y => y.id.toString() === e.target.value)?.name}`, 'info');
                }}
              >
                {academicYears.map(y => (
                  <option key={y.id} value={y.id}>{y.name} {y.is_active === 1 ? '(Active)' : ''}</option>
                ))}
              </select>
            </div>
            
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <span className="badge badge-info" style={{ fontWeight: 'bold' }}>{user.name}</span>
              <button onClick={handleLogout} className="btn btn-secondary" style={{ padding: '0.45rem 1rem', fontSize: '0.8rem' }}>
                Logout
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Main Work Area */}
      <main className="main-content">
        {!user ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem', maxWidth: '900px', margin: '3rem auto' }}>
            <div className="card" style={{ padding: '3rem', textAlign: 'center', background: 'linear-gradient(135deg, #ffffff 0%, #f8fafc 100%)' }}>
              <img src="/logo.png" alt="GVP Logo" style={{ width: '80px', height: '80px', objectFit: 'contain', marginBottom: '1.5rem' }} />
              <h2 style={{ fontSize: '2rem', fontWeight: 800, marginBottom: '0.5rem', color: 'var(--text-primary)' }}>
                GVP Engineering Admissions
              </h2>
              <p style={{ color: 'var(--text-secondary)', maxWidth: '600px', margin: '0 auto 2.5rem auto' }}>
                Online admission enrollment, parallel office certificate auditing, manual fee payment tracking, and coordinator approval panel.
              </p>
              
              <div className="grid-2" style={{ gap: '2rem' }}>
                {/* Staff Login Panel */}
                <div className="card" style={{ background: '#ffffff', textAlign: 'left' }}>
                  <h3 style={{ fontWeight: 700, marginBottom: '1.25rem' }}>Staff Portal Login</h3>
                  <form onSubmit={handleStaffLogin}>
                    <div className="form-group">
                      <label>Username</label>
                      <input 
                        type="text" 
                        className="form-control" 
                        placeholder="admin, director, office..."
                        value={usernameInput}
                        onChange={e => setUsernameInput(e.target.value)}
                        required
                      />
                    </div>
                    <div className="form-group" style={{ marginBottom: '1.25rem' }}>
                      <label>Password</label>
                      <input 
                        type={showPassword ? 'text' : 'password'} 
                        className="form-control" 
                        placeholder="Enter password"
                        value={passwordInput}
                        onChange={e => setPasswordInput(e.target.value)}
                        required
                      />
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer', margin: 0, fontWeight: 'normal' }}>
                        <input 
                          type="checkbox" 
                          checked={rememberMe} 
                          onChange={e => setRememberMe(e.target.checked)}
                          style={{ cursor: 'pointer' }}
                        />
                        Remember Me
                      </label>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer', margin: 0, fontWeight: 'normal' }}>
                        <input 
                          type="checkbox" 
                          checked={showPassword} 
                          onChange={e => setShowPassword(e.target.checked)}
                          style={{ cursor: 'pointer' }}
                        />
                        Show Password
                      </label>
                    </div>

                    <button type="submit" className="btn btn-primary" style={{ width: '100%' }}>
                      Log In as Staff
                    </button>
                  </form>
                  <div style={{ marginTop: '1rem', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                    Test credentials: admin/admin, director/director, admissions/admissions, office/office, accounts/accounts.
                  </div>
                </div>

                {/* Student Login Box */}
                <div className="card" style={{ background: '#ffffff', display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', gap: '1.5rem' }}>
                  <span style={{ fontSize: '3.5rem' }}>🎓</span>
                  <div style={{ textAlign: 'center' }}>
                    <h3 style={{ fontWeight: 700, marginBottom: '0.5rem' }}>Allotted Student Portal</h3>
                    <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                      For students allotted seats in GVP via APEAPCET / APECET counseling.
                    </p>
                  </div>
                  <button onClick={selectStudentRole} className="btn btn-primary" style={{ width: '100%', marginTop: 'auto' }}>
                    Access Student Login
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div>
            {user.role === 'admin' && (
              <AdminPanel 
                onShowToast={showToast} 
                academicYearId={selectedYearId} 
                onReloadConfig={fetchConfig}
              />
            )}
            {user.role === 'director' && (
              <DirectorDashboard 
                onShowToast={showToast} 
                academicYearId={selectedYearId} 
              />
            )}
            {user.role === 'student' && <StudentPortal onShowToast={showToast} />}
            {user.role === 'office' && <OfficePortal onShowToast={showToast} academicYearId={selectedYearId} />}
            {user.role === 'accounts' && <AccountsPortal onShowToast={showToast} academicYearId={selectedYearId} />}
            {user.role === 'coordinator' && <CoordinatorPortal onShowToast={showToast} academicYearId={selectedYearId} />}
          </div>
        )}
      </main>

      {/* Footer */}
      <footer style={{ textAlign: 'center', padding: '2rem 1rem', borderTop: '1px solid var(--border-light)', color: 'var(--text-muted)', fontSize: '0.8rem', marginTop: 'auto', background: 'white' }}>
        &copy; 2026 Gayatri Vidya Parishad College for Degree and PG Courses (A). All Rights Reserved.
      </footer>

      {/* Floating Notifications */}
      {toast && (
        <div className="toast" style={{ 
          borderLeftColor: 
            toast.type === 'success' ? 'var(--color-success)' :
            toast.type === 'danger' ? 'var(--color-danger)' :
            toast.type === 'warning' ? 'var(--color-warning)' : 'var(--primary)'
        }}>
          <span>
            {toast.type === 'success' ? '✓' : toast.type === 'danger' ? '✕' : 'ℹ'}
          </span>
          <span style={{ fontSize: '0.9rem', fontWeight: 600 }}>{toast.message}</span>
        </div>
      )}
    </div>
  );
}
