const express = require('express');
const router = express.Router();
const multer = require('multer');
const XLSX = require('xlsx');
const db = require('./database');
const jwt = require('./jwt');

// Configure multer for file uploads
const upload = multer({ storage: multer.memoryStorage() });

let sseClients = [];

const broadcastStatusChange = (studentId) => {
  const payload = JSON.stringify({ type: 'status_change', studentId });
  sseClients.forEach(client => {
    try {
      client.write(`data: ${payload}\n\n`);
    } catch (err) {
      console.error('Error writing to SSE client:', err);
    }
  });
};

// Authentication & Role Check Middlewares
const authenticateToken = (req, res, next) => {
  // Allow login, student login, config reads, and SSE connection routes to load without token verification
  const publicRoutes = ['/auth/login', '/auth/student-login', '/analytics/events'];
  if (publicRoutes.some(route => req.path.startsWith(route))) {
    return next();
  }

  // Also allow GET /config (read-only settings queries for student portal & logins)
  if (req.path.startsWith('/config') && req.method === 'GET') {
    return next();
  }

  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ success: false, message: 'Access Denied: Session Token Required' });
  }

  const decoded = jwt.verifyToken(token);
  if (!decoded) {
    return res.status(403).json({ success: false, message: 'Access Denied: Session Expired or Invalid' });
  }

  req.user = decoded;
  next();
};

const requireRole = (roles) => {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ success: false, message: 'Access Denied: Unauthorized Action' });
    }
    next();
  };
};

// Mount global authorization middleware
router.use(authenticateToken);

// Restrict all non-GET config endpoints to admins
router.use('/config', (req, res, next) => {
  if (req.method !== 'GET') {
    return requireRole(['admin'])(req, res, next);
  }
  next();
});

// 1. Database-backed Authentication
router.post('/auth/login', async (req, res) => {
  const { username, password } = req.body;
  try {
    const user = await db.get('SELECT * FROM users WHERE username = $1', [username.trim()]);
    if (user && db.verifyPassword(password, user.password)) {
      const token = jwt.signToken({ id: user.id, username: user.username, role: user.role });
      return res.json({ success: true, token, role: user.role, name: user.name, username: user.username });
    }
    return res.status(401).json({ success: false, message: 'Invalid credentials' });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ success: false, message: 'Authentication error' });
  }
});

// 1.2 User Management CRUD
router.get('/users', requireRole(['admin']), async (req, res) => {
  try {
    const users = await db.all('SELECT id, username, role, name, created_at FROM users ORDER BY id ASC');
    return res.json({ success: true, users });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ success: false, message: 'Error retrieving users' });
  }
});

router.post('/users', requireRole(['admin']), async (req, res) => {
  const { username, password, role, name } = req.body;
  if (!username || !password || !role || !name) {
    return res.status(400).json({ success: false, message: 'All fields are required.' });
  }
  try {
    const existing = await db.get('SELECT id FROM users WHERE username = $1', [username.trim()]);
    if (existing) {
      return res.status(400).json({ success: false, message: 'Username already exists.' });
    }
    await db.run(
      'INSERT INTO users (username, password, role, name) VALUES ($1, $2, $3, $4)',
      [username.trim(), db.hashPassword(password), role, name.trim()]
    );
    return res.json({ success: true, message: 'User created successfully.' });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ success: false, message: 'Error creating user' });
  }
});

router.put('/users/:id', requireRole(['admin']), async (req, res) => {
  const { username, password, role, name } = req.body;
  const userId = req.params.id;
  if (!username || !role || !name) {
    return res.status(400).json({ success: false, message: 'Name, username, and role are required.' });
  }
  try {
    const existing = await db.get('SELECT id FROM users WHERE username = $1 AND id <> $2', [username.trim(), userId]);
    if (existing) {
      return res.status(400).json({ success: false, message: 'Username is taken by another user.' });
    }

    if (password && password.trim()) {
      await db.run(
        'UPDATE users SET username = $1, password = $2, role = $3, name = $4 WHERE id = $5',
        [username.trim(), db.hashPassword(password), role, name.trim(), userId]
      );
    } else {
      await db.run(
        'UPDATE users SET username = $1, role = $2, name = $3 WHERE id = $4',
        [username.trim(), role, name.trim(), userId]
      );
    }
    return res.json({ success: true, message: 'User updated successfully.' });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ success: false, message: 'Error updating user' });
  }
});

router.delete('/users/:id', requireRole(['admin']), async (req, res) => {
  const userId = req.params.id;
  try {
    const user = await db.get('SELECT username FROM users WHERE id = $1', [userId]);
    if (user && user.username === 'admin') {
      return res.status(400).json({ success: false, message: 'Cannot delete the primary administrator account.' });
    }
    await db.run('DELETE FROM users WHERE id = $1', [userId]);
    return res.json({ success: true, message: 'User deleted successfully.' });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ success: false, message: 'Error deleting user' });
  }
});

// 2. Student validation login
router.post('/auth/student-login', async (req, res) => {
  const { hallTicket, rank } = req.body;
  try {
    const student = await db.get(
      'SELECT s.*, c.name as category_name, sub.name as subcategory_name FROM students s ' +
      'JOIN categories c ON s.category_id = c.id ' +
      'JOIN subcategories sub ON s.subcategory_id = sub.id ' +
      'WHERE s.hall_ticket = $1 AND s.rank = $2',
      [hallTicket.trim(), parseInt(rank)]
    );

    if (student) {
      if (student.status === 'cancelled') {
        return res.status(400).json({ success: false, message: 'Your allotment has been cancelled.' });
      }
      return res.json({ success: true, student });
    }

    return res.status(404).json({ success: false, message: 'Invalid Hall Ticket or Rank details. Please check and try again.' });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ success: false, message: 'Database error' });
  }
});

