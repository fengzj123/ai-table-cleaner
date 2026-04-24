# AI 表格清洗小程序 - 前端

## 项目结构

```
miniprogram/
├── app.js           # 小程序入口
├── app.json         # 全局配置
├── app.wxss         # 全局样式
├── pages/
│   ├── index/       # 首页（上传 + 清洗）
│   ├── history/      # 历史记录
│   ├── help/         # 帮助页面
│   └── mine/         # 我的页面
├── assets/          # 图标资源（需自己添加）
└── components/      # 公共组件
```

## 使用方法

### 1. 配置后端地址

打开 `app.js`，修改 `apiBase` 为你的后端地址：

```javascript
// 开发阶段（本地后端）
apiBase: 'http://localhost:3000'

// 发布后（换成你的公网地址）
apiBase: 'https://your-domain.com'
```

### 2. 添加 TabBar 图标

在 `assets/` 目录下添加 8 个图标文件（建议尺寸 81×81 PNG）：

- `home.png` / `home-active.png`
- `history.png` / `history-active.png`
- `help.png` / `help-active.png`
- `mine.png` / `mine-active.png`

### 3. 用微信开发者工具打开

1. 下载 [微信开发者工具](https://developers.weixin.qq.com/miniprogram/dev/devtools/download.html)
2. 导入项目：选择 `miniprogram` 文件夹
3. 填入 AppID（没有的话用测试号）
4. 编译运行

### 4. 确保后端运行

```bash
cd backend
npm start
```

## 功能

- ✅ 上传 xlsx/csv 表格
- ✅ AI 对话式清洗指令
- ✅ 查看清洗结果预览
- ✅ 下载 xlsx 结果
- ✅ 本地历史记录

## 注意事项

- 微信小程序正式发布需要 HTTPS 域名
- 开发阶段可以用微信开发者工具的「本地调试」
- `chooseMessageFile` API 需要在真机调试时使用，模拟器可能受限
