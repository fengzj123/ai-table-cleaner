# AI Table Cleaner Backend

## 快速开始

### 1. 安装依赖

```bash
cd backend
npm install
```

### 2. 设置环境变量

```bash
# Windows CMD
set MINIMAX_API_KEY=你的API密钥

# Windows PowerShell
$env:MINIMAX_API_KEY="你的API密钥"
```

### 3. 启动服务

```bash
npm start
```

服务启动后运行在 `http://localhost:3000`

## API 接口

### 健康检查
```
GET /health
```

### 清洗表格
```
POST /api/clean
Content-Type: multipart/form-data

参数：
- file: xlsx/csv 文件
- instruction: 自然语言指令

响应：
{
  "success": true,
  "original": { "rowCount": 10, "colCount": 4, "headers": ["姓名", "年龄", ...] },
  "operation": "删除了3行重复数据",
  "changes": { "description": "...", "deletedRows": 3, ... },
  "result": {
    "headers": [...],
    "rows": [...],
    "rowCount": 7,
    "colCount": 4
  }
}
```

### 下载结果
```
POST /api/clean/download
Content-Type: application/json

{
  "headers": ["姓名", "年龄", ...],
  "rows": [["张三", 25], ...],
  "format": "xlsx"   // 或 "csv"
}
```

## 测试

用 curl 测试：

```bash
# 健康检查
curl http://localhost:3000/health

# 清洗测试（需要先设置 MINIMAX_API_KEY）
curl -X POST http://localhost:3000/api/clean ^
  -F "file=@test.csv" ^
  -F "instruction=删除重复行"
```
