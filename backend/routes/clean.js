const express = require('express');
const multer = require('multer');
const { parseFile, toXlsxBuffer, toCsvString } = require('../services/parser');
const { understandAndClean } = require('../services/ai');

const router = express.Router();

// 配置 multer 接收文件（内存存储）
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB
  },
});

/**
 * POST /api/clean
 * 上传表格文件 + 清洗指令，返回清洗结果
 *
 * 请求：multipart/form-data
 *   - file: xlsx/csv 文件
 *   - instruction: 用户的自然语言指令
 *   - currentHeaders（可选）: JSON字符串，如果传递表示基于当前结果做累积清洗
 *   - currentRows（可选）: JSON字符串，如果传递表示基于当前结果做累积清洗
 */
router.post('/clean', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: '请上传文件' });
    }

    const instruction = req.body.instruction || '';
    if (!instruction.trim()) {
      return res.status(400).json({ error: '请输入清洗指令' });
    }

    // 判断是累积清洗（基于已有结果）还是全新清洗
    const hasCurrentData = req.body.currentHeaders && req.body.currentRows;
    
    let headers, rows, rowCount, colCount;

    if (hasCurrentData) {
      // 累积清洗：使用当前结果数据
      headers = JSON.parse(req.body.currentHeaders);
      rows = JSON.parse(req.body.currentRows);
      rowCount = rows.length;
      colCount = headers.length;
    } else {
      // 全新清洗：解析上传的文件
      const parsed = parseFile(req.file.buffer, req.file.originalname);
      headers = parsed.headers;
      rows = parsed.rows;
      rowCount = parsed.rowCount;
      colCount = parsed.colCount;

      if (rowCount > 1000) {
        return res.status(400).json({
          error: `数据行数（${rowCount}）超过限制（1000行），请分拆后重试`,
        });
      }
    }

    // 调用 AI 理解和清洗
    const result = await understandAndClean(headers, rows, instruction);

    // 返回结果
    res.json({
      success: true,
      original: {
        rowCount,
        colCount,
        headers,
      },
      operation: result.operation,
      changes: result.changes,
      result: {
        headers: result.resultHeaders,
        rows: result.resultRows,
        rowCount: result.resultRows.length,
        colCount: result.resultHeaders.length,
      },
    });
  } catch (error) {
    console.error('清洗失败:', error);
    res.status(500).json({ error: error.message || '服务器内部错误' });
  }
});

/**
 * POST /api/clean/download
 * 根据之前的结果生成 xlsx 下载
 *
 * 请求体：
 *   - headers: string[]
 *   - rows: any[][]
 *   - format: 'xlsx' | 'csv'
 */
router.post('/clean/download', express.json(), (req, res) => {
  try {
    const { headers, rows, format = 'xlsx' } = req.body;

    if (!headers || !rows) {
      return res.status(400).json({ error: '缺少 headers 或 rows' });
    }

    if (format === 'csv') {
      const csv = toCsvString(headers, rows);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename=cleaned_data.csv');
      res.send(csv);
    } else {
      const buffer = toXlsxBuffer(headers, rows);
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', 'attachment; filename=cleaned_data.xlsx');
      res.send(buffer);
    }
  } catch (error) {
    console.error('下载生成失败:', error);
    res.status(500).json({ error: error.message || '服务器内部错误' });
  }
});

module.exports = router;