// 3. Get configuration data
router.get('/config', async (req, res) => {
  try {
    const categories = await db.all('SELECT * FROM categories');
    const subcategories = await db.all('SELECT * FROM subcategories');
    const phases = await db.all('SELECT * FROM phases');
    const certificates = await db.all('SELECT * FROM certificates');
    const customFields = await db.all('SELECT * FROM custom_fields ORDER BY sort_order ASC, id ASC');
    const academicYears = await db.all('SELECT * FROM academic_years ORDER BY name DESC');
    const departments = await db.all('SELECT * FROM departments ORDER BY id ASC');

    const catMap = categories.map(cat => ({
      ...cat,
      subcategories: subcategories.filter(sub => sub.category_id === cat.id),
      phases: phases.filter(ph => ph.category_id === cat.id)
    }));

    return res.json({
      success: true,
      categories: catMap,
      certificates,
      customFields,
      academicYears,
      departments
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ success: false, message: 'Database error' });
  }
});

// 4. Admin configuration routes
// Categories
router.post('/config/categories', async (req, res) => {
  const { name } = req.body;
  try {
    const result = await db.run('INSERT INTO categories (name) VALUES ($1) RETURNING id', [name]);
    return res.json({ success: true, id: result.lastID, name });
  } catch (error) {
    return res.status(400).json({ success: false, message: 'Category already exists' });
  }
});

router.delete('/config/categories/:id', async (req, res) => {
  try {
    await db.run('DELETE FROM categories WHERE id = $1', [req.params.id]);
    return res.json({ success: true });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Error deleting category' });
  }
});

// Subcategories
router.post('/config/subcategories', async (req, res) => {
  const { categoryId, name } = req.body;
  try {
    const result = await db.run('INSERT INTO subcategories (category_id, name) VALUES ($1, $2) RETURNING id', [categoryId, name]);
    return res.json({ success: true, id: result.lastID, categoryId, name });
  } catch (error) {
    return res.status(400).json({ success: false, message: 'Subcategory already exists' });
  }
});

router.delete('/config/subcategories/:id', async (req, res) => {
  try {
    await db.run('DELETE FROM subcategories WHERE id = $1', [req.params.id]);
    return res.json({ success: true });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Error deleting subcategory' });
  }
});

// Phases
router.post('/config/phases', async (req, res) => {
  const { categoryId, name } = req.body;
  try {
    const result = await db.run('INSERT INTO phases (category_id, name) VALUES ($1, $2) RETURNING id', [categoryId, name]);
    return res.json({ success: true, id: result.lastID, categoryId, name });
  } catch (error) {
    return res.status(400).json({ success: false, message: 'Phase already exists' });
  }
});

router.delete('/config/phases/:id', async (req, res) => {
  try {
    await db.run('DELETE FROM phases WHERE id = $1', [req.params.id]);
    return res.json({ success: true });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Error deleting phase' });
  }
});

// Certificates
router.post('/config/certificates', async (req, res) => {
  const { name } = req.body;
  try {
    const result = await db.run('INSERT INTO certificates (name) VALUES ($1) RETURNING id', [name]);
    return res.json({ success: true, id: result.lastID, name });
  } catch (error) {
    return res.status(400).json({ success: false, message: 'Certificate already exists' });
  }
});

router.delete('/config/certificates/:id', async (req, res) => {
  try {
    await db.run('DELETE FROM certificates WHERE id = $1', [req.params.id]);
    return res.json({ success: true });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Error deleting certificate' });
  }
});

// Custom fields
router.post('/config/custom-fields', async (req, res) => {
  const { label, type, options, required } = req.body;
  try {
    const optsStr = options ? JSON.stringify(options) : '';
    const result = await db.run(
      'INSERT INTO custom_fields (label, type, options, required) VALUES ($1, $2, $3, $4) RETURNING id',
      [label, type, optsStr, required ? 1 : 0]
    );
    return res.json({ success: true, id: result.lastID, label, type, options, required });
  } catch (error) {
    return res.status(400).json({ success: false, message: 'Field already exists' });
  }
});

router.delete('/config/custom-fields/:id', async (req, res) => {
  try {
    await db.run('DELETE FROM custom_fields WHERE id = $1', [req.params.id]);
    return res.json({ success: true });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Error deleting custom field' });
  }
});

// Edit custom field
router.put('/config/custom-fields/:id', async (req, res) => {
  const { id } = req.params;
  const { label, type, options, required } = req.body;
  try {
    const optsStr = options ? JSON.stringify(options) : '';
    await db.run(
      'UPDATE custom_fields SET label = $1, type = $2, options = $3, required = $4 WHERE id = $5',
      [label, type, optsStr, required ? 1 : 0, parseInt(id)]
    );
    return res.json({ success: true });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Error updating custom field: ' + error.message });
  }
});

// Reorder custom fields
router.post('/config/custom-fields/reorder', async (req, res) => {
  const { id, direction } = req.body;
  try {
    const fields = await db.all('SELECT * FROM custom_fields ORDER BY sort_order ASC, id ASC');
    const index = fields.findIndex(f => f.id === parseInt(id));
    if (index === -1) {
      return res.status(400).json({ success: false, message: 'Field not found' });
    }

    // Repair sort_orders to be sequential if they are all 0 or duplicate
    for (let i = 0; i < fields.length; i++) {
      if (fields[i].sort_order !== i) {
        await db.run('UPDATE custom_fields SET sort_order = $1 WHERE id = $2', [i, fields[i].id]);
        fields[i].sort_order = i;
      }
    }

    let targetIndex = -1;
    if (direction === 'up' && index > 0) {
      targetIndex = index - 1;
    } else if (direction === 'down' && index < fields.length - 1) {
      targetIndex = index + 1;
    }

    if (targetIndex !== -1) {
      const currentField = fields[index];
      const targetField = fields[targetIndex];

      // Swap their sort orders
      const tempOrder = currentField.sort_order;
      await db.run('UPDATE custom_fields SET sort_order = $1 WHERE id = $2', [targetField.sort_order, currentField.id]);
      await db.run('UPDATE custom_fields SET sort_order = $1 WHERE id = $2', [tempOrder, targetField.id]);
    }

    return res.json({ success: true });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: err.message });
  }
});

