const { Client, Pool } = require('pg');
const crypto = require('crypto');

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.pbkdf2Sync(password, salt, 1000, 64, 'sha512').toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, storedValue) {
  if (!storedValue || !storedValue.includes(':')) return false;
  const [salt, hash] = storedValue.split(':');
  const checkHash = crypto.pbkdf2Sync(password, salt, 1000, 64, 'sha512').toString('hex');
  return hash === checkHash;
}


const host = process.env.PGHOST || '127.0.0.1';
const port = process.env.PGPORT || 5432;
const user = process.env.PGUSER || 'postgres';
const password = process.env.PGPASSWORD || 'gvp2026';
const dbName = process.env.PGDATABASE || 'admissions';

// Connection details
const poolConfig = process.env.DATABASE_URL 
  ? { connectionString: process.env.DATABASE_URL }
  : { host, port, user, password, database: dbName };

let pool;

const getPool = () => {
  if (!pool) {
    pool = new Pool(poolConfig);
  }
  return pool;
};

// Helper to run query in a promise
const run = async (sql, params = []) => {
  const p = getPool();
  const res = await p.query(sql, params);
  return {
    lastID: res.rows[0]?.id || null,
    rowCount: res.rowCount
  };
};

// Helper to get all rows
const all = async (sql, params = []) => {
  const p = getPool();
  const res = await p.query(sql, params);
  return res.rows;
};

// Helper to get single row
const get = async (sql, params = []) => {
  const p = getPool();
  const res = await p.query(sql, params);
  return res.rows[0] || null;
};

// Ensure Admissions Database exists
const ensureDatabaseExists = async () => {
  let client;
  if (process.env.DATABASE_URL) {
    const defaultUrl = process.env.DATABASE_URL.replace(/\/([a-zA-Z0-9_-]+)(\?|$)/, '/postgres$2');
    client = new Client({ connectionString: defaultUrl });
  } else {
    client = new Client({ host, port, user, password, database: 'postgres' });
  }

  try {
    await client.connect();
    const res = await client.query("SELECT 1 FROM pg_database WHERE datname = $1", [dbName]);
    if (res.rowCount === 0) {
      console.log(`Database '${dbName}' does not exist. Creating...`);
      await client.query(`CREATE DATABASE ${dbName}`);
      console.log(`Database '${dbName}' created successfully.`);
    } else {
      console.log(`Database '${dbName}' verified.`);
    }
  } catch (err) {
    console.error('Warning checking database existence:', err.message);
  } finally {
    try {
      await client.end();
    } catch (e) {}
  }
};

