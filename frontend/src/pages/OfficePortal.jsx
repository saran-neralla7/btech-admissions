import React, { useState, useEffect } from 'react';

export default function OfficePortal({ onShowToast, academicYearId }) {
  const [search, setSearch] = useState('');
  const [students, setStudents] = useState([]);
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [certificates, setCertificates] = useState([]);
  const [checklist, setChecklist] = useState([]); // Array of { certificateId, status }
  const [isVerified, setIsVerified] = useState(false);
  const [loading, setLoading] = useState(false);

  // Department Filters & Queue tabs
  const [departments, setDepartments] = useState([]);
  const [selectedBranch, setSelectedBranch] = useState('ALL');
  const [showOnlyWaiting, setShowOnlyWaiting] = useState(true);

  const fetchStudents = async () => {
    try {
      let url = `/api/students?academicYearId=${academicYearId || ''}`;
      if (selectedBranch !== 'ALL') {
        url += `&branch=${selectedBranch}`;
      }
      if (!showOnlyWaiting && search.trim()) {
        url += `&search=${encodeURIComponent(search.trim())}`;
      }
      
      const res = await fetch(url);
      const data = await res.json();
      if (data.success) {
        if (showOnlyWaiting) {
          // Waiting candidates: form completed or certificate verification failed/pending
          const waiting = data.students.filter(s => s.status === 'form_filled' || s.status === 'certificates_not_submitted');
          setStudents(waiting);
        } else {
          setStudents(data.students);
        }
      }
    } catch (err) {
      console.error(err);
      onShowToast('Error loading students queue', 'danger');
    }
  };

  useEffect(() => {
    fetchStudents();
  }, [academicYearId, selectedBranch, showOnlyWaiting, search]);

  const loadConfig = async () => {
    try {
      const res = await fetch('/api/config');
      const data = await res.json();
      if (data.success) {
        setCertificates(data.certificates);
        setDepartments(data.departments || []);
      }
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    loadConfig();
  }, []);

  const handleSelectStudent = async (student) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/students/${student.id}`);
      const data = await res.json();
      if (data.success) {
        setSelectedStudent(data.student);
        // Map checklist from student details
        const initialChecklist = certificates.map(c => {
          const match = data.certificates.find(sc => sc.certificate_id === c.id);
          return {
            certificateId: c.id,
            name: c.name,
            status: match ? match.status : 'not_submitted'
          };
        });
        setChecklist(initialChecklist);
        setIsVerified(
          data.student.status === 'certificates_verified' || 
          data.student.status === 'fee_paid' || 
          data.student.status === 'admitted'
        );
      }
    } catch (err) {
      console.error(err);
      onShowToast('Error loading student details', 'danger');
    } finally {
      setLoading(false);
    }
  };

  const handleStatusChange = (certificateId, status) => {
    setChecklist(prev => prev.map(item => 
      item.certificateId === certificateId ? { ...item, status } : item
    ));
  };

  const handleSaveChecklist = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch(`/api/students/${selectedStudent.id}/office`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          certificates: checklist,
          verified: isVerified
        })
      });
      const data = await res.json();
      if (data.success) {
        onShowToast('Certificates checklist saved successfully', 'success');
        fetchStudents(); // Refresh waiting list queue
        
        // Refresh selected student details
        const refreshRes = await fetch(`/api/students/${selectedStudent.id}`);
        const refreshData = await refreshRes.json();
        if (refreshData.success) {
          setSelectedStudent(refreshData.student);
        }
      } else {
        onShowToast(data.message || 'Saving failed', 'danger');
      }
    } catch (err) {
      onShowToast('Error saving checklist', 'danger');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid-3">
      {/* Left Search column */}
      <div className="card" style={{ gridColumn: 'span 1', height: 'fit-content' }}>
        <h3 style={{ marginBottom: '1rem', fontWeight: 800 }}>Office Verification</h3>
        {/* Branch Filter Selector */}
        <div className="form-group" style={{ marginBottom: '1rem' }}>
          <label style={{ fontSize: '0.8rem', fontWeight: 'bold' }}>Department / Branch</label>
          <select 
            className="form-control" 
            value={selectedBranch} 
            onChange={e => setSelectedBranch(e.target.value)}
            style={{ fontSize: '0.8rem', padding: '0.35rem 0.5rem', height: 'auto' }}
          >
            <option value="ALL">All Departments</option>
            {departments.map(d => (
              <option key={d.id} value={d.short_name}>{d.short_name} - {d.name}</option>
            ))}
          </select>
        </div>

        {/* Tab switchers */}
        <div style={{ display: 'flex', border: '1px solid var(--border-medium)', borderRadius: '8px', overflow: 'hidden', background: '#f1f5f9', padding: '2px', marginBottom: '1.25rem' }}>
          <button
            type="button"
            className="btn"
            onClick={() => { setShowOnlyWaiting(true); setSearch(''); }}
            style={{
              flex: 1,
              border: 'none',
              background: showOnlyWaiting ? 'var(--primary)' : 'transparent',
              color: showOnlyWaiting ? 'white' : 'var(--text-secondary)',
              fontSize: '0.75rem',
              fontWeight: 'bold',
              padding: '0.45rem 0.25rem',
              borderRadius: '6px',
              cursor: 'pointer',
              transition: 'all 0.15s'
            }}
          >
            Waiting Queue ({students.length})
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => setShowOnlyWaiting(false)}
            style={{
              flex: 1,
              border: 'none',
              background: !showOnlyWaiting ? 'var(--primary)' : 'transparent',
              color: !showOnlyWaiting ? 'white' : 'var(--text-secondary)',
              fontSize: '0.75rem',
              fontWeight: 'bold',
              padding: '0.45rem 0.25rem',
              borderRadius: '6px',
              cursor: 'pointer',
              transition: 'all 0.15s'
            }}
          >
            Search All
          </button>
        </div>

        {!showOnlyWaiting && (
          <div className="form-group" style={{ marginBottom: '1rem' }}>
            <label style={{ fontSize: '0.8rem' }}>Search Student</label>
            <input 
              type="text" 
              className="form-control" 
              placeholder="Search Name, Rank, HT..." 
              value={search}
              onChange={e => setSearch(e.target.value)}
              style={{ fontSize: '0.8rem', padding: '0.35rem 0.75rem' }}
            />
          </div>
        )}
        
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', maxHeight: '400px', overflowY: 'auto' }}>
          {students.length === 0 ? (
            <div style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', textAlign: 'center', padding: '1rem' }}>
              {showOnlyWaiting ? 'No candidates waiting for verification.' : search ? 'No student found' : 'Enter search terms...'}
            </div>
          ) : (
            students.map(s => (
              <div 
                key={s.id} 
                onClick={() => handleSelectStudent(s)}
                className="form-builder-item"
                style={{ 
                  cursor: 'pointer',
                  flexDirection: 'column',
                  alignItems: 'flex-start',
                  borderColor: selectedStudent && selectedStudent.id === s.id ? 'var(--primary)' : 'var(--border-light)',
                  background: selectedStudent && selectedStudent.id === s.id ? 'rgba(99, 102, 241, 0.1)' : 'white',
                  border: '1px solid var(--border-light)'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', fontWeight: 700 }}>
                  <span>{s.name}</span>
                  <span style={{ color: 'var(--primary)' }}>Rank: {s.rank}</span>
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', display: 'flex', justifyContent: 'space-between', width: '100%', marginTop: '0.25rem' }}>
                  <span>HT: {s.hall_ticket}</span>
                  <span>{s.branch} ({s.phase_name})</span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Right Details Verification form */}
      <div className="card" style={{ gridColumn: 'span 2' }}>
        {selectedStudent ? (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border-light)', paddingBottom: '1rem', marginBottom: '1.5rem' }}>
              <div>
                <h3 style={{ fontWeight: 800 }}>Verify Certificates: {selectedStudent.name}</h3>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                  HT: {selectedStudent.hall_ticket} | Rank: {selectedStudent.rank} | Branch: <strong>{selectedStudent.branch}</strong>
                </span>
              </div>
              <span className={`badge ${
                selectedStudent.status === 'imported' ? 'badge-info' :
                selectedStudent.status === 'form_filled' ? 'badge-warning' :
                selectedStudent.status === 'certificates_verified' ? 'badge-info' :
                selectedStudent.status === 'certificates_not_submitted' ? 'badge-danger' :
                selectedStudent.status === 'fee_paid' ? 'badge-info' :
                selectedStudent.status === 'fee_not_paid' ? 'badge-danger' :
                selectedStudent.status === 'admitted' ? 'badge-success' : 'badge-danger'
              }`}>
                {selectedStudent.status === 'imported' ? 'Pending Login' :
                 selectedStudent.status === 'form_filled' ? 'Form Done' :
                 selectedStudent.status === 'certificates_verified' ? 'Verified' :
                 selectedStudent.status === 'certificates_not_submitted' ? 'Certificates Not Submitted' :
                 selectedStudent.status === 'fee_paid' ? 'Paid' :
                 selectedStudent.status === 'fee_not_paid' ? 'Fee Not Paid' :
                 selectedStudent.status === 'admitted' ? 'Admitted' : 'Cancelled'}
              </span>
            </div>

            <form onSubmit={handleSaveChecklist}>
              {/* Verification Toggle Segment */}
              <div style={{ background: 'white', border: '1px solid var(--border-light)', borderRadius: 'var(--radius-md)', padding: '1.5rem', marginBottom: '1.5rem', boxShadow: 'var(--shadow-sm)' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  <label style={{ fontWeight: 'bold', fontSize: '0.85rem' }}>Verification Submission Status</label>
                  <div style={{ display: 'flex', border: '1px solid var(--border-medium)', borderRadius: '8px', overflow: 'hidden', background: '#f8fafc', padding: '3px', width: '100%' }}>
                    <button
                      type="button"
                      onClick={() => setIsVerified(true)}
                      style={{
                        flex: 1,
                        border: 'none',
                        background: isVerified ? 'var(--color-success)' : 'transparent',
                        color: isVerified ? 'white' : 'var(--text-main)',
                        fontSize: '0.85rem',
                        fontWeight: 'bold',
                        padding: '0.6rem 1.25rem',
                        borderRadius: '6px',
                        cursor: 'pointer',
                        transition: 'all 0.2s',
                        textAlign: 'center'
                      }}
                    >
                      ✓ Certificates Verified & Submitted
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsVerified(false)}
                      style={{
                        flex: 1,
                        border: 'none',
                        background: !isVerified ? 'var(--color-danger)' : 'transparent',
                        color: !isVerified ? 'white' : 'var(--text-main)',
                        fontSize: '0.85rem',
                        fontWeight: 'bold',
                        padding: '0.6rem 1.25rem',
                        borderRadius: '6px',
                        cursor: 'pointer',
                        transition: 'all 0.2s',
                        textAlign: 'center'
                      }}
                    >
                      ✗ Certificates NOT Submitted
                    </button>
                  </div>
                  <p style={{ color: 'var(--text-secondary)', fontSize: '0.75rem', margin: '0.25rem 0 0 0' }}>
                    {isVerified 
                      ? 'Student will be marked as having completed verification. Ready for accounts.' 
                      : 'Student will be marked as "Certificates Not Submitted". They will need to verify again.'
                    }
                  </p>
                </div>
              </div>

              <h4 style={{ marginBottom: '1rem', fontWeight: 850 }}>Certificates Checklist</h4>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginBottom: '2rem' }}>
                {checklist.map(cert => (
                  <div 
                    key={cert.certificateId} 
                    className="form-builder-item"
                    style={{ background: 'white', border: '1px solid var(--border-light)', padding: '0.75rem 1.25rem', borderRadius: 'var(--radius-sm)', justifyContent: 'space-between', alignItems: 'center', display: 'flex', gap: '1rem' }}
                  >
                    <span style={{ fontWeight: 600, fontSize: '0.85rem' }}>{cert.name}</span>
                    
                    {/* Segmented Radio Button Control */}
                    <div style={{ display: 'flex', border: '1px solid var(--border-medium)', borderRadius: '20px', overflow: 'hidden', background: '#f1f5f9', padding: '2px', width: '260px' }}>
                      <button
                        type="button"
                        onClick={() => handleStatusChange(cert.certificateId, 'original')}
                        style={{
                          flex: 1,
                          border: 'none',
                          background: cert.status === 'original' ? 'var(--color-success)' : 'transparent',
                          color: cert.status === 'original' ? 'white' : 'var(--text-secondary)',
                          fontSize: '0.75rem',
                          fontWeight: 'bold',
                          padding: '0.35rem 0.5rem',
                          borderRadius: '18px',
                          cursor: 'pointer',
                          transition: 'all 0.15s',
                          textAlign: 'center'
                        }}
                      >
                        Original
                      </button>
                      <button
                        type="button"
                        onClick={() => handleStatusChange(cert.certificateId, 'xerox')}
                        style={{
                          flex: 1,
                          border: 'none',
                          background: cert.status === 'xerox' ? 'var(--primary)' : 'transparent',
                          color: cert.status === 'xerox' ? 'white' : 'var(--text-secondary)',
                          fontSize: '0.75rem',
                          fontWeight: 'bold',
                          padding: '0.35rem 0.5rem',
                          borderRadius: '18px',
                          cursor: 'pointer',
                          transition: 'all 0.15s',
                          textAlign: 'center'
                        }}
                      >
                        Xerox
                      </button>
                      <button
                        type="button"
                        onClick={() => handleStatusChange(cert.certificateId, 'not_submitted')}
                        style={{
                          flex: 1,
                          border: 'none',
                          background: cert.status === 'not_submitted' ? 'var(--color-danger)' : 'transparent',
                          color: cert.status === 'not_submitted' ? 'white' : 'var(--text-secondary)',
                          fontSize: '0.75rem',
                          fontWeight: 'bold',
                          padding: '0.35rem 0.5rem',
                          borderRadius: '18px',
                          cursor: 'pointer',
                          transition: 'all 0.15s',
                          textAlign: 'center'
                        }}
                      >
                        N/A
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button type="submit" className="btn btn-primary" disabled={loading}>
                  {loading ? 'Saving Checklist...' : 'Save Certificates Checklist'}
                </button>
              </div>
            </form>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '400px', color: 'var(--text-secondary)' }}>
            <span style={{ fontSize: '3rem', marginBottom: '1rem' }}>📂</span>
            <p>Select a student from the search panel to verify their certificates checklist.</p>
          </div>
        )}
      </div>
    </div>
  );
}
