import React, { useState, useEffect } from 'react';

export default function StudentPortal({ onShowToast }) {
  const [hallTicket, setHallTicket] = useState('');
  const [rank, setRank] = useState('');
  const [student, setStudent] = useState(null);
  const [customFields, setCustomFields] = useState([]);
  const [formValues, setFormValues] = useState({});
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);

  // Load config custom fields
  const loadConfig = async () => {
    try {
      const res = await fetch('/api/config');
      const data = await res.json();
      if (data.success) {
        setCustomFields(data.customFields);
      }
    } catch (err) {
      console.error('Error loading config:', err);
    }
  };

  useEffect(() => {
    loadConfig();
  }, []);

  const handleLogin = async (e) => {
    e.preventDefault();
    if (!hallTicket || !rank) return;
    setLoading(true);
    try {
      const res = await fetch('/api/auth/student-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hallTicket, rank })
      });
      const data = await res.json();
      if (data.success) {
        setStudent(data.student);
        onShowToast('Logged in successfully', 'success');
        
        // Load details for this student to see if they already submitted the form
        const detailsRes = await fetch(`/api/students/${data.student.id}`);
        const detailsData = await detailsRes.json();
        if (detailsData.success) {
          // Prepopulate form if they already filled it
          const valuesMap = {};
          detailsData.customValues.forEach(val => {
            valuesMap[val.field_id] = val.value;
          });
          setFormValues(valuesMap);
          if (detailsData.student.status !== 'imported') {
            setIsSubmitted(true);
          }
        }
      } else {
        onShowToast(data.message || 'Validation failed', 'danger');
      }
    } catch (err) {
      onShowToast('Connection error', 'danger');
    } finally {
      setLoading(false);
    }
  };

  const handleFieldChange = (fieldId, value) => {
    setFormValues(prev => ({
      ...prev,
      [fieldId]: value
    }));
  };

  const handleSubmitForm = async (e) => {
    e.preventDefault();
    // Validate required fields and custom validations
    for (const field of customFields) {
      const val = (formValues[field.id] || '').toString().trim();
      const isRequired = field.required === 1;

      if (isRequired && !val) {
        onShowToast(`Field "${field.label}" is required`, 'warning');
        return;
      }

      if (val) {
        let rules = {};
        try {
          rules = typeof field.options === 'string' ? JSON.parse(field.options || '{}') : (field.options || {});
        } catch (e) {}

        if (field.type === 'number') {
          if (isNaN(Number(val))) {
            onShowToast(`Field "${field.label}" must be a numeric value`, 'warning');
            return;
          }
          if (rules.validationType === 'digits') {
            if (val.length !== parseInt(rules.digitsCount)) {
              onShowToast(`Field "${field.label}" must be exactly ${rules.digitsCount} digits`, 'warning');
              return;
            }
          }
          if (rules.validationType === 'range') {
            const numVal = parseFloat(val);
            if (rules.minValue !== null && rules.minValue !== undefined && rules.minValue !== '' && numVal < parseFloat(rules.minValue)) {
              onShowToast(`Field "${field.label}" minimum value is ${rules.minValue}`, 'warning');
              return;
            }
            if (rules.maxValue !== null && rules.maxValue !== undefined && rules.maxValue !== '' && numVal > parseFloat(rules.maxValue)) {
              onShowToast(`Field "${field.label}" maximum value is ${rules.maxValue}`, 'warning');
              return;
            }
          }
        }

        if (field.type === 'text') {
          if (rules.validationType === 'email') {
            const emailRegex = /^\S+@\S+\.\S+$/;
            if (!emailRegex.test(val)) {
              onShowToast(`Field "${field.label}" must be a valid email address`, 'warning');
              return;
            }
          }
        }
      }
    }

    setLoading(true);
    try {
      // Map formValues into array of { fieldId, value }
      const customValues = Object.keys(formValues).map(fieldId => ({
        fieldId: parseInt(fieldId),
        value: formValues[fieldId]
      }));

      const res = await fetch(`/api/students/${student.id}/form`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ customValues })
      });
      const data = await res.json();
      if (data.success) {
        onShowToast('Form submitted successfully!', 'success');
        setIsSubmitted(true);
        // Refresh student status
        setStudent(prev => ({ ...prev, status: 'form_filled' }));
      } else {
        onShowToast(data.message || 'Submission failed', 'danger');
      }
    } catch (err) {
      onShowToast('Error submitting form', 'danger');
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    setStudent(null);
    setHallTicket('');
    setRank('');
    setFormValues({});
    setIsSubmitted(false);
  };

  if (!student) {
    return (
      <div style={{ maxWidth: '480px', margin: '3rem auto' }} className="card">
        <h2 style={{ textAlign: 'center', marginBottom: '1.5rem', fontWeight: 800 }}>Student Allotment Login</h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', textAlign: 'center', marginBottom: '2rem' }}>
          Please enter your Entrance Exam (EAPCET/ECET) Hall Ticket Number and Allotted Rank to validate and complete your admission form.
        </p>
        <form onSubmit={handleLogin}>
          <div className="form-group">
            <label>Hall Ticket Number</label>
            <input 
              type="text" 
              className="form-control" 
              placeholder="e.g. 550182010091" 
              value={hallTicket}
              onChange={e => setHallTicket(e.target.value)}
              required
            />
          </div>
          <div className="form-group" style={{ marginBottom: '2rem' }}>
            <label>Allotted Rank</label>
            <input 
              type="number" 
              className="form-control" 
              placeholder="e.g. 32619" 
              value={rank}
              onChange={e => setRank(e.target.value)}
              required
            />
          </div>
          <button 
            type="submit" 
            className="btn btn-primary" 
            style={{ width: '100%' }}
            disabled={loading}
          >
            {loading ? 'Validating...' : 'Log In & Fill Details'}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
      <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h2 style={{ fontWeight: 800 }}>Welcome, {student.name}</h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
            HT No: {student.hall_ticket} | Rank: {student.rank}
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <div style={{ textAlign: 'right' }}>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', display: 'block' }}>Status</span>
            <span className={`badge ${
              student.status === 'imported' ? 'badge-info' :
              student.status === 'form_filled' ? 'badge-warning' :
              student.status === 'certificates_verified' ? 'badge-warning' :
              student.status === 'fee_paid' ? 'badge-warning' :
              student.status === 'admitted' ? 'badge-success' : 'badge-danger'
            }`}>
              {student.status === 'imported' ? 'Form Pending' :
               student.status === 'form_filled' ? 'Form Submitted (Pending Verification)' :
               student.status === 'certificates_verified' ? 'Verification In Progress' :
               student.status === 'fee_paid' ? 'Fee Paid (Coordinator Approval Pending)' :
               student.status === 'admitted' ? 'Admitted' : 'Cancelled'}
            </span>
          </div>
          <button onClick={handleLogout} className="btn btn-secondary" style={{ padding: '0.5rem 1rem' }}>Logout</button>
        </div>
      </div>

      <div className="grid-3">
        <div className="card" style={{ gridColumn: 'span 1' }}>
          <h3 style={{ marginBottom: '1rem', borderBottom: '1px solid var(--border-light)', paddingBottom: '0.5rem' }}>Allotment Details</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', fontSize: '0.9rem' }}>
            <div>
              <span style={{ color: 'var(--text-secondary)', display: 'block', fontSize: '0.8rem' }}>Course / Branch</span>
              <strong style={{ fontSize: '1.1rem', color: 'var(--primary)' }}>{student.branch}</strong>
            </div>
            <div>
              <span style={{ color: 'var(--text-secondary)', display: 'block', fontSize: '0.8rem' }}>Counseling Phase</span>
              <strong>{student.phase_name}</strong>
            </div>
            <div>
              <span style={{ color: 'var(--text-secondary)', display: 'block', fontSize: '0.8rem' }}>Allotted Category</span>
              <strong>{student.allotted_category || 'N/A'}</strong>
            </div>
            <div>
              <span style={{ color: 'var(--text-secondary)', display: 'block', fontSize: '0.8rem' }}>Category / Subcategory</span>
              <span>{student.category_name} ({student.subcategory_name})</span>
            </div>
            <div>
              <span style={{ color: 'var(--text-secondary)', display: 'block', fontSize: '0.8rem' }}>Region / Caste</span>
              <span>{student.region} / {student.caste}</span>
            </div>
          </div>
        </div>

        <div className="card" style={{ gridColumn: 'span 2' }}>
          <h3 style={{ marginBottom: '1.5rem', borderBottom: '1px solid var(--border-light)', paddingBottom: '0.5rem' }}>
            {isSubmitted ? 'Your Submitted Details' : 'Complete Admission Details'}
          </h3>
          <form onSubmit={handleSubmitForm}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
              {customFields.map(field => {
                const isRequired = field.required === 1;
                const val = formValues[field.id] || '';
                
                return (
                  <div key={field.id} className="form-group">
                    <label>
                      {field.label} {isRequired && <span style={{ color: 'var(--color-danger)' }}>*</span>}
                    </label>
                    
                    {field.type === 'text' && (
                      <input 
                        type="text" 
                        className="form-control" 
                        value={val}
                        onChange={e => handleFieldChange(field.id, e.target.value)}
                        disabled={isSubmitted}
                        required={isRequired}
                      />
                    )}
                    
                    {field.type === 'number' && (
                      <input 
                        type="number" 
                        className="form-control" 
                        value={val}
                        onChange={e => handleFieldChange(field.id, e.target.value)}
                        disabled={isSubmitted}
                        required={isRequired}
                      />
                    )}
                    
                    {field.type === 'select' && (
                      <select 
                        className="form-control" 
                        value={val}
                        onChange={e => handleFieldChange(field.id, e.target.value)}
                        disabled={isSubmitted}
                        required={isRequired}
                      >
                        <option value="">-- Select Option --</option>
                        {JSON.parse(field.options || '[]').map((opt, i) => (
                          <option key={i} value={opt}>{opt}</option>
                        ))}
                      </select>
                    )}

                    {field.type === 'checkbox' && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '0.25rem' }}>
                        <input 
                          type="checkbox" 
                          checked={val === 'true' || val === true}
                          onChange={e => handleFieldChange(field.id, e.target.checked)}
                          disabled={isSubmitted}
                          style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                        />
                        <span style={{ fontSize: '0.9rem' }}>I agree / confirm</span>
                      </div>
                    )}
                  </div>
                );
              })}
              
              {!isSubmitted ? (
                <div style={{ marginTop: '1rem', display: 'flex', justifyContent: 'flex-end' }}>
                  <button 
                    type="submit" 
                    className="btn btn-primary"
                    disabled={loading}
                  >
                    {loading ? 'Submitting...' : 'Submit Details'}
                  </button>
                </div>
              ) : (
                <div style={{ background: 'var(--color-success-bg)', border: '1px solid rgba(16, 185, 129, 0.2)', padding: '1rem', borderRadius: 'var(--radius-sm)', color: 'var(--color-success)', fontSize: '0.85rem' }}>
                  <strong>✓ Form Submitted:</strong> Your details are locked. Please report to the Office and Accounts desks at the college to complete your certificate verification and fee payment.
                </div>
              )}
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
