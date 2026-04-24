const url = require('url');
const { parseFile, toXlsxBuffer, toCsvString } = require('./services/parser');
const { understandAndClean } = require('./services/ai');

// 云函数入口
exports.main = async (event, context) => {
  if (event.httpMethod) {
    return handleHttpRequest(event);
  }
  return {
    statusCode: 200,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: 'AI Table Cleaner API' })
  };
};

async function handleHttpRequest(event) {
  const rawPath = event.path || '/';
  const path = rawPath.replace(/^\/ai-clean-api/, '') || '/';
  const method = event.httpMethod;
  const headers = event.headers || {};

  // CORS preflight
  if (method === 'OPTIONS') {
    return {
      statusCode: 200,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      },
      body: ''
    };
  }

  // Health check
  if ((path === '/health' || path === '/ai-clean-api/health') && method === 'GET') {
    return {
      statusCode: 200,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'ok', timestamp: new Date().toISOString() })
    };
  }

  // 根路径
  if ((path === '/' || path === '/ai-clean-api') && method === 'GET') {
    return {
      statusCode: 200,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'ok', service: 'AI Table Cleaner API' })
    };
  }

  // POST /api/clean - 支持 JSON 格式（包含 base64 文件内容）
  if (path === '/api/clean' && method === 'POST') {
    try {
      let data;
      if (typeof event.body === 'string') {
        data = JSON.parse(event.body);
      } else {
        data = event.body;
      }

      // 如果是 base64 编码的文件内容
      if (data.fileBase64 && data.filename) {
        const fileBuffer = Buffer.from(data.fileBase64, 'base64');
        const instruction = data.instruction || '__PARSE_ONLY__';

        if (instruction === '__PARSE_ONLY__') {
          // 只解析文件
          const parsed = parseFile(fileBuffer, data.filename);
          return {
            statusCode: 200,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              success: true,
              original: {
                rowCount: parsed.rowCount,
                colCount: parsed.colCount,
                headers: parsed.headers,
                rows: parsed.rows
              }
            })
          };
        }

        // AI 清洗
        const result = await understandAndClean(parsed.headers, parsed.rows, instruction);
        return {
          statusCode: 200,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            success: true,
            original: { rowCount: parsed.rowCount, colCount: parsed.colCount, headers: parsed.headers },
            operation: result.operation,
            changes: result.changes,
            result: {
              headers: result.resultHeaders,
              rows: result.resultRows,
              rowCount: result.resultRows.length,
              colCount: result.resultHeaders.length,
            },
          })
        };
      }

      // 如果是直接发送 rows 和 headers（清洗模式）
      if (data.headers && data.rows && data.instruction) {
        const { headers: tableHeaders, rows, instruction } = data;

        if (!instruction.trim()) {
          return {
            statusCode: 400,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ error: '请输入清洗指令' })
          };
        }

        const result = await understandAndClean(tableHeaders, rows, instruction);
        return {
          statusCode: 200,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            success: true,
            original: { rowCount: rows.length, colCount: tableHeaders.length, headers: tableHeaders },
            operation: result.operation,
            changes: result.changes,
            result: {
              headers: result.resultHeaders,
              rows: result.resultRows,
              rowCount: result.resultRows.length,
              colCount: result.resultHeaders.length,
            },
          })
        };
      }

      return {
        statusCode: 400,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ error: '参数错误，需要 fileBase64 + filename + instruction 或 headers + rows + instruction' })
      };

    } catch (error) {
      console.error('清洗失败:', error);
      return {
        statusCode: 500,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ error: error.message || '服务器内部错误' })
      };
    }
  }

  // POST /api/clean/download
  if (path === '/api/clean/download' && method === 'POST') {
    try {
      const data = typeof event.body === 'string' ? JSON.parse(event.body) : event.body;
      const { headers: tableHeaders, rows, format = 'xlsx' } = data;

      if (!tableHeaders || !rows) {
        return {
          statusCode: 400,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ error: '缺少 headers 或 rows' })
        };
      }

      if (format === 'csv') {
        const csv = toCsvString(tableHeaders, rows);
        return {
          statusCode: 200,
          headers: {
            'Content-Type': 'text/csv; charset=utf-8',
            'Content-Disposition': 'attachment; filename=cleaned_data.csv'
          },
          body: csv
        };
      } else {
        const buffer = toXlsxBuffer(tableHeaders, rows);
        return {
          statusCode: 200,
          headers: {
            'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'Content-Disposition': 'attachment; filename=cleaned_data.xlsx'
          },
          body: buffer.toString('base64')
        };
      }
    } catch (error) {
      console.error('下载生成失败:', error);
      return {
        statusCode: 500,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ error: error.message || '服务器内部错误' })
      };
    }
  }

  // 404
  return {
    statusCode: 404,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ error: 'Not Found' })
  };
}
