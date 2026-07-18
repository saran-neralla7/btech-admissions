import React, { useState, useEffect } from 'react';
import { CustomModal, LogoSpinner } from '../components/Modal';

export default function CoordinatorPortal({ onShowToast, academicYearId }) {
  const [categories, setCategories] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [filterCat, setFilterCat] = useState('');
  const [filterBranch, setFilterBranch] = useState('');
  const [filterStatus, setFilterStatus] = useState('fee_paid');
  const [search, setSearch] = useState('');
  
  const [students, setStudents] = useState([]);
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [studentDetails, setStudentDetails] = useState(null);
  
  // Coordinator action inputs
  const [remarks, setRemarks] = useState('');
  const [loading, setLoading] = useState(false);

  // Custom Modal State
  const [modalState, setModalState] = useState({
    isOpen: false,
    title: '',
    message: '',
    type: 'confirm',
    confirmText: 'OK',
    cancelText: 'Cancel',
    defaultValue: '',
    placeholder: '',
    onConfirm: null,
    onCancel: null
  });

  const fetchCategories = async () => {
    try {
      const res = await fetch('/api/config');
      const data = await res.json();
      if (data.success) {
        setCategories(data.categories);
        setDepartments(data.departments || []);
        if (data.categories.length > 0) {
          setFilterCat(data.categories[0].id.toString());
        }
      }
    } catch (err) {
      console.error(err);
    }
  };

  const fetchStudents = async () => {
    try {
      let query = `/api/students?categoryId=${filterCat}`;
      if (academicYearId) query += `&academicYearId=${academicYearId}`;
      if (filterBranch) query += `&branch=${filterBranch}`;
      if (filterStatus) query += `&status=${filterStatus}`;
      if (search) query += `&search=${encodeURIComponent(search)}`;

      const res = await fetch(query);
      const data = await res.json();
      if (data.success) {
        setStudents(data.students);
      }
    } catch (err) {
      console.error(err);
      onShowToast('Error loading student listings', 'danger');
    }
  };

  useEffect(() => {
    fetchCategories();
  }, []);

  useEffect(() => {
    if (filterCat) fetchStudents();
  }, [filterCat, filterBranch, filterStatus, search, academicYearId]);

  const handleSelectStudent = async (student) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/students/${student.id}`);
      const data = await res.json();
      if (data.success) {
        setSelectedStudent(student);
        setStudentDetails(data);
        setRemarks(data.student.coordinator_remarks || '');
      }
    } catch (err) {
      console.error(err);
      onShowToast('Error loading details', 'danger');
    } finally {
      setLoading(false);
    }
  };

  const closeModal = () => {
    setModalState(prev => ({ ...prev, isOpen: false }));
  };

  const handleAdmit = () => {
    setModalState({
      isOpen: true,
      title: 'Admit Student?',
      message: `Are you sure you want to approve the admission of ${selectedStudent.name}? This will mark their profile status as admitted.`,
      type: 'confirm',
      confirmText: 'Admit Student',
      cancelText: 'Cancel',
      onConfirm: async () => {
        closeModal();
        setLoading(true);
        try {
          const res = await fetch(`/api/students/${selectedStudent.id}/coordinator/admit`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ remarks })
          });
          const data = await res.json();
          if (data.success) {
            onShowToast('Student admitted successfully!', 'success');
            fetchStudents();
            handleSelectStudent(selectedStudent);
          } else {
            onShowToast(data.message || 'Admit failed', 'danger');
          }
        } catch (err) {
          onShowToast('Error connecting to server', 'danger');
        } finally {
          setLoading(false);
        }
      },
      onCancel: closeModal
    });
  };

  const handleCancel = () => {
    setModalState({
      isOpen: true,
      title: 'Cancel Admission?',
      message: 'Please provide the cancellation reason or remarks below (Required):',
      type: 'prompt',
      placeholder: 'e.g. Took admission in another college / Self-reported elsewhere',
      confirmText: 'Cancel Admission',
      cancelText: 'Back',
      defaultValue: '',
      onConfirm: async (reason) => {
        if (!reason || !reason.trim()) {
          onShowToast('Remarks are required to cancel an admission', 'warning');
          return;
        }
        closeModal();
        setLoading(true);
        try {
          const res = await fetch(`/api/students/${selectedStudent.id}/coordinator/cancel`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ remarks: reason.trim() })
          });
          const data = await res.json();
          if (data.success) {
            onShowToast('Admission marked as Cancelled', 'warning');
            fetchStudents();
            handleSelectStudent(selectedStudent);
          } else {
            onShowToast(data.message || 'Cancellation failed', 'danger');
          }
        } catch (err) {
          onShowToast('Error connecting to server', 'danger');
        } finally {
          setLoading(false);
        }
      },
      onCancel: closeModal
    });
  };

  return (
    <div className="grid-3">
      {/* Left List & Filters panel */}
      <div className="card" style={{ gridColumn: 'span 1', height: 'fit-content' }}>
        <h3 style={{ marginBottom: '1.25rem', fontWeight: 800 }}>Coordinator Dashboard</h3>
        
        {/* Filters */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginBottom: '1.5rem' }}>
          <div className="form-group">
            <label>Counseling Category</label>
            <select className="form-control" value={filterCat} onChange={e => setFilterCat(e.target.value)}>
              {categories.map(c => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label>Branch</label>
            <select className="form-control" value={filterBranch} onChange={e => setFilterBranch(e.target.value)}>
              <option value="">All Branches</option>
              {departments.map(d => (
                <option key={d.id} value={d.short_name}>{d.short_name}</option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label>Admission Status</label>
            <select className="form-control" value={filterStatus} onChange={e => setFilterStatus(e.target.value)}>
              <option value="">All Statuses</option>
              <option value="imported">Allotted (Not Reported)</option>
              <option value="form_filled">Form Completed (Pending Office)</option>
              <option value="certificates_verified">Certs Audited (Pending Accounts)</option>
              <option value="fee_paid">Fee Paid (Waiting for Coordinator)</option>
              <option value="admitted">Admitted</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>
          <div className="form-group">
            <label>Search Text</label>
            <input 
              type="text" 
              className="form-control" 
              placeholder="Search Name/HT/Rank" 
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
        </div>

        {/* Listings */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', maxHeight: '350px', overflowY: 'auto' }}>
          {students.length === 0 ? (
            <div style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', textAlign: 'center', padding: '1rem' }}>No student found.</div>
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
                  background: selectedStudent && selectedStudent.id === s.id ? 'rgba(79, 70, 229, 0.05)' : '#ffffff'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', fontWeight: 700 }}>
                  <span>{s.name}</span>
                  <span className={`badge ${
                    s.status === 'imported' ? 'badge-info' :
                    s.status === 'form_filled' ? 'badge-warning' :
                    s.status === 'certificates_verified' ? 'badge-warning' :
                    s.status === 'fee_paid' ? 'badge-warning' :
                    s.status === 'admitted' ? 'badge-success' : 'badge-danger'
                  }`} style={{ fontSize: '0.65rem' }}>
                    {s.status}
                  </span>
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', display: 'flex', justifyContent: 'space-between', width: '100%', marginTop: '0.25rem' }}>
                  <span>HT: {s.hall_ticket} | Rank: {s.rank}</span>
                  <strong>{s.branch}</strong>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Right Details Verification form */}
      <div className="card" style={{ gridColumn: 'span 2' }}>
        {loading && <LogoSpinner message="Loading candidate records..." />}

        {!loading && selectedStudent && studentDetails ? (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border-light)', paddingBottom: '1rem', marginBottom: '1.5rem' }}>
              <div>
                <h3 style={{ fontWeight: 800 }}>Review Admission: {studentDetails.student.name}</h3>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                  Rank: <strong>{studentDetails.student.rank}</strong> | Allotted Branch: <strong style={{ color: 'var(--primary)' }}>{studentDetails.student.branch}</strong>
                </span>
              </div>
              <span className={`badge ${
                studentDetails.student.status === 'imported' ? 'badge-info' :
                studentDetails.student.status === 'form_filled' ? 'badge-warning' :
                studentDetails.student.status === 'certificates_verified' ? 'badge-info' :
                studentDetails.student.status === 'certificates_not_submitted' ? 'badge-danger' :
                studentDetails.student.status === 'fee_paid' ? 'badge-info' :
                studentDetails.student.status === 'fee_not_paid' ? 'badge-danger' :
                studentDetails.student.status === 'admitted' ? 'badge-success' : 'badge-danger'
              }`}>
                {studentDetails.student.status === 'imported' ? 'Pending Login' :
                 studentDetails.student.status === 'form_filled' ? 'Form Done' :
                 studentDetails.student.status === 'certificates_verified' ? 'Verified' :
                 studentDetails.student.status === 'certificates_not_submitted' ? 'Certificates Not Submitted' :
                 studentDetails.student.status === 'fee_paid' ? 'Paid' :
                 studentDetails.student.status === 'fee_not_paid' ? 'Fee Not Paid' :
                 studentDetails.student.status === 'admitted' ? 'Admitted' : 'Cancelled'}
              </span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
              {/* Allotment Details Grid */}
              <div>
                <h4 style={{ marginBottom: '0.75rem' }}>Allotment Profile</h4>
                <div className="grid-3" style={{ fontSize: '0.85rem', background: '#f8fafc', padding: '1rem', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-light)' }}>
                  <div>Hall Ticket: <strong>{studentDetails.student.hall_ticket}</strong></div>
                  <div>Gender: <strong>{studentDetails.student.gender}</strong></div>
                  <div>Caste Category: <strong>{studentDetails.student.caste}</strong></div>
                  <div>Region: <strong>{studentDetails.student.region}</strong></div>
                  <div>Allotment Phase: <strong>{studentDetails.student.phase_name}</strong></div>
                  <div>Type: <strong>{studentDetails.student.category_name} ({studentDetails.student.subcategory_name})</strong></div>
                </div>
              </div>

              {/* Dynamic student portal fields */}
              <div>
                <h4 style={{ marginBottom: '0.75rem' }}>Submitted Candidate Details</h4>
                <div style={{ background: '#f8fafc', padding: '1rem', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-light)' }}>
                  {studentDetails.customValues.length === 0 ? (
                    <div style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>No student details form entries.</div>
                  ) : (
                    <div className="grid-2" style={{ gap: '1rem' }}>
                      {studentDetails.customValues.map((val, idx) => (
                        <div key={idx} style={{ fontSize: '0.85rem' }}>
                          <span style={{ color: 'var(--text-secondary)', display: 'block', fontSize: '0.75rem' }}>{val.label}</span>
                          <strong>{val.value === 'true' ? 'Yes' : val.value === 'false' ? 'No' : val.value}</strong>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Desks checklist */}
              <div className="grid-2">
                {/* Certificates verification */}
                <div style={{ background: '#f8fafc', padding: '1rem', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-light)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                    <h4 style={{ margin: 0 }}>Office Verification</h4>
                    <span className={`badge ${
                      (studentDetails.student.status === 'certificates_verified' || 
                       studentDetails.student.status === 'fee_paid' || 
                       studentDetails.student.status === 'admitted') 
                       ? 'badge-success' : 'badge-danger'
                    }`} style={{ fontSize: '0.65rem' }}>
                      {(studentDetails.student.status === 'certificates_verified' || 
                        studentDetails.student.status === 'fee_paid' || 
                        studentDetails.student.status === 'admitted') 
                        ? 'COMPLETED' : 'PENDING'}
                    </span>
                  </div>
                  
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', maxHeight: '180px', overflowY: 'auto' }}>
                    {studentDetails.certificates.map((c, i) => (
                      <div key={i} style={{ fontSize: '0.8rem', display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--border-light)', paddingBottom: '0.25rem' }}>
                        <span style={{ color: 'var(--text-secondary)' }}>{c.name}</span>
                        <span style={{ 
                          fontWeight: 'bold', 
                          color: c.status === 'original' ? 'var(--color-success)' : c.status === 'xerox' ? 'var(--color-info)' : 'var(--color-danger)' 
                        }}>
                          {c.status.toUpperCase()}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Accounts verification */}
                <div style={{ background: '#f8fafc', padding: '1rem', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-light)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                    <h4 style={{ margin: 0 }}>Accounts Payment</h4>
                    <span className={`badge ${
                      (studentDetails.student.status === 'fee_paid' || 
                       studentDetails.student.status === 'admitted') 
                       ? 'badge-success' : 'badge-danger'
                    }`} style={{ fontSize: '0.65rem' }}>
                      {(studentDetails.student.status === 'fee_paid' || 
                        studentDetails.student.status === 'admitted') 
                        ? 'COMPLETED' : 'PENDING'}
                    </span>
                  </div>

                  {studentDetails.payment && studentDetails.payment.status === 'paid' ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', fontSize: '0.85rem' }}>
                      <div>Fee Status: <strong style={{ color: 'var(--color-success)' }}>PAID</strong></div>
                      <div>Amount Collected: <strong>₹{studentDetails.payment.amount}</strong></div>
                      <div>Receipt Number: <strong>{studentDetails.payment.receipt_number}</strong></div>
                      <div>Payment Date: <strong>{studentDetails.payment.payment_date}</strong></div>
                    </div>
                  ) : (
                    <div style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', padding: '1rem 0' }}>
                      No payment receipt logged by accounts yet.
                    </div>
                  )}
                </div>
              </div>

              {/* Remarks & approvals */}
              <div style={{ borderTop: '1px solid var(--border-light)', paddingTop: '1rem', marginTop: '0.5rem' }}>
                <div className="form-group" style={{ marginBottom: '1.5rem' }}>
                  <label>Admissions Coordinator Remarks</label>
                  <textarea 
                    className="form-control" 
                    rows="3" 
                    placeholder="Enter discussion logs, remarks, or allotment clarifications..." 
                    value={remarks}
                    onChange={e => setRemarks(e.target.value)}
                    disabled={studentDetails.student.status === 'admitted' || studentDetails.student.status === 'cancelled'}
                  />
                </div>

                <div style={{ display: 'flex', gap: '1rem', justifyContent: 'flex-end' }}>
                  {studentDetails.student.status !== 'admitted' && studentDetails.student.status !== 'cancelled' && (
                    <>
                      <button 
                        onClick={handleCancel} 
                        className="btn btn-secondary" 
                        style={{ borderColor: 'var(--color-danger)', color: 'var(--color-danger)' }}
                      >
                        Cancel Admission
                      </button>
                      <button 
                        onClick={handleAdmit} 
                        className="btn btn-primary"
                      >
                        Admit Student
                      </button>
                    </>
                  )}

                  {studentDetails.student.status === 'admitted' && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
                      <div style={{ background: 'var(--color-success-bg)', border: '1px solid rgba(16, 185, 129, 0.2)', padding: '0.75rem 1rem', borderRadius: 'var(--radius-sm)', color: 'var(--color-success)', fontSize: '0.85rem' }}>
                        ✓ <strong>Admitted:</strong> This student has been admitted. Remarks: "{studentDetails.student.coordinator_remarks || 'N/A'}"
                      </div>
                      <button 
                        onClick={handleCancel} 
                        className="btn btn-secondary" 
                        style={{ padding: '0.5rem 1rem', color: 'var(--color-danger)', borderColor: 'var(--color-danger)' }}
                      >
                        Cancel Admission
                      </button>
                    </div>
                  )}

                  {studentDetails.student.status === 'cancelled' && (
                    <div style={{ background: 'var(--color-danger-bg)', border: '1px solid rgba(225, 29, 72, 0.2)', padding: '0.75rem 1rem', borderRadius: 'var(--radius-sm)', color: 'var(--color-danger)', fontSize: '0.85rem', width: '100%' }}>
                      ✕ <strong>Cancelled:</strong> Admission cancelled. Reason: "{studentDetails.student.coordinator_remarks || 'N/A'}"
                    </div>
                  )}
                </div>
              </div>

            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '400px', color: 'var(--text-secondary)' }}>
            <span style={{ fontSize: '3rem', marginBottom: '1rem' }}>🎓</span>
            <p>Select a student from the filter panel to review details and approve/cancel admission.</p>
          </div>
        )}
      </div>

      {/* Custom Modal overlay */}
      <CustomModal
        isOpen={modalState.isOpen}
        title={modalState.title}
        message={modalState.message}
        type={modalState.type}
        placeholder={modalState.placeholder}
        confirmText={modalState.confirmText}
        cancelText={modalState.cancelText}
        defaultValue={modalState.defaultValue}
        onConfirm={modalState.onConfirm}
        onCancel={modalState.onCancel}
      />
    </div>
  );
}