// Departments CRUD
router.post('/config/departments', async (req, res) => {
  const { name, shortName, seats } = req.body;
  try {
    const result = await db.run(
      'INSERT INTO departments (name, short_name, seats) VALUES ($1, $2, $3) RETURNING id',
      [name.trim(), shortName.trim().toUpperCase(), parseInt(seats) || 60]
    );
    return res.json({ success: true, id: result.lastID });
  } catch (error) {
    return res.status(400).json({ success: false, message: 'Department already exists or input invalid: ' + error.message });
  }
});

router.put('/config/departments/:id', async (req, res) => {
  const { id } = req.params;
  const { name, shortName, seats } = req.body;
  try {
    await db.run(
      'UPDATE departments SET name = $1, short_name = $2, seats = $3 WHERE id = $4',
      [name.trim(), shortName.trim().toUpperCase(), parseInt(seats) || 60, parseInt(id)]
    );
    return res.json({ success: true });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Update failed: ' + error.message });
  }
});

router.delete('/config/departments/:id', async (req, res) => {
  try {
    await db.run('DELETE FROM departments WHERE id = $1', [parseInt(req.params.id)]);
    return res.json({ success: true });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Delete failed: ' + error.message });
  }
});

// Academic Years CRUD
router.post('/config/academic-years', async (req, res) => {
  const { name } = req.body;
  try {
    const result = await db.run('INSERT INTO academic_years (name) VALUES ($1) RETURNING id', [name]);
    return res.json({ success: true, id: result.lastID, name, isActive: 0 });
  } catch (error) {
    return res.status(400).json({ success: false, message: 'Academic Year already exists' });
  }
});

router.post('/config/academic-years/:id/activate', async (req, res) => {
  const id = parseInt(req.params.id);
  try {
    await db.run('UPDATE academic_years SET is_active = 0');
    await db.run('UPDATE academic_years SET is_active = 1 WHERE id = $1', [id]);
    return res.json({ success: true });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Error activating academic year' });
  }
});

router.delete('/config/academic-years/:id', async (req, res) => {
  try {
    await db.run('DELETE FROM academic_years WHERE id = $1', [req.params.id]);
    return res.json({ success: true });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Error deleting academic year' });
  }
});

// GET sample Excel allotment template containing 20 realistic Indian student entries
router.get('/students/sample-excel', async (req, res) => {
  try {
    const data = [
      { 'Hall Ticket': '55018201001', 'Rank': 1205, 'Applicant Name': 'Rahul Sharma', 'Gender': 'M', 'Caste': 'OC', 'Region': 'AU', 'Allotted Category': 'OC_GEN_AU' },
      { 'Hall Ticket': '55018201002', 'Rank': 3540, 'Applicant Name': 'Priya Patel', 'Gender': 'F', 'Caste': 'BC_A', 'Region': 'AU', 'Allotted Category': 'BC_A_GEN_AU' },
      { 'Hall Ticket': '55018201003', 'Rank': 4519, 'Applicant Name': 'Amit Verma', 'Gender': 'M', 'Caste': 'BC_B', 'Region': 'AU', 'Allotted Category': 'BC_B_GEN_AU' },
      { 'Hall Ticket': '55018201004', 'Rank': 8761, 'Applicant Name': 'Divya Reddy', 'Gender': 'F', 'Caste': 'OC', 'Region': 'SVU', 'Allotted Category': 'OC_GIRL_SVU' },
      { 'Hall Ticket': '55018201005', 'Rank': 12903, 'Applicant Name': 'Sandeep Kumar', 'Gender': 'M', 'Caste': 'SC', 'Region': 'AU', 'Allotted Category': 'SC_GEN_AU' },
      { 'Hall Ticket': '55018201006', 'Rank': 15872, 'Applicant Name': 'Ananya Rao', 'Gender': 'F', 'Caste': 'OC', 'Region': 'AU', 'Allotted Category': 'OC_GEN_AU' },
      { 'Hall Ticket': '55018201007', 'Rank': 21450, 'Applicant Name': 'Vikram Singh', 'Gender': 'M', 'Caste': 'ST', 'Region': 'AU', 'Allotted Category': 'ST_GEN_AU' },
      { 'Hall Ticket': '55018201008', 'Rank': 5430, 'Applicant Name': 'Kavitha Krishnan', 'Gender': 'F', 'Caste': 'BC_D', 'Region': 'SVU', 'Allotted Category': 'BC_D_GIRL_SVU' },
      { 'Hall Ticket': '55018201009', 'Rank': 9081, 'Applicant Name': 'Manoj Yadav', 'Gender': 'M', 'Caste': 'BC_D', 'Region': 'AU', 'Allotted Category': 'BC_D_GEN_AU' },
      { 'Hall Ticket': '55018201010', 'Rank': 3218, 'Applicant Name': 'Sneha Nair', 'Gender': 'F', 'Caste': 'OC', 'Region': 'NL', 'Allotted Category': 'OC_GEN_UR' },
      { 'Hall Ticket': '55018201011', 'Rank': 7654, 'Applicant Name': 'Rajesh Pillai', 'Gender': 'M', 'Caste': 'OC', 'Region': 'AU', 'Allotted Category': 'OC_GEN_AU' },
      { 'Hall Ticket': '55018201012', 'Rank': 11029, 'Applicant Name': 'Lakshmi Narasimhan', 'Gender': 'F', 'Caste': 'BC_A', 'Region': 'AU', 'Allotted Category': 'BC_A_GEN_AU' },
      { 'Hall Ticket': '55018201013', 'Rank': 19340, 'Applicant Name': 'Suresh Babu', 'Gender': 'M', 'Caste': 'SC', 'Region': 'SVU', 'Allotted Category': 'SC_GEN_SVU' },
      { 'Hall Ticket': '55018201014', 'Rank': 14890, 'Applicant Name': 'Harini Venkat', 'Gender': 'F', 'Caste': 'OC', 'Region': 'AU', 'Allotted Category': 'OC_GIRL_AU' },
      { 'Hall Ticket': '55018201015', 'Rank': 5102, 'Applicant Name': 'Karthik Raja', 'Gender': 'M', 'Caste': 'BC_C', 'Region': 'AU', 'Allotted Category': 'BC_C_GEN_AU' },
      { 'Hall Ticket': '55018201016', 'Rank': 6340, 'Applicant Name': 'Swathi Priya', 'Gender': 'F', 'Caste': 'BC_B', 'Region': 'AU', 'Allotted Category': 'BC_B_GIRL_AU' },
      { 'Hall Ticket': '55018201017', 'Rank': 24501, 'Applicant Name': 'Vijay Raghavan', 'Gender': 'M', 'Caste': 'ST', 'Region': 'SVU', 'Allotted Category': 'ST_GEN_SVU' },
      { 'Hall Ticket': '55018201018', 'Rank': 29803, 'Applicant Name': 'Meenakshi Sundaram', 'Gender': 'F', 'Caste': 'SC', 'Region': 'AU', 'Allotted Category': 'SC_GIRL_AU' },
      { 'Hall Ticket': '55018201019', 'Rank': 16120, 'Applicant Name': 'Prabhakar Reddy', 'Gender': 'M', 'Caste': 'OC', 'Region': 'AU', 'Allotted Category': 'OC_GEN_AU' },
      { 'Hall Ticket': '55018201020', 'Rank': 4390, 'Applicant Name': 'Shalini Gupta', 'Gender': 'F', 'Caste': 'OC', 'Region': 'NL', 'Allotted Category': 'OC_GEN_UR' }
    ];

    const depts = await db.all('SELECT short_name FROM departments ORDER BY id ASC');
    const branches = depts.map(d => d.short_name);
    const branchCount = branches.length || 5;

    data.forEach((row, index) => {
      row['Branch'] = branches[index % branchCount] || 'CSE';
    });

    const XLSX = require('xlsx');
    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'AllotmentTemplate');

    const buf = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });

    res.setHeader('Content-Disposition', 'attachment; filename="sample_allotment.xlsx"');
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    return res.send(buf);
  } catch (error) {
    console.error(error);
    return res.status(500).send('Error generating Excel template');
  }
});

