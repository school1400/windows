/* Payroll helpers shared by the browser and tests. All legal inputs are editable. */
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.SchoolPayroll=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  function number(value){
    if(typeof value==='number')return value;
    const text=String(value==null?'':value).trim().replace(/[۰-۹]/g,c=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c))).replace(/[٠-٩]/g,c=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(c))).replace(/٫/g,'.').replace(/[,٬\s]/g,'');
    return text===''?0:Number(text);
  }
  function first(record,keys,fallback){
    for(const key of keys)if(record[key]!=null&&record[key]!=='')return number(record[key]);
    return fallback;
  }
  function profile(employee){
    const e=employee||{};
    return {base:first(e,['salary','sal','baseSalary'],0),responsibility:first(e,['responsibility','resp'],0),persons:1+(e&&e.marital==='متأهل'?1:0)+Math.max(0,Math.floor(number(e&&e.kids)||0)),basis:e.salaryBasis||'monthly30',baseInsured:e.baseInsured!==false,responsibilityInsured:e.responsibilityInsured!==false,overtimeInsured:e.overtimeInsured!==false};
  }
  function selectEmployee(staff,id){
    const active=(staff||[]).filter(x=>x.active!==false);
    return active.find(x=>String(x.id)===String(id))||active[0]||null;
  }
  function group(item){
    if(item.id==='taxExempt')return 'rule';
    if(['er','eu'].includes(item.id))return 'employer';
    if(['ei','tax','supplement'].includes(item.id))return 'deduction';
    return 'benefit';
  }
  function defaultInsured(id){return ['housing','food','marital','seniority'].includes(id);}
  function calculate(input){
    const e=input.employee;
    if(!e||e.active===false)return {error:'ابتدا یک کارمند فعال انتخاب کنید.'};
    const p=profile(e),year=number(input.year),month=number(input.month),ot=number(input.overtime),otherDed=number(input.otherDed),monthDays=number(input.monthDays),workingDays=number(input.workingDays);
    if(!Number.isInteger(year)||year<1300||year>1600||!Number.isInteger(month)||month<1||month>12)return {error:'ماه و سال شمسی را صحیح وارد کنید.'};
    if(!Number.isInteger(monthDays)||monthDays<29||monthDays>31||!Number.isInteger(workingDays)||workingDays<1||workingDays>monthDays)return {error:'روزهای کارکرد باید از ۱ تا تعداد روزهای همین ماه باشد.'};
    if(!Number.isFinite(p.base)||p.base<=0)return {error:'حقوق پایه این کارمند ثبت نشده است؛ در «اطلاعات حقوقی کارمند» مبلغ حقوق پایه را ثبت کنید.'};
    if(![p.base,p.responsibility,p.persons,ot,otherDed].every(x=>Number.isFinite(x)&&x>=0)||!Number.isInteger(p.persons))return {error:'مبالغ و تعداد افراد باید عدد معتبر و غیرمنفی باشند.'};
    const selected=new Set(input.selected||[]);
    const items=(input.items||[]).map(x=>Object.assign({},x,{enabled:x.id==='taxExempt'?!!x.enabled:selected.has(x.id),value:number(x.value),insured:x.insured??defaultInsured(x.id),prorate:x.prorate??!['bonus','years','leave','mission'].includes(x.id)}));
    for(const x of items){
      if(!x.enabled)continue;
      if(!Number.isFinite(x.value)||x.value<0)return {error:'مقدار «'+x.title+'» را در اطلاعات پایه سالانه اصلاح کنید.'};
      if(!['fixed','percent','perChild','perPerson'].includes(x.type))return {error:'روش محاسبه «'+x.title+'» مشخص نیست؛ در اطلاعات پایه سالانه یک روش قابل محاسبه انتخاب کنید.'};
    }
    const ratio=workingDays/monthDays;
    const base=Math.round(p.base*(p.basis==='daily'?workingDays:p.basis==='monthly'?ratio:workingDays/30)),responsibility=Math.round(p.responsibility*ratio),overtime=Math.round(ot),manualDed=Math.round(otherDed),start=base+responsibility+overtime;
    const allowances=[],deductions=[];
    let gross=start,insured=(p.baseInsured?base:0)+(p.responsibilityInsured?responsibility:0)+(p.overtimeInsured?overtime:0);
    const amount=(x,bases,prorate)=>{
      let a=0;
      if(x.type==='fixed')a=x.value;
      if(x.type==='perChild')a=x.value*Math.max(0,number(e.kids));
      if(x.type==='perPerson')a=x.value*p.persons;
      if(x.type==='percent')a=(bases[x.base]??bases.gross)*x.value/100;
      else if(prorate&&x.prorate)a*=ratio;
      return Math.round(a);
    };
    // A common reference prevents percentage benefits depending on their display order.
    for(const x of items.filter(x=>x.enabled&&group(x)==='benefit')){
      const v=amount(x,{base,gross:start,insured:e.insured===false?0:insured,taxable:start},true);
      if(!Number.isFinite(v))return {error:'تعداد فرزندان یا مبلغ مزایا معتبر نیست.'};
      allowances.push({id:x.id,title:x.title,value:v,type:x.type,insured:x.insured});gross+=v;if(x.insured)insured+=v;
    }
    const insuredBase=e.insured===false?0:insured,nonInsuredBase=e.insured===false?gross:gross-insured;
    const exemption=items.find(x=>x.id==='taxExempt'&&x.enabled);
    const taxableBase=gross,taxable=Math.max(0,gross-(exemption?amount(exemption,{base,gross,insured:insuredBase,taxable:gross},false):0));
    const bases={base,gross,insured:insuredBase,taxable};
    let employeeInsurance=0,employerInsurance=0,unemploymentInsurance=0,tax=0,supplement=0;
    for(const x of items.filter(x=>x.enabled&&group(x)==='deduction')){
      const v=x.id==='ei'&&e.insured===false?0:amount(x,bases,x.id==='supplement');
      deductions.push({id:x.id,title:x.title,value:v,type:x.type});
      if(x.id==='ei')employeeInsurance=v;if(x.id==='tax')tax=v;if(x.id==='supplement')supplement=v;
    }
    for(const x of items.filter(x=>x.enabled&&group(x)==='employer')){
      const v=e.insured===false?0:amount(x,bases,false);
      if(x.id==='er')employerInsurance=v;if(x.id==='eu')unemploymentInsurance=v;
    }
    if(manualDed)deductions.push({id:'manual',title:'سایر کسورات این ماه',value:manualDed,type:'fixed'});
    const totalDed=deductions.reduce((a,x)=>a+x.value,0),net=gross-totalDed;
    if(![gross,totalDed,employerInsurance,unemploymentInsurance].every(Number.isSafeInteger)||net<0)return {error:'جمع کسورات از حقوق و مزایا بیشتر است یا مبلغ معتبر نیست.'};
    return {emp:e.id,year,month,monthDays,workingDays,base,responsibility,overtime,otherDed:manualDed,otherPayable:manualDed+supplement,allowances,deductions,gross,totalDed,net,insuredBase,nonInsuredBase,taxableBase,taxable,employeeInsurance,employerInsurance,unemploymentInsurance,tax,items,employeeSnapshot:Object.assign({},e),profileSnapshot:Object.assign({},p)};
  }
  function journalLines(x){
    return [['salary_exp',x.gross,0],['ins_er',x.employerInsurance+x.unemploymentInsurance,0],['salary_pay',0,x.net],['ins_pay',0,x.employeeInsurance+x.employerInsurance+x.unemploymentInsurance],['tax_pay',0,x.tax],['oth_pay',0,x.otherPayable]];
  }
  function earningsRows(x){return [{title:'حقوق پایه',value:x.base},{title:'حق مسئولیت',value:x.responsibility},{title:'اضافه‌کاری / حق‌التدریس',value:x.overtime}].concat(x.allowances||[]);}
  return {number,profile,selectEmployee,group,defaultInsured,calculate,journalLines,earningsRows};
});
