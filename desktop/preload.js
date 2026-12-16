const { contextBridge, ipcRenderer, webUtils } = require("electron");

contextBridge.exposeInMainWorld("pingshentuanDesktop", {
  isDesktop: true,
  pickDocument: () => ipcRenderer.invoke("ps:pick-document"),
  pickFolder: () => ipcRenderer.invoke("ps:pick-folder"),
  openWorkspace: () => ipcRenderer.invoke("ps:open-workspace"),
  openReports: () => ipcRenderer.invoke("ps:open-reports"),
  openGuide: () => ipcRenderer.invoke("ps:open-guide"),
  windowControl: (action) => ipcRenderer.send("ps:window-control", action),
  // 拖拽进窗口的文件拿到真实路径（Electron 32+ 必须经 webUtils，File.path 已移除）
  getPathForFile: (file) => {
    try {
      return webUtils.getPathForFile(file) || "";
    } catch {
      return "";
    }
  },
});