// Initialize schema
const initDB = async () => {
  try {
    // 0. Ensure admissions DB exists
    await ensureDatabaseExists();

    // 1. Academic Years
    await run(`CREATE TABLE IF NOT EXISTS academic_years (
      id SERIAL PRIMARY KEY,
      name VARCHAR(255) NOT NULL UNIQUE,
      is_active INTEGER DEFAULT 0
    )`);

    // 2. Categories
    await run(`CREATE TABLE IF NOT EXISTS categories (
      id SERIAL PRIMARY KEY,
      name VARCHAR(255) NOT NULL UNIQUE
    )`);

    // 3. Subcategories
    await run(`CREATE TABLE IF NOT EXISTS subcategories (
      id SERIAL PRIMARY KEY,
      category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
      name VARCHAR(255) NOT NULL,
      UNIQUE(category_id, name)
    )`);

    // 4. Phases
    await run(`CREATE TABLE IF NOT EXISTS phases (
      id SERIAL PRIMARY KEY,
      category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
      name VARCHAR(255) NOT NULL,
      UNIQUE(category_id, name)
    )`);

    // 5. Students (updated with academic_year_id)
    await run(`CREATE TABLE IF NOT EXISTS students (
      id SERIAL PRIMARY KEY,
      hall_ticket VARCHAR(255) NOT NULL UNIQUE,
      rank INTEGER NOT NULL,
      name VARCHAR(255) NOT NULL,
      gender VARCHAR(50) NOT NULL,
      caste VARCHAR(100) NOT NULL,
      region VARCHAR(100) NOT NULL,
      allotted_category VARCHAR(255),
      branch VARCHAR(100) NOT NULL,
      phase_name VARCHAR(255) NOT NULL,
      category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
      subcategory_id INTEGER NOT NULL REFERENCES subcategories(id) ON DELETE CASCADE,
      status VARCHAR(100) NOT NULL DEFAULT 'imported',
      coordinator_remarks TEXT,
      academic_year_id INTEGER REFERENCES academic_years(id) ON DELETE CASCADE,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`);

    // 6. Custom fields for Student Portal (added sort_order)
    await run(`CREATE TABLE IF NOT EXISTS custom_fields (
      id SERIAL PRIMARY KEY,
      label VARCHAR(255) NOT NULL UNIQUE,
      type VARCHAR(100) NOT NULL,
      options TEXT,
      required INTEGER DEFAULT 0,
      sort_order INTEGER DEFAULT 0
    )`);

    try {
      await run(`ALTER TABLE custom_fields ADD COLUMN IF NOT EXISTS sort_order INTEGER DEFAULT 0`);
    } catch (e) {}

    // 12. Departments
    await run(`CREATE TABLE IF NOT EXISTS departments (
      id SERIAL PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      short_name VARCHAR(100) NOT NULL UNIQUE,
      seats INTEGER NOT NULL DEFAULT 60
    )`);

    // 7. Values filled by students for custom fields
    await run(`CREATE TABLE IF NOT EXISTS student_custom_values (
      id SERIAL PRIMARY KEY,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      field_id INTEGER NOT NULL REFERENCES custom_fields(id) ON DELETE CASCADE,
      value TEXT,
      UNIQUE(student_id, field_id)
    )`);

    // 8. Certificates
    await run(`CREATE TABLE IF NOT EXISTS certificates (
      id SERIAL PRIMARY KEY,
      name VARCHAR(255) NOT NULL UNIQUE
    )`);

    // 9. Certificates checklist per student
    await run(`CREATE TABLE IF NOT EXISTS student_certificates (
      id SERIAL PRIMARY KEY,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      certificate_id INTEGER NOT NULL REFERENCES certificates(id) ON DELETE CASCADE,
      status VARCHAR(100) NOT NULL DEFAULT 'not_submitted',
      UNIQUE(student_id, certificate_id)
    )`);

    // 10. Payments
    await run(`CREATE TABLE IF NOT EXISTS payments (
      id SERIAL PRIMARY KEY,
      student_id INTEGER NOT NULL UNIQUE REFERENCES students(id) ON DELETE CASCADE,
      amount DOUBLE PRECISION NOT NULL,
      receipt_number VARCHAR(255) NOT NULL,
      payment_date VARCHAR(100) NOT NULL,
      status VARCHAR(100) NOT NULL DEFAULT 'unpaid'
    )`);

    // 11. Slides Transfers Log (updated with academic_year_id)
    await run(`CREATE TABLE IF NOT EXISTS branch_slides (
      id SERIAL PRIMARY KEY,
      hall_ticket VARCHAR(255) NOT NULL,
      student_name VARCHAR(255) NOT NULL,
      from_branch VARCHAR(100) NOT NULL,
      to_branch VARCHAR(100) NOT NULL,
      from_phase VARCHAR(100) NOT NULL,
      to_phase VARCHAR(100) NOT NULL,
      academic_year_id INTEGER REFERENCES academic_years(id) ON DELETE CASCADE,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`);

    // Run schema updates to ensure columns exist in case tables were pre-existing
    try {
      await run(`ALTER TABLE students ADD COLUMN IF NOT EXISTS academic_year_id INTEGER REFERENCES academic_years(id) ON DELETE CASCADE`);
      await run(`ALTER TABLE branch_slides ADD COLUMN IF NOT EXISTS academic_year_id INTEGER REFERENCES academic_years(id) ON DELETE CASCADE`);
    } catch (e) {
      // Ignored if they already exist
    }

    // 13. System Users
    await run(`CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      username VARCHAR(255) NOT NULL UNIQUE,
      password VARCHAR(255) NOT NULL,
      role VARCHAR(100) NOT NULL,
      name VARCHAR(255) NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`);

    console.log('PostgreSQL database tables verified/created successfully.');

    // Seed Initial Data
    await seedData();
  } catch (error) {
    console.error('Error initializing database:', error);
  }
};

