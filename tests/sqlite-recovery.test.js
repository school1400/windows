const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');
const app=fs.readFileSync(path.join(root,'index.html'),'utf8');
const server=fs.readFileSync(path.join(root,'server.js'),'utf8');
const main=fs.readFileSync(path.join(root,'electron-main.cjs'),'utf8');
const generator=fs.readFileSync(path.join(root,'recovery-generator.html'),'utf8');
test('Windows desktop stores encrypted application state in SQLite and migrates legacy browser storage',()=>{
 assert.match(server,/CREATE TABLE IF NOT EXISTS app_state/);
 assert.match(server,/INSERT INTO app_state/);
 assert.match(main,/SCHOOLYAR_DB_PATH/);
 assert.match(app,/\/api\/db\/load/);
 assert.match(app,/\/api\/db\/save/);
 assert.match(app,/IndexedDB to SQLite migration failed/);
});
test('Recovery generator uses the six-digit identifier shown by the app without hashing it twice',()=>{
 assert.match(app,/idFor\(ACC\.rec\.d,ACC\.rec\.k\)/);
 assert.ok(app.includes("codeFor=id=>hmac6('CODE|'+id)"));
 assert.ok(generator.includes("hmac6('CODE|'+d)"));
 assert.doesNotMatch(generator,/hmac6\('ID\|'/);
});
test('Electron does not register the browser service worker or serve stale cached HTML',()=>{
 assert.match(app,/serviceWorker' in navigator&&!window\.schoolyarBridge/);
 assert.match(main,/clearStorageData\(\{storages:\['serviceworkers','cachestorage'\]\}\)/);
});