// GET download database backup as structured JSON
router.get('/backup/download', requireRole(['admin']), async (req, res) => {
  try {
    const tables = [
      'academic_years',
      'categories',
      'subcategories',
      'phases',
      'departments',
      'custom_fields',
      'students',
      'student_certificates',
      'payments',
      'custom_field_values',
      'branch_slides'
    ];

    const backupData = {};
    for (const t of tables) {
      try {
        backupData[t] = await db.all(`SELECT * FROM ${t}`);
      } catch (e) {
        backupData[t] = [];
      }
    }

    const dateStr = new Date().toISOString().split('T')[0];
    res.setHeader('Content-Disposition', `attachment; filename="gvp_admissions_backup_${dateStr}.json"`);
    res.setHeader('Content-Type', 'application/json');
    return res.send(JSON.stringify(backupData, null, 2));
  } catch (error) {
    console.error(error);
    return res.status(500).send('Error generating database backup');
  }
});

// 5. Import government allotment list
router.post('/students/import', upload.single('file'), async (req, res) => {
  const { categoryId, subcategoryId, phaseName, academicYearId } = req.body;

  if (!req.file) {
    return res.status(400).json({ success: false, message: 'No file uploaded' });
  }

  try {
    const activeYear = await db.get('SELECT id FROM academic_years WHERE is_active = 1');
    const targetYearId = academicYearId ? parseInt(academicYearId) : (activeYear ? activeYear.id : null);

    if (!targetYearId) {
      return res.status(400).json({ success: false, message: 'No active academic year configured.' });
    }

    const workbook = XLSX.read(req.file.buffer, { type: 'buffer' });
    const sheetName = workbook.SheetNames[0];
    const sheet = workbook.Sheets[sheetName];
    const rawData = XLSX.utils.sheet_to_json(sheet);

    if (rawData.length === 0) {
      return res.status(400).json({ success: false, message: 'Uploaded sheet is empty' });
    }

    const findKey = (row, possibilities) => {
      const keys = Object.keys(row);
      for (const p of possibilities) {
        const match = keys.find(k => k.trim().toLowerCase().replace(/[\s_\.]/g, '') === p.toLowerCase().replace(/[\s_\.]/g, ''));
        if (match) return match;
      }
      return null;
    };

    const firstRow = rawData[0];
    const hallTicketKey = findKey(firstRow, ['Hall Ticket', 'HallTicketNumber', 'HallTicket', 'HTNo', 'HT Number']);
    const rankKey = findKey(firstRow, ['Rank', 'EAPCETRank', 'ECETRank', 'StudentRank']);
    const nameKey = findKey(firstRow, ['Applicant Name', 'CandidateName', 'StudentName', 'Name']);
    const genderKey = findKey(firstRow, ['Gender', 'Sex']);
    const casteKey = findKey(firstRow, ['Caste', 'Category']);
    const regionKey = findKey(firstRow, ['Region', 'Area']);
    const allottedCatKey = findKey(firstRow, ['Allotted Category', 'AllotmentCategory', 'SeatCategory']);
    const branchKey = findKey(firstRow, ['Branch', 'Course', 'BranchCode']);

    if (!hallTicketKey || !rankKey || !nameKey || !branchKey) {
      return res.status(400).json({
        success: false,
        message: 'Could not find required columns (Hall Ticket, Rank, Applicant Name, Branch) in the uploaded sheet.'
      });
    }

    // Filter by academicYearId in sliding/dropout checks
    const existingStudents = await db.all(
      'SELECT id, hall_ticket, branch, status, phase_name FROM students WHERE category_id = $1 AND subcategory_id = $2 AND academic_year_id = $3',
      [categoryId, subcategoryId, targetYearId]
    );

    const existingMap = {};
    existingStudents.forEach(s => {
      existingMap[s.hall_ticket] = s;
    });

    const newHallTickets = new Set();
    const slideLog = [];
    let inserted = 0;
    let updated = 0;

    for (const row of rawData) {
      const ht = (row[hallTicketKey] || '').toString().trim();
      const rank = parseInt(row[rankKey]);
      const name = (row[nameKey] || '').toString().trim();
      const gender = (row[genderKey] || 'M').toString().trim().toUpperCase()[0];
      const caste = (row[casteKey] || 'OC').toString().trim().toUpperCase().replace(/\s+/g, '_');
      const region = (row[regionKey] || 'AU').toString().trim().toUpperCase();
      const allottedCat = (row[allottedCatKey] || '').toString().trim().toUpperCase();
      const branch = (row[branchKey] || '').toString().trim().toUpperCase();

      if (!ht || isNaN(rank) || !name || !branch) continue;

      newHallTickets.add(ht);

      const existing = existingMap[ht];
      if (existing) {
        if (existing.branch !== branch) {
          slideLog.push({
            hallTicket: ht,
            name,
            fromBranch: existing.branch,
            toBranch: branch,
            fromPhase: existing.phase_name,
            toPhase: phaseName
          });

          await db.run(
            'INSERT INTO branch_slides (hall_ticket, student_name, from_branch, to_branch, from_phase, to_phase, academic_year_id) VALUES ($1, $2, $3, $4, $5, $6, $7)',
            [ht, name, existing.branch, branch, existing.phase_name, phaseName, targetYearId]
          );

          await db.run(
            'UPDATE students SET branch = $1, phase_name = $2, allotted_category = $3, updated_at = CURRENT_TIMESTAMP WHERE id = $4',
            [branch, phaseName, allottedCat, existing.id]
          );
        } else {
          await db.run(
            'UPDATE students SET phase_name = $1, allotted_category = $2, updated_at = CURRENT_TIMESTAMP WHERE id = $3',
            [phaseName, allottedCat, existing.id]
          );
        }
        updated++;
      } else {
        await db.run(
          'INSERT INTO students (hall_ticket, rank, name, gender, caste, region, allotted_category, branch, phase_name, category_id, subcategory_id, status, academic_year_id) ' +
          'VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)',
          [ht, rank, name, gender, caste, region, allottedCat, branch, phaseName, categoryId, subcategoryId, 'imported', targetYearId]
        );
        inserted++;
      }
    }

    let dropoutsCount = 0;
    for (const ht of Object.keys(existingMap)) {
      if (!newHallTickets.has(ht) && existingMap[ht].status !== 'cancelled') {
        await db.run(
          "UPDATE students SET status = 'cancelled', coordinator_remarks = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2",
          [`Dropped out in phase ${phaseName} (Self reporting not done)`, existingMap[ht].id]
        );
        dropoutsCount++;
      }
    }

    broadcastStatusChange(null);
    return res.json({
      success: true,
      message: `Import complete. Inserted: ${inserted}, Updated: ${updated}, Dropouts: ${dropoutsCount}`,
      inserted,
      updated,
      dropouts: dropoutsCount,
      slides: slideLog.length
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ success: false, message: 'Error processing allotment file: ' + error.message });
  }
});