const seedData = async () => {
  try {
    // 1. Seed Academic Years
    const yearsCount = await get('SELECT COUNT(*) as count FROM academic_years');
    let year2025Id, year2026Id;
    if (parseInt(yearsCount.count) === 0) {
      const res2025 = await run('INSERT INTO academic_years (name, is_active) VALUES ($1, $2) RETURNING id', ['2025-2026', 0]);
      const res2026 = await run('INSERT INTO academic_years (name, is_active) VALUES ($1, $2) RETURNING id', ['2026-2027', 1]);
      year2025Id = res2025.lastID;
      year2026Id = res2026.lastID;
      console.log('Default academic years seeded.');
    } else {
      const row2025 = await get('SELECT id FROM academic_years WHERE name = $1', ['2025-2026']);
      const row2026 = await get('SELECT id FROM academic_years WHERE name = $1', ['2026-2027']);
      year2025Id = row2025?.id;
      year2026Id = row2026?.id;
    }

    // 2. Seed Categories
    const categoriesCount = await get('SELECT COUNT(*) as count FROM categories');
    if (parseInt(categoriesCount.count) === 0) {
      const eapcetResult = await run('INSERT INTO categories (name) VALUES ($1) RETURNING id', ['APEAPCET']);
      const ecetResult = await run('INSERT INTO categories (name) VALUES ($1) RETURNING id', ['APECET']);

      const eapcetId = eapcetResult.lastID;
      const ecetId = ecetResult.lastID;

      if (eapcetId && ecetId) {
        // Seed Subcategories
        const subcats = ['Category-A', 'Category-B', 'SPOT'];
        for (const name of subcats) {
          await run('INSERT INTO subcategories (category_id, name) VALUES ($1, $2)', [eapcetId, name]);
          await run('INSERT INTO subcategories (category_id, name) VALUES ($1, $2)', [ecetId, name]);
        }

        // Seed default phases
        await run('INSERT INTO phases (category_id, name) VALUES ($1, $2)', [eapcetId, 'Phase 1']);
        await run('INSERT INTO phases (category_id, name) VALUES ($1, $2)', [eapcetId, 'Phase 2']);
        await run('INSERT INTO phases (category_id, name) VALUES ($1, $2)', [eapcetId, 'Phase 3']);

        await run('INSERT INTO phases (category_id, name) VALUES ($1, $2)', [ecetId, 'Phase 1']);
        await run('INSERT INTO phases (category_id, name) VALUES ($1, $2)', [ecetId, 'Phase 2']);
        await run('INSERT INTO phases (category_id, name) VALUES ($1, $2)', [ecetId, 'Phase 3']);
      }
      console.log('Categories, Subcategories and Phases seeded.');
    }

    // 3. Seed Default Certificates
    const certsCount = await get('SELECT COUNT(*) as count FROM certificates');
    if (parseInt(certsCount.count) === 0) {
      const defaultCerts = [
        'SSC Marks Memo',
        'Intermediate / Diploma Marks Memo',
        'EAPCET / ECET Hall Ticket',
        'EAPCET / ECET Rank Card',
        'Transfer Certificate (TC)',
        'Study Certificates (6th to Inter/Diploma)',
        'Caste Certificate',
        'Income Certificate',
        'EWS Certificate'
      ];
      for (const cert of defaultCerts) {
        await run('INSERT INTO certificates (name) VALUES ($1)', [cert]);
      }
      console.log('Default certificates seeded.');
    }

    // 4. Seed some default custom form fields
    const fieldsCount = await get('SELECT COUNT(*) as count FROM custom_fields');
    if (parseInt(fieldsCount.count) === 0) {
      await run('INSERT INTO custom_fields (label, type, options, required) VALUES ($1, $2, $3, $4)', [
        'Mobile Number', 'text', '', 1
      ]);
      await run('INSERT INTO custom_fields (label, type, options, required) VALUES ($1, $2, $3, $4)', [
        'Aadhaar Number', 'text', '', 1
      ]);
      await run('INSERT INTO custom_fields (label, type, options, required) VALUES ($1, $2, $3, $4)', [
        'Parent Name', 'text', '', 1
      ]);
      await run('INSERT INTO custom_fields (label, type, options, required) VALUES ($1, $2, $3, $4)', [
        'Region Preference', 'select', JSON.stringify(['Local', 'Non-Local']), 0
      ]);
      console.log('Default custom fields seeded.');
    }

    // Seed default departments if empty
    const deptsCount = await get('SELECT COUNT(*) as count FROM departments');
    if (parseInt(deptsCount.count) === 0) {
      await run("INSERT INTO departments (name, short_name, seats) VALUES ('Civil Engineering', 'CE', 48)");
      await run("INSERT INTO departments (name, short_name, seats) VALUES ('Computer Science & Engineering', 'CSE', 144)");
      await run("INSERT INTO departments (name, short_name, seats) VALUES ('Computer Science & Eng (AI & ML)', 'CSM', 96)");
      await run("INSERT INTO departments (name, short_name, seats) VALUES ('Electronics & Communication Eng', 'ECE', 96)");
      await run("INSERT INTO departments (name, short_name, seats) VALUES ('Mechanical Engineering', 'ME', 48)");
      console.log('Default departments seeded.');
    }

    // Invoke historical 2025-2026 data seeding automatically if empty
    const lastYearCount = await get('SELECT COUNT(*) as count FROM students WHERE academic_year_id = $1', [year2025Id]);
    if (parseInt(lastYearCount.count) === 0) {
      console.log('Detecting empty historical data ledger. Starting automatic 2025 allotment data import...');
      const importer = require('./import_2025');
      await importer.runImport(year2025Id);
    }

    // 5. Seed default login accounts if empty
    const usersCount = await get('SELECT COUNT(*) as count FROM users');
    if (parseInt(usersCount.count) === 0) {
      await run("INSERT INTO users (username, password, role, name) VALUES ('admin', $1, 'admin', 'Administrator')", [hashPassword('admin')]);
      await run("INSERT INTO users (username, password, role, name) VALUES ('director', $1, 'director', 'Director')", [hashPassword('director')]);
      await run("INSERT INTO users (username, password, role, name) VALUES ('admissions', $1, 'coordinator', 'Admissions Coordinator')", [hashPassword('admissions')]);
      await run("INSERT INTO users (username, password, role, name) VALUES ('office', $1, 'office', 'Office Verification Staff')", [hashPassword('office')]);
      await run("INSERT INTO users (username, password, role, name) VALUES ('accounts', $1, 'accounts', 'Accounts Officer')", [hashPassword('accounts')]);
      console.log('Default login accounts seeded.');
    }

  } catch (error) {
    console.error('Error seeding data:', error);
  }
};

module.exports = {
  getPool,
  run,
  all,
  get,
  initDB,
  hashPassword,
  verifyPassword
};
