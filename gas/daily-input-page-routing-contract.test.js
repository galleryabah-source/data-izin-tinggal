'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const ui=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
function body(name){
 const start=ui.indexOf('function '+name+'(');
 assert.notEqual(start,-1,'function exists: '+name);
 const next=ui.indexOf('\\nfunction ',start+10);
 return ui.slice(start,next<0?undefined:next);
}
const nav=ui.match(/<a class="nav-item"[^>]*data-target="dailyInputSection"[^>]*>/);
assert(nav,'daily input has a dedicated navigation item');
assert(nav[0].includes("navigateTo(event,'dailyInputSection');refreshDailyInput()"),'daily input bootstraps only on explicit navigation');
const route=body('setBackOfficePage');
assert(route.includes('const directSections=[...main.querySelectorAll(\':scope > section.card\')]'),'page router manages direct content sections');
assert(route.includes('hideAll.forEach(el=>el.classList.add(\'page-view-hidden\'))'),'page router hides all inactive sections');
const boot=body('boot');
assert(boot.includes("const activeRoute=window.location.hash.replace(/^#/,'')||'dashboard'"),'boot identifies active page route');
assert(boot.includes("if(activeRoute==='dailyInputSection')"),'daily input bootstrap is conditional on active route');
assert(boot.includes('await refreshDailyInput();'),'daily input still loads when its route is active');
assert(boot.includes("if(dailySection)dailySection.classList.add('page-view-hidden')"),'daily input remains hidden on dashboard route');
console.log('Daily input page routing isolation contract: PASS');