// 6. Manual Registration of Category-B / SPOT Student
router.post('/students/register-catb', async (req, res) => {
  const { hallTicket, rank, name, gender, caste, region, branch, phaseName, categoryId, subcategoryId, academicYearId } = req.body;
  try {
    const activeYear = await db.get('SELECT id FROM academic_years WHERE is_active = 1');
    const targetYearId = academicYearId ? parseInt(academicYearId) : (activeYear ? activeYear.id : null);

    if (!targetYearId) {
      return res.status(400).json({ success: false, message: 'No active academic year configured.' });
    }

    const htVal = hallTicket ? hallTicket.trim() : 'CATB-' + Date.now();
    const rankVal = rank ? parseInt(rank) : 0;

    // Execute within a PostgreSQL transaction with row locks
    await db.run('BEGIN');
    try {
      const dept = await db.get('SELECT seats FROM departments WHERE short_name = $1 FOR UPDATE', [branch]);
      if (dept) {
        const occupied = await db.get(
          'SELECT COUNT(*) as count FROM students WHERE branch = $1 AND academic_year_id = $2 AND status <> \'cancelled\'',
          [branch, targetYearId]
        );
        if (parseInt(occupied.count) >= dept.seats) {
          await db.run('ROLLBACK');
          return res.status(400).json({ success: false, message: `The branch ${branch} has reached its maximum capacity of ${dept.seats} seats.` });
        }
      }

      await db.run(
        'INSERT INTO students (hall_ticket, rank, name, gender, caste, region, allotted_category, branch, phase_name, category_id, subcategory_id, status, academic_year_id) ' +
        'VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)',
        [htVal, rankVal, name.trim(), gender, caste, region, 'MANAGEMENT', branch, phaseName, categoryId, subcategoryId, 'form_filled', targetYearId]
      );

      await db.run('COMMIT');
      broadcastStatusChange(null);
      return res.json({ success: true, message: 'Student registered successfully under Category-B/SPOT.' });
    } catch (e) {
      await db.run('ROLLBACK');
      throw e;
    }
  } catch (error) {
    console.error(error);
    return res.status(400).json({ success: false, message: error.message || 'Student with this Hall Ticket already exists.' });
  }
});

