const XLSX = require('xlsx');

/**
 * 解析 xlsx/csv 文件，返回表格数据
 * @param {Buffer} buffer - 文件二进制数据
 * @param {string} filename - 文件名（用于判断格式）
 * @returns {Object} { headers: string[], rows: any[][], rowCount: number, colCount: number }
 */
function parseFile(buffer, filename) {
  const ext = filename.split('.').pop().toLowerCase();
  let workbook;

  if (ext === 'csv') {
    // CSV 直接用 XLSX 解析
    workbook = XLSX.read(buffer, { type: 'buffer', codepage: 65001 });
  } else if (ext === 'xlsx' || ext === 'xls') {
    workbook = XLSX.read(buffer, { type: 'buffer' });
  } else {
    throw new Error('不支持的文件格式，仅支持 .xlsx 和 .csv');
  }

  // 取第一个 sheet
  const sheetName = workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];

  // 转为 JSON 数组（每行一个数组）
  const jsonData = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });

  if (jsonData.length === 0) {
    throw new Error('文件为空');
  }

  // 第一行是表头
  const headers = jsonData[0].map((h, i) => h || `列${i + 1}`);
  const rows = jsonData.slice(1);

  return {
    headers,
    rows,
    rowCount: rows.length,
    colCount: headers.length,
  };
}

/**
 * 将处理后的数据转回 xlsx buffer
 * @param {string[]} headers
 * @param {any[][]} rows
 * @returns {Buffer}
 */
function toXlsxBuffer(headers, rows) {
  const worksheet = XLSX.utils.aoa_to_sheet([headers, ...rows]);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Result');
  const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
  return buffer;
}

/**
 * 将数据转为 CSV string
 * @param {string[]} headers
 * @param {any[][]} rows
 * @returns {string}
 */
function toCsvString(headers, rows) {
  const worksheet = XLSX.utils.aoa_to_sheet([headers, ...rows]);
  return XLSX.utils.sheet_to_csv(worksheet);
}

module.exports = { parseFile, toXlsxBuffer, toCsvString };
