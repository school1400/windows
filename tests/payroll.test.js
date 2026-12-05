const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const core=require('../payroll-core.js');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
function slice(a,b){const i=html.indexOf(a),j=html.indexOf(b,i);assert.ok(i>=0&&j>i);return html.slice(i,j);}
const appDefs=vm.runInNewContext(slice('function payDefaults(){','function newState(){')+';payDefaults()');
// fixture: documented 1405 figures, independent of the (now cleared) app defaults
const defs=appDefs.map(x=>x.id==='housing'?Object.assign({},x,{value:9000000,enabled:true}):x.id==='food'?Object.assign({},x,{value:22000000,enabled:true}):x.id==='marital'?Object.assign({},x,{value:5000000}):x.id==='tax'?Object.assign({},x,{value:0,enabled:false}):x.id==='taxExempt'?Object.assign({},x,{value:0}):x).concat([{id:'years',title:'سنوات پایان خدمت',type:'fixed',value:0,enabled:false,base:'gross',insured:false,prorate:false}]);
function data(overrides={}){return Object.assign({employee:{id:'a',name:'کارمند الف',salary:103909680,responsibility:0,salaryBasis:'monthly30',active:true,kids:2,insured:true},year:1405,month:7,monthDays:30,workingDays:30,overtime:0,otherDed:0,items:defs,selected:['housing','food','marital','ei','er','eu']},overrides);}
function calc(overrides){const result=core.calculate(data(overrides));assert.equal(result.error,undefined,result.error);return result;}
test('payroll preserves legacy salary and explicit zero priority',()=>{
 assert.equal(core.profile({sal:'۱۰۳٬۹۰۹٬۶۸۰',resp:'۵٬۰۰۰٬۰۰۰'}).base,103909680);
 assert.equal(core.profile({salary:0,sal:123}).base,0);
 assert.equal(core.profile({salary:900,responsibility:0,resp:200}).responsibility,0);
});
test('annual parser keeps decimal percentages and rejects invalid numbers',()=>{
 assert.equal(core.number('7.5'),7.5);assert.equal(core.number('۷٫۵'),7.5);assert.equal(core.number('-۷٫۵'),-7.5);assert.ok(Number.isNaN(core.number('هفت')));
});
test('1405 married employee 30-day insurance base matches supplied document',()=>{
 const x=calc();assert.equal(x.base,103909680);assert.equal(x.insuredBase,139909680);assert.equal(x.nonInsuredBase,0);
 assert.equal(x.employeeInsurance,Math.round(x.insuredBase*7/100));assert.equal(x.employerInsurance,Math.round(x.insuredBase*20/100));assert.equal(x.unemploymentInsurance,Math.round(x.insuredBase*3/100));
 assert.equal(x.net,x.gross-x.employeeInsurance); // employer shares are never employee deductions
});
test('1405 married employee 31-day insurance base matches supplied document',()=>{
 const x=calc({month:1,monthDays:31,workingDays:31});assert.equal(x.base,107373336);assert.equal(x.insuredBase,143373336);
});
test('selected child allowance is included for a married employee with two children',()=>{
 const items=defs.map(x=>Object.assign({},x,x.id==='child'?{value:500000,type:'perChild',enabled:true,insured:false}:{}));
 const x=calc({items,selected:['child']});
 assert.equal(x.allowances.find(a=>a.id==='child').value,1000000);
 assert.equal(x.gross,x.base+1000000);
 const lines=core.journalLines(x);assert.equal(lines[0][1],x.gross);assert.equal(lines.reduce((d,r)=>d+r[1],0),lines.reduce((c,r)=>c+r[2],0));
});
test('1405 unmarried bases match supplied 30-day and 31-day figures',()=>{
 const selected=['housing','food','ei','er','eu'];assert.equal(calc({selected}).insuredBase,134909680);assert.equal(calc({month:1,monthDays:31,workingDays:31,selected}).insuredBase,138373336);
});
test('daily and 30-day salary bases are equivalent for the provided wage',()=>{
 const a=calc({month:1,monthDays:31,workingDays:31});const b=calc({employee:{id:'daily',salary:3463656,salaryBasis:'daily',insured:true},month:1,monthDays:31,workingDays:31});assert.equal(a.base,b.base);
});
test('partial work days prorate wages and monthly benefits',()=>{
 const x=calc({workingDays:15});assert.equal(x.base,51954840);assert.equal(x.allowances.find(a=>a.id==='housing').value,4500000);assert.equal(x.insuredBase,69954840);
 assert.ok(core.calculate(data({workingDays:31})).error);
});
test('insurance excludes end-of-service severance, bonus, leave redemption and mission',()=>{
 const items=defs.map(x=>Object.assign({},x,['bonus','years','leave','mission'].includes(x.id)?{value:1000000}:{}));const selected=data().selected.concat(['bonus','years','leave','mission']);const x=calc({items,selected});assert.equal(x.insuredBase,139909680);assert.equal(x.nonInsuredBase,4000000);assert.equal(x.gross,143909680);
});
test('monthly seniority and overtime are included in insurance by default',()=>{
 const items=defs.map(x=>Object.assign({},x,x.id==='seniority'?{value:2000000}:{}));const x=calc({items,selected:data().selected.concat('seniority'),overtime:3000000});assert.equal(x.insuredBase,144909680);
});
test('unchecking every monthly item does not re-enable annual defaults',()=>{
 const items=JSON.parse(JSON.stringify(defs));const before=JSON.stringify(items);const x=calc({items,selected:[]});assert.equal(x.employeeInsurance,0);assert.equal(x.employerInsurance,0);assert.equal(x.unemploymentInsurance,0);assert.equal(x.gross,103909680);assert.equal(JSON.stringify(items),before);
});
test('selecting tax keeps its annual exemption; decimal rate is calculated faithfully',()=>{
 const items=defs.map(x=>Object.assign({},x,x.id==='tax'?{enabled:true,value:'۷٫۵'}:x.id==='taxExempt'?{value:100000000}:{}));const x=calc({items,selected:['tax']});assert.equal(x.taxable,3909680);assert.equal(x.tax,293226);
});
test('supplemental insurance is per person and included in other payable account',()=>{
 const items=defs.map(x=>Object.assign({},x,x.id==='supplement'?{value:500000}:{}));const x=calc({items,employee:{id:'b',salary:103909680,marital:'متأهل',kids:1},selected:['supplement'],otherDed:100000});assert.equal(x.otherPayable,1600000);assert.equal(x.totalDed,1600000);
});
test('uninsured employee has no insurance contributions despite selected boxes',()=>{
 const x=calc({employee:{id:'b',salary:103909680,insured:false}});assert.equal(x.insuredBase,0);assert.equal(x.employeeInsurance,0);assert.equal(x.employerInsurance+x.unemploymentInsurance,0);assert.equal(x.nonInsuredBase,x.gross);
});
test('negative amounts, unknown rules and deductions exceeding earnings are rejected',()=>{
 assert.ok(core.calculate(data({overtime:-10})).error);assert.ok(core.calculate(data({otherDed:999999999})).error);assert.ok(core.calculate(data({items:[{id:'x',title:'x',type:'formula',value:1}],selected:['x']})).error);
});
test('accrual journal is balanced and includes employer cost and payroll liability',()=>{
 const x=calc({otherDed:100000});const l=core.journalLines(x);assert.equal(l.reduce((n,r)=>n+r[1],0),l.reduce((n,r)=>n+r[2],0));assert.ok(l.find(r=>r[0]==='salary_pay'&&r[2]===x.net));assert.ok(!l.some(r=>r[0]==='cash'||r[0]==='bank'));
});
test('printed earnings include all benefits beyond the first three rows',()=>{
 const x=calc();const r=core.earningsRows(x);assert.equal(r.length,3+x.allowances.length);assert.equal(r.reduce((n,r)=>n+r.value,0),x.gross);
});
function uiContext(){
 const fields={pr_emp:{value:'a'},pr_y:{value:'1405'},pr_m:{value:'7'},pr_month_days:{value:'30'},pr_work_days:{value:'30'},pr_base:{value:''},pr_resp:{value:''},pr_employee_hint:{textContent:''},pr_checks:{innerHTML:''},pr_ot:{value:'0'},pr_ded:{value:'0'},pr_method:{value:'bank'},pr_msg:{textContent:''},s_pay:{innerHTML:''}};
 const button={disabled:false};let selected=['housing','food','marital','ei'],saveOK=true;
 const S={staff:[{id:'a',name:'الف',sal:103909680,resp:1000000,active:true},{id:'b',name:'ب',salary:120000000,responsibility:2000000,active:true}],paySet:{items:JSON.parse(JSON.stringify(defs))},payroll:[],jr:[]};
 const context={S,previewDlg:(t,r,cb)=>cb(),rCart:()=>{},accountName:id=>id,money:v=>String(v),pendList:()=>{S.pend=S.pend||[];return S.pend},SchoolPayroll:core,$:id=>fields[id],stf:id=>S.staff.find(x=>x.id===id),MN:Array.from({length:12},(_,i)=>'ماه'+(i+1)),todayJ:()=>[1405,7,1],parseD:v=>v?[1405,7,1]:null,dim:(y,m)=>m<=6?31:30,ds:d=>d.join('/'),fld:(title,control)=>'<label>'+title+'</label>'+control,accountOptions:()=>'<option value="bank">بانک</option>',accountKey:id=>id==='cash'||id==='bank'?id:'a:'+id,esc:v=>String(v??'').replace(/[&<>\"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;'}[c])),money:n=>String(Math.round(n)),fa:n=>String(n),HX:{prof:()=>({name:'آزمون'})},uid:(()=>{let i=0;return()=>String(++i)})(),save:async()=>saveOK,toast:()=>{},printHTML:(title,body)=>context.printed=body,document:{querySelector:q=>q.includes('payroll-save')?button:null,querySelectorAll:q=>q.includes('.pr-item:checked')?selected.map(id=>({dataset:{payId:id}})):[]}};
 context.jr=(d,t,l,ref)=>{const rows=l.filter(r=>r[1]||r[2]);if(rows.reduce((n,r)=>n+r[1],0)!==rows.reduce((n,r)=>n+r[2],0))return 0;const no=S.jr.length+1;S.jr.push({d,t,l:rows,ref,no});return no;};
 vm.createContext(context);vm.runInContext(slice("let payView='monthly'",'function accountKey('),context);
 return {context,fields,button,S,setSelected:a=>selected=a,setSave:a=>saveOK=a};
}
test('actual first-render monthly form pairs selected employee with stored salary',()=>{
 const u=uiContext(),text=u.context.payrollForm();assert.match(text,/<option value="a" selected>/);assert.match(text,/id="pr_base" value="103909680"/);assert.match(text,/id="pr_resp" value="1000000"/);
});
test('actual employee change reads both fields; editing the same employee refreshes them',()=>{
 const u=uiContext();u.fields.pr_emp.value='b';u.context.syncPayrollEmployee(true);assert.equal(u.fields.pr_base.value,'120000000');assert.equal(u.fields.pr_resp.value,'2000000');u.S.staff[1].salary=150000000;u.context.syncPayrollEmployee(false);assert.equal(u.fields.pr_base.value,'150000000');
});
test('actual calculator ignores stale readonly DOM salary and uses selected staff record',()=>{
 const u=uiContext();u.fields.pr_emp.value='b';u.fields.pr_base.value='1';const x=u.context.payrollCalculate();assert.equal(x.emp,'b');assert.equal(x.base,120000000);assert.equal(x.responsibility,2000000);
});
test('actual checkbox markup has exactly two horizontal rows for benefits and deductions',()=>{
 const u=uiContext(),text=u.context.monthlyPayChecks(u.S.staff[0]);assert.match(text,/<table class="pay-choice-table pay-two-row-table">/);assert.equal((text.match(/<tr data-pay-kind=/g)||[]).length,2);assert.match(text,/<th scope="row">مزایا<\/th>/);assert.match(text,/<th scope="row">کسورات<\/th>/);assert.ok(!text.includes('data-pay-id="er"'));assert.ok(!text.includes('data-pay-id="eu"'));
});
test('payroll slip registration only creates a pending cartable item and posts nothing until manager approval',async()=>{
 const u=uiContext();await u.context.savePayroll();assert.equal(u.S.pend[0].x.emp,'a');assert.equal(u.S.jr.length,0);assert.equal((u.S.payroll||[]).length,0);assert.equal(u.S.pend.length,1);assert.equal(u.S.pend[0].kind,'payroll');assert.equal(u.S.pend[0].x.payStatus,'pending');assert.ok(u.S.pend[0].x.id);for(const j of u.S.jr)assert.equal(j.l.reduce((n,r)=>n+r[1],0),j.l.reduce((n,r)=>n+r[2],0));u.button.disabled=false;await u.context.savePayroll();assert.equal(u.S.pend.length,1);
});
test('failed persistence leaves input and no in-memory duplicate postings for retry',async()=>{
 const u=uiContext();u.setSave(false);await u.context.savePayroll();assert.equal(u.context.S.payroll.length,0);assert.equal(u.context.S.jr.length,0);assert.equal((u.context.S.pend||[]).length,0);assert.equal(u.fields.pr_emp.value,'a');assert.equal(u.button.disabled,false);
});
test('migration initializes missing staff safely and preserves legacy rates',()=>{
 const S={grades:[],students:[],fees:[],exp:[],paySet:{ei:9,er:23,eu:0,child:12345}};
 const c={S,FI:null,SchoolPayroll:core,HIN:[],HEX:[],splitName:()=>['',''],newState:()=>{throw Error('unexpected new state')},payDefaults:()=>JSON.parse(JSON.stringify(defs))};vm.createContext(c);vm.runInContext(slice('function migrate(){','migrate();'),c);c.migrate();assert.ok(Array.isArray(S.staff));assert.equal(S.paySet.items.find(x=>x.id==='ei').value,9);assert.equal(S.paySet.items.find(x=>x.id==='child').value,12345);const snap=JSON.stringify(S);c.migrate();assert.equal(JSON.stringify(S),snap);
});

test('actual annual settings writer preserves Persian decimal rate',async()=>{
 const u=uiContext();u.fields.ps_year={value:'۱۴۰۵'};u.fields.ps_daily={value:'۳٬۴۶۳٬۶۵۶'};u.fields.pay_settings_msg={textContent:''};
 const rows=defs.map(x=>({dataset:{payRow:x.id},querySelector:selector=>({'.pay-value':{value:x.id==='ei'?'۷٫۵':String(x.value)},'.pay-type':{value:x.type},'.pay-base':{value:x.base},'.pay-enabled':{checked:x.enabled},'.pay-insured':{checked:x.insured},'.pay-prorate':{checked:x.prorate}}[selector])}));
 u.context.document.querySelectorAll=()=>rows;u.context.savePaySettings();await Promise.resolve();assert.equal(u.context.S.paySet.items.find(x=>x.id==='ei').value,7.5);assert.equal(u.context.S.paySet.minDailyWage,3463656);
});
test('actual monthly form previews the correct 31-day wage from the selected employee',()=>{
 const u=uiContext();u.context.todayJ=()=>[1405,1,1];const text=u.context.payrollForm();assert.match(text,/id="pr_month_days" value="31"/);assert.match(text,/id="pr_work_days" inputmode="numeric" value="31"/);assert.match(text,/id="pr_base" value="107373336"/);
});

test('payroll opens the monthly payment form by default',()=>{
 const u=uiContext();u.context.setPay();assert.match(u.fields.s_pay.innerHTML,/id="pr_emp"/);assert.ok(!u.fields.s_pay.innerHTML.includes('id="ps_year"'));
});
test('annual settings have two primary categories and retain every rule row',()=>{
 const u=uiContext(),text=u.context.annualPayHtml();assert.equal((text.match(/<section class="annual-pay-section">/g)||[]).length,2);for(const x of appDefs)assert.ok(text.includes('data-pay-row="'+x.id+'"'),x.id);assert.ok(!text.includes('data-pay-row="years"'));assert.ok(text.includes('pay-employer-settings'));
});
test('monthly insurance selection includes annual employer shares without a third row',()=>{
 const u=uiContext();u.setSelected(['ei']);const x=u.context.payrollCalculate();assert.ok(x.employeeInsurance>0);assert.ok(x.employerInsurance>0);assert.ok(x.unemploymentInsurance>0);u.setSelected([]);const off=u.context.payrollCalculate();assert.equal(off.employeeInsurance+off.employerInsurance+off.unemploymentInsurance,0);
});

test('app defaults: no prefilled allowances, tax 10 percent above a 400,000,000 rial monthly exemption, no end-of-service item',()=>{
  const get=id=>appDefs.find(x=>x.id===id);
  assert.equal(get('housing').value,0);assert.equal(get('food').value,0);assert.equal(get('marital').value,0);
  assert.equal(get('years'),undefined);
  assert.equal(get('tax').type,'percent');assert.equal(get('tax').value,10);assert.equal(get('tax').enabled,true);
  assert.equal(get('taxExempt').value,400000000);
});
test('supplemental insurance persons are automatic: employee + spouse + children',()=>{
  assert.equal(core.profile({kids:0}).persons,1);
  assert.equal(core.profile({marital:'متأهل',kids:0}).persons,2);
  assert.equal(core.profile({marital:'متأهل',kids:2}).persons,4);
  assert.equal(core.profile({marital:'مجرد',kids:2}).persons,3);
});
test('tax applies only to the excess over the monthly exemption',()=>{
  const items=appDefs.map(x=>x.id==='housing'?Object.assign({},x,{value:500000000,enabled:true}):x);
  const r=calc({items,selected:['housing','tax']});
  const exempt=400000000,gross=r.gross,expected=Math.round(Math.max(0,gross-exempt)*10/100);
  assert.equal(r.tax,expected);
});
