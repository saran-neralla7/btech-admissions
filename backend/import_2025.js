const XLSX = require('xlsx');
const db = require('./database');
const path = require('path');

const runImport = async (yearId) => {
  const excelPath = path.join(__dirname, '..', 'appscripts', 'EAPCET_2025.xlsx');
  console.log('Loading Excel sheet from:', excelPath);

  try {
    const workbook = XLSX.readFile(excelPath);
    
    // Resolve Category: APEAPCET
    const eapcetCat = await db.get("SELECT id FROM categories WHERE name = 'APEAPCET'");
    if (!eapcetCat) throw new Error("APEAPCET category not found in DB");
    const categoryId = eapcetCat.id;

    // Resolve Subcategories
    const subcatA = await db.get("SELECT id FROM subcategories WHERE category_id = $1 AND name = 'Category-A'", [categoryId]);
    const subcatB = await db.get("SELECT id FROM subcategories WHERE category_id = $1 AND name = 'Category-B'", [categoryId]);
    if (!subcatA || !subcatB) throw new Error("Subcategories Category-A or B not found");

    const subcatAId = subcatA.id;
    const subcatBId = subcatB.id;

    // Get all certificates to seed checklist
    const certs = await db.all("SELECT id FROM certificates");

    const branches = ['CE', 'CSE', 'CSM', 'ECE', 'ME'];

    // 1. Process Category-A Final sheets (final_CE, final_CSE etc.)
    for (const br of branches) {
      const sheetName = `final_${br}`;
      const sheet = workbook.Sheets[sheetName];
      if (!sheet) {
        console.log(`Sheet ${sheetName} not found in Excel. Skipping.`);
        continue;
      }

      const rows = XLSX.utils.sheet_to_json(sheet);
      console.log(`Processing ${rows.length} rows for branch ${br} from sheet ${sheetName}...`);

      for (const r of rows) {
        const ht = (r['Hall Ticket'] || '').toString().trim();
        const rank = parseInt(r['Rank']) || 0;
        const name = (r['Applicant Name'] || '').toString().trim();
        const gender = (r['Gender'] || 'M').toString().trim().toUpperCase()[0];
        const caste = (r['Caste'] || 'OC').toString().trim().toUpperCase().replace(/\s+/g, '_');
        const region = (r['Region'] || 'AU').toString().trim().toUpperCase();
        const allottedCat = (r['Allotted Category'] || '').toString().trim().toUpperCase();
        const phase = (r['Phase'] || '1').toString().trim();
        const certificatesSubmitted = (r['Certificates'] || '').toString().trim().toUpperCase() === 'YES';
        const feePaid = (r['Fee'] || '').toString().trim().toUpperCase() === 'YES';
        const reportedStatus = (r['Reported / Not Reported'] || '').toString().trim().toUpperCase();
        const remarks = (r['Remarks'] || '').toString().trim();
        const amount = parseFloat(r['Amount']) || 5000;
        const rawDate = r['Date'];
        let dateStr = '01-10-2025';
        if (rawDate) {
          if (typeof rawDate === 'number' || !isNaN(Number(rawDate))) {
            const date = new Date(Math.round((Number(rawDate) - 25569) * 86400 * 1000));
            const dd = String(date.getUTCDate()).padStart(2, '0');
            const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
            const yyyy = date.getUTCFullYear();
            dateStr = `${dd}-${mm}-${yyyy}`;
          } else {
            const str = rawDate.toString().trim();
            if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
              const [yyyy, mm, dd] = str.split('-');
              dateStr = `${dd}-${mm}-${yyyy}`;
            } else {
              dateStr = str;
            }
          }
        }

        if (!ht || !name) continue;

        // Determine status
        let status = 'imported';
        if (reportedStatus === 'REPORTED') {
          status = 'admitted';
        } else if (remarks.toUpperCase().includes('NOT INTERESTED') || remarks.toUpperCase().includes('SELF REPORT')) {
          status = 'cancelled';
        }

        try {
          // Insert Student
          const sResult = await db.run(
            'INSERT INTO students (hall_ticket, rank, name, gender, caste, region, allotted_category, branch, phase_name, category_id, subcategory_id, status, coordinator_remarks, academic_year_id) ' +
            'VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14) RETURNING id',
            [ht, rank, name, gender, caste, region, allottedCat, br, phase, categoryId, subcatAId, status, remarks, yearId]
          );
          
          const studentId = sResult.lastID;

          if (studentId) {
            // Seed fee payment
            if (feePaid || status === 'admitted') {
              await db.run(
                'INSERT INTO payments (student_id, amount, receipt_number, payment_date, status) VALUES ($1, $2, $3, $4, $5)',
                [studentId, amount, `REC-2025-${ht}`, dateStr, 'paid']
              );
            }

            // Seed certificates
            if (certificatesSubmitted || status === 'admitted') {
              for (const c of certs) {
                await db.run(
                  'INSERT INTO student_certificates (student_id, certificate_id, status) VALUES ($1, $2, $3)',
                  [studentId, c.id, 'original']
                );
              }
            }
          }
        } catch (e) {
          // Handle unique constraint if run multiple times
          if (!e.message.includes('unique')) {
            console.error(`Error inserting historical student ${name}:`, e.message);
          }
        }
      }
    }

    // 2. Process Management sheet (Category-B)
    const manSheet = workbook.Sheets['Management'];
    if (manSheet) {
      const manRows = XLSX.utils.sheet_to_json(manSheet);
      console.log(`Processing ${manRows.length} Category-B rows from Management sheet...`);

      let index = 1;
      for (const r of manRows) {
        const name = (r['Name'] || '').toString().trim();
        const branch = (r['BRANCH'] || '').toString().trim().toUpperCase();
        // The column has a trailing space in the sheet headers
        const reported = (r['Reported/Not Reported '] || r['Reported/Not Reported'] || '').toString().trim().toUpperCase();
        const sNo = parseInt(r['S.No']) || index;

        if (!name || !branch) continue;

        const ht = `CATB-2025-${1000 + sNo}`;
        const status = reported === 'REPORTED' ? 'admitted' : 'form_filled';

        try {
          const sResult = await db.run(
            'INSERT INTO students (hall_ticket, rank, name, gender, caste, region, allotted_category, branch, phase_name, category_id, subcategory_id, status, coordinator_remarks, academic_year_id) ' +
            'VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14) RETURNING id',
            [ht, 0, name, 'M', 'OC', 'AU', 'MANAGEMENT', branch, 'Phase 1', categoryId, subcatBId, status, '', yearId]
          );

          const studentId = sResult.lastID;
          if (studentId && status === 'admitted') {
            // Seed default payment
            await db.run(
              'INSERT INTO payments (student_id, amount, receipt_number, payment_date, status) VALUES ($1, $2, $3, $4, $5)',
              [studentId, 5000, `REC-2025-MGMT-${ht}`, '01-10-2025', 'paid']
            );
            // Seed certificates
            for (const c of certs) {
              await db.run(
                'INSERT INTO student_certificates (student_id, certificate_id, status) VALUES ($1, $2, $3)',
                [studentId, c.id, 'original']
              );
            }
          }
        } catch (e) {
          if (!e.message.includes('unique')) {
            console.error(`Error inserting Category-B student ${name}:`, e.message);
          }
        }
        index++;
      }
    }

    console.log('2025-2026 historical admissions data seeded successfully.');
  } catch (error) {
    console.error('Error importing historical 2025 data:', error);
  }
};

module.exports = {
  runImport
};
