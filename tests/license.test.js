const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const root=path.join(__dirname,'..');
const app=fs.readFileSync(path.join(root,'index.html'),'utf8');
const main=fs.readFileSync(path.join(root,'electron-main.cjs'),'utf8');
function extract(re,source){const m=source.match(re);assert.ok(m,'expected source material is present');return m[1]}
test('application and main process share the public key and accept a known signed license',()=>{
 const pub=JSON.parse(extract(/const LICENSE_PUBLIC_KEY=(\{[^;]+\});/,app));
 const payload='eyJwcm9kdWN0Ijoic2Nob29seWFyIiwidiI6MSwiZGV2aWNlSWQiOiIwMTIzNDU2Nzg5QUJDREVGMDEyMzQ1NjciLCJmcm9tIjoiMjAyNi0wMS0wMSIsInRvIjoiMjAyNy0wMS0wMSIsImlzc3VlZEF0IjoiMjAyNi0wMS0wMVQwMDowMDowMC4wMDBaIiwibm9uY2UiOiJ0ZXN0In0';
 const sig='o5C_Cl550HSIH-9muykqI_H5oIKXu_lmW4MU5tMk1Cszy8vlDPnCb0l7__FwcGe2WYma4IVz-AwlURTe-lvW2USBtm5J7oDWbrM7yog40ZSYq0yefM37zCb-LebUFQuiVlKUUDl7yfFSfcFu5XqAnm9Luzpsbag4kVoX_kguWq2iMqbPIx9Hr0HVjCRYLOotgDq2OcAOBsCWrrXx6CSLTalHQqxaFUDOpl7ihWV7J72FGEsSQwX5eCzx12IcNW0xZYEVN1U8ugO8sgdqfEPghcOrB6boMj4hoRuumG_x7bAxtlUs2H8vV8U5Chbsi9vYXPVTYMECIh0rr6vSbhIrxA';
 assert.equal(crypto.verify('RSA-SHA256',Buffer.from(payload,'base64url'),crypto.createPublicKey({key:pub,format:'jwk'}),Buffer.from(sig,'base64url')),true);
 assert.match(main,/schoolyar:verify-license/);
});
test('Windows license is bound to WMI hardware data and stored outside browser local storage',()=>{
 assert.match(main,/wmic/);assert.match(main,/baseboard/);assert.match(main,/bios/);assert.match(main,/csproduct/);assert.match(main,/getPath\('userData'\)/);assert.match(main,/schoolyar:verify-license/);assert.match(app,/Date\.now\(\)<licenseRuntimeState\.trialEnd/);
});
test('Windows 7 legacy packaging targets both 32-bit and 64-bit Electron builds',()=>{
 const pkg=JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8'));
 assert.equal(pkg.devDependencies.electron,'22.3.27');assert.match(pkg.scripts['build:win'],/--x64/);assert.match(pkg.scripts['build:win'],/--ia32/);assert.doesNotMatch(pkg.scripts['build:win'],/--ia32 --x64|--x64 --ia32/);
});

test('license settings visibility and enforcement rely on the trusted Electron bridge, not browser platform detection',()=>{
 assert.match(app,/if\(!bridge\)\{group\.hidden=true;return\}group\.hidden=false/);
 assert.match(app,/async function enforceWindowsLicense\(\)\{const bridge=window\.schoolyarBridge;if\(!bridge\)return/);
 assert.match(app,/if\(window\.schoolyarBridge\)setInterval\(\(\)=>enforceWindowsLicense\(\),60000\)/);
 assert.doesNotMatch(app,/schoolyarBridge\|\|document\.documentElement\.dataset\.platform!==['\"]windows/);
});
