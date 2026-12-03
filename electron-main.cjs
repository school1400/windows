const { app, BrowserWindow, ipcMain, Menu, shell, dialog } = require('electron');
const { execFileSync } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const { fork } = require('node:child_process');
const path = require('node:path');
const http = require('node:http');
let backend, win, cachedHardwareId=null;
const REG_KEY='HKCU\\Software\\Schoolyar';
function readRegistryValue(name){try{const out=execFileSync('reg',['query',REG_KEY,'/v',name],{encoding:'utf8',timeout:3000,windowsHide:true});const m=out.match(new RegExp(name+'\\s+REG_SZ\\s+(\\d+)','i'));return m?Number(m[1]):0}catch(_){return 0}}
function writeRegistryValue(name,value){try{execFileSync('reg',['add',REG_KEY,'/v',name,'/t','REG_SZ','/d',String(value),'/f'],{stdio:'ignore',timeout:3000,windowsHide:true})}catch(_){}}
function readWmi(alias, property){try{const out=execFileSync('wmic',[alias,'get',property,'/value'],{encoding:'utf8',timeout:5000,windowsHide:true});const m=out.match(new RegExp('^'+property+'\\s*=\\s*(.+)$','im'));return m?m[1].trim():''}catch(_){return ''}}
function hardwareId(){if(cachedHardwareId!==null)return cachedHardwareId;if(process.platform!=='win32')return '';const values=[readWmi('baseboard','SerialNumber'),readWmi('bios','SerialNumber'),readWmi('csproduct','UUID'),readWmi('cpu','ProcessorId')].map(x=>String(x||'').trim()).filter(x=>x&&!/^(to be filled by o\.e\.m\.|default string|none|unknown|not specified|system serial number|0+)$/i.test(x));if(values.length<2){cachedHardwareId='';return cachedHardwareId}cachedHardwareId=crypto.createHash('sha256').update(values.join('|').toUpperCase()).digest('hex').slice(0,24).toUpperCase();return cachedHardwareId}
function licenseFile(){return path.join(app.getPath('userData'),'schoolyar-license.json')}
function readLicenseState(){const file=licenseFile();let s={};try{s=JSON.parse(fs.readFileSync(file,'utf8'))||{}}catch(_){}const now=Date.now(),regStart=readRegistryValue('TrialStart'),regSeen=readRegistryValue('LastSeen');if(!s.trialStart){s.trialStart=regStart||now;s.v=1}if(!s.lastSeen)s.lastSeen=regSeen||now;if(s.lastSeen&&now<s.lastSeen-300000)s.clockRollback=true;if(readRegistryValue('ClockRollback')===1)s.clockRollback=true;s.lastSeen=Math.max(now,s.lastSeen||now);writeLicenseState(s);writeRegistryValue('TrialStart',s.trialStart);writeRegistryValue('LastSeen',s.lastSeen);if(s.clockRollback)writeRegistryValue('ClockRollback',1);return s}
function writeLicenseState(s){try{fs.mkdirSync(path.dirname(licenseFile()),{recursive:true});fs.writeFileSync(licenseFile(),JSON.stringify(s),'utf8')}catch(e){console.error('Could not persist license state',e)}}
function verifyLicenseCode(code){try{const p=String(code||'').trim().split('.');if(p.length!==2)return null;const payloadBytes=Buffer.from(p[0].replace(/-/g,'+').replace(/_/g,'/'),'base64'),sig=Buffer.from(p[1].replace(/-/g,'+').replace(/_/g,'/'),'base64'),payload=JSON.parse(payloadBytes.toString('utf8'));const key=crypto.createPublicKey({key:{"kty":"RSA","n":"tWJZ4TqwHMCc6p80QoHbtCFYHosh1uvgOTdDHsk0VjVoI-gCyWHJLPYG6iyOe1u2DaNrgPTryGrlQmKai3KmLHdS18CsFT0Bi3-PXzBuCZMoTittE4REC5f7sk-bYP2GktNHalHULXvn97QsFvnl0GBmgxNU5Z0qawbNl0b3QEQNu_Q7mAk6OIfN94JggbQiw87vsXnf8soLj5Y4Nw8Qfm9hwbms3BDcCS51lDVyDWRCCWoKuo0H9kxbIVxcdgQ7bLWbD4Ez77AVCJNpSJsx8jPz2vMtyXgu3kO5WDbTYve8vPIReX-2lVmma_6AtEihGkTMGaUcMnB4c0Rlyn7-yw","e":"AQAB"},format:'jwk'});if(!crypto.verify('RSA-SHA256',payloadBytes,key,sig))return null;if(payload.product!=='schoolyar'||payload.v!==1||String(payload.deviceId||'').toUpperCase()!==hardwareId())return null;const now=new Date(),today=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0')+'-'+String(now.getDate()).padStart(2,'0');if(!/^\d{4}-\d{2}-\d{2}$/.test(payload.from)||!/^\d{4}-\d{2}-\d{2}$/.test(payload.to)||payload.from>payload.to||today<payload.from||today>payload.to)return null;return payload}catch(_){return null}}
ipcMain.handle('schoolyar:save-pdf',async(_,html,size,title)=>{
  const fs=require('fs'),pathMod=require('path');
  const pw=new BrowserWindow({show:false,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false}});
  try{
    await pw.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent(String(html||'')));
    await new Promise(r=>setTimeout(r,400));
    const data=await pw.webContents.printToPDF({pageSize:size==='A5'?'A5':'A4',printBackground:true,marginsType:1,landscape:false});
    const r=await dialog.showSaveDialog(win||undefined,{defaultPath:pathMod.join(app.getPath('documents'),String(title||'report').replace(/[\\/:*?"<>|]/g,'-')+'.pdf'),filters:[{name:'PDF',extensions:['pdf']}]});
    if(r.canceled||!r.filePath)return {ok:false,canceled:true};
    fs.writeFileSync(r.filePath,data);shell.showItemInFolder(r.filePath);return {ok:true};
  }catch(e){return {ok:false,error:String(e&&e.message||e)}}
  finally{pw.destroy()}
});
ipcMain.handle('schoolyar:hardware-id',()=>hardwareId());
ipcMain.handle('schoolyar:license-state',()=>{const s=readLicenseState();return {trialStart:s.trialStart,trialEnd:s.trialStart+3*24*60*60*1000,lastSeen:s.lastSeen,lastNoticeDate:s.lastNoticeDate||'',clockRollback:!!s.clockRollback,licenseCode:s.licenseCode||''}});
ipcMain.handle('schoolyar:verify-license',(_,code)=>verifyLicenseCode(code));
ipcMain.handle('schoolyar:set-license-code',(_,code)=>{const payload=verifyLicenseCode(code);if(!payload)return false;const s=readLicenseState();s.licenseCode=String(code||'').trim();writeLicenseState(s);return true});
ipcMain.handle('schoolyar:mark-license-notice',(_,day)=>{const s=readLicenseState();s.lastNoticeDate=String(day||'');writeLicenseState(s);return true});
const port = Number(process.env.PORT || 3187);
function deepLink(u){try{const x=new URL(u),id=x.pathname.replace(/^\//,'');if(/(^|\.)ble\.ir$/.test(x.hostname)&&id)return 'bale://resolve?domain='+encodeURIComponent(id);if(/(^|\.)eitaa\.com$/.test(x.hostname)&&id)return 'eitaa://resolve?domain='+encodeURIComponent(id)}catch(_){}return ''}
async function openExt(u){if(!/^(https?|mailto|tel):/i.test(u))return;const d=deepLink(u);if(d){try{await shell.openExternal(d);return}catch(_){}}try{await shell.openExternal(u)}catch(_){}}
function waitForServer(url, tries=60){return new Promise((resolve,reject)=>{let n=0;const tick=()=>{const req=http.get(url,res=>{res.resume();resolve()});req.on('error',()=>{if(++n>=tries)return reject(new Error('Setia local server did not start'));setTimeout(tick,250)});};tick()})}
async function createWindow(){
 const serverFile=app.isPackaged?path.join(process.resourcesPath,'app.asar.unpacked','server.js'):path.join(__dirname,'server.js');
 const dbPath=path.join(app.getPath('userData'),'schoolyar.sqlite');
 backend=fork(serverFile,[],{env:{...process.env,PORT:String(port),HOST:'127.0.0.1',SETIA_WEB_ROOT:app.getAppPath(),SCHOOLYAR_DB_PATH:dbPath,SETIA_PROVIDER:process.env.SETIA_PROVIDER||'auto'},stdio:'inherit'});
 await waitForServer(`http://127.0.0.1:${port}/api/setia/status`);
 win=new BrowserWindow({width:1280,height:850,minWidth:900,minHeight:650,webPreferences:{preload:path.join(app.getAppPath(),'electron-preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true,devTools:!app.isPackaged}});
 await win.webContents.session.clearStorageData({storages:['serviceworkers','cachestorage']});
 await win.loadURL(`http://127.0.0.1:${port}`);
 win.webContents.on('before-input-event',(event,input)=>{if(app.isPackaged&&((input.control&&input.shift&&input.key.toLowerCase()==='i')||input.key==='F12'))event.preventDefault()});
 win.removeMenu();win.setMenuBarVisibility(false);
 win.webContents.setWindowOpenHandler(({url})=>{openExt(url);return {action:'deny'}});
 win.webContents.on('will-navigate',(e,url)=>{if(!url.startsWith('http://127.0.0.1:'+port)){e.preventDefault();openExt(url)}});
 win.on('closed',()=>win=null);
}
app.whenReady().then(()=>{Menu.setApplicationMenu(null);return createWindow()}).catch(err=>{console.error(err);app.quit()});
app.on('window-all-closed',()=>{if(backend)backend.kill();if(process.platform!=='darwin')app.quit()});
app.on('before-quit',()=>{if(backend)backend.kill()});
