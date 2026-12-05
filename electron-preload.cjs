const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('schoolyarBridge', Object.freeze({
  getHardwareId: () => ipcRenderer.invoke('schoolyar:hardware-id'),
  getLicenseState: () => ipcRenderer.invoke('schoolyar:license-state'),
  verifyLicenseCode: code => ipcRenderer.invoke('schoolyar:verify-license', code),
  setLicenseCode: code => ipcRenderer.invoke('schoolyar:set-license-code', code),
  markLicenseNotice: day => ipcRenderer.invoke('schoolyar:mark-license-notice', day),
  quit: () => ipcRenderer.invoke('schoolyar:quit'),
  refocus: () => ipcRenderer.invoke('schoolyar:refocus')
}));
