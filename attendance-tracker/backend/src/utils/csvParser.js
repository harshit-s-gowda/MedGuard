/**
 * Simple CSV Parser for bulk student import
 * Expected columns: collegeId, name
 */

function parseCSV(csvText) {
  const lines = csvText.trim().split('\n');
  if (lines.length < 2) return [];

  // Parse headers
  const headers = lines[0].split(',').map(h => h.trim().toLowerCase());
  const collegeIdIndex = headers.indexOf('collegeid');
  const nameIndex = headers.indexOf('name');

  if (collegeIdIndex === -1 || nameIndex === -1) {
    throw new Error('CSV must contain "collegeId" and "name" columns');
  }

  const records = [];
  for (let i = 1; i < lines.length; i++) {
    const values = lines[i].split(',').map(v => v.trim());
    if (values.length >= Math.max(collegeIdIndex, nameIndex) + 1) {
      records.push({
        collegeId: values[collegeIdIndex],
        name: values[nameIndex]
      });
    }
  }

  return records;
}

function generateCSVTemplate() {
  return 'collegeId,name\n2024001,John Doe\n2024002,Jane Smith\n2024003,Bob Wilson';
}

module.exports = { parseCSV, generateCSVTemplate };