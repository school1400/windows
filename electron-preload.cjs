const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('schoolyarBridge', Object.freeze({
  getHardwareId: () => ipcRenderer.invoke('schoolyar:hardware-id'),
  getLicenseState: () => ipcRenderer.invoke('schoolyar:license-state'),
  verifyLicenseCode: code => ipcRenderer.invoke('schoolyar:verify-license', code),
  setLicenseCode: code => ipcRenderer.invoke('schoolyar:set-license-code', code),
  savePdf: (html, size, title) => ipcRenderer.invoke('schoolyar:save-pdf', html, size, title),
  markLicenseNotice: day => ipcRenderer.invoke('schoolyar:mark-license-notice', day)
}));
