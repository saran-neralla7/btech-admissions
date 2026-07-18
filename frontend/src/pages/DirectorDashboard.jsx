import React, { useState, useEffect } from 'react';
import { LogoSpinner } from '../components/Modal';

export default function DirectorDashboard({ onShowToast, academicYearId }) {
  const [categories, setCategories] = useState([]);
  const [selectedCatId, setSelectedCatId] = useState('');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('summary');

  // Date Filter State
  const [filterDate, setFilterDate] = useState('');

  // Student Directory States
  const [directoryStudents, setDirectoryStudents] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [dirCategory, setDirCategory] = useState('');
  const [dirPhase, setDirPhase] = useState('');
  const [dirBranch, setDirBranch] = useState('');
  const [dirSearch, setDirSearch] = useState('');
  const [dirLoading, setDirLoading] = useState(false);
  const [dirPage, setDirPage] = useState(1);
  const dirItemsPerPage = 50;

  // Student Details Modal Inspection States
  const [detailsModalOpen, setDetailsModalOpen] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [studentDetails, setStudentDetails] = useState(null);

  const loadCategories = async () => {
    try {
      const res = await fetch('/api/config');
      const configData = await res.json();
      if (configData.success && configData.categories.length > 0) {
        setCategories(configData.categories);
        setSelectedCatId(configData.categories[0].id.toString());
        setDirCategory(configData.categories[0].id.toString());
        setDepartments(configData.departments || []);
      }
    } catch (err) {
      console.error(err);
      onShowToast('Failed to load categories', 'danger');
    }
  };

  const loadDashboardData = async () => {
    if (!selectedCatId) return;
    setLoading(true);
    try {
      let query = `/api/analytics/dashboard?categoryId=${selectedCatId}`;
      if (academicYearId) {
        query += `&academicYearId=${academicYearId}`;
      }
      const res = await fetch(query);
      const dbData = await res.json();
      if (dbData.success) {
        setData(dbData);
      } else {
        onShowToast(dbData.message || 'Error loading dashboard', 'danger');
      }
    } catch (err) {
      console.error(err);
      onShowToast('Network error loading analytics', 'danger');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCategories();
  }, []);

  useEffect(() => {
    loadDashboardData();
  }, [selectedCatId, academicYearId]);

  const fetchDirectoryStudents = async () => {
    if (!dirCategory) return;
    setDirLoading(true);
    try {
      let query = `/api/students?categoryId=${dirCategory}`;
      if (academicYearId) query += `&academicYearId=${academicYearId}`;
      if (dirBranch) query += `&branch=${dirBranch}`;
      if (dirPhase) query += `&phase=${encodeURIComponent(dirPhase)}`;
      if (dirSearch) query += `&search=${encodeURIComponent(dirSearch)}`;

      const res = await fetch(query);
      const data = await res.json();
      if (data.success) {
        setDirectoryStudents(data.students);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setDirLoading(false);
    }
  };

  const handleRowClick = async (student) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/students/${student.id}`);
      const data = await res.json();
      if (data.success) {
        setSelectedStudent(student);
        setStudentDetails(data);
        setDetailsModalOpen(true);
      }
    } catch (err) {
      console.error(err);
      onShowToast('Error loading candidate details', 'danger');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setDirPage(1);
    fetchDirectoryStudents();
  }, [dirCategory, dirBranch, dirPhase, dirSearch, academicYearId]);

  if (loading || !data) {
    return <LogoSpinner message="Calculating real-time admission matrices..." />;
  }

  const { indicators, branchSummary, castes, casteSummary, dailySummary, slides, dropouts, phaseSummary, reportedStudents } = data;

  // Compute Grand Totals for branchSummary
  const grandTotal = branchSummary.reduce(
    (acc, curr) => {
      acc.intake += curr.intake;
      acc.allotted += curr.allotted;
      acc.unfilled += curr.unfilled;
      acc.certOnly += curr.certOnly;
      acc.feeOnly += curr.feeOnly;
      acc.both += curr.both;
      acc.onlyReported += curr.onlyReported;
      acc.totalReported += curr.totalReported;
      acc.toBeReported += curr.toBeReported;
      acc.selfReportNotDone += curr.selfReportNotDone;
      acc.cancellation += curr.cancellation;
      acc.admitted += curr.admitted;
      return acc;
    },
    {
      branch: 'Grand Total',
      intake: 0,
      allotted: 0,
      unfilled: 0,
      certOnly: 0,
      feeOnly: 0,
      both: 0,
      onlyReported: 0,
      totalReported: 0,
      toBeReported: 0,
      selfReportNotDone: 0,
      cancellation: 0,
      admitted: 0
    }
  );

  // Compute Grand Totals for casteSummary
  const casteGrandTotal = { branch: 'Grand Total', total: 0 };
  castes.forEach(c => {
    casteGrandTotal[`${c}_M`] = 0;
    casteGrandTotal[`${c}_F`] = 0;
  });
  casteGrandTotal['SC_M'] = 0;
  casteGrandTotal['SC_F'] = 0;

  casteSummary.forEach(row => {
    castes.forEach(c => {
      casteGrandTotal[`${c}_M`] += row[`${c}_M`] || 0;
      casteGrandTotal[`${c}_F`] += row[`${c}_F`] || 0;
    });
    casteGrandTotal['SC_M'] += row['SC_M'] || 0;
    casteGrandTotal['SC_F'] += row['SC_F'] || 0;
    casteGrandTotal['total'] += row['total'] || 0;
  });

  // Formatting helper for IST Date Time (DD-MM-YYYY HH:mm)
  const formatDateTimeIST = (dateStr) => {
    if (!dateStr) return 'N/A';
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    const istOffset = 5.5 * 60 * 60 * 1000; // IST offset is UTC+5.5
    const istDate = new Date(d.getTime() + istOffset);
    const dd = String(istDate.getUTCDate()).padStart(2, '0');
    const mm = String(istDate.getUTCMonth() + 1).padStart(2, '0');
    const yyyy = istDate.getUTCFullYear();
    const hh = String(istDate.getUTCHours()).padStart(2, '0');
    const min = String(istDate.getUTCMinutes()).padStart(2, '0');
    return `${dd}-${mm}-${yyyy} ${hh}:${min}`;
  };

  const formatToDDMMYYYY = (dateStr) => {
    if (!dateStr) return '';
    if (/^\d{2}-\d{2}-\d{4}$/.test(dateStr)) return dateStr;
    const [yyyy, mm, dd] = dateStr.split('-');
    return `${dd}-${mm}-${yyyy}`;
  };

  // Date Filter calculations
  const activeFilterDate = filterDate ? formatToDDMMYYYY(filterDate) : '';
  const filteredStudents = reportedStudents ? reportedStudents.filter(s => s.paymentDate === activeFilterDate) : [];
  const dateFeesCollected = filteredStudents.reduce((acc, curr) => acc + (curr.amount || 0), 0);
  const dateCertsAudited = filteredStudents.filter(s => s.status === 'certificates_verified' || s.status === 'fee_paid' || s.status === 'admitted').length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
      {/* Category selector row */}
      <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h2 style={{ fontWeight: 800 }}>Analytics Workspace</h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>Live tracking of counseling seat allotments, verification flows, and tuition fee payments.</p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Counseling Category:</label>
          <select 
            className="form-control" 
            style={{ width: '180px' }}
            value={selectedCatId} 
            onChange={e => setSelectedCatId(e.target.value)}
          >
            {categories.map(c => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
          <button onClick={loadDashboardData} className="btn btn-secondary" style={{ padding: '0.65rem 1rem' }} disabled={loading}>
            Refresh
          </button>
        </div>
      </div>

      {/* Metrics Row */}
      <div className="metrics-row">
        <div className="metric-card">
          <div className="metric-icon" style={{ background: 'var(--color-info-bg)', color: 'var(--color-info)' }}>📝</div>
          <div className="metric-data">
            <span className="metric-val">{indicators.formFilled}</span>
            <span className="metric-label">Forms Completed</span>
          </div>
        </div>
        <div className="metric-card">
          <div className="metric-icon" style={{ background: 'var(--color-warning-bg)', color: 'var(--color-warning)' }}>💳</div>
          <div className="metric-data">
            <span className="metric-val">{indicators.feePaid}</span>
            <span className="metric-label">Fees Received</span>
          </div>
        </div>
        <div className="metric-card">
          <div className="metric-icon" style={{ background: 'var(--color-success-bg)', color: 'var(--color-success)' }}>✓</div>
          <div className="metric-data">
            <span className="metric-val">{indicators.certsSubmitted}</span>
            <span className="metric-label">Certs Audited</span>
          </div>
        </div>
        <div className="metric-card">
          <div className="metric-icon" style={{ background: 'linear-gradient(135deg, var(--primary), var(--secondary))', color: 'white' }}>🎓</div>
          <div className="metric-data">
            <span className="metric-val">{indicators.admitted}</span>
            <span className="metric-label" style={{ fontWeight: 'bold' }}>Total Admitted</span>
          </div>
        </div>
        <div className="metric-card">
          <div className="metric-icon" style={{ background: 'var(--color-success-bg)', color: 'var(--color-success)' }}>₹</div>
          <div className="metric-data">
            <span className="metric-val">₹{indicators.feesCollected.toLocaleString()}</span>
            <span className="metric-label">Fees Collected</span>
          </div>
        </div>
      </div>

      {/* Demographics Summary bar */}
      <div className="grid-3">
        <div className="card" style={{ gridColumn: 'span 2', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <h3 style={{ fontWeight: 800, fontSize: '1.1rem' }}>Gender Representation Ratio</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginTop: '0.5rem' }}>
            {indicators.gender.male === 0 && indicators.gender.female === 0 ? (
              <div style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>No student data available.</div>
            ) : (
              (() => {
                const total = indicators.gender.male + indicators.gender.female;
                const mPct = ((indicators.gender.male / total) * 100).toFixed(1);
                const fPct = ((indicators.gender.female / total) * 100).toFixed(1);
                return (
                  <div>
                    <div style={{ display: 'flex', height: '26px', borderRadius: '13px', overflow: 'hidden' }}>
                      <div style={{ width: `${mPct}%`, background: '#3b82f6', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.85rem', fontWeight: 'bold' }}>
                        Male ({mPct}%)
                      </div>
                      <div style={{ width: `${fPct}%`, background: '#f43f5e', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.85rem', fontWeight: 'bold' }}>
                        Female ({fPct}%)
                      </div>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '0.5rem' }}>
                      <span>Male Candidates: <strong>{indicators.gender.male}</strong></span>
                      <span>Female Candidates: <strong>{indicators.gender.female}</strong></span>
                    </div>
                  </div>
                );
              })()
            )}
          </div>
        </div>
        <div className="card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <h3 style={{ fontWeight: 800, fontSize: '1.1rem' }}>EWS Candidates</h3>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.75rem', marginTop: '0.25rem' }}>Economically Weaker Section allotments</p>
          </div>
          <div style={{ fontSize: '3rem', fontWeight: 800, color: 'var(--color-info)' }}>
            {indicators.ews}
          </div>
        </div>
      </div>

      {/* Tables Navigation Tabs */}
      <div className="tabs-container">
        <button className={`tab-link ${activeTab === 'summary' ? 'active' : ''}`} onClick={() => setActiveTab('summary')}>Intake Summary</button>
        <button className={`tab-link ${activeTab === 'caste' ? 'active' : ''}`} onClick={() => setActiveTab('caste')}>Category/Caste Summary</button>
        <button className={`tab-link ${activeTab === 'activity' ? 'active' : ''}`} onClick={() => setActiveTab('activity')}>Activity & Phases Log</button>
        <button className={`tab-link ${activeTab === 'directory' ? 'active' : ''}`} onClick={() => setActiveTab('directory')}>Student Directory</button>
      </div>

      {/* Tab Contents */}
      {activeTab === 'summary' && (
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Counseling Intake & Verification Matrix</h3>
          </div>
          <div className="table-wrap">
            <table className="table-custom">
              <thead>
                <tr>
                  <th>Branch</th>
                  <th>Total Intake</th>
                  <th>Allotted</th>
                  <th>Unfilled</th>
                  <th>Certs Only</th>
                  <th>Fee Only</th>
                  <th>Both (Cert+Fee)</th>
                  <th>Only Reported</th>
                  <th>Total Reported</th>
                  <th>To Be Reported</th>
                  <th>Self Report Not Done</th>
                  <th>Cancellations</th>
                  <th style={{ color: 'var(--primary)' }}>Final Admitted</th>
                </tr>
              </thead>
              <tbody>
                {branchSummary.map(row => (
                  <tr key={row.branch}>
                    <td style={{ fontWeight: 'bold' }}>{row.branch}</td>
                    <td>{row.intake}</td>
                    <td>{row.allotted}</td>
                    <td style={{ fontWeight: 'bold', color: row.unfilled > 0 ? 'var(--color-warning)' : 'inherit' }}>{row.unfilled}</td>
                    <td>{row.certOnly}</td>
                    <td>{row.feeOnly}</td>
                    <td>{row.both}</td>
                    <td>{row.onlyReported}</td>
                    <td style={{ fontWeight: 'bold' }}>{row.totalReported}</td>
                    <td>{row.toBeReported}</td>
                    <td style={{ color: row.selfReportNotDone > 0 ? 'var(--color-danger)' : 'inherit' }}>{row.selfReportNotDone}</td>
                    <td style={{ color: 'var(--color-danger)' }}>{row.cancellation}</td>
                    <td style={{ fontWeight: 'bold', color: 'var(--primary)' }}>{row.admitted}</td>
                  </tr>
                ))}
                {/* Grand Total Row */}
                <tr style={{ fontWeight: 'bold', background: '#f8fafc', borderTop: '2px solid var(--border-medium)' }}>
                  <td>{grandTotal.branch}</td>
                  <td>{grandTotal.intake}</td>
                  <td>{grandTotal.allotted}</td>
                  <td>{grandTotal.unfilled}</td>
                  <td>{grandTotal.certOnly}</td>
                  <td>{grandTotal.feeOnly}</td>
                  <td>{grandTotal.both}</td>
                  <td>{grandTotal.onlyReported}</td>
                  <td>{grandTotal.totalReported}</td>
                  <td>{grandTotal.toBeReported}</td>
                  <td>{grandTotal.selfReportNotDone}</td>
                  <td>{grandTotal.cancellation}</td>
                  <td style={{ color: 'var(--primary)' }}>{grandTotal.admitted}</td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Department-wise Flow Report (Slides & Dropouts) */}
          <div style={{ marginTop: '2.5rem', borderTop: '2px dashed var(--border-light)', paddingTop: '2rem' }}>
            <div style={{ marginBottom: '1.25rem' }}>
              <h3 style={{ margin: 0, fontWeight: 800, fontSize: '1.2rem', color: 'var(--text-main)' }}>📊 Department-wise Branch Flow (Slides & Dropouts) Report</h3>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', margin: '0.25rem 0 0 0' }}>
                Auditing net candidate transitions and cancellation flows across all active departments.
              </p>
            </div>
            <div className="table-wrap">
              <table className="table-custom">
                <thead>
                  <tr>
                    <th>Department</th>
                    <th>Current Allotted (Active)</th>
                    <th style={{ color: 'var(--primary)' }}>Slides In (Transferred In)</th>
                    <th style={{ color: 'var(--color-warning)' }}>Slides Out (Transferred Out)</th>
                    <th style={{ color: 'var(--color-danger)' }}>Dropouts / Cancellations</th>
                    <th>Net Flow Balance</th>
                  </tr>
                </thead>
                <tbody>
                  {branchSummary.map(row => {
                    const netChange = (row.slidesIn || 0) - (row.slidesOut || 0) - (row.cancellation || 0);
                    return (
                      <tr key={row.branch}>
                        <td style={{ fontWeight: 'bold' }}>{row.branch}</td>
                        <td>{row.allotted} Candidates</td>
                        <td style={{ color: 'var(--primary)', fontWeight: 'bold' }}>+{row.slidesIn || 0}</td>
                        <td style={{ color: 'var(--color-warning)', fontWeight: 'bold' }}>-{row.slidesOut || 0}</td>
                        <td style={{ color: 'var(--color-danger)', fontWeight: 'bold' }}>-{row.cancellation || 0}</td>
                        <td style={{ 
                          fontWeight: 'bold', 
                          color: netChange > 0 ? 'var(--color-success)' : netChange < 0 ? 'var(--color-danger)' : 'inherit' 
                        }}>
                          {netChange > 0 ? `+${netChange}` : netChange} Candidates
                        </td>
                      </tr>
                    );
                  })}
                  {/* Grand Totals */}
                  {(() => {
                    const totalAllotted = branchSummary.reduce((acc, curr) => acc + curr.allotted, 0);
                    const totalSlidesIn = branchSummary.reduce((acc, curr) => acc + (curr.slidesIn || 0), 0);
                    const totalSlidesOut = branchSummary.reduce((acc, curr) => acc + (curr.slidesOut || 0), 0);
                    const totalCancellations = branchSummary.reduce((acc, curr) => acc + curr.cancellation, 0);
                    const totalNet = totalSlidesIn - totalSlidesOut - totalCancellations;
                    return (
                      <tr style={{ fontWeight: 'bold', background: '#f8fafc', borderTop: '2px solid var(--border-medium)' }}>
                        <td>Grand Total</td>
                        <td>{totalAllotted} Candidates</td>
                        <td style={{ color: 'var(--primary)' }}>+{totalSlidesIn}</td>
                        <td style={{ color: 'var(--color-warning)' }}>-{totalSlidesOut}</td>
                        <td style={{ color: 'var(--color-danger)' }}>-{totalCancellations}</td>
                        <td style={{ color: totalNet > 0 ? 'var(--color-success)' : totalNet < 0 ? 'var(--color-danger)' : 'inherit' }}>
                          {totalNet > 0 ? `+${totalNet}` : totalNet} Candidates
                        </td>
                      </tr>
                    );
                  })()}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'caste' && (
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Caste Category Grid Representation</h3>
          </div>
          <div className="table-wrap">
            <table className="table-custom">
              <thead>
                <tr>
                  <th rowspan="2" style={{ borderBottom: '2px solid var(--border-medium)' }}>Branch</th>
                  {castes.map(c => (
                    <th colspan="2" key={c} style={{ textAlign: 'center', borderBottom: '1px solid var(--border-medium)' }}>{c}</th>
                  ))}
                  <th colspan="2" style={{ textAlign: 'center', borderBottom: '1px solid var(--border-medium)' }}>SC (Total)</th>
                  <th rowspan="2" style={{ borderBottom: '2px solid var(--border-medium)', textAlign: 'right' }}>Total</th>
                </tr>
                <tr>
                  {castes.map(c => (
                    <React.Fragment key={c}>
                      <th style={{ fontSize: '0.7rem', padding: '0.5rem', textAlign: 'center' }}>M</th>
                      <th style={{ fontSize: '0.7rem', padding: '0.5rem', textAlign: 'center' }}>F</th>
                    </React.Fragment>
                  ))}
                  <th style={{ fontSize: '0.7rem', padding: '0.5rem', textAlign: 'center' }}>M</th>
                  <th style={{ fontSize: '0.7rem', padding: '0.5rem', textAlign: 'center' }}>F</th>
                </tr>
              </thead>
              <tbody>
                {casteSummary.map(row => (
                  <tr key={row.branch}>
                    <td style={{ fontWeight: 'bold' }}>{row.branch}</td>
                    {castes.map(c => (
                      <React.Fragment key={c}>
                        <td style={{ textAlign: 'center' }}>{row[`${c}_M`] || 0}</td>
                        <td style={{ textAlign: 'center' }}>{row[`${c}_F`] || 0}</td>
                      </React.Fragment>
                    ))}
                    <td style={{ textAlign: 'center', background: 'rgba(0,0,0,0.01)' }}>{row['SC_M'] || 0}</td>
                    <td style={{ textAlign: 'center', background: 'rgba(0,0,0,0.01)' }}>{row['SC_F'] || 0}</td>
                    <td style={{ fontWeight: 'bold', textAlign: 'right' }}>{row.total}</td>
                  </tr>
                ))}
                {/* Caste Grand Totals */}
                <tr style={{ fontWeight: 'bold', background: '#f8fafc', borderTop: '2px solid var(--border-medium)' }}>
                  <td>{casteGrandTotal.branch}</td>
                  {castes.map(c => (
                    <React.Fragment key={c}>
                      <td style={{ textAlign: 'center' }}>{casteGrandTotal[`${c}_M`]}</td>
                      <td style={{ textAlign: 'center' }}>{casteGrandTotal[`${c}_F`]}</td>
                    </React.Fragment>
                  ))}
                  <td style={{ textAlign: 'center' }}>{casteGrandTotal['SC_M']}</td>
                  <td style={{ textAlign: 'center' }}>{casteGrandTotal['SC_F']}</td>
                  <td style={{ textAlign: 'right' }}>{casteGrandTotal.total}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'activity' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
          
          {/* Phase-wise Counseling Statistics Card */}
          <div className="card">
            <h3 style={{ marginBottom: '1.25rem', fontWeight: 800 }}>Phase-wise Statistics Log</h3>
            <div className="table-wrap">
              <table className="table-custom">
                <thead>
                  <tr>
                    <th>Counseling Phase</th>
                    <th>Allotted Seats</th>
                    <th>Reported Candidates</th>
                    <th style={{ color: 'var(--primary)' }}>Final Admitted</th>
                    <th style={{ color: 'var(--color-danger)' }}>Cancellations / Dropouts</th>
                  </tr>
                </thead>
                <tbody>
                  {phaseSummary && phaseSummary.length === 0 ? (
                    <tr>
                      <td colspan="5" style={{ textAlign: 'center', color: 'var(--text-secondary)' }}>No phase statistics available for this academic year.</td>
                    </tr>
                  ) : (
                    phaseSummary && phaseSummary.map(ph => (
                      <tr key={ph.phase}>
                        <td style={{ fontWeight: 'bold' }}>{ph.phase}</td>
                        <td>{ph.allotted}</td>
                        <td>{ph.reported}</td>
                        <td style={{ fontWeight: 'bold', color: 'var(--primary)' }}>{ph.admitted}</td>
                        <td style={{ color: 'var(--color-danger)', fontWeight: 'bold' }}>{ph.cancelled}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Daily summaries log with Date Picker */}
          <div className="card">
            <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', borderBottom: '1px solid var(--border-light)', paddingBottom: '1rem', marginBottom: '1.25rem' }}>
              <h3 style={{ margin: 0, fontWeight: 800 }}>Daily Enrollment & Payments Log</h3>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <label style={{ fontSize: '0.8rem', fontWeight: 'bold', color: 'var(--text-secondary)' }}>Audit Date:</label>
                <input 
                  type="date" 
                  className="form-control" 
                  style={{ width: '160px', padding: '0.35rem 0.5rem', fontSize: '0.8rem', height: 'auto' }} 
                  value={filterDate}
                  onChange={e => setFilterDate(e.target.value)}
                />
                {filterDate && (
                  <button className="btn btn-secondary" style={{ padding: '0.35rem 0.75rem', fontSize: '0.8rem' }} onClick={() => setFilterDate('')}>
                    Clear
                  </button>
                )}
              </div>
            </div>

            <div className="table-wrap">
              <table className="table-custom">
                <thead>
                  <tr>
                    <th>Date (Click row to audit)</th>
                    <th>Reported Candidates Count</th>
                    <th>Tuition Fees Logged</th>
                  </tr>
                </thead>
                <tbody>
                  {dailySummary.length === 0 ? (
                    <tr>
                      <td colspan="3" style={{ textAlign: 'center', color: 'var(--text-secondary)' }}>No daily logs recorded.</td>
                    </tr>
                  ) : (
                    dailySummary.map(day => (
                      <tr 
                        key={day.date} 
                        style={{ cursor: 'pointer', background: filterDate === day.date ? 'rgba(79, 70, 229, 0.05)' : '' }} 
                        onClick={() => setFilterDate(day.date)}
                      >
                        <td style={{ fontWeight: 'bold', color: 'var(--primary)' }}>📅 {day.date}</td>
                        <td>{day.count}</td>
                        <td style={{ fontWeight: 'bold', color: 'var(--color-success)' }}>₹{day.amount.toLocaleString()}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Date Audit Detail Drawer */}
            {filterDate && (
              <div className="card" style={{ marginTop: '2rem', border: '1px solid var(--primary)', background: '#f8fafc' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '1rem' }}>
                  <div>
                    <h4 style={{ fontWeight: 800, color: 'var(--primary)' }}>Admissions Audit Detail: {filterDate}</h4>
                    <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Live audit ledger of candidate verification stages and payments on this date.</p>
                  </div>
                  <div style={{ display: 'flex', gap: '1.5rem', fontSize: '0.85rem' }}>
                    <div>Fees Logged: <strong style={{ color: 'var(--color-success)' }}>₹{dateFeesCollected.toLocaleString()}</strong></div>
                    <div>Certs Audited: <strong>{dateCertsAudited} Candidates</strong></div>
                  </div>
                </div>

                <div className="table-wrap" style={{ background: 'white' }}>
                  <table className="table-custom">
                    <thead>
                      <tr>
                        <th>Hall Ticket</th>
                        <th>Name</th>
                        <th>Branch</th>
                        <th>Caste</th>
                        <th>Quota</th>
                        <th>Amount Paid</th>
                        <th>Receipt Number</th>
                        <th>Certs Audited</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredStudents.length === 0 ? (
                        <tr>
                          <td colspan="8" style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '2rem' }}>
                            No detailed candidate transaction recorded on {filterDate}.
                          </td>
                        </tr>
                      ) : (
                        filteredStudents.map(s => (
                          <tr key={s.hallTicket}>
                            <td style={{ fontSize: '0.8rem', fontWeight: 'bold' }}>{s.hallTicket}</td>
                            <td>{s.name}</td>
                            <td>{s.branch}</td>
                            <td>{s.caste}</td>
                            <td style={{ fontSize: '0.8rem' }}>{s.quota}</td>
                            <td style={{ fontWeight: 'bold' }}>₹{s.amount.toLocaleString()}</td>
                            <td style={{ fontSize: '0.8rem' }}>{s.receiptNumber}</td>
                            <td>
                              {s.status === 'certificates_verified' || s.status === 'fee_paid' || s.status === 'admitted' ? (
                                <span className="badge badge-success" style={{ fontSize: '0.65rem' }}>✓ Audited</span>
                              ) : (
                                <span className="badge badge-danger" style={{ fontSize: '0.65rem' }}>Pending</span>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          <div className="grid-2">
            {/* Branch sliding log */}
            <div className="card">
              <h3 style={{ marginBottom: '1.25rem', fontWeight: 800 }}>Branch Sliding Transfers Log</h3>
              <div className="table-wrap" style={{ maxHeight: '300px' }}>
                <table className="table-custom">
                  <thead>
                    <tr>
                      <th>Hall Ticket</th>
                      <th>Candidate Name</th>
                      <th>Slide Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    {slides.length === 0 ? (
                      <tr>
                        <td colspan="3" style={{ textAlign: 'center', color: 'var(--text-secondary)' }}>No branch slides recorded.</td>
                      </tr>
                    ) : (
                      slides.map(s => (
                        <tr key={s.id}>
                          <td style={{ fontSize: '0.8rem' }}>{s.hall_ticket}</td>
                           <td>
                             <strong>{s.student_name}</strong>
                             <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>{formatDateTimeIST(s.created_at)}</div>
                           </td>
                          <td style={{ fontSize: '0.8rem' }}>
                            <span className="badge badge-info" style={{ textTransform: 'none' }}>{s.from_branch}</span>
                            &nbsp;➔&nbsp;
                            <span className="badge badge-success" style={{ textTransform: 'none' }}>{s.to_branch}</span>
                            <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
                              ({s.from_phase} ➔ {s.to_phase})
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Dropouts log */}
            <div className="card">
              <h3 style={{ marginBottom: '1.25rem', fontWeight: 800 }}>Dropouts & Cancellations Log</h3>
              <div className="table-wrap" style={{ maxHeight: '300px' }}>
                <table className="table-custom">
                  <thead>
                    <tr>
                      <th>Hall Ticket</th>
                      <th>Student</th>
                      <th>Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dropouts.length === 0 ? (
                      <tr>
                        <td colspan="3" style={{ textAlign: 'center', color: 'var(--text-secondary)' }}>No cancellations logged.</td>
                      </tr>
                    ) : (
                      dropouts.map(d => (
                        <tr key={d.id}>
                          <td style={{ fontSize: '0.8rem' }}>{d.hallTicket}</td>
                          <td>
                            <strong>{d.name}</strong>
                            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Rank: {d.rank} | {d.branch}</div>
                          </td>
                          <td style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', whiteSpace: 'normal', minWidth: '150px' }}>
                            {d.remarks}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {!dirLoading && activeTab === 'directory' && (
        <div className="card">
          <div className="card-header" style={{ marginBottom: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <h3 style={{ margin: 0, fontWeight: 800 }}>Student Directory & Login Ledger</h3>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', margin: 0 }}>
              Audit all allotted students and view their portal credentials (Hall Ticket as login ID, Rank as passcode) for troubleshooting.
            </p>
            
            {/* Filter Row */}
            <div className="grid-4" style={{ gap: '1rem', marginTop: '0.5rem' }}>
              <div className="form-group" style={{ margin: 0 }}>
                <label style={{ fontSize: '0.75rem', fontWeight: 'bold' }}>Category</label>
                <select className="form-control" style={{ padding: '0.5rem 0.75rem', fontSize: '0.85rem' }} value={dirCategory} onChange={e => { setDirCategory(e.target.value); setDirPhase(''); }}>
                  {categories.map(c => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>

              <div className="form-group" style={{ margin: 0 }}>
                <label style={{ fontSize: '0.75rem', fontWeight: 'bold' }}>Phase</label>
                <select className="form-control" style={{ padding: '0.5rem 0.75rem', fontSize: '0.85rem' }} value={dirPhase} onChange={e => setDirPhase(e.target.value)}>
                  <option value="">All Phases</option>
                  {categories.find(c => c.id.toString() === dirCategory)?.phases.map(p => (
                    <option key={p.id} value={p.name}>{p.name}</option>
                  ))}
                </select>
              </div>

              <div className="form-group" style={{ margin: 0 }}>
                <label style={{ fontSize: '0.75rem', fontWeight: 'bold' }}>Branch</label>
                <select className="form-control" style={{ padding: '0.5rem 0.75rem', fontSize: '0.85rem' }} value={dirBranch} onChange={e => setDirBranch(e.target.value)}>
                  <option value="">All Branches</option>
                  {departments.map(d => (
                    <option key={d.id} value={d.short_name}>{d.short_name}</option>
                  ))}
                </select>
              </div>

              <div className="form-group" style={{ margin: 0 }}>
                <label style={{ fontSize: '0.75rem', fontWeight: 'bold' }}>Search Student</label>
                <input 
                  type="text" 
                  className="form-control" 
                  style={{ padding: '0.5rem 0.75rem', fontSize: '0.85rem' }} 
                  placeholder="Name, HT, Rank..." 
                  value={dirSearch} 
                  onChange={e => setDirSearch(e.target.value)} 
                />
              </div>
            </div>
          </div>

          {/* Top horizontal scrollbar syncing with table */}
          <div 
            className="top-scroll-wrapper" 
            style={{ overflowX: 'auto', overflowY: 'hidden', height: '12px', width: '100%', marginBottom: '0.25rem' }}
            onScroll={(e) => {
              const target = e.target;
              const mainScroll = document.getElementById('director-dir-table-wrap');
              if (mainScroll && mainScroll.scrollLeft !== target.scrollLeft) {
                mainScroll.scrollLeft = target.scrollLeft;
              }
            }}
          >
            <div style={{ width: '1200px', height: '1px' }}></div>
          </div>

          <div 
            id="director-dir-table-wrap"
            className="table-wrap"
            style={{ overflowX: 'auto', maxHeight: '550px', overflowY: 'auto' }}
            onScroll={(e) => {
              const target = e.target;
              const topScroll = document.querySelector('.top-scroll-wrapper');
              if (topScroll && topScroll.scrollLeft !== target.scrollLeft) {
                topScroll.scrollLeft = target.scrollLeft;
              }
            }}
          >
            <table className="table-custom" style={{ minWidth: '1200px', width: '100%', borderCollapse: 'separate', borderSpacing: 0 }}>
              <thead>
                <tr>
                  <th style={{ position: 'sticky', top: 0, left: 0, background: '#f1f5f9', zIndex: 12, borderBottom: '2px solid var(--border-medium)' }}>Hall Ticket (Login ID)</th>
                  <th style={{ position: 'sticky', top: 0, background: '#f1f5f9', zIndex: 10, borderBottom: '2px solid var(--border-medium)' }}>Rank (Login Password)</th>
                  <th style={{ position: 'sticky', top: 0, background: '#f1f5f9', zIndex: 10, borderBottom: '2px solid var(--border-medium)' }}>Student Name</th>
                  <th style={{ position: 'sticky', top: 0, background: '#f1f5f9', zIndex: 10, borderBottom: '2px solid var(--border-medium)' }}>Branch</th>
                  <th style={{ position: 'sticky', top: 0, background: '#f1f5f9', zIndex: 10, borderBottom: '2px solid var(--border-medium)' }}>Quota</th>
                  <th style={{ position: 'sticky', top: 0, background: '#f1f5f9', zIndex: 10, borderBottom: '2px solid var(--border-medium)' }}>Phase</th>
                  <th style={{ position: 'sticky', top: 0, background: '#f1f5f9', zIndex: 10, borderBottom: '2px solid var(--border-medium)' }}>Details</th>
                  <th style={{ position: 'sticky', top: 0, background: '#f1f5f9', zIndex: 10, borderBottom: '2px solid var(--border-medium)' }}>Status</th>
                </tr>
              </thead>
              <tbody>
                {dirLoading ? (
                  <tr>
                    <td colSpan="8" style={{ textAlign: 'center', padding: '2rem' }}>Loading directory records...</td>
                  </tr>
                ) : directoryStudents.length === 0 ? (
                  <tr>
                    <td colSpan="8" style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-secondary)' }}>No candidates found matching the filters.</td>
                  </tr>
                ) : (
                  directoryStudents.slice((dirPage - 1) * dirItemsPerPage, dirPage * dirItemsPerPage).map(s => (
                    <tr key={s.id} onClick={() => handleRowClick(s)} style={{ cursor: 'pointer' }} className="row-hover">
                      <td style={{ position: 'sticky', left: 0, background: 'white', zIndex: 9, fontWeight: 'bold', color: 'var(--primary)', fontSize: '0.85rem', borderRight: '1px solid var(--border-light)' }}>
                        {s.hall_ticket}
                      </td>
                      <td style={{ fontWeight: 'bold', fontSize: '0.85rem' }}>{s.rank}</td>
                      <td><strong>{s.name}</strong></td>
                      <td><span className="badge badge-info">{s.branch}</span></td>
                      <td style={{ fontSize: '0.8rem' }}>{s.subcategory_name}</td>
                      <td>{s.phase_name}</td>
                      <td style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>{s.gender} | {s.caste} | {s.region}</td>
                      <td>
                        <span className={`badge ${
                          s.status === 'imported' ? 'badge-info' :
                          s.status === 'form_filled' ? 'badge-warning' :
                          s.status === 'certificates_verified' ? 'badge-info' :
                          s.status === 'certificates_not_submitted' ? 'badge-danger' :
                          s.status === 'fee_paid' ? 'badge-info' :
                          s.status === 'fee_not_paid' ? 'badge-danger' :
                          s.status === 'admitted' ? 'badge-success' : 'badge-danger'
                        }`} style={{ fontSize: '0.65rem' }}>
                          {s.status === 'imported' ? 'Pending Login' :
                           s.status === 'form_filled' ? 'Form Done' :
                           s.status === 'certificates_verified' ? 'Verified' :
                           s.status === 'certificates_not_submitted' ? 'Certificates Not Submitted' :
                           s.status === 'fee_paid' ? 'Paid' :
                           s.status === 'fee_not_paid' ? 'Fee Not Paid' :
                           s.status === 'admitted' ? 'Admitted' : 'Cancelled'}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Directory Pagination Footer */}
          {!dirLoading && directoryStudents.length > 0 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '1.25rem', padding: '0.5rem 1rem', borderTop: '1px solid var(--border-light)' }}>
              <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                Showing {((dirPage - 1) * dirItemsPerPage) + 1} to {Math.min(dirPage * dirItemsPerPage, directoryStudents.length)} of {directoryStudents.length} candidates
              </span>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button 
                  type="button"
                  className="btn" 
                  style={{ padding: '0.35rem 0.75rem', border: '1px solid var(--border-medium)', background: 'white', fontSize: '0.8rem' }}
                  disabled={dirPage === 1}
                  onClick={() => setDirPage(prev => prev - 1)}
                >
                  Previous
                </button>
                <button 
                  type="button"
                  className="btn" 
                  style={{ padding: '0.35rem 0.75rem', border: '1px solid var(--border-medium)', background: 'white', fontSize: '0.8rem' }}
                  disabled={dirPage * dirItemsPerPage >= directoryStudents.length}
                  onClick={() => setDirPage(prev => prev + 1)}
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Student Details Inspection Modal */}
      {detailsModalOpen && selectedStudent && studentDetails && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0,0,0,0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '1rem'
        }}>
          <div className="card" style={{
            width: '100%',
            maxWidth: '800px',
            maxHeight: '90vh',
            overflowY: 'auto',
            background: 'white',
            borderRadius: 'var(--radius-md)',
            boxShadow: 'var(--shadow-lg)',
            padding: '2rem',
            position: 'relative',
            margin: 0
          }}>
            {/* Close Button */}
            <button 
              style={{
                position: 'absolute',
                top: '1.25rem',
                right: '1.25rem',
                background: 'none',
                border: 'none',
                fontSize: '1.5rem',
                cursor: 'pointer',
                color: 'var(--text-secondary)'
              }}
              onClick={() => setDetailsModalOpen(false)}
            >
              ✕
            </button>

            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border-light)', paddingBottom: '1rem', marginBottom: '1.5rem' }}>
              <div>
                <h3 style={{ fontWeight: 800, margin: 0 }}>Review Admission: {studentDetails.student.name}</h3>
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
                <h4 style={{ marginBottom: '0.75rem', fontWeight: 'bold', fontSize: '0.9rem' }}>Allotment Profile</h4>
                <div className="grid-3" style={{ fontSize: '0.85rem', background: '#f8fafc', padding: '1rem', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-light)', gap: '1rem' }}>
                  <div>Hall Ticket: <strong>{studentDetails.student.hall_ticket}</strong></div>
                  <div>Gender: <strong>{studentDetails.student.gender}</strong></div>
                  <div>Caste Category: <strong>{studentDetails.student.caste}</strong></div>
                  <div>Region: <strong>{studentDetails.student.region}</strong></div>
                  <div>Allotment Phase: <strong>{studentDetails.student.phase_name}</strong></div>
                  <div>Type: <strong>{studentDetails.student.category_name} ({studentDetails.student.subcategory_name})</strong></div>
                </div>
              </div>

              {/* Dynamic custom form fields */}
              <div>
                <h4 style={{ marginBottom: '0.75rem', fontWeight: 'bold', fontSize: '0.9rem' }}>Submitted Candidate Details</h4>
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
              <div className="grid-2" style={{ gap: '1.25rem' }}>
                {/* Certificates verification */}
                <div style={{ background: '#f8fafc', padding: '1rem', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-light)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                    <h4 style={{ margin: 0, fontWeight: 'bold', fontSize: '0.9rem' }}>Office Verification</h4>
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
                    <h4 style={{ margin: 0, fontWeight: 'bold', fontSize: '0.9rem' }}>Accounts Payment</h4>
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

              {/* Remarks */}
              {studentDetails.student.coordinator_remarks && (
                <div style={{ borderTop: '1px solid var(--border-light)', paddingTop: '1rem' }}>
                  <h4 style={{ marginBottom: '0.5rem', fontWeight: 'bold', fontSize: '0.9rem' }}>Coordinator Remarks</h4>
                  <p style={{ fontSize: '0.85rem', background: '#f8fafc', padding: '0.75rem 1rem', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-light)', margin: 0 }}>
                    {studentDetails.student.coordinator_remarks}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
