Page({
  data: {
    sessions: [],
  },

  onShow() {
    this.loadHistory();
  },

  loadHistory() {
    const sessions = wx.getStorageSync('cleaning_sessions') || [];
    this.setData({ sessions });
  },

  // 继续处理（跳首页）
  continueSession(e) {
    const index = e.currentTarget.dataset.index;
    const session = this.data.sessions[index];
    // 跳转到首页并带上文件名
    wx.switchTab({
      url: '/pages/index/index',
      success: () => {
        // 注意：这种方式不能传参，简单起见用户需要重新上传同名文件
        wx.showToast({ title: '请重新上传文件', icon: 'none' });
      }
    });
  },

  // 删除单条记录
  deleteSession(e) {
    const index = e.currentTarget.dataset.index;
    wx.showModal({
      title: '确认删除',
      content: '删除后不可恢复',
      success: (res) => {
        if (res.confirm) {
          const sessions = this.data.sessions;
          sessions.splice(index, 1);
          wx.setStorageSync('cleaning_sessions', sessions);
          this.setData({ sessions });
          wx.showToast({ title: '已删除', icon: 'success' });
        }
      }
    });
  },

  // 清除全部历史
  clearAll() {
    wx.showModal({
      title: '确认清除',
      content: '确定要清除全部历史记录？',
      success: (res) => {
        if (res.confirm) {
          wx.removeStorageSync('cleaning_sessions');
          this.setData({ sessions: [] });
          wx.showToast({ title: '已清除', icon: 'success' });
        }
      }
    });
  },
});
