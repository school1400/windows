const fs=require('node:fs');
const path=require('node:path');
const root=__dirname, out=path.join(root,'www');
fs.rmSync(out,{recursive:true,force:true});fs.mkdirSync(out,{recursive:true});
const assets=['index.html','setia-core.js','payroll-core.js','setia-symbol.png','sw.js','manifest.webmanifest','Vazirmatn.woff2','app-logo.png','brand-logo.png','header-logo.png','icon-192.png','icon-512.png','apple-touch-icon.png'];
function removeTagById(html,id,tagName){
 const start=html.indexOf(`id="${id}"`);if(start<0)return html;
 const tagStart=html.lastIndexOf('<',start);let depth=0,pos=tagStart;
 const openRe=new RegExp(`<${tagName}(\\s|>)`,'ig'),closeRe=new RegExp(`</${tagName}\\s*>`,'ig');
 openRe.lastIndex=tagStart;closeRe.lastIndex=tagStart;
 while(pos<html.length){openRe.lastIndex=pos;closeRe.lastIndex=pos;const a=openRe.exec(html),b=closeRe.exec(html);if(a&&(!b||a.index<b.index)){depth++;pos=openRe.lastIndex;continue}if(b){depth--;pos=closeRe.lastIndex;if(depth===0)return html.slice(0,tagStart)+html.slice(pos);continue}break}
 return html;
}
function removeElementById(html,id){
 const start=html.indexOf(`id="${id}"`);if(start<0)return html;
 const tagStart=html.lastIndexOf('<',start);const tag=html.slice(tagStart,html.indexOf('>',tagStart)+1);
 if(!tag.startsWith('<div'))return html;
 let depth=0,pos=tagStart;
 while(pos<html.length){const open=html.indexOf('<div',pos),close=html.indexOf('</div>',pos);
  if(open!==-1&&open<close){depth++;pos=open+4;continue}
  if(close!==-1){depth--;pos=close+6;if(depth===0)return html.slice(0,tagStart)+html.slice(pos);continue}
  break;
 }
 return html;
}
for(const name of assets){
 const from=path.join(root,name);if(!fs.existsSync(from))continue;
 if(name==='index.html'){
  let html=fs.readFileSync(from,'utf8');
  html=html.replace('<div class="card tabhid" data-tab="reports" id="t_reports"></div>','');
  html=removeElementById(html,'reports-nav-wrap');
  html=removeTagById(html,'licenseGroup','details');
  // On mobile Setia remains fully offline-capable but does not open report screens.
  html=html.replace("const report=window.SetiaCore&&window.SetiaCore.reportIntent?window.SetiaCore.reportIntent(v):null;",'const report=null;');
  html=html.replace(/<style id="sidebar-report-css">[\s\S]*?<\/style>/,'');
  html=html.replace(/<style id="reports-nav-layout-fix">[\s\S]*?<\/style>/,'');
  html=html.replace('</head>','<style id="mobile-report-guard">[data-tab="reports"],button[data-tb="reports"],#reports-nav-wrap{display:none!important}</style></head>');
  fs.writeFileSync(path.join(out,name),html);
 }else fs.copyFileSync(from,path.join(out,name));
}
const iconDir=path.join(root,'windows-icons');if(fs.existsSync(iconDir))fs.cpSync(iconDir,path.join(out,'windows-icons'),{recursive:true});
console.log('Mobile assets prepared from the current main version; report screens and navigation excluded.');