// 7. Get student list
router.get('/students', async (req, res) => {
  const { categoryId, branch, status, search, academicYearId } = req.query;
  try {
    const activeYear = await db.get('SELECT id FROM academic_years WHERE is_active = 1');
    const targetYearId = academicYearId ? parseInt(academicYearId) : (activeYear ? activeYear.id : null);

    let sql = 'SELECT s.*, c.name as category_name, sub.name as subcategory_name FROM students s ' +
              'JOIN categories c ON s.category_id = c.id ' +
              'JOIN subcategories sub ON s.subcategory_id = sub.id WHERE 1=1';
    const params = [];
    let pCount = 1;

    if (categoryId) {
      sql += ` AND s.category_id = $${pCount++}`;
      params.push(categoryId);
    }
    if (branch) {
      sql += ` AND s.branch = $${pCount++}`;
      params.push(branch);
    }
    if (status) {
      sql += ` AND s.status = $${pCount++}`;
      params.push(status);
    }
    if (targetYearId) {
      sql += ` AND s.academic_year_id = $${pCount++}`;
      params.push(targetYearId);
    }
    if (req.query.phase) {
      sql += ` AND s.phase_name = $${pCount++}`;
      params.push(req.query.phase);
    }
    if (search) {
      sql += ` AND (s.name ILIKE $${pCount} OR s.hall_ticket LIKE $${pCount} OR s.rank = $${pCount + 1})`;
      params.push(`%${search}%`);
      const parsedRank = parseInt(search);
      const isWithinIntRange = !isNaN(parsedRank) && parsedRank >= -2147483648 && parsedRank <= 2147483647;
      params.push(isWithinIntRange ? parsedRank : -1);
      pCount += 2;
    }

    sql += ' ORDER BY s.rank ASC';
    const students = await db.all(sql, params);
    return res.json({ success: true, students });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ success: false, message: 'Error retrieving students' });
  }
});

// 8. Get student detailed information
router.get('/students/:id', async (req, res) => {
  try {
    const student = await db.get(
      'SELECT s.*, c.name as category_name, sub.name as subcategory_name FROM students s ' +
      'JOIN categories c ON s.category_id = c.id ' +
      'JOIN subcategories sub ON s.subcategory_id = sub.id WHERE s.id = $1',
      [req.params.id]
    );

    if (!student) {
      return res.status(404).json({ success: false, message: 'Student not found' });
    }

    const customValues = await db.all(
      'SELECT scv.value, cf.label, cf.type, cf.id as field_id FROM student_custom_values scv ' +
      'JOIN custom_fields cf ON scv.field_id = cf.id ' +
      'WHERE scv.student_id = $1',
      [student.id]
    );

    const certificates = await db.all(
      'SELECT c.id as certificate_id, c.name, COALESCE(sc.status, \'not_submitted\') as status FROM certificates c ' +
      'LEFT JOIN student_certificates sc ON sc.certificate_id = c.id AND sc.student_id = $1',
      [student.id]
    );

    const payment = await db.get('SELECT * FROM payments WHERE student_id = $1', [student.id]);

    return res.json({
      success: true,
      student,
      customValues,
      certificates,
      payment: payment || { status: 'unpaid', amount: 0, receipt_number: '', payment_date: '' }
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ success: false, message: 'Error loading student details' });
  }
});

// 9. Student submits dynamic form
router.post('/students/:id/form', async (req, res) => {
  const { customValues } = req.body;
  const studentId = req.params.id;

  try {
    const student = await db.get('SELECT status FROM students WHERE id = $1', [studentId]);
    if (!student || student.status === 'cancelled') {
      return res.status(404).json({ success: false, message: 'Student not found or cancelled' });
    }

    for (const field of customValues) {
      await db.run(
        'INSERT INTO student_custom_values (student_id, field_id, value) VALUES ($1, $2, $3) ' +
        'ON CONFLICT (student_id, field_id) DO UPDATE SET value = EXCLUDED.value',
        [studentId, field.fieldId, field.value.toString()]
      );
    }

    if (student.status === 'imported') {
      await db.run(
        'UPDATE students SET status = \'form_filled\', updated_at = CURRENT_TIMESTAMP WHERE id = $1',
        [studentId]
      );
    }

    broadcastStatusChange(studentId);
    return res.json({ success: true, message: 'Student details submitted successfully!' });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ success: false, message: 'Error submitting details: ' + error.message });
  }
});

// 10. Office: verify certificates
router.post('/students/:id/office', async (req, res) => {
  const { certificates, verified } = req.body;
  const studentId = req.params.id;

  try {
    const student = await db.get('SELECT status FROM students WHERE id = $1', [studentId]);
    if (!student) return res.status(404).json({ success: false, message: 'Student not found' });

    for (const cert of certificates) {
      await db.run(
        'INSERT INTO student_certificates (student_id, certificate_id, status) VALUES ($1, $2, $3) ' +
        'ON CONFLICT (student_id, certificate_id) DO UPDATE SET status = EXCLUDED.status',
        [studentId, cert.certificateId, cert.status]
      );
    }

    if (verified) {
      await db.run(
        'UPDATE students SET status = \'certificates_verified\', updated_at = CURRENT_TIMESTAMP WHERE id = $1',
        [studentId]
      );
    } else {
      await db.run(
        'UPDATE students SET status = \'certificates_not_submitted\', updated_at = CURRENT_TIMESTAMP WHERE id = $1',
        [studentId]
      );
    }

    broadcastStatusChange(studentId);
    return res.json({ success: true, message: 'Certificates checklist saved successfully.' });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ success: false, message: 'Error saving certificates checklist' });
  }
});

