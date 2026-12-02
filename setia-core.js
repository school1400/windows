(function (root) {
  'use strict';

  const DIGITS = '۰۱۲۳۴۵۶۷۸۹';
  const SUMMARY_FIELDS = [
    'studentCount', 'classCount', 'gradeCount', 'staffCount', 'activeStaffCount',
    'totalAssessed', 'totalCollected', 'totalOutstanding', 'totalOverdue', 'totalExpenses'
  ];

  function toAscii(value) {
    return String(value == null ? '' : value)
      .replace(/[۰-۹]/g, d => String(DIGITS.indexOf(d)))
      .replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
  }

  function normalize(value) {
    return toAscii(value).toLowerCase()
      .replace(/[يى]/g, 'ی').replace(/ك/g, 'ک')
      .replace(/[\u064B-\u065F\u0670]/g, '')
      .replace(/[\u200c\u200f]/g, ' ')
      .replace(/[؟?!،؛,:.()[\]{}«»"'`]/g, ' ')
      .replace(/\s+/g, ' ').trim();
  }

  function number(value) {
    const n = Number(value);
    return Number.isFinite(n) ? n : 0;
  }

  function faCount(value) { return number(value).toLocaleString('fa-IR'); }

  function money(value) {
    const n = Math.round(number(value));
    return n.toLocaleString('en-US').replace(/\d/g, d => DIGITS[Number(d)]) + ' ریال';
  }

  function percent(value, total) {
    return total > 0 ? (value * 100 / total).toLocaleString('fa-IR', { maximumFractionDigits: 1 }) + '٪' : 'قابل محاسبه نیست (مخرج صفر است)';
  }

  // پاسخ عادی اطلاعات کافی دارد؛ با درخواست صریح کاربر، فهرست گسترده‌تر می‌شود.
  function detailLimit(question, total, normal = 30) {
    const q = normalize(question || '');
    const full = /همه|کامل|فهرست کامل|جزئیات بیشتر|اطلاعات بیشتر|بیشتر|تمام|یکجا/.test(q);
    return Math.min(Math.max(0, total), full ? 200 : normal);
  }

  function sortedMonths(map) {
    return Object.entries(map || {}).map(([key, amount]) => ({ key, amount: number(amount) }))
      .filter(x => /^\d{4}[/-]\d{1,2}$/.test(toAscii(x.key)))
      .sort((a, b) => toAscii(a.key).replace('-', '/').localeCompare(toAscii(b.key).replace('-', '/')));
  }

  function monthName(key) {
    const names = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];
    const m = toAscii(key).replace('-', '/').split('/');
    const index = Number(m[1]) - 1;
    return names[index] ? names[index] + ' ' + m[0].replace(/\d/g, d => DIGITS[Number(d)]) : key;
  }

  function monthlyAnswer(ctx) {
    const months = sortedMonths(ctx.expensesByMonth);
    if (!months.length) return 'اطلاعات ماهانهٔ هزینه برای مقایسه ثبت نشده است.';
    if (months.length === 1) return `فقط یک ماه دارای هزینه ثبت شده است: ${monthName(months[0].key)}، ${money(months[0].amount)}. برای تحلیل روند، حداقل دو ماه لازم است.`;
    const prev = months[months.length - 2], last = months[months.length - 1];
    const delta = last.amount - prev.amount;
    const change = prev.amount > 0 ? percent(Math.abs(delta), prev.amount) : 'قابل محاسبه نیست (هزینهٔ ماه قبل صفر بوده است)';
    const direction = delta > 0 ? 'افزایش' : delta < 0 ? 'کاهش' : 'بدون تغییر';
    return [
      '**روند هزینهٔ ماهانه بر اساس داده‌های ثبت‌شده**',
      `${monthName(prev.key)}: ${money(prev.amount)}`,
      `${monthName(last.key)}: ${money(last.amount)}`,
      `تغییر: ${direction} ${money(Math.abs(delta))} (${change} نسبت به ماه قبل).`,
      'این مقایسه فقط جمع هزینه‌های ثبت‌شده را نشان می‌دهد و علت تغییر را مشخص نمی‌کند.'
    ].join('\n');
  }

  function financialAnswer(ctx) {
    const s = ctx.summary || {};
    const assessed = number(s.totalAssessed), collected = number(s.totalCollected);
    const expenses = number(s.totalExpenses), outstanding = number(s.totalOutstanding);
    const gap = collected - expenses;
    const topExpense = Object.entries(ctx.expensesByCategory || {}).map(([name, amount]) => [name, number(amount)]).sort((a, b) => b[1] - a[1])[0];
    const lines = [
      '**خلاصهٔ مدیریتی مدرسه**',
      `مدرسه: ${ctx.school || '—'} | سال تحصیلی: ${ctx.schoolYear || 'نامشخص'}`,
      `دانش‌آموزان: ${number(s.studentCount)} نفر | کلاس‌ها: ${number(s.classCount)} | کارکنان فعال: ${number(s.activeStaffCount)}/${number(s.staffCount)}`,
      `کل مطالبات ثبت‌شده: ${money(assessed)}`,
      `کل دریافتی ثبت‌شده: ${money(collected)} (${percent(collected, assessed)} از مطالبات)`,
      `ماندهٔ مطالبات: ${money(outstanding)} | مبلغ معوق ثبت‌شده: ${money(s.totalOverdue)}`,
      `کل هزینه‌های ثبت‌شده: ${money(expenses)}`,
      `دریافتی منهای هزینه‌های ثبت‌شده: ${money(gap)} (جریان خالص حساب بانکی یا سود مدرسه نیست)`
    ];
    if (topExpense && topExpense[1] > 0) lines.push(`بزرگ‌ترین سرفصل هزینه: ${topExpense[0]}، ${money(topExpense[1])} (${percent(topExpense[1], expenses)} از هزینه‌ها).`);
    const topIncome=Object.entries(ctx.incomeByCategory||{}).map(([name,amount])=>[name,number(amount)]).sort((a,b)=>b[1]-a[1])[0];
    if(topIncome&&topIncome[1]>0)lines.push(`بزرگ‌ترین سرفصل دریافت: ${topIncome[0]}، ${money(topIncome[1])} (${percent(topIncome[1],collected)} از دریافتی‌ها).`);
    if (assessed === 0) lines.push('نکته: برای محاسبهٔ نرخ وصول، مطالبات ثبت‌شده صفر است؛ درصد وصول قابل محاسبه نیست.');
    return lines.join('\n');
  }

  function debtAnswer(question, ctx) {
    const s = ctx.summary || {};
    const students = Array.isArray(ctx.students) ? ctx.students : [];
    const owing = students.filter(x => number(x.remaining) > 0).sort((a, b) => number(b.remaining) - number(a.remaining));
    const byClass = new Map();
    owing.forEach(x => {
      const key = String(x.class || 'بدون کلاس');
      const item = byClass.get(key) || { count: 0, amount: 0 };
      item.count++; item.amount += number(x.remaining); byClass.set(key, item);
    });
    const classes = [...byClass.entries()].sort((a, b) => b[1].amount - a[1].amount);
    const lines = [
      '**وضعیت مطالبات بر اساس اطلاعات ثبت‌شده**',
      `دانش‌آموزان دارای مانده: ${owing.length} نفر`,
      `کل ماندهٔ مطالبات: ${money(s.totalOutstanding)}`,
      `مبلغ سررسیدگذشتهٔ ثبت‌شده: ${money(s.totalOverdue)}`
    ];
    if (/کلاس|پایه/.test(question) && classes.length) {
      const limit = detailLimit(question, classes.length, 30);
      lines.push('**مانده به تفکیک کلاس**', ...classes.slice(0, limit).map(([name, item], i) => `${i + 1}. ${name}: ${money(item.amount)} (${item.count} دانش‌آموز)`));
    } else if (owing.length) {
      const limit = detailLimit(question, owing.length, 30);
      lines.push('**فهرست دانش‌آموزان بدهکار**', ...owing.slice(0, limit).map((x, i) => `${i + 1}. ${x.student || 'بدون نام'} — ${x.class || 'بدون کلاس'} — مانده ${money(x.remaining)}${number(x.overdue) > 0 ? ' — معوق ' + money(x.overdue) : ''}`));
      if (owing.length > limit) lines.push(`از ${owing.length} دانش‌آموز بدهکار، ${limit} مورد نمایش داده شد؛ برای موارد بیشتر بنویسید «فهرست کامل بدهکاران».`);
    } else {
      lines.push('در داده‌های فعلی ماندهٔ بدهی ثبت نشده است.');
    }
    lines.push('ماندهٔ بدهی با مبلغ معوق یکی نیست؛ معوق فقط بخش دارای سررسید گذشته است.');
    return lines.join('\n');
  }

  function expenseAnswer(question, ctx) {
    const s = ctx.summary || {};
    let entries = Object.entries(ctx.expensesByCategory || {}).map(([name, value]) => [name, number(value)]).sort((a, b) => b[1] - a[1]);
    const category=entries.find(([name])=>normalize(question).includes(normalize(name)));
    if(category) entries=entries.filter(([name])=>name===category[0]);
    const total=category?category[1]:number(s.totalExpenses);
    const lines = ['**تحلیل هزینه‌های ثبت‌شده**', `جمع هزینه‌ها${category?' در سرفصل '+category[0]:''}: ${money(total)}`];
    if (entries.length) {
      const limit = detailLimit(question, entries.length, 30);
      lines.push('**سرفصل‌ها (سهم از کل هزینه)**', ...entries.slice(0, limit).map(([name, value]) => `• ${name}: ${money(value)} — ${percent(value, number(s.totalExpenses))}`));
    } else lines.push('هنوز هزینه‌ای در سرفصل‌ها ثبت نشده است.');
    if (/روند|مقایسه|ماهانه|ماه قبل|ماه های اخیر/.test(question)) lines.push('', monthlyAnswer(ctx));
    if (/حقوق|دستمزد|پرسنل|کارمند|کارکنان|معلم/.test(question)) lines.push(`تعداد کارکنان ثبت‌شده: ${number(s.staffCount)} نفر؛ فعال: ${number(s.activeStaffCount)} نفر.`);
    return lines.join('\n');
  }

  const MONTHS = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];
  const STOP = new Set(['از', 'به', 'در', 'را', 'با', 'برای', 'که', 'چقدر', 'چی', 'چه', 'کدام', 'کن', 'کنه', 'است', 'هست', 'بود', 'شده', 'می', 'شود', 'بده', 'بگو', 'لطفا', 'لطفاً', 'مدرسه', 'ثبت', 'اطلاعات', 'برنامه']);

  function matchingPeriod(date, q) {
    const d = toAscii(date || '').replace(/-/g, '/');
    const year = (q.match(/(?:^|\D)((?:13|14)\d{2})(?:\D|$)/) || [])[1];
    if (year && !d.startsWith(year + '/')) return false;
    const monthIndex = MONTHS.findIndex(m => q.includes(normalize(m)));
    if (monthIndex >= 0) {
      const m = (d.split('/')[1] || '').padStart(2, '0');
      if (Number(m) !== monthIndex + 1) return false;
    }
    return true;
  }

  function personMatches(q, records, key) {
    const rows=(records||[]).map(record=>({record,name:normalize(record&&record[key])})).filter(x=>x.name&&x.name.length>=2);
    const exact=rows.filter(x=>q.includes(x.name));
    if(exact.length)return exact.map(x=>x.record);
    const counts=new Map();
    rows.forEach(x=>x.name.split(' ').forEach(token=>{if(token.length>=3&&!STOP.has(token))counts.set(token,(counts.get(token)||0)+1)}));
    const terms=new Set(q.split(' '));
    const unique=rows.filter(x=>x.name.split(' ').some(token=>token.length>=3&&!STOP.has(token)&&counts.get(token)===1&&terms.has(token)));
    if(unique.length)return unique.map(x=>x.record);
    // نام کوچک مشترک باید همهٔ پرونده‌های منطبق را برگرداند، نه فقط اولین مورد.
    // این مسیر زمانی فعال می‌شود که هیچ تطبیق تک‌واژهٔ یکتا پیدا نشده باشد.
    return rows.filter(x=>x.name.split(' ').some(token=>token.length>=2&&!STOP.has(token)&&terms.has(token))).map(x=>x.record);
  }

  function isStudentProfileQuestion(question) {
    return /پرونده|پروفایل|ریز مالی|وضعیت مالی|حساب مالی|سوابق مالی/.test(question);
  }

  function isEmployeeProfileQuestion(question) {
    return /پرونده|پروفایل|اطلاعات|سوابق|وضعیت|حقوق|دستمزد|مزایا|بیمه|پرداخت/.test(question);
  }

  // نگاشت فرمان صوتی/متنی به گزارش رسمی داخل سامانه.
  function reportIntent(question) {
    const q = normalize(question || '');
    if (!/گزارش|فهرست|لیست|تراز|خلاصه|آنالیز|بدهکار/.test(q)) return null;
    const match = (id, label, pattern) => pattern.test(q) ? { id, label } : null;
    return match('db', 'فهرست بدهکاران', /بدهکار|مطالبات|مانده بدهی|کل بدهی/) ||
      match('e', 'گزارش هزینه‌ها', /هزینه|مخارج|خرج/) ||
      match('p', 'گزارش حقوق و دستمزد', /حقوق|دستمزد|فیش حقوق|پرداخت حقوق/) ||
      match('bi', 'لیست بیمه', /بیمه|تامین اجتماعی|تأمین اجتماعی/) ||
      match('st', 'فهرست کارکنان', /کارمند|کارکنان|پرسنل/) ||
      match('sl', 'فهرست دانش‌آموزان', /دانش آموز|دانش‌آموز|دانش آموزان|دانش‌آموزان|شاگرد/) ||
      match('h', 'گزارش سرفصل‌ها', /سرفصل/) ||
      match('dx', 'تراکنش‌های حذف‌شده', /حذف شده|حذف‌شده|حذف گردیده/) ||
      match('j', 'گزارش حسابداری و تراز', /تراز|حسابداری|دفتر روزنامه|سند حسابداری/) ||
      match('m', 'خلاصه مدیریتی مالی', /خلاصه مدیریتی|خلاصه مالی|گزارش کلی مالی/) ||
      match('a', 'آنالیز نموداری', /آنالیز|تحلیل نموداری|گزارش مالی/);
  }

  function studentAnswer(student, question) {
    const lines = [
      `**پروندهٔ مالی ${student.student || 'دانش‌آموز'}**`,
      `پایه/کلاس: ${student.class || 'ثبت نشده'}`,
      ...(student.gender ? [`جنسیت: ${student.gender}`] : []),
      ...(student.birthDate && /تولد|سن/.test(question) ? [`تاریخ تولد ثبت‌شده: ${student.birthDate}`] : []),
      ...(student.father && /پدر|نام پدر/.test(question) ? [`نام پدر ثبت‌شده: ${student.father}`] : []),
      ...(student.studentNo && /شماره دانش|شناسه دانش/.test(question) ? [`شماره دانش‌آموزی: ${student.studentNo}`] : []),
      `کل مطالبات: ${money(student.assessed)} | پرداخت‌شده: ${money(student.paid)} | مانده: ${money(student.remaining)}`,
      `مبلغ معوق ثبت‌شده: ${money(student.overdue)}`
    ];
    if (/تلفن|شماره تماس|آدرس|نشانی|کد ملی|نام پدر|تاریخ تولد|شماره دانش/.test(question)) lines.push('اطلاعات تماس، نشانی و شناسه‌های هویتی در دسترس دستیار قرار نمی‌گیرند و نمایش داده نمی‌شوند.');
    const dues = Array.isArray(student.dues) ? student.dues : [];
    if (dues.length) {
      lines.push('**به تفکیک سرفصل**', ...dues.map(d => `• ${d.category}: مطالبه ${money(d.assessed)}، پرداخت ${money(d.paid)}، مانده ${money(d.remaining)}`));
      const installments = dues.flatMap(d => (d.installments || []).map(i => ({ ...i, category: d.category }))).filter(i => i.remaining > 0);
      if (installments.length && /قسط|سررسید|موعد|تاریخ|معوق/.test(question)) {
        const installmentLimit=detailLimit(question,installments.length,12);
        lines.push('**قسط‌های باز**', ...installments.slice(0, installmentLimit).map(i => `• ${i.category} — ${i.label}: مانده ${money(i.remaining)}${i.due ? '، سررسید ' + i.due : '، سررسید ثبت نشده'}`));
      }
    }
    let pays = (Array.isArray(student.dues) ? student.dues.flatMap(d => (d.installments || []).flatMap(i => (i.payments || []).map(p => ({ ...p, category: d.category, installment: i.label })))) : []);
    if (/\d{4}|فروردین|اردیبهشت|خرداد|تیر|مرداد|شهریور|مهر|آبان|آذر|دی|بهمن|اسفند/.test(question)) pays=pays.filter(p=>matchingPeriod(p.date,question));
    const payLimit=detailLimit(question,pays.length,8); pays=pays.slice(-payLimit).reverse();
    if (pays.length && /پرداخت|دریافت|رسید|تراکنش|واریز/.test(question)) lines.push('**پرداخت‌های ثبت‌شدهٔ اخیر**', ...pays.map(p => `• ${p.date || 'بدون تاریخ'} — ${p.category} — ${money(p.amount)} — ${p.method || 'روش ثبت نشده'}${p.refund ? ' (عودت)' : ''}`));
    if (!dues.length) lines.push('برای این دانش‌آموز ریز مطالبه‌ای در داده‌های قابل‌دسترسی ثبت نشده است.');
    return lines.join('\n');
  }

  function employeeAnswer(employee, context, question) {
    const lines = [`**اطلاعات ثبت‌شدهٔ ${employee.name || 'کارمند'}**`, `سمت: ${employee.position || 'ثبت نشده'} | وضعیت: ${employee.active ? 'فعال' : 'غیرفعال'}`, ...(employee.workingSince && /شروع|استخدام|سابقه/.test(question) ? [`تاریخ شروع: ${employee.workingSince}`] : [])];
    if (/تلفن|آدرس|نشانی|کد ملی|شماره بیمه|حساب|شبا/.test(question)) lines.push('اطلاعات تماس، شناسه‌های هویتی و بانکی از زمینهٔ دستیار حذف شده‌اند و قابل نمایش نیستند.');
    if (/حقوق|دستمزد|مزایا|بیمه|پرداخت/.test(question)) {
      lines.push(`حقوق پایهٔ ماهانهٔ ثبت‌شده: ${money(employee.baseSalary)}`, `مزایای ثابت ثبت‌شده: ${money(employee.allowances)}`, ...(number(employee.responsibility)>0 ? [`حق مسئولیت ثبت‌شده: ${money(employee.responsibility)}`] : []), `وضعیت بیمه: ${employee.insured ? 'مشمول بیمه' : 'غیرمشمول بیمه'}`);
      let pay = (context.expenses || []).filter(x => normalize(x.employee) === normalize(employee.name) && x.payroll);
      if (/\d{4}|فروردین|اردیبهشت|خرداد|تیر|مرداد|شهریور|مهر|آبان|آذر|دی|بهمن|اسفند/.test(question)) pay=pay.filter(x=>matchingPeriod(x.date,question));
      const payrollLimit=detailLimit(question,pay.length,6); pay=pay.slice(-payrollLimit);
      if (pay.length) lines.push('**فیش/هزینه‌های حقوق ثبت‌شدهٔ اخیر**', ...pay.reverse().map(x => `• ${x.date || 'بدون تاریخ'}: خالص پرداختی ${money(x.payroll.netPaid || x.amount)}؛ حقوق پایه ${money(x.payroll.base)}؛ اضافه‌کار ${money(x.payroll.overtime)}؛ مالیات ${money(x.payroll.tax)}`));
    }
    return lines.join('\n');
  }

  function classAnswer(q, context) {
    const students = Array.isArray(context.students) ? context.students : [];
    if (/دختر|پسر|جنسیت/.test(q)) {
      const girls=students.filter(x=>normalize(x.gender)==='زن').length, boys=students.filter(x=>normalize(x.gender)==='مرد').length, unknown=students.length-girls-boys;
      if (/کلاس|پایه/.test(q) && Array.isArray(context.classes)) { const rows=context.classes.map(c=>{const st=students.filter(x=>x.class===c.name);return `${c.name}: ${st.filter(x=>normalize(x.gender)==='زن').length} دختر، ${st.filter(x=>normalize(x.gender)==='مرد').length} پسر، ${st.length} نفر`;}); return `**آمار جنسیتی دانش‌آموزان**\nکل: ${students.length} نفر؛ دختر: ${girls}؛ پسر: ${boys}؛ جنسیت ثبت‌نشده: ${unknown}\n\n${rows.join('\n')}`; }
      return `**آمار جنسیتی دانش‌آموزان**\nدختر: ${faCount(girls)} نفر\nپسر: ${faCount(boys)} نفر\nجنسیت ثبت‌نشده: ${faCount(unknown)} نفر\nمجموع: ${faCount(students.length)} نفر`;
    }
    if (/فهرست|اسامی|نام دانش/.test(q) && /دانش آموز|کلاس|پایه/.test(q) && !/بدهکار|پرداخت|بدهی/.test(q)) {
      const names=students.slice();
      const selected=names.filter(x=>context.classes?.some(c=>q.includes(normalize(c.name))&&x.class===c.name));
      const list=selected.length?selected:names; const limit=detailLimit(q,list.length,80); return `**فهرست دانش‌آموزان (${list.length} نفر)**\n`+list.slice(0,limit).map((x,i)=>`${i+1}. ${x.student} — ${x.class}`).join('\n')+(list.length>limit?`\n\n${limit} مورد از ${list.length} مورد نمایش داده شد.`:'');
    }
    const classNames = [...new Set((context.classes||[]).map(x=>String(x.name||'')).filter(Boolean).concat(students.map(x=>String(x.class||'')).filter(Boolean)))];
    let selected = classNames.filter(name => q.includes(normalize(name)));
    if (!selected.length && /هر کلاس|به تفکیک کلاس|همه کلاس|همهٔ کلاس/.test(q)) selected=classNames;
    if (!selected.length && /کلاس|پایه/.test(q)) {
      const gradeWords = ['اول', 'دوم', 'سوم', 'چهارم', 'پنجم', 'ششم', 'هفتم', 'هشتم', 'نهم', 'دهم', 'یازدهم', 'دوازدهم'];
      const grade = gradeWords.find(word => q.includes(normalize(word)));
      if (grade) selected = classNames.filter(name => normalize(name).includes(normalize(grade)));
    }
    if (!selected.length) return null;
    const groups = selected.map(name => {
      const rows = students.filter(x => x.class === name);
      return { name, rows, assessed: rows.reduce((a,x) => a + number(x.assessed),0), paid: rows.reduce((a,x) => a + number(x.paid),0), remaining: rows.reduce((a,x) => a + number(x.remaining),0), overdue: rows.reduce((a,x) => a + number(x.overdue),0) };
    });
    const lines = ['**آمار ثبت‌شده به تفکیک کلاس**', ...groups.map(g => `${g.name}: ${g.rows.length} دانش‌آموز؛ مطالبه ${money(g.assessed)}؛ دریافتی ${money(g.paid)}؛ مانده ${money(g.remaining)}؛ معوق ${money(g.overdue)}`)];
    if (/اسامی|نام دانش|چه کسانی|فهرست/.test(q)) groups.forEach(g => lines.push(`**دانش‌آموزان ${g.name}:**`, ...g.rows.map(x => `• ${x.student} — مانده ${money(x.remaining)}`)));
    return lines.join('\n');
  }

  function transactionsAnswer(q, context) {
    const wantsExpenses = /هزینه|خرج|مخارج|مصرف|حقوق|دستمزد/.test(q);
    const wantsIncome = /درآمد|دریافت|واریز|شهریه|پرداخت/.test(q);
    const both = !wantsExpenses && !wantsIncome;
    const sources = [];
    if (wantsExpenses || both) (context.expenses || []).forEach(x => sources.push({ type: 'هزینه', date: x.date, amount: x.amount, category: x.category, detail: x.employee ? 'کارمند: ' + x.employee : '' }));
    if (wantsIncome || both) (context.payments || []).forEach(x => sources.push({ type: x.refund ? 'عودت' : 'دریافت', date: x.date, amount: x.amount, category: x.category, detail: [x.student, x.class, x.method].filter(Boolean).join(' — ') }));
    let rows = sources.filter(x => matchingPeriod(x.date, q));
    const cats = [...new Set(rows.map(x => x.category).filter(Boolean))];
    const cat = cats.find(x => q.includes(normalize(x)));
    if (cat) rows = rows.filter(x => x.category === cat);
    const methods = ['نقد', 'واریز به حساب', 'کارت به کارت', 'کارت خوان'];
    const method = methods.find(x => q.includes(normalize(x)));
    if (method) rows = rows.filter(x => normalize(x.detail).includes(normalize(method)));
    const classNames=[...(context.classes||[]).map(x=>x.name||''),...((context.students||[]).map(x=>x.class||''))].filter(Boolean);
    const className=classNames.find(name=>q.includes(normalize(name)));
    if(className) rows=rows.filter(x=>normalize(x.detail).includes(normalize(className)));
    if (!rows.length) return null;
    const total = rows.reduce((a,x) => a + (x.type==='عودت'?-number(x.amount):number(x.amount)),0);
    const title = wantsExpenses ? 'هزینه‌های ثبت‌شده' : wantsIncome ? 'دریافت‌های ثبت‌شده' : 'تراکنش‌های ثبت‌شده';
    const lines = [`**${title}**`, `تعداد موارد منطبق: ${rows.length} | جمع مبالغ ثبت‌شده: ${money(total)}`];
    const limit = detailLimit(q, rows.length, 30);
    rows.slice(-limit).reverse().forEach(x => lines.push(`• ${x.date || 'بدون تاریخ'} — ${x.type} — ${x.category || 'سایر'} — ${money(x.amount)}${x.detail ? ' — ' + x.detail : ''}`));
    if (rows.length > limit) lines.push(`${limit} مورد اخیر از ${rows.length} مورد نمایش داده شد؛ برای دریافت همهٔ موارد بنویسید «فهرست کامل تراکنش‌ها».`);
    return lines.join('\n');
  }

  function bestMatches(q, context) {
    const docs = [];
    (context.students || []).forEach(x => docs.push({ kind: 'student', item: x, text: normalize([x.student,x.class,...(x.dues||[]).map(d=>d.category)].join(' ')) }));
    (context.staff || []).forEach(x => docs.push({ kind: 'staff', item: x, text: normalize([x.name,x.position].join(' ')) }));
    (context.expenses || []).forEach(x => docs.push({ kind: 'expense', item: x, text: normalize([x.category,x.employee,x.date].join(' ')) }));
    (context.payments || []).forEach(x => docs.push({ kind: 'payment', item: x, text: normalize([x.category,x.student,x.class,x.method,x.date].join(' ')) }));
    const terms = q.split(' ').filter(x => x.length >= 3 && !STOP.has(x));
    if (!terms.length) return [];
    return docs.map(d => ({ ...d, score: terms.reduce((n,t) => n + (d.text.includes(t) ? (d.text.includes(q) ? 3 : 1) : 0), 0) })).filter(d => d.score > 0).sort((a,b) => b.score-a.score).slice(0,5);
  }

  function analyze(question, context) {
    const q = normalize(question), ctx = context || {}, s = ctx.summary || {};
    const students = Array.isArray(ctx.students) ? ctx.students : [];
    const expenses = Array.isArray(ctx.expenses) ? ctx.expenses : [];
    const staff = Array.isArray(ctx.staff) ? ctx.staff : [];
    if (!q) return 'لطفاً پرسش خود را بنویسید؛ برای هر پرسش، بر پایهٔ اطلاعات موجود پاسخ می‌دهم یا دقیقاً می‌گویم کدام داده ثبت نشده است.';
    if (/خداحافظ|به امید دیدار|فعلا|روز خوش/.test(q)) return 'خداحافظ! هر وقت پرسشی داشتید، من اینجا هستم.';
    if (/ممنون|مرسی|سپاس|دمت گرم|دستت درد نکنه/.test(q)) return 'خواهش می‌کنم! اگر پرسش دیگری دارید بفرمایید.';
    if (/حال شما|حالت چطور|حالتون|چطوری|چطورید|احوال/.test(q)) return 'ممنون، خوبم! آماده‌ام به پرسش‌های مالی مدرسه پاسخ بدهم. چه کمکی از من برمی‌آید؟';
    if (/اسم تو|نام تو|اسمت|کی هستی|تو کی|چه کاری|چه کار می|چکار می/.test(q)) return 'من دستیار هوشمند مدرسه‌یار هستم و بدون نیاز به اینترنت، از روی اطلاعات ثبت‌شده در همین برنامه به پرسش‌های شما دربارهٔ دانش‌آموزان، بدهی و اقساط، درآمد و هزینه‌ها، کارکنان و حقوق پاسخ می‌دهم.';
    if (/سلام|درود|صبح بخیر|ظهر بخیر|عصر بخیر|شب بخیر|وقت بخیر|کمک/.test(q)) return 'سلام! پرسش‌تان را بپرسید. دستیار هوشمند می‌تواند پروندهٔ مالی دانش‌آموزان، اقساط و پرداخت‌ها، بدهی کلاس‌ها، هزینه و درآمد، تراکنش‌های ثبت‌شده، کارکنان و گزارش مالی مدرسه را آفلاین جست‌وجو کند. اگر داده‌ای ثبت نشده باشد، صریح می‌گویم؛ پاسخ ساختگی نمی‌دهم.';
    if (/نمره|آموزش|تحصیلی|غیبت|حضور|کارنامه/.test(q)) return 'در نسخهٔ فعلی، نمرات و حضور و غیاب در برنامه ثبت نمی‌شوند؛ بنابراین این داده برای پاسخ‌گویی در دسترس نیست.';
    if (/چند کلاس|تعداد کلاس|اسم کلاس|نام کلاس|کلاس ها|کلاس‌های/.test(q) && !/بدهی|مانده/.test(q)) { const classes=ctx.classes||[]; return `**کلاس‌های ثبت‌شده**\nتعداد: ${classes.length}\n`+classes.map(c=>`${c.name}${c.grade?' — '+c.grade:''}: ${c.studentCount||0} دانش‌آموز`).join('\n'); }
    if (/فهرست کارکنان|اسم کارکنان|نام کارمند|همه کارکنان|کارکنان مدرسه/.test(q) && !/حقوق|دستمزد|هزینه/.test(q)) { const rows=staff.filter(x=>/غیرفعال|همه/.test(q)||x.active); const lim=detailLimit(q,rows.length,50); return `**کارکنان ${rows.length} نفر**\n`+rows.slice(0,lim).map((x,i)=>`${i+1}. ${x.name} — ${x.position||'سمت ثبت نشده'} — ${x.active?'فعال':'غیرفعال'}`).join('\n'); }
    if (/تعداد دختر|دختران|دانش آموز دختر|پسران|دانش آموز پسر/.test(q)) return classAnswer(q,ctx);

    const namedStudents = personMatches(q, students, 'student');
    if (namedStudents.length === 1) return studentAnswer(namedStudents[0], q);
    if (namedStudents.length > 1) {
      if (isStudentProfileQuestion(q)) {
        return `**پروندهٔ مالی همهٔ دانش‌آموزان منطبق با «${q.replace(/پرونده|مالی|ریز|وضعیت|حساب|سوابق|پروفایل/g, '').trim()}»**\nتعداد پرونده‌های منطبق: ${namedStudents.length} نفر\n\n` + namedStudents.map((student, i) => `### پروندهٔ ${i + 1}\n${studentAnswer(student, q)}`).join('\n\n---\n\n');
      }
      return 'نام واردشده با چند دانش‌آموز تطبیق دارد: ' + namedStudents.slice(0,6).map(x => `${x.student} (${x.class})`).join('، ') + '. لطفاً نام و کلاس را دقیق‌تر بنویسید.';
    }
    const namedStaff = personMatches(q, staff, 'name');
    if (namedStaff.length === 1) return employeeAnswer(namedStaff[0], ctx, q);
    if (namedStaff.length > 1) {
      if (isEmployeeProfileQuestion(q)) {
        return `**پروندهٔ همهٔ کارکنان منطبق با نام واردشده**\nتعداد پرونده‌های منطبق: ${namedStaff.length} نفر\n\n` + namedStaff.map((employee, i) => `### پروندهٔ ${i + 1}\n${employeeAnswer(employee, ctx, q)}`).join('\n\n---\n\n');
      }
      return 'نام واردشده با چند کارمند تطبیق دارد: ' + namedStaff.slice(0,6).map(x => `${x.name} (${x.position || 'سمت ثبت نشده'})`).join('، ') + '. لطفاً سمت یا نام کامل را مشخص کنید.';
    }

    if (!/روند|مقایسه|ماهانه|ماه قبل|ماه های اخیر|اخیر|گذشته|تغییر/.test(q) && /تراکنش|تاریخ|(?:^| )روز(?: |$)|ماه|فروردین|اردیبهشت|خرداد|تیر|مرداد|شهریور|مهر|آبان|آذر|دی|بهمن|اسفند|کارت|نقد|واریز|پرداخت|دریافت/.test(q)) {
      const answer=transactionsAnswer(q,ctx); if(answer)return answer;
    }
    if (/روند|مقایسه|ماهانه|ماه قبل|ماه های اخیر|اخیر|گذشته|تغییر/.test(q) && /هزینه|خرج|مصرف|مخارج/.test(q)) return monthlyAnswer(ctx);
    if (/روند|مقایسه|ماهانه|ماه قبل|ماه های اخیر|اخیر|گذشته|تغییر/.test(q) && /درآمد|دریافت|وصول/.test(q)) {
      const months = sortedMonths(ctx.incomeByMonth);
      if (months.length < 2) return months.length ? `فقط یک ماه دارای دریافت ثبت شده است: ${monthName(months[0].key)}، ${money(months[0].amount)}.` : 'اطلاعات ماهانهٔ دریافت‌ها برای مقایسه ثبت نشده است.';
      const a=months[months.length-2],b=months[months.length-1],delta=b.amount-a.amount;
      return `**روند دریافت‌های ثبت‌شده**\n${monthName(a.key)}: ${money(a.amount)}\n${monthName(b.key)}: ${money(b.amount)}\nتغییر: ${delta>0?'افزایش':delta<0?'کاهش':'بدون تغییر'} ${money(Math.abs(delta))} (${a.amount?percent(Math.abs(delta),a.amount):'مخرج ماه قبل صفر است'}).`;
    }
    if (/بیشترین پرداخت|بیشترین دریافتی|بیشترین شهریه|پرداخت بیشتر|کمترین پرداخت/.test(q)) {
      const low=/کمترین پرداخت/.test(q); const rows=students.slice().sort((a,b)=>low?number(a.paid)-number(b.paid):number(b.paid)-number(a.paid));
      const limit=/فهرست|همه|کامل/.test(q)?Math.min(rows.length,50):Math.min(rows.length,10);
      return `**دانش‌آموزان بر اساس مبلغ پرداختی**\n`+rows.slice(0,limit).map((x,i)=>`${i+1}. ${x.student} (${x.class}): پرداخت ${money(x.paid)}، مانده ${money(x.remaining)}`).join('\n')||'اطلاعاتی ثبت نشده است.';
    }
    if (/بیشترین بدهی|بدهی بالا|بدهکارترین/.test(q)) return debtAnswer(q,ctx);
    if (/جمع حقوق|مجموع حقوق|کل حقوق|حقوق کارکنان/.test(q)) {
      const pays=(ctx.expenses||[]).filter(x=>x.payroll);const total=pays.reduce((a,x)=>a+number(x.payroll.netPaid||x.amount),0);
      return `**جمع پرداخت‌های حقوق ثبت‌شده**\nتعداد فیش/تراکنش: ${pays.length}\nجمع خالص پرداختی ثبت‌شده: ${money(total)}\nاین مبلغ مربوط به تراکنش‌های ثبت‌شده در زمینهٔ فعلی است.`;
    }
    const classStats = classAnswer(q, ctx);
    if (classStats) return classStats;
    if (/جمع|کل|مجموع|چقدر|فهرست|لیست/.test(q) && /شهریه|پرداخت|دریافت|وصول/.test(q) && !/بدهی|بدهکار|مانده/.test(q)) { const tx=transactionsAnswer(q,ctx); if(tx)return tx; }
    if (/بدهی|بدهکار|مطالبات|مانده|قسط|شهریه|معوق|وصول/.test(q) && !/هزینه|خرج/.test(q)) return debtAnswer(q, ctx);
    if (/کارمند|کارکنان|پرسنل|معلم/.test(q) && !/حقوق|دستمزد|هزینه|خرج/.test(q)) return `**آمار کارکنان**\nکارکنان ثبت‌شده: ${number(s.staffCount || staff.length)} نفر\nکارکنان فعال: ${number(s.activeStaffCount || staff.filter(x => x.active).length)} نفر\nغیرفعال: ${staff.filter(x=>!x.active).length} نفر`;
    if (/هزینه|خرج|مصرف|مخارج|حقوق|دستمزد/.test(q)) return expenseAnswer(q, ctx);
    if (/مالی|خلاصه|وضعیت مدرسه|درآمد|دریافت|گزارش کلی|چقدر|مدیریتی|وصول|سود|مانده حساب|جریان نقد/.test(q)) return financialAnswer(ctx);
    if (/تراکنش|پرداخت|دریافت|واریز|چه روز|چه تاریخی|در چه تاریخ/.test(q)) {
      const answer=transactionsAnswer(q,ctx); if(answer)return answer;
    }
    if (/دانش آموز|دانش آموزان|دانش آموزی/.test(q)) return `در برنامه ${number(s.studentCount || students.length)} دانش‌آموز ثبت شده است. برای جست‌وجوی فردی، نام او را بنویسید؛ برای کلاس، نام پایه یا کلاس را ذکر کنید. اطلاعات شماره تماس، نشانی و شناسه‌های هویتی از دستیار نمایش داده نمی‌شوند.`;
    if (/مدرسه|سال تحصیلی|چند کلاس|چند پایه/.test(q)) return `**مشخصات کلی برنامه**\nمدرسه: ${ctx.school || 'نام ثبت نشده'}\nسال تحصیلی: ${ctx.schoolYear || 'ثبت نشده'}\nدانش‌آموزان: ${number(s.studentCount)} نفر\nکلاس‌ها: ${number(s.classCount)}\nپایه‌ها: ${number(s.gradeCount)}\nکارکنان: ${number(s.staffCount)} نفر (${number(s.activeStaffCount)} فعال)`;

    const matches=bestMatches(q,ctx);
    if(matches.length){
      const out=['**نزدیک‌ترین اطلاعات ثبت‌شده به پرسش شما**'];
      matches.forEach(m=>{
        if(m.kind==='student') out.push(`• دانش‌آموز ${m.item.student} (${m.item.class}): مانده ${money(m.item.remaining)}، معوق ${money(m.item.overdue)}.`);
        else if(m.kind==='staff') out.push(`• کارمند ${m.item.name}، سمت ${m.item.position||'ثبت نشده'}؛ ${m.item.active?'فعال':'غیرفعال'}.`);
        else out.push(`• ${m.kind==='payment'?'دریافت':'هزینه'} ${m.item.category||'سایر'} در ${m.item.date||'بدون تاریخ'}: ${money(m.item.amount)}.`);
      });
      out.push('اگر منظورتان یکی از این موارد است، نام، تاریخ یا سرفصل را مشخص کنید تا پاسخ دقیق‌تری بدهم.');
      return out.join('\n');
    }
    return `پرسش شما را بررسی کردم، اما دادهٔ کافی برای پاسخ قطعی پیدا نشد. در حال حاضر ${students.length} پروندهٔ دانش‌آموز (با ریز سرفصل، اقساط و پرداخت‌ها)، ${expenses.length} ردیف هزینه، ${staff.length} پروندهٔ کارکنان و ${Array.isArray(ctx.classes)?ctx.classes.length:0} کلاس در زمینهٔ آفلاین در دسترس است. لطفاً نام فرد، کلاس، سرفصل یا بازهٔ زمانی را ذکر کنید. اگر موضوع دربارهٔ نمرات یا حضور و غیاب است، این بخش‌ها هنوز در برنامه ثبت نمی‌شوند. هیچ عدد یا واقعیتی را حدس نمی‌زنم.`;
  }

  function sanitizeCloudContext(context) {
    const c = context && typeof context === 'object' ? context : {};
    const rawSummary = c.summary && typeof c.summary === 'object' ? c.summary : {};
    const summary = {};
    SUMMARY_FIELDS.forEach(key => { summary[key] = Math.max(0, number(rawSummary[key])); });
    const cleanMap = source => {
      const out = {};
      if (!source || typeof source !== 'object' || Array.isArray(source)) return out;
      Object.entries(source).slice(0, 100).forEach(([key, value]) => { out[String(key).slice(0, 60)] = Math.max(0, number(value)); });
      return out;
    };
    const byClass = new Map();
    if (Array.isArray(c.students)) c.students.slice(0, 1000).forEach(student => {
      if (!student || typeof student !== 'object') return;
      const key = String(student.class || 'بدون کلاس').slice(0, 60);
      const item = byClass.get(key) || { studentCount: 0, assessed: 0, paid: 0, remaining: 0, overdue: 0 };
      item.studentCount++;
      item.assessed += Math.max(0, number(student.assessed));
      item.paid += Math.max(0, number(student.paid));
      item.remaining += Math.max(0, number(student.remaining));
      item.overdue += Math.max(0, number(student.overdue));
      byClass.set(key, item);
    });
    return {
      school: String(c.school || 'مدرسه').slice(0, 100),
      schoolYear: String(c.schoolYear || 'نامشخص').slice(0, 40),
      summary,
      expensesByCategory: cleanMap(c.expensesByCategory),
      expensesByMonth: cleanMap(c.expensesByMonth),
      incomeByCategory: cleanMap(c.incomeByCategory),
      incomeByMonth: cleanMap(c.incomeByMonth),
      debtByClass: [...byClass.entries()].slice(0, 100).map(([className, totals]) => ({ class: className, ...totals })),
      privacy: 'زمینهٔ ارسالی فقط آمار و مبالغ تجمیعی است؛ نام دانش‌آموزان و کارکنان، پرداخت‌های منفرد، ریزتراکنش‌ها، مشخصات حقوق فردی و اطلاعات هویتی حذف شده‌اند.'
    };
  }

  const api = { analyze, normalize, sanitizeCloudContext, money, percent, reportIntent };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.SetiaCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
