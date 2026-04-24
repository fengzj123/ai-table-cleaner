const fetch = require('node-fetch');

// 通义千问 API 配置
// 请在环境变量中设置 QWEN_API_KEY（也支持用之前MiniMax的key）
const API_KEY = process.env.QWEN_API_KEY || process.env.MINIMAX_API_KEY || '';
const API_URL = 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions';
const MODEL = 'qwen-plus';

/**
 * 调用通义千问 AI 理解用户的清洗指令
 * @param {string[]} headers - 表头
 * @param {any[][]} rows - 数据行
 * @param {string} userInstruction - 用户指令
 * @returns {Object} { operation: string, changes: Object, resultHeaders: string[], resultRows: any[][] }
 */
async function understandAndClean(headers, rows, userInstruction) {
  if (!API_KEY) {
    throw new Error('QWEN_API_KEY 环境变量未设置');
  }

  // 构建 prompt，把表格数据压缩展示（前20行作为样本）
  const sampleRows = rows.slice(0, 20);
  const tablePreview = buildTablePreview(headers, sampleRows);

  const systemPrompt = `你是一个表格数据清洗助手。用户会给你一个表格的部分数据（前面加了表头）和一条自然语言指令，你需要理解用户想做什么清洗操作，然后返回执行结果。

表格数据示例格式：
| 列1 | 列2 | 列3 |
|-----|-----|-----|
| 数据 | 数据 | 数据 |

你的任务：
1. 理解用户的清洗指令
2. 直接在表格数据上执行操作（不要解释，要结果）
3. 以 JSON 格式返回结果

重要：用户可能是在之前的清洗结果基础上继续清洗，所以你的操作应该基于接收到的表格数据继续执行，而不是从原始文件数据重新开始。

返回格式（必须是有效JSON）：
{
  "operation": "你理解到的操作描述",
  "changes": {
    "description": "简要描述做了什么",
    "deletedRows": 0,
    "addedColumns": 0,
    "modifiedCells": 0
  },
  "resultHeaders": ["新的表头数组"],
  "resultRows": [["新的数据行数组"], ...]
}

注意事项：
- resultHeaders 和 resultRows 是执行后的完整结果，不是 diff
- 如果操作无法执行或数据不足，返回原始数据并在 operation 里说明
- 保持原有数据的顺序，不要随意排序
- 如果接收到的数据已经是之前清洗过的结果，在此基础上继续清洗操作`;

  const userPrompt = `表头：${headers.join(' | ')}

数据样本（前${sampleRows.length}行，共${rows.length}行）：
${tablePreview}

用户指令：${userInstruction}`;

  const response = await fetch(API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${API_KEY}`,
    },
    body: JSON.stringify({
      model: MODEL,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature: 0.3,
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`千问 API 错误: ${response.status} - ${errText}`);
  }

  const data = await response.json();
  const content = data.choices?.[0]?.message?.content || '';

  // 解析 JSON 响应
  try {
    // 提取 JSON（可能在 markdown 代码块里）
    const jsonMatch = content.match(/```(?:json)?\n?([\s\S]*?)\n?```/) || [null, content];
    const jsonStr = jsonMatch[1] || content;
    // 去掉可能混入的思考标签
    const cleaned = jsonStr.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
    return JSON.parse(cleaned);
  } catch (e) {
    // JSON 解析失败，返回原始数据
    console.error('AI 返回解析失败:', content);
    return {
      operation: `无法理解指令: ${userInstruction}`,
      changes: { description: '解析失败，返回原始数据', deletedRows: 0, addedColumns: 0, modifiedCells: 0 },
      resultHeaders: headers,
      resultRows: rows,
    };
  }
}

/**
 * 构建表格预览文本
 */
function buildTablePreview(headers, rows) {
  const lines = rows.map(row =>
    '| ' + row.map(cell => String(cell).replace(/\|/g, '\\|')).join(' | ') + ' |'
  );
  return lines.join('\n');
}

module.exports = { understandAndClean };