// 11. Accounts: verify fee payment
router.post('/students/:id/accounts', async (req, res) => {
  const { paid, amount, receiptNumber, paymentDate } = req.body;
  const studentId = req.params.id;

  try {
    const student = await db.get('SELECT status FROM students WHERE id = $1', [studentId]);
    if (!student) return res.status(404).json({ success: false, message: 'Student not found' });

    if (paid) {
      await db.run(
        'INSERT INTO payments (student_id, amount, receipt_number, payment_date, status) VALUES ($1, $2, $3, $4, $5) ' +
        'ON CONFLICT (student_id) DO UPDATE SET amount = EXCLUDED.amount, receipt_number = EXCLUDED.receipt_number, payment_date = EXCLUDED.payment_date, status = EXCLUDED.status',
        [studentId, parseFloat(amount), receiptNumber.trim(), paymentDate.trim(), 'paid']
      );

      await db.run(
        'UPDATE students SET status = \'fee_paid\', updated_at = CURRENT_TIMESTAMP WHERE id = $1',
        [studentId]
      );
    } else {
      await db.run('DELETE FROM payments WHERE student_id = $1', [studentId]);
      await db.run(
        'UPDATE students SET status = \'fee_not_paid\', updated_at = CURRENT_TIMESTAMP WHERE id = $1',
        [studentId]
      );
    }

    broadcastStatusChange(studentId);
    return res.json({ success: true, message: 'Payment details saved successfully.' });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ success: false, message: 'Error saving fee details' });
  }
});

// 12. Coordinator: Admit Student
router.post('/students/:id/coordinator/admit', async (req, res) => {
  const { remarks } = req.body;
  const studentId = req.params.id;
  try {
    await db.run(
      'UPDATE students SET status = \'admitted\', coordinator_remarks = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
      [remarks || '', studentId]
    );

    broadcastStatusChange(studentId);
    return res.json({ success: true, message: 'Student successfully admitted!' });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ success: false, message: 'Error admitting student' });
  }
});

// 13. Coordinator/Admin: Cancel Admission
router.post('/students/:id/coordinator/cancel', async (req, res) => {
  const { remarks } = req.body;
  const studentId = req.params.id;
  try {
    await db.run(
      'UPDATE students SET status = \'cancelled\', coordinator_remarks = $1 WHERE id = $2',
      [remarks || 'Admission Cancelled (Not Interested)', studentId]
    );
    broadcastStatusChange(studentId);
    return res.json({ success: true, message: 'Admission successfully marked as Cancelled.' });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ success: false, message: 'Error cancelling student' });
  }
});

// 13.5 SSE events stream for Live TV Queue
router.get('/analytics/events', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  sseClients.push(res);

  req.on('close', () => {
    sseClients = sseClients.filter(c => c !== res);
  });
});

