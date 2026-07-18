import React, { useState, useEffect } from 'react';
import DirectorDashboard from './DirectorDashboard';
import { CustomModal, LogoSpinner } from '../components/Modal';

// Reusable custom dropdown component (Platform-independent & not browser type)
function CustomSelect({ value, onChange, options, label }) {
  const [isOpen, setIsOpen] = useState(false);
  const selected = options.find(o => o.value === value);

  return (
    <div className="form-group" style={{ position: 'relative' }}>
      <label>{label}</label>
      <div 
        className="form-control" 
        style={{ cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#f8fafc', position: 'relative' }}
        onClick={() => setIsOpen(!isOpen)}
      >
        <span>{selected ? selected.label : 'Select Option'}</span>
        <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>▼</span>
      </div>
      {isOpen && (
        <div style={{ 
          position: 'absolute', 
          top: '105%', 
          left: 0, 
          right: 0, 
          background: 'white', 
          border: '1px solid var(--border-medium)', 
          borderRadius: 'var(--radius-sm)', 
          zIndex: 1000, 
          boxShadow: 'var(--shadow-md)',
          maxHeight: '220px',
          overflowY: 'auto'
        }}>
          {options.map(opt => (
            <div 
              key={opt.value}
              style={{ 
                padding: '0.75rem 1rem', 
                cursor: 'pointer', 
                background: value === opt.value ? 'rgba(79, 70, 229, 0.05)' : 'white',
                fontWeight: value === opt.value ? 'bold' : 'normal'
              }}
              onClick={() => {
                onChange(opt.value);
                setIsOpen(false);
              }}
              onMouseEnter={(e) => e.target.style.background = '#f1f5f9'}
              onMouseLeave={(e) => e.target.style.background = value === opt.value ? 'rgba(79, 70, 229, 0.05)' : 'white'}
            >
              {opt.label}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function AdminPanel({ onShowToast, academicYearId, onReloadConfig }) {
  const [config, setConfig] = useState({ categories: [], certificates: [], customFields: [], academicYears: [], departments: [] });
  const [activeTab, setActiveTab] = useState('import');
  const [loading, setLoading] = useState(false);

  // Custom Modal State
  const [modalState, setModalState] = useState({
    isOpen: false,
    title: '',
    message: '',
    type: 'confirm',
    confirmText: 'Confirm',
    cancelText: 'Cancel',
    onConfirm: null,
    onCancel: null
  });

  // Import State
  const [importCat, setImportCat] = useState('');
  const [importSubcat, setImportSubcat] = useState('');
  const [importPhase, setImportPhase] = useState('');
  const [importFile, setImportFile] = useState(null);
  const [importResult, setImportResult] = useState(null);

  // Category State
  const [newCatName, setNewCatName] = useState('');
  const [newSubcatName, setNewSubcatName] = useState('');
  const [selectedCatId, setSelectedCatId] = useState('');
  const [newPhaseName, setNewPhaseName] = useState('');

  // Custom Field State
  const [fieldLabel, setFieldLabel] = useState('');
  const [fieldType, setFileType] = useState('text');
  const [fieldOptions, setFieldOptions] = useState('');
  const [fieldRequired, setFieldRequired] = useState(false);
  const [editingField, setEditingField] = useState(null); // Field being edited

  // Dynamic Validations State
  const [valType, setValType] = useState('none'); // none, digits, range, email
  const [digitsCount, setDigitsCount] = useState('');
  const [minValue, setMinValue] = useState('');
  const [maxValue, setMaxValue] = useState('');

  // Certificate State
  const [certName, setCertName] = useState('');

  // Academic Year State
  const [newYearName, setNewYearName] = useState('');

  // Category-B Registration State
  const [catBName, setCatBName] = useState('');
  const [catBHallTicket, setCatBHallTicket] = useState('');
  const [catBRank, setCatBRank] = useState('');
  const [catBGender, setCatBGender] = useState('M');
  const [catBCaste, setCatBCaste] = useState('OC');
  const [catBRegion, setCatBRegion] = useState('AU');
  const [catBBranch, setCatBBranch] = useState('CSE');
  const [catBPhase, setCatBPhase] = useState('Phase 1');
  const [catBCatId, setCatBCatId] = useState('');
  const [catBSubcatId, setCatBSubcatId] = useState('');

  // Departments State
  const [newDeptName, setNewDeptName] = useState('');
  const [newDeptShort, setNewDeptShort] = useState('');
  const [newDeptSeats, setNewDeptSeats] = useState('60');
  const [editingDept, setEditingDept] = useState(null); // Department being edited

  // Sidebar Category & Tab States
  const [activeCategory, setActiveCategory] = useState('admissions_desk');

  // Student Details Modal Inspection States
  const [detailsModalOpen, setDetailsModalOpen] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [studentDetails, setStudentDetails] = useState(null);

  // Student Directory States
  const [directoryStudents, setDirectoryStudents] = useState([]);
  const [dirCategory, setDirCategory] = useState('');
  const [dirPhase, setDirPhase] = useState('');
  const [dirBranch, setDirBranch] = useState('');
  const [dirSearch, setDirSearch] = useState('');
  const [dirLoading, setDirLoading] = useState(false);
  const [liveTVStudents, setLiveTVStudents] = useState([]);

  // Student Directory Pagination States
  const [dirPage, setDirPage] = useState(1);
  const dirItemsPerPage = 50;

  // User Management States
  const [usersList, setUsersList] = useState([]);
  const [editingUser, setEditingUser] = useState(null);
  const [userForm, setUserForm] = useState({ name: '', username: '', password: '', role: 'office' });

  const fetchUsers = async () => {
    try {
      const res = await fetch('/api/users');
      const data = await res.json();
      if (data.success) {
        setUsersList(data.users);
      }
    } catch (err) {
      console.error(err);
      onShowToast('Failed to load login accounts', 'danger');
    }
  };

  useEffect(() => {
    if (activeTab === 'logins') {
      fetchUsers();
    }
  }, [activeTab]);

  const handleSaveUser = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const isEdit = !!editingUser;
      const url = isEdit ? `/api/users/${editingUser.id}` : '/api/users';
      const method = isEdit ? 'PUT' : 'POST';
      const body = isEdit ? editingUser : userForm;

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      const data = await res.json();
      if (data.success) {
        onShowToast(data.message || 'Saved successfully', 'success');
        setEditingUser(null);
        setUserForm({ name: '', username: '', password: '', role: 'office' });
        fetchUsers();
      } else {
        onShowToast(data.message || 'Action failed', 'danger');
      }
    } catch (err) {
      console.error(err);
      onShowToast('Network error saving user', 'danger');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteUser = async (id, username) => {
    if (username === 'admin') {
      onShowToast('Cannot delete the primary admin account', 'warning');
      return;
    }
    if (!window.confirm(`Are you sure you want to delete login account "${username}"?`)) {
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`/api/users/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        onShowToast(data.message || 'User deleted successfully', 'success');
        fetchUsers();
      } else {
        onShowToast(data.message || 'Delete failed', 'danger');
      }
    } catch (err) {
      console.error(err);
      onShowToast('Network error deleting user', 'danger');
    } finally {
      setLoading(false);
    }
  };

  const loadConfig = async () => {
    try {
      const res = await fetch('/api/config');
      const data = await res.json();
      if (data.success) {
        setConfig(data);
        if (data.categories.length > 0) {
          if (!importCat) setImportCat(data.categories[0].id.toString());
          if (!selectedCatId) setSelectedCatId(data.categories[0].id.toString());
          if (!catBCatId) setCatBCatId(data.categories[0].id.toString());
          if (!dirCategory) setDirCategory(data.categories[0].id.toString());
          
          if (data.categories[0].subcategories.length > 0) {
            if (!importSubcat) setImportSubcat(data.categories[0].subcategories[0].id.toString());
            if (!catBSubcatId) setCatBSubcatId(data.categories[0].subcategories[0].id.toString());
          }
        }
        if (data.departments && data.departments.length > 0) {
          if (!catBBranch || catBBranch === 'CSE') {
            setCatBBranch(data.departments[0].short_name);
          }
        }
      }
    } catch (err) {
      console.error(err);
      onShowToast('Failed to load settings config', 'danger');
    }
  };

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

  useEffect(() => {
    loadConfig();
  }, []);

  useEffect(() => {
    setDirPage(1);
    fetchDirectoryStudents();
  }, [dirCategory, dirBranch, dirPhase, dirSearch, academicYearId, activeTab]);

  const fetchLiveTVStudents = async () => {
    try {
      const activeYear = config.academicYears?.find(y => y.is_active === 1);
      const targetYearId = academicYearId || (activeYear ? activeYear.id : null);
      if (!targetYearId) return;

      const res = await fetch(`/api/students?academicYearId=${targetYearId}`);
      const data = await res.json();
      if (data.success) {
        setLiveTVStudents(data.students);
      }
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    if (activeTab === 'livetv') {
      fetchLiveTVStudents();
      
      const eventSource = new EventSource('/api/analytics/events');
      
      eventSource.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          if (payload.type === 'status_change') {
            fetchLiveTVStudents();
          }
        } catch (e) {
          console.error('Error parsing SSE event:', e);
        }
      };

      return () => {
        eventSource.close();
      };
    }
  }, [activeTab, academicYearId, config.academicYears]);

  useEffect(() => {
    if (importCat && config.categories.length > 0) {
      const cat = config.categories.find(c => c.id.toString() === importCat);
      if (cat && cat.subcategories.length > 0) {
        setImportSubcat(cat.subcategories[0].id.toString());
      } else {
        setImportSubcat('');
      }
    }
  }, [importCat, config.categories]);

  useEffect(() => {
    if (catBCatId && config.categories.length > 0) {
      const cat = config.categories.find(c => c.id.toString() === catBCatId);
      if (cat && cat.subcategories.length > 0) {
        setCatBSubcatId(cat.subcategories[0].id.toString());
      } else {
        setCatBSubcatId('');
      }
    }
  }, [catBCatId, config.categories]);

  const openConfirmModal = (title, message, confirmAction) => {
    setModalState({
      isOpen: true,
      title,
      message,
      type: 'confirm',
      confirmText: 'Delete',
      cancelText: 'Cancel',
      onConfirm: () => {
        confirmAction();
        closeModal();
      },
      onCancel: closeModal
    });
  };

  const closeModal = () => {
    setModalState(prev => ({ ...prev, isOpen: false }));
  };

  const handleImportSubmit = async (e) => {
    e.preventDefault();
    if (!importCat || !importSubcat || !importPhase || !importFile) {
      onShowToast('Please fill all import parameters', 'warning');
      return;
    }
    setLoading(true);
    setImportResult(null);

    const formData = new FormData();
    formData.append('file', importFile);
    formData.append('categoryId', importCat);
    formData.append('subcategoryId', importSubcat);
    formData.append('phaseName', importPhase);
    formData.append('academicYearId', academicYearId);

    try {
      const res = await fetch('/api/students/import', {
        method: 'POST',
        body: formData
      });
      const data = await res.json();
      if (data.success) {
        setImportResult(data);
        onShowToast('File imported successfully!', 'success');
        setImportFile(null);
        document.getElementById('importFile').value = '';
      } else {
        onShowToast(data.message || 'Import failed', 'danger');
      }
    } catch (err) {
      onShowToast('Error connecting to backend', 'danger');
    } finally {
      setLoading(false);
    }
  };

  const addCategory = async (e) => {
    e.preventDefault();
    if (!newCatName) return;
    try {
      const res = await fetch('/api/config/categories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newCatName.trim().toUpperCase() })
      });
      const data = await res.json();
      if (data.success) {
        onShowToast('Category added', 'success');
        setNewCatName('');
        loadConfig();
      } else {
        onShowToast(data.message || 'Failed to add', 'danger');
      }
    } catch (err) {
      onShowToast('Error', 'danger');
    }
  };

  const handleDeleteCategory = (id) => {
    openConfirmModal(
      'Delete category?',
      'All associated students, subcategories, and phases will be permanently deleted! Are you sure?',
      async () => {
        try {
          const res = await fetch(`/api/config/categories/${id}`, { method: 'DELETE' });
          const data = await res.json();
          if (data.success) {
            onShowToast('Category removed', 'success');
            loadConfig();
          }
        } catch (err) {
          onShowToast('Error deleting category', 'danger');
        }
      }
    );
  };

  const addSubcategory = async (e) => {
    e.preventDefault();
    if (!selectedCatId || !newSubcatName) return;
    try {
      const res = await fetch('/api/config/subcategories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ categoryId: parseInt(selectedCatId), name: newSubcatName.trim() })
      });
      const data = await res.json();
      if (data.success) {
        onShowToast('Subcategory added', 'success');
        setNewSubcatName('');
        loadConfig();
      } else {
        onShowToast(data.message || 'Failed to add', 'danger');
      }
    } catch (err) {
      onShowToast('Error', 'danger');
    }
  };

  const handleDeleteSubcategory = (id) => {
    openConfirmModal(
      'Delete subcategory?',
      'Delete this subcategory? associated students will be affected.',
      async () => {
        try {
          const res = await fetch(`/api/config/subcategories/${id}`, { method: 'DELETE' });
          const data = await res.json();
          if (data.success) {
            onShowToast('Subcategory removed', 'success');
            loadConfig();
          }
        } catch (err) {
          onShowToast('Error', 'danger');
        }
      }
    );
  };

  const addPhase = async (e) => {
    e.preventDefault();
    if (!selectedCatId || !newPhaseName) return;
    try {
      const res = await fetch('/api/config/phases', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ categoryId: parseInt(selectedCatId), name: newPhaseName.trim() })
      });
      const data = await res.json();
      if (data.success) {
        onShowToast('Phase added', 'success');
        setNewPhaseName('');
        loadConfig();
      } else {
        onShowToast(data.message || 'Failed to add', 'danger');
      }
    } catch (err) {
      onShowToast('Error', 'danger');
    }
  };

  const handleDeletePhase = (id) => {
    openConfirmModal(
      'Delete phase?',
      'Remove this counseling phase?',
      async () => {
        try {
          const res = await fetch(`/api/config/phases/${id}`, { method: 'DELETE' });
          const data = await res.json();
          if (data.success) {
            onShowToast('Phase removed', 'success');
            loadConfig();
          }
        } catch (err) {
          onShowToast('Error', 'danger');
        }
      }
    );
  };

  // Custom Field Add / Edit
  const addCustomField = async (e) => {
    e.preventDefault();
    if (!fieldLabel) return;
    try {
      const valOpts = {
        choices: fieldOptions ? fieldOptions.split(',').map(o => o.trim()) : [],
        validationType: valType,
        digitsCount: digitsCount ? parseInt(digitsCount) : null,
        minValue: minValue ? parseFloat(minValue) : null,
        maxValue: maxValue ? parseFloat(maxValue) : null
      };

      const url = editingField 
        ? `/api/config/custom-fields/${editingField.id}`
        : '/api/config/custom-fields';
      const method = editingField ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          label: fieldLabel.trim(),
          type: fieldType,
          options: valOpts,
          required: fieldRequired
        })
      });
      const data = await res.json();
      if (data.success) {
        onShowToast(editingField ? 'Questionnaire field updated' : 'Custom field added', 'success');
        setFieldLabel('');
        setFieldOptions('');
        setFieldRequired(false);
        setValType('none');
        setDigitsCount('');
        setMinValue('');
        setMaxValue('');
        setEditingField(null);
        loadConfig();
      } else {
        onShowToast(data.message || 'Failed to save', 'danger');
      }
    } catch (err) {
      onShowToast('Error saving field', 'danger');
    }
  };

  const handleEditFieldClick = (f) => {
    setEditingField(f);
    setFieldLabel(f.label);
    setFileType(f.type);
    setFieldRequired(f.required === 1);
    
    let rules = {};
    try {
      rules = typeof f.options === 'string' ? JSON.parse(f.options || '{}') : (f.options || {});
    } catch (e) {}

    if (f.type === 'select') {
      setFieldOptions((rules.choices || []).join(', '));
    } else {
      setFieldOptions('');
    }

    setValType(rules.validationType || 'none');
    setDigitsCount(rules.digitsCount || '');
    setMinValue(rules.minValue || '');
    setMaxValue(rules.maxValue || '');
  };

  const handleReorderField = async (id, direction) => {
    try {
      const res = await fetch('/api/config/custom-fields/reorder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, direction })
      });
      const data = await res.json();
      if (data.success) {
        loadConfig();
      } else {
        onShowToast(data.message || 'Failed to sort', 'danger');
      }
    } catch (err) {
      onShowToast('Error reordering', 'danger');
    }
  };

  const handleDeleteCustomField = (id) => {
    openConfirmModal(
      'Delete custom field?',
      'Delete this questionnaire field? Student entries for this field will be lost.',
      async () => {
        try {
          const res = await fetch(`/api/config/custom-fields/${id}`, { method: 'DELETE' });
          const data = await res.json();
          if (data.success) {
            onShowToast('Field removed', 'success');
            loadConfig();
          }
        } catch (err) {
          onShowToast('Error', 'danger');
        }
      }
    );
  };

  // Departments CRUD handlers
  const handleSaveDept = async (e) => {
    e.preventDefault();
    if (!newDeptName || !newDeptShort || !newDeptSeats) {
      onShowToast('Please fill all department fields', 'warning');
      return;
    }
    setLoading(true);
    try {
      const url = editingDept 
        ? `/api/config/departments/${editingDept.id}`
        : '/api/config/departments';
      const method = editingDept ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newDeptName.trim(),
          shortName: newDeptShort.trim().toUpperCase(),
          seats: parseInt(newDeptSeats) || 60
        })
      });
      const data = await res.json();
      if (data.success) {
        onShowToast(editingDept ? 'Department details updated' : 'Department added successfully!', 'success');
        setNewDeptName('');
        setNewDeptShort('');
        setNewDeptSeats('60');
        setEditingDept(null);
        loadConfig();
      } else {
        onShowToast(data.message || 'Operation failed', 'danger');
      }
    } catch (err) {
      console.error(err);
      onShowToast('Connection error', 'danger');
    } finally {
      setLoading(false);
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

  const handleEditDeptClick = (d) => {
    setEditingDept(d);
    setNewDeptName(d.name);
    setNewDeptShort(d.short_name);
    setNewDeptSeats(d.seats.toString());
  };

  const handleDeleteDept = (id) => {
    openConfirmModal(
      'Delete Department?',
      'Warning! Deleting this department will wipe out all seat limits and affect live summaries. Continue?',
      async () => {
        try {
          const res = await fetch(`/api/config/departments/${id}`, { method: 'DELETE' });
          const data = await res.json();
          if (data.success) {
            onShowToast('Department deleted', 'warning');
            loadConfig();
          } else {
            onShowToast(data.message || 'Delete failed', 'danger');
          }
        } catch (err) {
          onShowToast('Error deleting department', 'danger');
        }
      }
    );
  };

  const addCertificate = async (e) => {
    e.preventDefault();
    if (!certName) return;
    try {
      const res = await fetch('/api/config/certificates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: certName.trim() })
      });
      const data = await res.json();
      if (data.success) {
        onShowToast('Certificate added', 'success');
        setCertName('');
        loadConfig();
      } else {
        onShowToast(data.message || 'Failed to add', 'danger');
      }
    } catch (err) {
      onShowToast('Error', 'danger');
    }
  };

  const handleDeleteCertificate = (id) => {
    openConfirmModal(
      'Delete certificate?',
      'Remove this required certificate from the office checklist?',
      async () => {
        try {
          const res = await fetch(`/api/config/certificates/${id}`, { method: 'DELETE' });
          const data = await res.json();
          if (data.success) {
            onShowToast('Certificate removed', 'success');
            loadConfig();
          }
        } catch (err) {
          onShowToast('Error', 'danger');
        }
      }
    );
  };

  const addAcademicYear = async (e) => {
    e.preventDefault();
    if (!newYearName) return;
    try {
      const res = await fetch('/api/config/academic-years', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newYearName.trim() })
      });
      const data = await res.json();
      if (data.success) {
        onShowToast('Academic Year added!', 'success');
        setNewYearName('');
        loadConfig();
        if (onReloadConfig) onReloadConfig();
      } else {
        onShowToast(data.message || 'Failed to add year', 'danger');
      }
    } catch (err) {
      onShowToast('Error', 'danger');
    }
  };

  const handleActivateYear = async (id) => {
    try {
      const res = await fetch(`/api/config/academic-years/${id}/activate`, { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        onShowToast('Active academic year updated!', 'success');
        loadConfig();
        if (onReloadConfig) onReloadConfig();
      }
    } catch (err) {
      onShowToast('Error updating active year', 'danger');
    }
  };

  const handleDeleteYear = (id) => {
    openConfirmModal(
      'Delete Academic Year?',
      'Warning! Deleting this academic year will permanently wipe all associated student allottees and records. Are you sure?',
      async () => {
        try {
          const res = await fetch(`/api/config/academic-years/${id}`, { method: 'DELETE' });
          const data = await res.json();
          if (data.success) {
            onShowToast('Academic year deleted', 'warning');
            loadConfig();
            if (onReloadConfig) onReloadConfig();
          }
        } catch (err) {
          onShowToast('Error deleting year', 'danger');
        }
      }
    );
  };

  const handleCatBRegister = async (e) => {
    e.preventDefault();
    if (!catBName || !catBBranch || !catBPhase || !catBCatId || !catBSubcatId) {
      onShowToast('Please fill all required student details', 'warning');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/students/register-catb', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hallTicket: catBHallTicket,
          rank: catBRank ? parseInt(catBRank) : 0,
          name: catBName,
          gender: catBGender,
          caste: catBCaste,
          region: catBRegion,
          branch: catBBranch,
          phaseName: catBPhase,
          categoryId: parseInt(catBCatId),
          subcategoryId: parseInt(catBSubcatId),
          academicYearId: academicYearId
        })
      });
      const data = await res.json();
      if (data.success) {
        onShowToast('Category-B student registered!', 'success');
        setCatBName('');
        setCatBHallTicket('');
        setCatBRank('');
      } else {
        onShowToast(data.message || 'Registration failed', 'danger');
      }
    } catch (err) {
      onShowToast('Error connecting to server', 'danger');
    } finally {
      setLoading(false);
    }
  };

  const handleCategoryChange = (cat) => {
    setActiveCategory(cat);
    if (cat === 'admissions_desk') setActiveTab('import');
    else if (cat === 'live_monitoring') setActiveTab('livetv');
    else if (cat === 'configuration') setActiveTab('form');
    else if (cat === 'backup_desk') setActiveTab('backup');
  };

  const currentCat = config.categories.find(c => c.id.toString() === selectedCatId);

  return (
    <div className="admin-layout" style={{ display: 'flex', gap: '2rem', minHeight: 'calc(100vh - 150px)', alignItems: 'flex-start' }}>
      
      {/* Category-wise Left Sidebar */}
      <aside className="admin-sidebar" style={{
        width: '240px',
        background: 'white',
        borderRadius: 'var(--radius-md)',
        boxShadow: 'var(--shadow-sm)',
        padding: '1.25rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.75rem',
        flexShrink: 0,
        border: '1px solid var(--border-light)'
      }}>
        <div style={{ padding: '0 0.5rem 0.5rem 0.5rem', borderBottom: '1px solid var(--border-light)', marginBottom: '0.5rem' }}>
          <h4 style={{ margin: 0, fontSize: '0.8rem', fontWeight: 800, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Categories
          </h4>
        </div>
        
        <button 
          className={`tab-link ${activeCategory === 'admissions_desk' ? 'active' : ''}`} 
          style={{ textAlign: 'left', width: '100%', padding: '0.85rem 1.25rem', borderRadius: 'var(--radius-sm)', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '0.75rem' }} 
          onClick={() => handleCategoryChange('admissions_desk')}
        >
          <span>📥</span> Admissions Desk
        </button>
        
        <button 
          className={`tab-link ${activeCategory === 'live_monitoring' ? 'active' : ''}`} 
          style={{ textAlign: 'left', width: '100%', padding: '0.85rem 1.25rem', borderRadius: 'var(--radius-sm)', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '0.75rem' }} 
          onClick={() => handleCategoryChange('live_monitoring')}
        >
          <span>📺</span> Live Monitoring
        </button>
        
        <button 
          className={`tab-link ${activeCategory === 'configuration' ? 'active' : ''}`} 
          style={{ textAlign: 'left', width: '100%', padding: '0.85rem 1.25rem', borderRadius: 'var(--radius-sm)', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '0.75rem' }} 
          onClick={() => handleCategoryChange('configuration')}
        >
          <span>⚙️</span> Configuration
        </button>

        <button 
          className={`tab-link ${activeCategory === 'backup_desk' ? 'active' : ''}`} 
          style={{ textAlign: 'left', width: '100%', padding: '0.85rem 1.25rem', borderRadius: 'var(--radius-sm)', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '0.75rem' }} 
          onClick={() => handleCategoryChange('backup_desk')}
        >
          <span>💾</span> Database Backup
        </button>
      </aside>

      {/* Main Content Workspace */}
      <main className="admin-content" style={{ flexGrow: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
        
        {/* Top Navbar for sub-options */}
        <div className="tabs-container" style={{ overflowX: 'auto', whiteSpace: 'nowrap', background: 'white', padding: '0.5rem', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-light)', display: 'flex', gap: '0.5rem' }}>
          {activeCategory === 'admissions_desk' && (
            <>
              <button className={`tab-link ${activeTab === 'import' ? 'active' : ''}`} onClick={() => setActiveTab('import')}>Allotment Import</button>
              <button className={`tab-link ${activeTab === 'catb' ? 'active' : ''}`} onClick={() => setActiveTab('catb')}>Category-B Entry</button>
              <button className={`tab-link ${activeTab === 'directory' ? 'active' : ''}`} onClick={() => setActiveTab('directory')}>Student Directory</button>
            </>
          )}

          {activeCategory === 'live_monitoring' && (
            <>
              <button className={`tab-link ${activeTab === 'livetv' ? 'active' : ''}`} onClick={() => setActiveTab('livetv')}>Live TV Queue</button>
              <button className={`tab-link ${activeTab === 'analytics' ? 'active' : ''}`} onClick={() => setActiveTab('analytics')}>Live Analytics</button>
            </>
          )}

          {activeCategory === 'configuration' && (
            <>
              <button className={`tab-link ${activeTab === 'form' ? 'active' : ''}`} onClick={() => setActiveTab('form')}>Form Builder</button>
              <button className={`tab-link ${activeTab === 'depts' ? 'active' : ''}`} onClick={() => setActiveTab('depts')}>Departments</button>
              <button className={`tab-link ${activeTab === 'certs' ? 'active' : ''}`} onClick={() => setActiveTab('certs')}>Certificates Config</button>
              <button className={`tab-link ${activeTab === 'years' ? 'active' : ''}`} onClick={() => setActiveTab('years')}>Academic Years</button>
              <button className={`tab-link ${activeTab === 'categories' ? 'active' : ''}`} onClick={() => setActiveTab('categories')}>Categories & Phases</button>
              <button className={`tab-link ${activeTab === 'logins' ? 'active' : ''}`} onClick={() => setActiveTab('logins')}>User Management</button>
            </>
          )}

          {activeCategory === 'backup_desk' && (
            <>
              <button className={`tab-link ${activeTab === 'backup' ? 'active' : ''}`} onClick={() => setActiveTab('backup')}>Database Backup Snapshot</button>
            </>
          )}
        </div>

        {loading && <LogoSpinner message="Processing transaction..." />}

      {!loading && activeTab === 'import' && (
        <div className="grid-2">
          <div className="card">
            <h3 style={{ marginBottom: '1.5rem', fontWeight: 800 }}>Import Government Allotment List</h3>
            <form onSubmit={handleImportSubmit}>
              <div className="form-group">
                <label>Counseling Category</label>
                <select className="form-control" value={importCat} onChange={e => setImportCat(e.target.value)}>
                  {config.categories.map(c => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Seat Subcategory</label>
                <select className="form-control" value={importSubcat} onChange={e => setImportSubcat(e.target.value)}>
                  {currentCat && currentCat.subcategories.map(s => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Phase Name</label>
                <input 
                  type="text" 
                  className="form-control" 
                  placeholder="e.g. Phase 3" 
                  value={importPhase}
                  onChange={e => setImportPhase(e.target.value)}
                  required
                />
              </div>
              <div className="form-group" style={{ marginBottom: '2rem' }}>
                <label>Excel File (.xlsx / .csv)</label>
                <input 
                  id="importFile"
                  type="file" 
                  className="form-control" 
                  accept=".xlsx, .xls, .csv"
                  onChange={e => setImportFile(e.target.files[0])}
                  required
                />
              </div>
              <button type="submit" className="btn btn-primary" style={{ width: '100%' }}>
                Upload & Import Allotments
              </button>
            </form>
          </div>

          <div className="card">
            <h3 style={{ marginBottom: '1.5rem', fontWeight: 800 }}>Import Status / Guidelines</h3>
            {importResult ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                <div style={{ background: 'var(--color-success-bg)', border: '1px solid rgba(16, 185, 129, 0.2)', padding: '1rem', borderRadius: 'var(--radius-sm)', color: 'var(--color-success)' }}>
                  <strong>✓ Allotment Import Successful!</strong>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', fontSize: '0.95rem' }}>
                  <div>New Allotted Records Created: <strong>{importResult.inserted}</strong></div>
                  <div>Existing Allotments Verified/Updated: <strong>{importResult.updated}</strong></div>
                  <div style={{ color: 'var(--color-danger)' }}>Dropouts / Cancellations Detected: <strong>{importResult.dropouts}</strong></div>
                  <div style={{ color: 'var(--color-info)' }}>Branch Slides (Transfers) Logged: <strong>{importResult.slides}</strong></div>
                </div>
                <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                  <em>Note:</em> Dropouts are automatically updated to "cancelled" status.
                </p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                <p>The import script processes government allotment lists. It supports <strong>.xlsx</strong> Excel worksheets and <strong>.csv</strong> spreadsheets.</p>
                <p>Ensure the sheet contains the headers: Hall Ticket, Rank, Applicant Name, Gender, Caste, Branch, Region, Allotted Category.</p>
                <div style={{ marginTop: '1.5rem', borderTop: '1px solid var(--border-light)', paddingTop: '1.5rem' }}>
                  <a 
                    href="/api/students/sample-excel" 
                    download="sample_allotment.xlsx" 
                    className="btn btn-secondary" 
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', textDecoration: 'none', fontWeight: 'bold' }}
                  >
                    📥 Download Sample Excel Template
                  </a>
                  <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.5rem' }}>
                    Contains 20 pre-populated candidate records with correct Indian names mapped dynamically across your active departments.
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {!loading && activeTab === 'catb' && (
        <div className="card" style={{ maxWidth: '720px', margin: '0 auto' }}>
          <h3 style={{ marginBottom: '1.5rem', fontWeight: 800 }}>Category-B / SPOT Admission Entry</h3>
          <form onSubmit={handleCatBRegister}>
            <div className="grid-2">
              <div className="form-group">
                <label>Category</label>
                <select className="form-control" value={catBCatId} onChange={e => setCatBCatId(e.target.value)}>
                  {config.categories.map(c => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Subcategory</label>
                <select className="form-control" value={catBSubcatId} onChange={e => setCatBSubcatId(e.target.value)}>
                  {config.categories.find(c => c.id.toString() === catBCatId)?.subcategories.map(s => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Applicant Full Name *</label>
                <input type="text" className="form-control" placeholder="Candidate Name" value={catBName} onChange={e => setCatBName(e.target.value)} required />
              </div>
              <div className="form-group">
                <label>Hall Ticket (or leave blank to auto-generate)</label>
                <input type="text" className="form-control" placeholder="e.g. 550187010" value={catBHallTicket} onChange={e => setCatBHallTicket(e.target.value)} />
              </div>
              <div className="form-group">
                <label>Allotted Rank</label>
                <input type="number" className="form-control" placeholder="Allotment Rank" value={catBRank} onChange={e => setCatBRank(e.target.value)} />
              </div>
              <div className="form-group">
                <label>Gender</label>
                <select className="form-control" value={catBGender} onChange={e => setCatBGender(e.target.value)}>
                  <option value="M">Male</option>
                  <option value="F">Female</option>
                </select>
              </div>
              <div className="form-group">
                <label>Caste Category</label>
                <select className="form-control" value={catBCaste} onChange={e => setCatBCaste(e.target.value)}>
                  <option value="OC">OC</option>
                  <option value="BC_A">BC-A</option>
                  <option value="BC_B">BC-B</option>
                  <option value="BC_C">BC-C</option>
                  <option value="BC_D">BC-D</option>
                  <option value="BC_E">BC-E</option>
                  <option value="SC">SC</option>
                  <option value="ST">ST</option>
                </select>
              </div>
              <div className="form-group">
                <label>Region</label>
                <select className="form-control" value={catBRegion} onChange={e => setCatBRegion(e.target.value)}>
                  <option value="AU">AU</option>
                  <option value="SVU">SVU</option>
                  <option value="OU">OU</option>
                  <option value="NL">Non-Local (NL)</option>
                </select>
              </div>
              <div className="form-group">
                <label>Branch Choice</label>
                <select className="form-control" value={catBBranch} onChange={e => setCatBBranch(e.target.value)}>
                  {config.departments && config.departments.map(d => (
                    <option key={d.id} value={d.short_name}>{d.short_name} - {d.name}</option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Phase</label>
                <input type="text" className="form-control" placeholder="e.g. Phase 1" value={catBPhase} onChange={e => setCatBPhase(e.target.value)} required />
              </div>
            </div>
            <button type="submit" className="btn btn-primary" style={{ width: '100%', marginTop: '1.5rem' }}>
              Register SPOT / Management Candidate
            </button>
          </form>
        </div>
      )}

      {!loading && activeTab === 'analytics' && (
        <DirectorDashboard onShowToast={onShowToast} academicYearId={academicYearId} />
      )}

      {!loading && activeTab === 'form' && (
        <div className="grid-2">
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
              <h3 style={{ margin: 0, fontWeight: 800 }}>{editingField ? 'Edit Questionnaire Field' : 'Add Questionnaire Field'}</h3>
              {editingField && (
                <button className="btn btn-secondary" style={{ padding: '0.35rem 0.75rem', fontSize: '0.8rem' }} onClick={() => {
                  setEditingField(null);
                  setFieldLabel('');
                  setFieldOptions('');
                  setFieldRequired(false);
                  setValType('none');
                  setDigitsCount('');
                  setMinValue('');
                  setMaxValue('');
                }}>Cancel Edit</button>
              )}
            </div>
            
            <form onSubmit={addCustomField}>
              <div className="form-group">
                <label>Field Title / Label</label>
                <input type="text" className="form-control" placeholder="e.g. Aadhaar Card Number" value={fieldLabel} onChange={e => setFieldLabel(e.target.value)} required />
              </div>

              {/* Custom Selector for Value Type */}
              <CustomSelect 
                label="Field Value Type"
                value={fieldType}
                onChange={(val) => {
                  setFileType(val);
                  setValType('none'); // reset validation type
                  setDigitsCount('');
                  setMinValue('');
                  setMaxValue('');
                }}
                options={[
                  { value: 'text', label: 'Single Line Text' },
                  { value: 'number', label: 'Numeric Input' },
                  { value: 'select', label: 'Dropdown Choice Select' }
                ]}
              />

              {/* Dynamic Validations based on Field Value Type */}
              {fieldType === 'number' && (
                <>
                  <CustomSelect 
                    label="Numeric Validation Rule"
                    value={valType}
                    onChange={(val) => {
                      setValType(val);
                      setDigitsCount('');
                      setMinValue('');
                      setMaxValue('');
                    }}
                    options={[
                      { value: 'none', label: 'No validation (Just digits)' },
                      { value: 'digits', label: 'Exact number of digits (e.g. Mobile, Aadhaar)' },
                      { value: 'range', label: 'Numeric Range (Minimum / Maximum limits)' }
                    ]}
                  />

                  {valType === 'digits' && (
                    <div className="form-group">
                      <label>Required Digits Count</label>
                      <input 
                        type="number" 
                        className="form-control" 
                        placeholder="e.g. 10 for Mobile, 12 for Aadhaar" 
                        value={digitsCount} 
                        onChange={e => setDigitsCount(e.target.value)} 
                        required 
                      />
                    </div>
                  )}

                  {valType === 'range' && (
                    <div className="grid-2">
                      <div className="form-group">
                        <label>Minimum Value Limit</label>
                        <input 
                          type="number" 
                          className="form-control" 
                          placeholder="Min allowed value" 
                          value={minValue} 
                          onChange={e => setMinValue(e.target.value)} 
                        />
                      </div>
                      <div className="form-group">
                        <label>Maximum Value Limit</label>
                        <input 
                          type="number" 
                          className="form-control" 
                          placeholder="Max allowed value" 
                          value={maxValue} 
                          onChange={e => setMaxValue(e.target.value)} 
                        />
                      </div>
                    </div>
                  )}
                </>
              )}

              {fieldType === 'text' && (
                <CustomSelect 
                  label="Text Input Validation Rule"
                  value={valType}
                  onChange={setValType}
                  options={[
                    { value: 'none', label: 'No Validation' },
                    { value: 'email', label: 'Email Format Validation' }
                  ]}
                />
              )}

              {fieldType === 'select' && (
                <div className="form-group">
                  <label>Dropdown Options (comma separated)</label>
                  <input type="text" className="form-control" placeholder="e.g. Local, Non-Local" value={fieldOptions} onChange={e => setFieldOptions(e.target.value)} required />
                </div>
              )}

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', margin: '1rem 0' }}>
                <input type="checkbox" id="req" checked={fieldRequired} onChange={e => setFieldRequired(e.target.checked)} style={{ width: '16px', height: '16px' }} />
                <label htmlFor="req" style={{ fontWeight: 'bold', fontSize: '0.85rem' }}>Field is Mandatory for students</label>
              </div>
              <button type="submit" className="btn btn-primary" style={{ width: '100%', marginTop: '0.5rem' }}>
                {editingField ? 'Update Questionnaire Field' : 'Add Field to Student Portal'}
              </button>
            </form>
          </div>

          <div className="card">
            <h3 style={{ marginBottom: '1.5rem', fontWeight: 800 }}>Dynamic Candidate Form Fields</h3>
            <div className="form-builder-list">
              {config.customFields.length === 0 ? (
                <div style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>No custom fields added yet. Only default details will be asked.</div>
              ) : (
                config.customFields.map((f, idx) => {
                  let rules = {};
                  try {
                    rules = typeof f.options === 'string' ? JSON.parse(f.options || '{}') : (f.options || {});
                  } catch (e) {}

                  return (
                    <div key={f.id} className="form-builder-item" style={{ background: 'white', display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.75rem 1rem' }}>
                      <div>
                        <strong>{f.label}</strong>
                        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginLeft: '0.5rem' }}>
                          ({f.type}) {f.required === 1 ? '* Required' : ''}
                        </span>
                        {rules.validationType && rules.validationType !== 'none' && (
                          <div style={{ fontSize: '0.7rem', color: 'var(--primary)', marginTop: '0.15rem' }}>
                            Validation: {
                              rules.validationType === 'digits' ? `Exact ${rules.digitsCount} digits` :
                              rules.validationType === 'range' ? `Range (${rules.minValue || 0} - ${rules.maxValue || '∞'})` :
                              'Email Format'
                            }
                          </div>
                        )}
                      </div>
                      
                      <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center' }}>
                        <button type="button" className="btn btn-secondary" style={{ padding: '0.2rem 0.4rem', fontSize: '0.7rem' }} disabled={idx === 0} onClick={() => handleReorderField(f.id, 'up')}>▲</button>
                        <button type="button" className="btn btn-secondary" style={{ padding: '0.2rem 0.4rem', fontSize: '0.7rem' }} disabled={idx === config.customFields.length - 1} onClick={() => handleReorderField(f.id, 'down')}>▼</button>
                        <button type="button" className="btn btn-secondary" style={{ padding: '0.2rem 0.5rem', fontSize: '0.7rem', color: 'var(--primary)' }} onClick={() => handleEditFieldClick(f)}>Edit</button>
                        <button type="button" className="btn" style={{ padding: '0.2rem 0.5rem', color: 'var(--color-danger)', fontSize: '0.7rem' }} onClick={() => handleDeleteCustomField(f.id)}>✕ Remove</button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* NEW Tab: Departments Management Workspace */}
      {!loading && activeTab === 'depts' && (
        <div className="grid-2">
          <div className="card">
            <h3 style={{ marginBottom: '1.5rem', fontWeight: 800 }}>
              {editingDept ? 'Edit College Department' : 'Create College Department'}
            </h3>
            <form onSubmit={handleSaveDept}>
              <div className="form-group">
                <label>Department Full Name</label>
                <input 
                  type="text" 
                  className="form-control" 
                  placeholder="e.g. Computer Science & Engineering" 
                  value={newDeptName} 
                  onChange={e => setNewDeptName(e.target.value)} 
                  required 
                />
              </div>
              <div className="grid-2">
                <div className="form-group">
                  <label>Short Name (Code) *</label>
                  <input 
                    type="text" 
                    className="form-control" 
                    placeholder="e.g. CSE" 
                    value={newDeptShort} 
                    onChange={e => setNewDeptShort(e.target.value)} 
                    disabled={!!editingDept} // block code edits to avoid orphan links
                    required 
                  />
                </div>
                <div className="form-group">
                  <label>Dynamic Seats Intake</label>
                  <input 
                    type="number" 
                    className="form-control" 
                    placeholder="e.g. 120" 
                    value={newDeptSeats} 
                    onChange={e => setNewDeptSeats(e.target.value)} 
                    required 
                  />
                </div>
              </div>
              
              <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1.5rem' }}>
                <button type="submit" className="btn btn-primary" style={{ flex: 1 }}>
                  {editingDept ? 'Save Department Details' : 'Initialize Department'}
                </button>
                {editingDept && (
                  <button 
                    type="button" 
                    className="btn btn-secondary" 
                    onClick={() => {
                      setEditingDept(null);
                      setNewDeptName('');
                      setNewDeptShort('');
                      setNewDeptSeats('60');
                    }}
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>
          </div>

          <div className="card">
            <h3 style={{ marginBottom: '1.5rem', fontWeight: 800 }}>Manage Intake Departments</h3>
            <div className="table-wrap">
              <table className="table-custom">
                <thead>
                  <tr>
                    <th>Dept Code</th>
                    <th>Full Name</th>
                    <th>Intake Seats</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {config.departments && config.departments.length === 0 ? (
                    <tr>
                      <td colSpan="4" style={{ textAlign: 'center', color: 'var(--text-secondary)' }}>No departments defined. Seeding database first is suggested.</td>
                    </tr>
                  ) : (
                    config.departments && config.departments.map(d => (
                      <tr key={d.id}>
                        <td style={{ fontWeight: 'bold', color: 'var(--primary)' }}>{d.short_name}</td>
                        <td>{d.name}</td>
                        <td><strong>{d.seats}</strong></td>
                        <td style={{ textAlign: 'right' }}>
                          <button 
                            className="btn btn-secondary" 
                            style={{ padding: '0.25rem 0.5rem', fontSize: '0.7rem', marginRight: '0.35rem', color: 'var(--primary)' }}
                            onClick={() => handleEditDeptClick(d)}
                          >
                            Edit
                          </button>
                          <button 
                            className="btn btn-secondary" 
                            style={{ padding: '0.25rem 0.5rem', fontSize: '0.7rem', color: 'var(--color-danger)' }}
                            onClick={() => handleDeleteDept(d.id)}
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {!loading && activeTab === 'certs' && (
        <div className="grid-2">
          <div className="card">
            <h3 style={{ marginBottom: '1.5rem', fontWeight: 800 }}>Add Required Document</h3>
            <form onSubmit={addCertificate}>
              <div className="form-group" style={{ marginBottom: '1.5rem' }}>
                <label>Document Title</label>
                <input type="text" className="form-control" placeholder="e.g. Income Certificate" value={certName} onChange={e => setCertName(e.target.value)} required />
              </div>
              <button type="submit" className="btn btn-primary" style={{ width: '100%' }}>Add Document to Audit Checklist</button>
            </form>
          </div>

          <div className="card">
            <h3 style={{ marginBottom: '1.5rem', fontWeight: 800 }}>Office Verification Document Checklist</h3>
            <div className="form-builder-list">
              {config.certificates.length === 0 ? (
                <div style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>No certificates required.</div>
              ) : (
                config.certificates.map(c => (
                  <div key={c.id} className="form-builder-item">
                    <span>{c.name}</span>
                    <button className="btn" style={{ padding: '0.25rem 0.5rem', color: 'var(--color-danger)' }} onClick={() => handleDeleteCertificate(c.id)}>✕ Remove</button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {!loading && activeTab === 'years' && (
        <div className="grid-2">
          <div className="card">
            <h3 style={{ marginBottom: '1.5rem', fontWeight: 800 }}>Add Academic Year</h3>
            <form onSubmit={addAcademicYear}>
              <div className="form-group" style={{ marginBottom: '1.5rem' }}>
                <label>Academic Year Name</label>
                <input 
                  type="text" 
                  className="form-control" 
                  placeholder="e.g. 2027-2028" 
                  value={newYearName} 
                  onChange={e => setNewYearName(e.target.value)} 
                  required 
                />
              </div>
              <button type="submit" className="btn btn-primary" style={{ width: '100%' }}>Add Academic Year</button>
            </form>
          </div>

          <div className="card">
            <h3 style={{ marginBottom: '1.5rem', fontWeight: 800 }}>Manage Academic Years</h3>
            <div className="table-wrap">
              <table className="table-custom">
                <thead>
                  <tr>
                    <th>Academic Year</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {config.academicYears.map(y => (
                    <tr key={y.id}>
                      <td style={{ fontWeight: 'bold' }}>{y.name}</td>
                      <td>
                        {y.is_active === 1 ? (
                          <span className="badge badge-success">Active Year</span>
                        ) : (
                          <span className="badge badge-info" style={{ cursor: 'pointer' }} onClick={() => handleActivateYear(y.id)}>Set Active</span>
                        )}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        {y.is_active !== 1 && (
                          <button className="btn" style={{ padding: '0.25rem 0.5rem', color: 'var(--color-danger)', fontSize: '0.75rem' }} onClick={() => handleDeleteYear(y.id)}>
                            ✕ Delete
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {!loading && activeTab === 'categories' && (
        <div className="grid-2">
          <div className="card">
            <h3 style={{ marginBottom: '1.5rem', fontWeight: 800 }}>Manage Counseling Categories</h3>
            <form onSubmit={addCategory} style={{ marginBottom: '2rem' }}>
              <div className="form-group">
                <label>Add Category (Entrance Exam)</label>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <input type="text" className="form-control" placeholder="e.g. APECET" value={newCatName} onChange={e => setNewCatName(e.target.value)} required />
                  <button type="submit" className="btn btn-primary">Add</button>
                </div>
              </div>
            </form>

            <div className="form-builder-list">
              {config.categories.map(c => (
                <div key={c.id} className="form-builder-item">
                  <strong>{c.name}</strong>
                  <button className="btn" style={{ padding: '0.25rem 0.5rem', color: 'var(--color-danger)' }} onClick={() => handleDeleteCategory(c.id)}>✕ Delete</button>
                </div>
              ))}
            </div>
          </div>

          <div className="card">
            <h3 style={{ marginBottom: '1.5rem', fontWeight: 800 }}>Manage Subcategories & Phases</h3>
            <div className="form-group" style={{ marginBottom: '1.5rem' }}>
              <label>Select Category to Configure</label>
              <select className="form-control" value={selectedCatId} onChange={e => setSelectedCatId(e.target.value)}>
                {config.categories.map(c => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>

            {currentCat && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
                {/* Subcategories */}
                <div>
                  <form onSubmit={addSubcategory} style={{ marginBottom: '1rem' }}>
                    <div className="form-group">
                      <label>Add Subcategory (Quota)</label>
                      <div style={{ display: 'flex', gap: '0.5rem' }}>
                        <input type="text" className="form-control" placeholder="e.g. Category-A" value={newSubcatName} onChange={e => setNewSubcatName(e.target.value)} required />
                        <button type="submit" className="btn btn-primary">Add</button>
                      </div>
                    </div>
                  </form>
                  <div className="form-builder-list">
                    {currentCat.subcategories.map(s => (
                      <div key={s.id} className="form-builder-item" style={{ padding: '0.5rem 1rem' }}>
                        <span>{s.name}</span>
                        <button className="btn" style={{ padding: '0.25rem 0.5rem', color: 'var(--color-danger)', fontSize: '0.75rem' }} onClick={() => handleDeleteSubcategory(s.id)}>✕ Remove</button>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Phases */}
                <div>
                  <form onSubmit={addPhase} style={{ marginBottom: '1rem' }}>
                    <div className="form-group">
                      <label>Add Phase</label>
                      <div style={{ display: 'flex', gap: '0.5rem' }}>
                        <input type="text" className="form-control" placeholder="e.g. Phase 2" value={newPhaseName} onChange={e => setNewPhaseName(e.target.value)} required />
                        <button type="submit" className="btn btn-primary">Add</button>
                      </div>
                    </div>
                  </form>
                  <div className="form-builder-list">
                    {currentCat.phases.map(p => (
                      <div key={p.id} className="form-builder-item" style={{ padding: '0.5rem 1rem' }}>
                        <span>{p.name}</span>
                        <button className="btn" style={{ padding: '0.25rem 0.5rem', color: 'var(--color-danger)', fontSize: '0.75rem' }} onClick={() => handleDeletePhase(p.id)}>✕ Remove</button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {!loading && activeTab === 'logins' && (
        <div className="grid-2">
          {/* Add/Edit Login Form Card */}
          <div className="card">
            <h3 style={{ marginBottom: '1.5rem', fontWeight: 800 }}>
              {editingUser ? 'Edit Login Account' : 'Create New Login Account'}
            </h3>
            <form onSubmit={handleSaveUser}>
              <div className="form-group" style={{ marginBottom: '1.25rem' }}>
                <label>Display Name *</label>
                <input
                  type="text"
                  className="form-control"
                  placeholder="e.g. John Doe"
                  value={editingUser ? editingUser.name : userForm.name}
                  onChange={e => editingUser 
                    ? setEditingUser({ ...editingUser, name: e.target.value })
                    : setUserForm({ ...userForm, name: e.target.value })
                  }
                  required
                />
              </div>

              <div className="form-group" style={{ marginBottom: '1.25rem' }}>
                <label>Username *</label>
                <input
                  type="text"
                  className="form-control"
                  placeholder="e.g. john_office"
                  value={editingUser ? editingUser.username : userForm.username}
                  onChange={e => editingUser
                    ? setEditingUser({ ...editingUser, username: e.target.value })
                    : setUserForm({ ...userForm, username: e.target.value })
                  }
                  required
                />
              </div>

              <div className="form-group" style={{ marginBottom: '1.25rem' }}>
                <label>
                  {editingUser ? 'Password (Leave blank to keep current)' : 'Password *'}
                </label>
                <input
                  type="password"
                  className="form-control"
                  placeholder={editingUser ? '••••••••' : 'Enter passcode'}
                  value={editingUser ? (editingUser.password || '') : userForm.password}
                  onChange={e => editingUser
                    ? setEditingUser({ ...editingUser, password: e.target.value })
                    : setUserForm({ ...userForm, password: e.target.value })
                  }
                  required={!editingUser}
                />
              </div>

              <div className="form-group" style={{ marginBottom: '1.5rem' }}>
                <label>Role Assignment *</label>
                <select
                  className="form-control"
                  value={editingUser ? editingUser.role : userForm.role}
                  onChange={e => editingUser
                    ? setEditingUser({ ...editingUser, role: e.target.value })
                    : setUserForm({ ...userForm, role: e.target.value })
                  }
                  required
                >
                  <option value="admin">Administrator (Full Access)</option>
                  <option value="director">Director (Reports & Metrics)</option>
                  <option value="coordinator">Admissions Coordinator (Final Admitter)</option>
                  <option value="office">Office Verification Staff (Documents Desk)</option>
                  <option value="accounts">Accounts Officer (Fee Desk)</option>
                </select>
              </div>

              <div style={{ display: 'flex', gap: '0.75rem' }}>
                <button type="submit" className="btn btn-primary" style={{ flex: 1 }}>
                  {editingUser ? 'Update Login' : 'Create Login'}
                </button>
                {editingUser && (
                  <button
                    type="button"
                    className="btn"
                    style={{ border: '1px solid var(--border-medium)' }}
                    onClick={() => setEditingUser(null)}
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>
          </div>

          {/* Logins List Card */}
          <div className="card">
            <h3 style={{ marginBottom: '1.5rem', fontWeight: 800 }}>Authorized Staff Logins</h3>
            <div className="table-responsive">
              <table className="table-custom" style={{ width: '100%' }}>
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Username</th>
                    <th>Role</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {usersList.length === 0 ? (
                    <tr>
                      <td colSpan="4" style={{ textAlign: 'center', color: 'var(--text-secondary)' }}>
                        No users configured.
                      </td>
                    </tr>
                  ) : (
                    usersList.map(u => (
                      <tr key={u.id}>
                        <td><strong>{u.name}</strong></td>
                        <td><code>{u.username}</code></td>
                        <td>
                          <span className={`badge ${
                            u.role === 'admin' ? 'badge-success' :
                            u.role === 'director' ? 'badge-info' : 'badge-warning'
                          }`} style={{ fontSize: '0.7rem' }}>
                            {u.role === 'admin' ? 'Admin' :
                             u.role === 'director' ? 'Director' :
                             u.role === 'coordinator' ? 'Coordinator' :
                             u.role === 'office' ? 'Office Desk' : 'Accounts Desk'}
                          </span>
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: '0.5rem' }}>
                            <button
                              className="btn"
                              style={{ padding: '0.25rem 0.5rem', fontSize: '0.7rem', color: 'var(--primary)', border: '1px solid var(--border-light)', background: 'white' }}
                              onClick={() => setEditingUser({ id: u.id, name: u.name, username: u.username, password: '', role: u.role })}
                            >
                              Edit
                            </button>
                            <button
                              className="btn"
                              style={{ padding: '0.25rem 0.5rem', fontSize: '0.7rem', color: 'var(--color-danger)', border: '1px solid var(--border-light)', background: 'white' }}
                              onClick={() => handleDeleteUser(u.id, u.username)}
                              disabled={u.username === 'admin'}
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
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
                  {config.categories.map(c => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>

              <div className="form-group" style={{ margin: 0 }}>
                <label style={{ fontSize: '0.75rem', fontWeight: 'bold' }}>Phase</label>
                <select className="form-control" style={{ padding: '0.5rem 0.75rem', fontSize: '0.85rem' }} value={dirPhase} onChange={e => setDirPhase(e.target.value)}>
                  <option value="">All Phases</option>
                  {config.categories.find(c => c.id.toString() === dirCategory)?.phases.map(p => (
                    <option key={p.id} value={p.name}>{p.name}</option>
                  ))}
                </select>
              </div>

              <div className="form-group" style={{ margin: 0 }}>
                <label style={{ fontSize: '0.75rem', fontWeight: 'bold' }}>Branch</label>
                <select className="form-control" style={{ padding: '0.5rem 0.75rem', fontSize: '0.85rem' }} value={dirBranch} onChange={e => setDirBranch(e.target.value)}>
                  <option value="">All Branches</option>
                  {config.departments && config.departments.map(d => (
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
              const mainScroll = document.getElementById('student-dir-table-wrap');
              if (mainScroll && mainScroll.scrollLeft !== target.scrollLeft) {
                mainScroll.scrollLeft = target.scrollLeft;
              }
            }}
          >
            <div style={{ width: '1200px', height: '1px' }}></div>
          </div>

          <div 
            id="student-dir-table-wrap"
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

      {activeTab === 'livetv' && (
        <div>
          {/* Dashboard Header */}
          <div className="card" style={{ marginBottom: '2rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
            <div>
              <h2 style={{ margin: 0, fontWeight: 900, display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--primary)', fontSize: '1.5rem' }}>
                📺 GVP Admissions LIVE Queue Monitor Board
              </h2>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', margin: '0.25rem 0 0 0' }}>
                Real-time tracking of candidate verification steps. Displays active student counts waiting at each verification desk.
              </p>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', background: '#ecfdf5', border: '1px solid #10b981', padding: '0.5rem 1rem', borderRadius: '20px', color: '#047857', fontWeight: 'bold', fontSize: '0.85rem' }}>
              <span className="live-dot" style={{ width: '8px', height: '8px', background: '#10b981', borderRadius: '50%', display: 'inline-block', animation: 'pulse 1.5s infinite' }}></span>
              LIVE CONNECTED (Auto-refreshing)
            </div>
          </div>

          {/* Quick Metrics */}
          <div className="grid-4" style={{ gap: '1rem', marginBottom: '2rem' }}>
            <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderLeft: '4px solid #3b82f6', margin: 0 }}>
              <div>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 'bold' }}>Waiting at Office</span>
                <h3 style={{ fontSize: '1.75rem', fontWeight: 900, margin: '0.25rem 0 0 0' }}>
                  {liveTVStudents.filter(s => s.status === 'form_filled').length}
                </h3>
              </div>
              <div style={{ background: '#eff6ff', color: '#3b82f6', width: '40px', height: '40px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold' }}>🏢</div>
            </div>
            <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderLeft: '4px solid #eab308', margin: 0 }}>
              <div>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 'bold' }}>Waiting at Accounts</span>
                <h3 style={{ fontSize: '1.75rem', fontWeight: 900, margin: '0.25rem 0 0 0' }}>
                  {liveTVStudents.filter(s => s.status === 'certificates_verified').length}
                </h3>
              </div>
              <div style={{ background: '#fef9c3', color: '#eab308', width: '40px', height: '40px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold' }}>💸</div>
            </div>
            <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderLeft: '4px solid #a855f7', margin: 0 }}>
              <div>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 'bold' }}>Waiting Coordinator</span>
                <h3 style={{ fontSize: '1.75rem', fontWeight: 900, margin: '0.25rem 0 0 0' }}>
                  {liveTVStudents.filter(s => s.status === 'fee_paid').length}
                </h3>
              </div>
              <div style={{ background: '#f3e8ff', color: '#a855f7', width: '40px', height: '40px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold' }}>🛡️</div>
            </div>
            <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderLeft: '4px solid #10b981', margin: 0 }}>
              <div>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 'bold' }}>Total Admitted</span>
                <h3 style={{ fontSize: '1.75rem', fontWeight: 900, margin: '0.25rem 0 0 0' }}>
                  {liveTVStudents.filter(s => s.status === 'admitted').length}
                </h3>
              </div>
              <div style={{ background: '#d1fae5', color: '#10b981', width: '40px', height: '40px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold' }}>🎓</div>
            </div>
          </div>

          {/* Kanban Columns */}
          <div className="grid-4" style={{ gap: '1.25rem', alignItems: 'flex-start' }}>
            
            {/* Column 1 */}
            <div className="card" style={{ background: '#f8fafc', padding: '1rem', border: '1px solid var(--border-light)', margin: 0 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', borderBottom: '2px solid #3b82f6', paddingBottom: '0.5rem' }}>
                <h4 style={{ margin: 0, fontWeight: 800, fontSize: '0.85rem' }}>🏢 Office Desk Queue</h4>
                <span className="badge badge-info">{liveTVStudents.filter(s => s.status === 'form_filled').length}</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', maxHeight: '450px', overflowY: 'auto', paddingRight: '2px' }}>
                {liveTVStudents.filter(s => s.status === 'form_filled').length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-secondary)', fontSize: '0.8rem' }}>Queue empty</div>
                ) : (
                  liveTVStudents.filter(s => s.status === 'form_filled').map(s => (
                    <div key={s.id} className="card" style={{ padding: '0.75rem', margin: 0, border: '1px solid #e2e8f0', boxShadow: 'none' }}>
                      <div style={{ fontWeight: 'bold', fontSize: '0.85rem', marginBottom: '0.25rem' }}>{s.name}</div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                        <span>HT: {s.hall_ticket}</span>
                        <span className="badge badge-info" style={{ fontSize: '0.6rem' }}>{s.branch}</span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Column 2 */}
            <div className="card" style={{ background: '#f8fafc', padding: '1rem', border: '1px solid var(--border-light)', margin: 0 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', borderBottom: '2px solid #eab308', paddingBottom: '0.5rem' }}>
                <h4 style={{ margin: 0, fontWeight: 800, fontSize: '0.85rem' }}>💸 Accounts Desk Queue</h4>
                <span className="badge badge-warning">{liveTVStudents.filter(s => s.status === 'certificates_verified').length}</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', maxHeight: '450px', overflowY: 'auto', paddingRight: '2px' }}>
                {liveTVStudents.filter(s => s.status === 'certificates_verified').length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-secondary)', fontSize: '0.8rem' }}>Queue empty</div>
                ) : (
                  liveTVStudents.filter(s => s.status === 'certificates_verified').map(s => (
                    <div key={s.id} className="card" style={{ padding: '0.75rem', margin: 0, border: '1px solid #e2e8f0', boxShadow: 'none' }}>
                      <div style={{ fontWeight: 'bold', fontSize: '0.85rem', marginBottom: '0.25rem' }}>{s.name}</div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                        <span>HT: {s.hall_ticket}</span>
                        <span className="badge badge-info" style={{ fontSize: '0.6rem' }}>{s.branch}</span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Column 3 */}
            <div className="card" style={{ background: '#f8fafc', padding: '1rem', border: '1px solid var(--border-light)', margin: 0 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', borderBottom: '2px solid #a855f7', paddingBottom: '0.5rem' }}>
                <h4 style={{ margin: 0, fontWeight: 800, fontSize: '0.85rem' }}>🛡️ Coordinator Inbox</h4>
                <span className="badge" style={{ background: '#f3e8ff', color: '#a855f7' }}>{liveTVStudents.filter(s => s.status === 'fee_paid').length}</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', maxHeight: '450px', overflowY: 'auto', paddingRight: '2px' }}>
                {liveTVStudents.filter(s => s.status === 'fee_paid').length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-secondary)', fontSize: '0.8rem' }}>Queue empty</div>
                ) : (
                  liveTVStudents.filter(s => s.status === 'fee_paid').map(s => (
                    <div key={s.id} className="card" style={{ padding: '0.75rem', margin: 0, border: '1px solid #e2e8f0', boxShadow: 'none' }}>
                      <div style={{ fontWeight: 'bold', fontSize: '0.85rem', marginBottom: '0.25rem' }}>{s.name}</div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                        <span>HT: {s.hall_ticket}</span>
                        <span className="badge badge-info" style={{ fontSize: '0.6rem' }}>{s.branch}</span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Column 4 */}
            <div className="card" style={{ background: '#f8fafc', padding: '1rem', border: '1px solid var(--border-light)', margin: 0 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', borderBottom: '2px solid #10b981', paddingBottom: '0.5rem' }}>
                <h4 style={{ margin: 0, fontWeight: 800, fontSize: '0.85rem' }}>🎓 Fully Registered</h4>
                <span className="badge badge-success">{liveTVStudents.filter(s => s.status === 'admitted').length}</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', maxHeight: '450px', overflowY: 'auto', paddingRight: '2px' }}>
                {liveTVStudents.filter(s => s.status === 'admitted').length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-secondary)', fontSize: '0.8rem' }}>Queue empty</div>
                ) : (
                  liveTVStudents.filter(s => s.status === 'admitted').map(s => (
                    <div key={s.id} className="card" style={{ padding: '0.75rem', margin: 0, border: '1px solid #e2e8f0', boxShadow: 'none' }}>
                      <div style={{ fontWeight: 'bold', fontSize: '0.85rem', marginBottom: '0.25rem' }}>{s.name}</div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                        <span>HT: {s.hall_ticket}</span>
                        <span className="badge badge-info" style={{ fontSize: '0.6rem' }}>{s.branch}</span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

          </div>
        </div>
      )}

      {activeTab === 'backup' && (
        <div className="card">
          <div style={{ marginBottom: '1.5rem', borderBottom: '1px solid var(--border-light)', paddingBottom: '1rem' }}>
            <h3 style={{ margin: 0, fontWeight: 900 }}>💾 Database Maintenance & Backups</h3>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', margin: '0.25rem 0 0 0' }}>
              Download complete snapshots of your admissions database. Backups are structured in JSON format.
            </p>
          </div>

          <div className="grid-2" style={{ gap: '2rem', alignItems: 'flex-start' }}>
            <div className="card" style={{ margin: 0, border: '1px solid var(--border-light)', background: '#f8fafc' }}>
              <h4 style={{ fontWeight: 'bold', marginBottom: '0.75rem', fontSize: '1rem' }}>Automated Daily Backup Status</h4>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', fontSize: '0.85rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--border-light)', paddingBottom: '0.5rem' }}>
                  <span>Automatic Backups:</span>
                  <strong style={{ color: 'var(--color-success)' }}>✓ ACTIVE</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--border-light)', paddingBottom: '0.5rem' }}>
                  <span>Frequency:</span>
                  <strong>Every 24 Hours (Daily)</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--border-light)', paddingBottom: '0.5rem' }}>
                  <span>Storage Engine:</span>
                  <strong>PostgreSQL Local Dump</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Self-Healing Audits:</span>
                  <strong style={{ color: 'var(--color-success)' }}>✓ ENABLED</strong>
                </div>
              </div>
            </div>

            <div className="card" style={{ margin: 0, border: '1px solid var(--border-light)' }}>
              <h4 style={{ fontWeight: 'bold', marginBottom: '0.75rem', fontSize: '1rem' }}>Manual Snapshot Export</h4>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '1.5rem' }}>
                Generate an immediate complete backup of all candidate profiles, payments, slide logs, and category rules.
              </p>
              
              <a 
                href="/api/backup/download" 
                download 
                className="btn btn-primary"
                style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', textDecoration: 'none', fontWeight: 'bold', justifyContent: 'center', padding: '0.75rem 1.5rem', borderRadius: 'var(--radius-sm)' }}
              >
                📥 Generate & Download Backup (.json)
              </a>
            </div>
          </div>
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

      </main>

      <CustomModal
        isOpen={modalState.isOpen}
        title={modalState.title}
        message={modalState.message}
        type={modalState.type}
        confirmText={modalState.confirmText}
        cancelText={modalState.cancelText}
        onConfirm={modalState.onConfirm}
        onCancel={modalState.onCancel}
      />
    </div>
  );
}
