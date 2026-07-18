import React, { useState, useEffect } from 'react';

export default function AccountsPortal({ onShowToast, academicYearId }) {
  const [search, setSearch] = useState('');
  const [students, setStudents] = useState([]);
  const [selectedStudent, setSelectedStudent] = useState(null);
  
  // Payment Form State
  const [isPaid, setIsPaid] = useState(false);
  const [amount, setAmount] = useState('');
  const [receiptNumber, setReceiptNumber] = useState('');
  const [paymentDate, setPaymentDate] = useState('');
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
          // Waiting candidates: certificates audited/verified or fee not paid
          const waiting = data.students.filter(s => s.status === 'certificates_verified' || s.status === 'fee_not_paid');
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
        const payment = data.payment;
        setIsPaid(payment.status === 'paid');
        setAmount(payment.amount || '');
        setReceiptNumber(payment.receipt_number || '');
        
        // Default to current date if payment_date doesn't exist
        if (payment.payment_date) {
          setPaymentDate(payment.payment_date);
        } else {
          const today = new Date();
          const day = ("0" + today.getDate()).slice(-2);
          const month = ("0" + (today.getMonth() + 1)).slice(-2);
          const year = today.getFullYear();
          setPaymentDate(`${day}-${month}-${year}`);
        }
      }
    } catch (err) {
      console.error(err);
      onShowToast('Error loading student details', 'danger');
    } finally {
      setLoading(false);
    }
  };

  const handleSavePayment = async (e) => {
    e.preventDefault();
    if (isPaid && (!amount || !receiptNumber || !paymentDate)) {
      onShowToast('Please fill all payment details', 'warning');
      return;
    }

    const formatToDDMMYYYY = (dateStr) => {
      if (!dateStr) return '';
      if (/^\d{2}-\d{2}-\d{4}$/.test(dateStr)) return dateStr;
      const [yyyy, mm, dd] = dateStr.split('-');
      return `${dd}-${mm}-${yyyy}`;
    };

    setLoading(true);
    try {
      const res = await fetch(`/api/students/${selectedStudent.id}/accounts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          paid: isPaid,
          amount: isPaid ? parseFloat(amount) : 0,
          receiptNumber: isPaid ? receiptNumber : '',
          paymentDate: isPaid ? formatToDDMMYYYY(paymentDate) : ''
        })
      });
      const data = await res.json();
      if (data.success) {
        onShowToast('Fee details saved successfully', 'success');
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
      onShowToast('Error saving details', 'danger');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid-3">
      {/* Left Search column */}
      <div className="card" style={{ gridColumn: 'span 1', height: 'fit-content' }}>
        <h3 style={{ marginBottom: '1rem', fontWeight: 800 }}>Accounts Desk</h3>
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
              {showOnlyWaiting ? 'No candidates waiting for fee payment.' : search ? 'No student found' : 'Enter search terms...'}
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

      {/* Right Details payment form */}
      <div className="card" style={{ gridColumn: 'span 2' }}>
        {selectedStudent ? (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border-light)', paddingBottom: '1rem', marginBottom: '1.5rem' }}>
              <div>
                <h3 style={{ fontWeight: 800 }}>Manage Fee Details: {selectedStudent.name}</h3>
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

            <form onSubmit={handleSavePayment}>
              {/* Payment Toggle Segment */}
              <div style={{ background: 'white', border: '1px solid var(--border-light)', borderRadius: 'var(--radius-md)', padding: '1.5rem', marginBottom: '1.5rem', boxShadow: 'var(--shadow-sm)' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  <label style={{ fontWeight: 'bold', fontSize: '0.85rem' }}>Payment Status</label>
                  <div style={{ display: 'flex', border: '1px solid var(--border-medium)', borderRadius: '8px', overflow: 'hidden', background: '#f8fafc', padding: '3px', width: '100%' }}>
                    <button
                      type="button"
                      onClick={() => setIsPaid(true)}
                      style={{
                        flex: 1,
                        border: 'none',
                        background: isPaid ? 'var(--color-success)' : 'transparent',
                        color: isPaid ? 'white' : 'var(--text-main)',
                        fontSize: '0.85rem',
                        fontWeight: 'bold',
                        padding: '0.6rem 1.25rem',
                        borderRadius: '6px',
                        cursor: 'pointer',
                        transition: 'all 0.2s',
                        textAlign: 'center'
                      }}
                    >
                      ✓ Fee PAID
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsPaid(false)}
                      style={{
                        flex: 1,
                        border: 'none',
                        background: !isPaid ? 'var(--color-danger)' : 'transparent',
                        color: !isPaid ? 'white' : 'var(--text-main)',
                        fontSize: '0.85rem',
                        fontWeight: 'bold',
                        padding: '0.6rem 1.25rem',
                        borderRadius: '6px',
                        cursor: 'pointer',
                        transition: 'all 0.2s',
                        textAlign: 'center'
                      }}
                    >
                      ✗ FEE NOT PAID
                    </button>
                  </div>
                  <p style={{ color: 'var(--text-secondary)', fontSize: '0.75rem', margin: '0.25rem 0 0 0' }}>
                    {isPaid 
                      ? 'Tuition fee records will be saved. Student moves to coordinator desk.' 
                      : 'Student fee status will be set to "Fee Not Paid".'
                    }
                  </p>
                </div>
              </div>

              {isPaid && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', animation: 'scaleIn 0.2s ease-out' }}>
                  <div className="form-group">
                    <label>Fees Paid Amount (₹) *</label>
                    <input 
                      type="number" 
                      className="form-control" 
                      placeholder="e.g. 5000" 
                      value={amount}
                      onChange={e => setAmount(e.target.value)}
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label>Manual Receipt Number *</label>
                    <input 
                      type="text" 
                      className="form-control" 
                      placeholder="e.g. REC-9876" 
                      value={receiptNumber}
                      onChange={e => setReceiptNumber(e.target.value)}
                      required
                    />
                  </div>

                  <div className="form-group" style={{ marginBottom: '2rem' }}>
                    <label>Date of Payment *</label>
                    <input 
                      type="text" 
                      className="form-control" 
                      placeholder="DD-MM-YYYY" 
                      value={paymentDate}
                      onChange={e => setPaymentDate(e.target.value)}
                      required
                    />
                  </div>
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button type="submit" className="btn btn-primary" disabled={loading}>
                  {loading ? 'Saving details...' : 'Save Payment Details'}
                </button>
              </div>
            </form>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifycenter: 'center', height: '400px', color: 'var(--text-secondary)' }}>
            <span style={{ fontSize: '3rem', marginBottom: '1rem' }}>💳</span>
            <p>Select a student from the search panel to log their tuition fee payments.</p>
          </div>
        )}
      </div>
    </div>
  );
}