// 14. Real-time Dashboard Analytics Engine
router.get('/analytics/dashboard', async (req, res) => {
  const { categoryId, academicYearId } = req.query;

  if (!categoryId) {
    return res.status(400).json({ success: false, message: 'categoryId query param required' });
  }

  try {
    const activeYear = await db.get('SELECT id FROM academic_years WHERE is_active = 1');
    const targetYearId = academicYearId ? parseInt(academicYearId) : (activeYear ? activeYear.id : null);

    if (!targetYearId) {
      return res.json({
        success: true,
        indicators: { formFilled: 0, feePaid: 0, certsSubmitted: 0, admitted: 0, feesCollected: 0, ews: 0, gender: { male: 0, female: 0 } },
        branchSummary: [],
        castes: [],
        casteSummary: [],
        dailySummary: [],
        slides: [],
        dropouts: []
      });
    }

    const depts = await db.all('SELECT * FROM departments ORDER BY id ASC');
    const branches = depts.map(d => d.short_name);
    const intakeMap = {};
    depts.forEach(d => {
      intakeMap[d.short_name] = d.seats;
    });

    const allStudents = await db.all(
      'SELECT s.*, p.amount, p.receipt_number, p.payment_date, p.status as payment_status ' +
      'FROM students s ' +
      'LEFT JOIN payments p ON s.id = p.student_id ' +
      'WHERE s.category_id = $1 AND s.academic_year_id = $2',
      [categoryId, targetYearId]
    );

    const activeStudents = allStudents.filter(s => s.status !== 'cancelled');
    const cancelledStudents = allStudents.filter(s => s.status === 'cancelled');

    // Branch sliding transfers log fetched early to map department flow
    const slides = await db.all(
      'SELECT bs.* FROM branch_slides bs ' +
      'JOIN students s ON bs.hall_ticket = s.hall_ticket ' +
      'WHERE s.category_id = $1 AND bs.academic_year_id = $2 ' +
      'ORDER BY bs.created_at DESC',
      [categoryId, targetYearId]
    );

    const formFilledCount = activeStudents.filter(s => s.status !== 'imported').length;
    const feePaidCount = activeStudents.filter(s => s.payment_status === 'paid').length;
    
    const certStudentsSet = new Set();
    const certsList = await db.all(
      'SELECT DISTINCT sc.student_id FROM student_certificates sc ' +
      'JOIN students s ON sc.student_id = s.id ' +
      'WHERE sc.status IN (\'original\', \'xerox\') AND s.academic_year_id = $1',
      [targetYearId]
    );
    certsList.forEach(c => certStudentsSet.add(c.student_id));
    const certsSubmittedCount = activeStudents.filter(s => certStudentsSet.has(s.id)).length;
    const admittedCount = activeStudents.filter(s => s.status === 'admitted').length;

    const totalFeesCollected = activeStudents
      .filter(s => s.payment_status === 'paid')
      .reduce((acc, curr) => acc + (curr.amount || 0), 0);

    const branchSummary = branches.map(br => {
      const brStudents = activeStudents.filter(s => s.branch === br);
      const brAllotted = brStudents.length;
      const brIntake = intakeMap[br] || 0;
      const slidesIn = slides.filter(sl => sl.to_branch === br).length;
      const slidesOut = slides.filter(sl => sl.from_branch === br).length;
      const brUnfilled = Math.max(0, brIntake - brAllotted);

      let certOnly = 0;
      let feeOnly = 0;
      let both = 0;
      let onlyReported = 0;

      brStudents.forEach(s => {
        const hasCert = certStudentsSet.has(s.id);
        const hasFee = s.payment_status === 'paid';

        if (hasCert && !hasFee) certOnly++;
        else if (hasFee && !hasCert) feeOnly++;
        else if (hasCert && hasFee) both++;
        else if (s.status !== 'imported') onlyReported++;
      });

      const totalReported = certOnly + feeOnly + both + onlyReported;
      const selfReportNotDone = brStudents.filter(s => s.status === 'imported').length;
      const branchCancelled = cancelledStudents.filter(s => s.branch === br).length;
      const branchAdmitted = brStudents.filter(s => s.status === 'admitted').length;

      return {
        branch: br,
        intake: brIntake,
        allotted: brAllotted,
        unfilled: brUnfilled,
        certOnly,
        feeOnly,
        both,
        onlyReported,
        totalReported,
        toBeReported: Math.max(0, brAllotted - totalReported - selfReportNotDone),
        selfReportNotDone,
        cancellation: branchCancelled,
        admitted: branchAdmitted,
        slidesIn,
        slidesOut
      };
    });

    const castesSet = new Set();
    activeStudents.forEach(s => {
      if (s.caste) castesSet.add(s.caste);
    });
    
    const allCastes = Array.from(castesSet).sort((a, b) => {
      const rank = (c) => {
        if (c === 'OC') return 0;
        if (c.startsWith('BC_')) return 1 + c;
        if (c.startsWith('SC')) return 100 + c;
        if (c === 'ST') return 200;
        return 300 + c;
      };
      return rank(a).toString().localeCompare(rank(b).toString());
    });

    const casteSummary = branches.map(br => {
      const brStudents = activeStudents.filter(s => s.branch === br);
      const row = { branch: br };
      let branchTotal = 0;

      allCastes.forEach(c => {
        const mCount = brStudents.filter(s => s.caste === c && (s.gender === 'M' || s.gender === 'MALE' || s.gender === 'm')).length;
        const fCount = brStudents.filter(s => s.caste === c && (s.gender === 'F' || s.gender === 'FEMALE' || s.gender === 'f')).length;
        row[`${c}_M`] = mCount;
        row[`${c}_F`] = fCount;
        branchTotal += (mCount + fCount);
      });

      row['SC_M'] = brStudents.filter(s => s.caste.startsWith('SC') && (s.gender === 'M' || s.gender === 'MALE' || s.gender === 'm')).length;
      row['SC_F'] = brStudents.filter(s => s.caste.startsWith('SC') && (s.gender === 'F' || s.gender === 'FEMALE' || s.gender === 'f')).length;

      row['total'] = branchTotal;
      return row;
    });

    const maleCount = activeStudents.filter(s => s.gender === 'M' || s.gender === 'MALE' || s.gender === 'm').length;
    const femaleCount = activeStudents.filter(s => s.gender === 'F' || s.gender === 'FEMALE' || s.gender === 'f').length;

    const ewsCount = activeStudents.filter(s => (s.allotted_category || '').toUpperCase().includes('EWS')).length;

    const dailyMap = {};
    activeStudents.forEach(s => {
      if (s.payment_status === 'paid' && s.payment_date) {
        const date = s.payment_date;
        if (!dailyMap[date]) dailyMap[date] = { date, count: 0, amount: 0 };
        dailyMap[date].count++;
        dailyMap[date].amount += s.amount;
      }
    });
    const dailySummary = Object.values(dailyMap).sort((a, b) => new Date(a.date) - new Date(b.date));



    const dropouts = cancelledStudents.map(s => ({
      id: s.id,
      name: s.name,
      hallTicket: s.hall_ticket,
      rank: s.rank,
      gender: s.gender,
      caste: s.caste,
      branch: s.branch,
      phase: s.phase_name,
      remarks: s.coordinator_remarks || 'Not Interested'
    }));

    // Calculate phase-wise statistics
    const phasesSet = new Set();
    allStudents.forEach(s => {
      if (s.phase_name) phasesSet.add(s.phase_name);
    });
    const phaseSummary = Array.from(phasesSet).sort().map(ph => {
      const phStudents = allStudents.filter(s => s.phase_name === ph);
      const activePh = phStudents.filter(s => s.status !== 'cancelled');
      const allotted = phStudents.length;
      const reported = activePh.filter(s => s.status !== 'imported').length;
      const admitted = activePh.filter(s => s.status === 'admitted').length;
      const cancelled = phStudents.filter(s => s.status === 'cancelled').length;
      return {
        phase: ph,
        allotted,
        reported,
        admitted,
        cancelled
      };
    });

    // Create lightweight list of reported students for date filtering
    const reportedStudents = activeStudents.filter(s => s.status !== 'imported').map(s => ({
      hallTicket: s.hall_ticket,
      name: s.name,
      branch: s.branch,
      caste: s.caste,
      quota: s.allotted_category,
      amount: s.amount,
      receiptNumber: s.receipt_number,
      paymentDate: s.payment_date,
      status: s.status
    }));

    return res.json({
      success: true,
      indicators: {
        formFilled: formFilledCount,
        feePaid: feePaidCount,
        certsSubmitted: certsSubmittedCount,
        admitted: admittedCount,
        feesCollected: totalFeesCollected,
        ews: ewsCount,
        gender: { male: maleCount, female: femaleCount }
      },
      branchSummary,
      castes: allCastes,
      casteSummary,
      dailySummary,
      slides,
      dropouts,
      phaseSummary,
      reportedStudents
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ success: false, message: 'Analytics calculation error: ' + error.message });
  }
});

module.exports = router;
