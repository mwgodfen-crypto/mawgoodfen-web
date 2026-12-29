/**
 * A page can be seen a moment before its scripts have connected it, longer on slow phones. This keeps what a person does in
 * that moment, so nothing has to be done twice: text and choices are handed over once the page is connected, and the last
 * button or form once the site also knows whether somebody is signed in. Links already work by themselves.
 *
 * It is kept as text because it is written into the page as it stands: build tools rename things inside functions and add
 * helpers that the page does not have.
 */
export const holdEarly = `(function(){
var fields=[],press=null;
function label(b){return b.textContent+'|'+b.getAttribute('aria-label')}
function field(e){var t=e.target;if(!/^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName)||/^(checkbox|radio|file)$/.test(t.type))return;
fields=fields.filter(function(f){return f.on!==t});fields.push({on:t,value:t.value,event:e})}
function click(e){var b=e.target.closest&&e.target.closest('button:not([type=submit])');if(!b)return;e.stopImmediatePropagation();var was=label(b);
press=function(){if(b.isConnected&&label(b)===was)b.click()}}
function submit(e){var f=e.target,by=e.submitter;e.preventDefault();e.stopImmediatePropagation();press=function(){if(f.isConnected)f.requestSubmit(by&&by.isConnected?by:null)}}
addEventListener('input',field,true);addEventListener('change',field,true);addEventListener('click',click,true);addEventListener('submit',submit,true);
window.fenEarly={fields:function(){removeEventListener('input',field,true);removeEventListener('change',field,true);
var all=fields;fields=[];all.forEach(function(f){var t=f.on;if(!t.isConnected)return;
if(t.tagName==='SELECT'){var again=function(){t.value=f.value;t.dispatchEvent(new Event('change',{bubbles:true}))};
if(f.event.eventPhase===0)again();else setTimeout(function(){if(t.isConnected&&t.value!==f.value)again()});return}
t.value='';Object.getOwnPropertyDescriptor(Object.getPrototypeOf(t),'value').set.call(t,f.value);t.dispatchEvent(new Event('input',{bubbles:true}))})},
press:function(){removeEventListener('click',click,true);removeEventListener('submit',submit,true);var go=press;press=null;if(go)go()}}})()`;

type Early = { fields: () => void; press: () => void };
const early = () => (window as { fenEarly?: Early }).fenEarly;
export const releaseEarlyFields = () => early()?.fields();
export const releaseEarlyPress = () => {
  early()?.fields();
  early()?.press();
};
