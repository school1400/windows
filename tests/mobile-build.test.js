const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');
const mobile=fs.readFileSync(path.join(root,'www','index.html'),'utf8');
test('mobile build omits reports UI and report navigation',()=>{
  assert.doesNotMatch(mobile,/<button[^>]*data-tb="reports"/);
  assert.doesNotMatch(mobile,/id="t_reports"/);
  assert.doesNotMatch(mobile,/id="reports-nav-wrap"/);
  assert.match(mobile,/const report=null/);
});
test('mobile build is synced with main offline AI and payroll modules',()=>{
  assert.equal(fs.readFileSync(path.join(root,'www','setia-core.js'),'utf8'),fs.readFileSync(path.join(root,'setia-core.js'),'utf8'));
  assert.equal(fs.readFileSync(path.join(root,'www','payroll-core.js'),'utf8'),fs.readFileSync(path.join(root,'payroll-core.js'),'utf8'));
  assert.match(mobile,/APP_VER='1\.9\.1'/);
  assert.match(mobile,/ui-polish-v181/);
});

test('new navigation titles and updated form contrast are present in mobile build',()=>{
  assert.match(mobile,/داشبورد مدیر/);
  assert.match(mobile,/مدیریت دانش‌آموزان/);
  assert.match(mobile,/مدیریت کارکنان/);
  assert.match(mobile,/background:#edf3ef!important/);
  assert.match(mobile,/background:#fff!important;color:#172d22!important/);
});

test('mobile build omits the Windows-only license activation module but keeps account management',()=>{
  assert.doesNotMatch(mobile,/id="licenseGroup"/);
  assert.match(mobile,/id="accountsGroup"/);
});
