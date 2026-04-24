const app = getApp();

Page({
  data: {
    hasFile: false,
    fileName: '',
    rowCount: 0,
    colCount: 0,
    originalHeaders: [],
    originalRows: [],
    previewRows: [],
    hasResult: false,
    resultHeaders: [],
    resultRows: [],
    resultPreviewRows: [],
    instruction: '',
    loading: false,
    changeSummary: '',
    sessions: [],
  },

  onLoad() {
    this.loadHistory();
  },

  // 选择文件上传
  chooseFile() {
    wx.chooseMessageFile({
      count: 1,
      type: 'file',
      extension: ['xlsx', 'xls', 'csv'],
      success: (res) => {
        const file = res.tempFiles[0];
        
        if (file.size > 10 * 1024 * 1024) {
          wx.showToast({ title: '文件不能超过10MB', icon: 'none' });
          return;
        }
        
        this.uploadFile(file);
      },
      fail: (err) => {
        if (err.errMsg !== 'chooseMessageFile:fail cancel') {
          wx.showToast({ title: '选择文件失败', icon: 'none' });
        }
      }
    });
  },

  // 上传文件（改用 request + base64）
  uploadFile(file) {
    wx.showLoading({ title: '解析中...' });

    // 读取文件内容为 base64
    const fs = wx.getFileSystemManager();
    fs.readFile({
      filePath: file.path,
      encoding: 'base64',
      success: (res) => {
        const fileBase64 = res.data;
        
        wx.request({
          url: `${app.globalData.apiBase}/api/clean`,
          method: 'POST',
          data: {
            fileBase64: fileBase64,
            filename: file.name,
            instruction: '__PARSE_ONLY__'
          },
          header: {
            'content-type': 'application/json'
          },
          success: (res) => {
            wx.hideLoading();
            console.log('解析成功:', res.data);
            
            if (res.data.success) {
              const data = res.data;
              const originalRows = data.original.rows || [];
              const previewRows = originalRows.slice(0, 100);

              this.setData({
                hasFile: true,
                fileName: file.name,
                rowCount: data.original.rowCount,
                colCount: data.original.colCount,
                originalHeaders: data.original.headers || [],
                originalRows: originalRows,
                previewRows: previewRows,
                hasResult: false,
                resultHeaders: [],
                resultRows: [],
                resultPreviewRows: [],
                changeSummary: '',
                _fileBase64: fileBase64,
              });
              this.saveToHistory(file.name, data.original);
            } else {
              wx.showToast({ title: data.error || '解析失败', icon: 'none' });
            }
          },
          fail: (err) => {
            wx.hideLoading();
            wx.showToast({ title: '上传失败，请检查后端服务', icon: 'none' });
            console.error('上传失败:', err);
          }
        });
      },
      fail: (err) => {
        wx.hideLoading();
        wx.showToast({ title: '读取文件失败', icon: 'none' });
        console.error('读取文件失败:', err);
      }
    });
  },

  onInstructionChange(e) {
    this.setData({ instruction: e.detail.value });
  },

  useHint(e) {
    const hint = e.currentTarget.dataset.hint;
    this.setData({ instruction: hint });
    this.onInstructionChange({ detail: { value: hint } });
  },

  // 发送清洗指令（带自动重试）
  sendInstruction(retryCount = 0) {
    const MAX_RETRIES = 2;
    const { instruction, hasFile, hasResult, originalHeaders, originalRows, resultHeaders, resultRows } = this.data;

    if (!hasFile) {
      wx.showToast({ title: '请先上传文件', icon: 'none' });
      return;
    }

    if (!instruction || !instruction.trim()) {
      wx.showToast({ title: '请输入清洗指令', icon: 'none' });
      return;
    }

    this.setData({ loading: true });
    
    // 构建请求数据：优先用当前结果作为基础数据（累积清洗）
    let requestData = { 
      instruction: instruction,
      filename: this.data.fileName
    };
    
    if (hasResult && resultHeaders.length && resultRows.length) {
      requestData.headers = resultHeaders;
      requestData.rows = resultRows;
    } else {
      requestData.headers = originalHeaders;
      requestData.rows = originalRows;
    }

    const self = this;
    const attemptRequest = () => {
      wx.request({
        url: `${app.globalData.apiBase}/api/clean`,
        method: 'POST',
        data: requestData,
        header: {
          'content-type': 'application/json'
        },
        success: (res) => {
          console.log('清洗响应:', res.data);
          
          if (res.data.success) {
            wx.hideLoading();
            const resultRows = res.data.result.rows || [];
            const resultPreviewRows = resultRows.slice(0, 100);

            self.setData({
              hasResult: true,
              resultHeaders: res.data.result.headers || [],
              resultRows: resultRows,
              resultPreviewRows: resultPreviewRows,
              changeSummary: res.data.changes?.description || '',
              instruction: '',
              loading: false,
            });
          } else {
            // 检查是否是 MiniMax API 错误（529）
            const errorMsg = res.data.error || '';
            const isMiniMaxError = errorMsg.includes('529') || errorMsg.includes('MiniMax API');
            
            if (isMiniMaxError && retryCount < MAX_RETRIES) {
              retryCount++;
              console.log(`MiniMax API 繁忙，第 ${retryCount} 次重试...`);
              wx.showLoading({ title: `AI 服务繁忙，重试中(${retryCount}/${MAX_RETRIES})...` });
              setTimeout(() => {
                attemptRequest();
              }, 2000); // 等待2秒后重试
            } else {
              wx.hideLoading();
              wx.showToast({ title: res.data.error || '清洗失败', icon: 'none' });
              self.setData({ loading: false });
            }
          }
        },
        fail: (err) => {
          console.error('请求失败:', err);
          
          if (retryCount < MAX_RETRIES) {
            retryCount++;
            console.log(`网络错误，第 ${retryCount} 次重试...`);
            wx.showLoading({ title: `网络异常，重试中(${retryCount}/${MAX_RETRIES})...` });
            setTimeout(() => {
              attemptRequest();
            }, 2000);
          } else {
            wx.hideLoading();
            wx.showModal({
              title: '请求失败',
              content: `AI 服务响应超时（已重试${MAX_RETRIES}次），是否继续重试？`,
              confirmText: '继续重试',
              cancelText: '取消',
              success: (res) => {
                if (res.confirm) {
                  self.sendInstruction(0); // 重置重试计数重新开始
                } else {
                  self.setData({ loading: false });
                }
              }
            });
          }
        }
      });
    };

    wx.showLoading({ title: 'AI 清洗中...（可能需要10-20秒）' });
    attemptRequest();
  },

  // 重新选择文件
  resetFile() {
    this.setData({
      hasFile: false,
      fileName: '',
      hasResult: false,
      resultHeaders: [],
      resultRows: [],
      changeSummary: '',
      _fileBase64: '',
    });
    this.chooseFile();
  },

  // 下载结果
  downloadResult() {
    const { resultHeaders, resultRows } = this.data;

    if (!resultHeaders.length || !resultRows.length) {
      wx.showToast({ title: '没有可下载的结果', icon: 'none' });
      return;
    }

    wx.showLoading({ title: '生成文件中...' });

    wx.request({
      url: `${app.globalData.apiBase}/api/clean/download`,
      method: 'POST',
      data: {
        headers: resultHeaders,
        rows: resultRows,
        format: 'xlsx'
      },
      header: {
        'content-type': 'application/json'
      },
      responseType: 'text',
      success: (res) => {
        wx.hideLoading();

        // 把 base64 转成文件并打开
        const buffer = wx.base64ToArrayBuffer(res.data);
        const fileManager = wx.getFileSystemManager();
        const filePath = `${wx.env.USER_DATA_PATH}/cleaned_result.xlsx`;

        fileManager.writeFile({
          filePath: filePath,
          data: buffer,
          encoding: 'binary',
          success: () => {
            wx.openDocument({
              filePath: filePath,
              fileType: 'xlsx',
              success: () => {
                console.log('文档打开成功');
              },
              fail: (err) => {
                wx.showToast({ title: '打开文件失败', icon: 'none' });
                console.error('打开文件失败:', err);
              }
            });
          },
          fail: (err) => {
            wx.showToast({ title: '保存文件失败', icon: 'none' });
            console.error('保存文件失败:', err);
          }
        });
      },
      fail: (err) => {
        wx.hideLoading();
        wx.showToast({ title: '生成失败', icon: 'none' });
        console.error('下载失败:', err);
      }
    });
  },

  // 还原原始数据
  restoreOriginal() {
    const { originalHeaders, originalRows } = this.data;
    this.setData({
      hasResult: false,
      resultHeaders: [],
      resultRows: [],
      resultPreviewRows: [],
      changeSummary: '',
    });
  },

  // 加载历史记录
  loadHistory() {
    const sessions = wx.getStorageSync('cleaning_sessions') || [];
    this.setData({ sessions });
  },

  // 保存到历史
  saveToHistory(fileName, originalData) {
    const sessions = wx.getStorageSync('cleaning_sessions') || [];
    sessions.unshift({
      id: Date.now(),
      fileName,
      rowCount: originalData.rowCount,
      colCount: originalData.colCount,
      time: new Date().toLocaleString(),
    });
    if (sessions.length > 50) sessions.pop();
    wx.setStorageSync('cleaning_sessions', sessions);
  },

  // 查看历史
  goToHistory() {
    wx.switchTab({ url: '/pages/history/index' });
  },
});
