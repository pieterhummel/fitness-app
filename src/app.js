import {installPpl} from './ppl.js?v=9';
import * as microsoft from './microsoft.js?v=9';
import {GROUPS,shared,equivalent,isDefaultData,newReplica,trackChanges,materialize,mergeReplicas,resolveConflicts,validReplica} from './sync-model.js?v=9';
import {seed} from './data.js?v=9';
import {read,readSync,write} from './storage.js?v=9';
import {uid,copy,startSession,swapExercise,moveEntry,previousSets,counts,finishSession,safeVideo,validBackup} from './model.js?v=9';
let appRegistration,updateAvailable=false;
let syncMeta=null,mirror=null,syncTimer,syncBusy=false,syncState='syncNotConnected',authError='',pendingMerge=null,appLockRelease;
let dict={},data,view={page:'home'},timerInterval,audioContext,writeQueue=Promise.resolve(),saveFailed=false;
const app=document.querySelector('#app'),modal=document.querySelector('#modal');
const t=k=>dict[k]??k;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icons={home:'M3 10 12 3l9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z',plans:'M4 4h16v16H4z M8 8h8M8 12h8M8 16h5',history:'M3 11a9 9 0 1 1 2 7M3 4v7h7M12 7v5l3 2',settings:'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2',play:'m9 5 10 7-10 7Z',plus:'M12 4v16M4 12h16',check:'m5 12 4 4L19 6',up:'m6 15 6-6 6 6',down:'m6 9 6 6 6-6',edit:'m16 3 5 5-12 12-6 1 1-6ZM13 6l5 5',clock:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 7v5l3 2',swap:'M3 7h17l-4-4M21 17H4l4 4',close:'m6 6 12 12M6 18 18 6',menu:'M4 6h16M4 12h16M4 18h16'};
const icon=name=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${name==='play'?`<path d="${icons[name]}" fill="currentColor" stroke="none"/>`:`<path d="${icons[name]||icons.plans}"/>`}</svg>`;
const button=(label,action,attrs='',cls='')=>`<button type="button" class="${cls}" data-action="${action}" ${attrs}>${label}</button>`;
const ex=id=>data.exercises.find(e=>e.id===id);
const plan=()=>data.plans.find(p=>p.id===view.planId);
const day=()=>plan()?.days.find(d=>d.id===view.dayId);
const date=ts=>new Intl.DateTimeFormat('en',{day:'numeric',month:'short',year:'numeric'}).format(ts);
const time=secs=>`${Math.floor(secs/60)}:${String(secs%60).padStart(2,'0')}`;
const duration=s=>Math.max(1,Math.round(((s.finishedAt||Date.now())-s.startedAt)/60000));
const target=e=>`${e.repsMin}${e.repMode==='atLeast'?'+':e.repsMax!==e.repsMin?'–'+e.repsMax:''}${e.repMode==='perSide'?t('repSuffixSide'):e.repMode==='perLeg'?t('repSuffixLeg'):e.repMode==='seconds'?t('repSuffixSeconds'):''}`;
const restLabel=e=>`${e.restMin/60}${e.restMax!==e.restMin?'–'+e.restMax/60:''} ${t('minutes')}`;
const weightLabel=e=>e.weightMode==='bodyweight'?t('bodyweight'):e.weightMode==='assisted'?t('assisted'):t('weight')+(e.weightMode==='each'?' · '+t('eachShort'):'');
const result=(s,e)=>`${e.weightMode==='bodyweight'?t('bodyweightShort'):`${s.weight??'—'} kg${e.weightMode==='each'?' '+t('eachShort'):e.weightMode==='assisted'?' '+t('assistShort'):''}`} × ${s.reps??'—'}`;
function toast(message){const node=document.querySelector('#toast');node.textContent=message;node.classList.add('show');clearTimeout(toast.timeout);toast.timeout=setTimeout(()=>node.classList.remove('show'),4500);}
function persist(){
 let sharedChanged=false;
 if(syncMeta&&microsoft.account()?.homeAccountId===syncMeta.owner){
  sharedChanged=!GROUPS.every(g=>equivalent(mirror?.[g],data[g]));
  if(sharedChanged){pendingMerge=null;if(!syncMeta.initialized&&syncMeta.pristine){trackChanges(syncMeta.replica,null,data);syncMeta.pristine=false;}else trackChanges(syncMeta.replica,mirror,data);mirror=shared(data);syncState='syncPending';}
 }
 const snapshot=copy(data),meta=copy(syncMeta);writeQueue=writeQueue.catch(()=>{}).then(()=>write(snapshot,meta)).then(()=>{saveFailed=false;}).catch(()=>{saveFailed=true;toast(t('saveError'));document.querySelector('#storage-status')?.classList.add('error');});
 if(sharedChanged&&!data.active)scheduleSync();
 return writeQueue;
}
function go(page,extra={}){view={page,...extra};render();window.scrollTo(0,0);}
function show(content){modal.innerHTML=`<div class="dialog-top">${button(icon('close'),'close',`aria-label="${t('close')}"`,'icon-btn')}</div>${content}`;modal.showModal();modal.querySelector('input:not([type=checkbox]),select,button.primary')?.focus();}
const pageTitle=(eyebrow,title,desc,actions='')=>`<section class="page-heading"><div><p class="eyebrow">${eyebrow}</p><h1>${title}</h1>${desc?`<p class="muted">${desc}</p>`:''}</div>${actions}</section>`;
function render(){
renderUpdateNotice();
if(!microsoft.account()||accountMismatch()){renderSignIn();return;}
if(view.page==='session'&&data.active){app.innerHTML=`<main class="session-shell">${sessionPage()}</main>`;updateTimer();return;}
const selected=view.page==='plan'?'plans':view.page==='session'?'home':view.page;
app.innerHTML=`<aside class="sidebar"><a class="brand" href="#" data-action="nav" data-page="home"><img class="brand-logo" src="./icons/icon-192.png?v=9" width="48" height="48" alt=""><span>Kudazo<strong>FITNESS</strong></span></a><nav aria-label="Main">${['home','plans','history','settings'].map((p,i)=>button(icon(p)+`<span>${t(['navHome','navPlans','navHistory','navSettings'][i])}</span>`,'nav',`data-page="${p}" ${selected===p?'aria-current="page"':''}`,selected===p?'nav-item active':'nav-item')).join('')}</nav><div class="sidebar-foot"><div class="avatar">P</div><div>${esc(microsoft.account()?.name||t('personalEdition'))}<small id="storage-status">${t(syncState)}</small></div></div></aside><div class="workspace"><header class="topbar"><span class="mobile-brand">Kudazo<span> / Fitness</span></span><span class="desktop-label">${t('personal')}</span><span class="device-status"><i></i>${t(navigator.onLine?syncState:'offline')}</span></header><main id="main">${view.page==='home'?home():view.page==='plans'?plans():view.page==='plan'?planPage():view.page==='session'?sessionPage():view.page==='history'?historyPage():settingsPage()}</main></div>`;
updateTimer();if(view.page==='session'&&data.active&&!data.active.currentId&&data.active.entries.length){data.active.currentId=data.active.entries[0].id;render();}
}
function planCard(p,i){return `<article class="plan-card"><div class="plan-art art-${i%3}"><span>${p.name.includes('Upper')?'UPPER<br>LOWER':p.name.includes('Push')?'PUSH<br>PULL / LEGS':esc(p.name)}</span>${icon('plans')}</div><div class="card-body"><p class="eyebrow">${p.days.length} ${t('days')}</p><h3>${esc(p.name)}</h3><p class="muted small">${p.days.reduce((s,d)=>s+d.items.length,0)} ${t('exercises')}</p>${button(t('chooseDay'),'open-plan',`data-id="${p.id}"`,'outline full')}</div></article>`;}
function home(){const week=Date.now()-7*86400000,last=data.history.at(-1);return pageTitle(t('personal'),t('greeting'),t('intro'))+`<div class="stats"><div><span>${t('sessions')}</span><strong>${data.history.length}<small>${t('completed')}</small></strong></div><div><span>${t('thisWeek')}</span><strong>${data.history.filter(s=>s.finishedAt>=week).length}<small>${t('days')}</small></strong></div><div><span>${t('lastWorkout')}</span><strong class="stat-date">${last?date(last.finishedAt):t('noneYet')}</strong></div></div>${data.active?`<section class="resume-card"><div><p class="eyebrow">${t('activeWorkout')}</p><h2>${esc(data.active.dayName)}</h2><p>${t('continueText')}</p></div>${button(icon('play')+t('resume'),'resume','','primary')}</section>`:''}<div class="section-title"><h2>${t('plans')}</h2>${button(t('viewAll'),'nav','data-page="plans"','text-btn')}</div><div class="plan-grid">${data.plans.slice(0,3).map(planCard).join('')||`<p>${t('noPlans')}</p>`}</div><div class="section-title"><h2>${t('recent')}</h2></div>${last?historyRow(last):`<div class="empty"><span class="empty-icon">${icon('history')}</span><p>${t('emptyHistory')}</p></div>`}`;}
function plans(){return pageTitle(t('navPlans'),t('chooseDay'),t('chooseDayText'),button(icon('plus')+t('newPlan'),'new-plan','','primary'))+`<div class="plan-grid">${data.plans.map(planCard).join('')}</div><section class="panel library-panel"><div><h2>${t('library')}</h2><p class="muted">${t('libraryHelp')}</p></div>${button(icon('plus')+t('addToLibrary'),'new-library','','outline')}</section><details class="panel"><summary>${t('library')}</summary><div class="library-list">${data.exercises.map(e=>button(esc(e.name),'edit-library',`data-id="${e.id}"`,'text-btn')).join('')}</div></details>`;}
function videoButton(exercise,cls=''){const currentExercise=ex(exercise.exerciseId||exercise.id)||exercise,video=currentExercise.video;const saved=!!video&&safeVideo(video),label=t(saved?'videoButton':'findVideoButton'),href=saved?video:'https://www.youtube.com/results?search_query='+encodeURIComponent(currentExercise.name+' exercise tutorial');return `<a href="${esc(href)}" class="button outline video-button ${cls}" target="_blank" rel="noopener noreferrer" aria-label="${esc(label+' · '+currentExercise.name)}">${icon('play')}${label}</a>`;}
function planPage(){const p=plan();if(!p)return '';const d=day();return button(t('back'),'nav','data-page="plans"','text-btn')+pageTitle(t('navPlans'),esc(p.name),p.descriptionKey==='pplPdfNote'?t('pplPdfNote'):p.noteKey?t(p.noteKey):'',button(icon('plus')+t('addDay'),'add-day','','outline'))+`<div class="day-tabs">${p.days.map(x=>button(esc(x.name),'select-day',`data-id="${x.id}"`,x.id===d?.id?'tab active':'tab')).join('')}</div>${d?`<section class="panel"><div class="section-title"><div><h2>${esc(d.name)}</h2><p class="muted small">${d.items.length} ${t('exercises')}</p></div><div class="actions">${button(icon('edit'),'rename-day',`aria-label="${t('edit')}"`,'icon-btn')}${button(icon('play')+t('startWorkout'),'start','','primary')}</div></div><div class="exercise-list">${d.items.map((item,i)=>`<article class="exercise-row"><span class="ordinal">${String(i+1).padStart(2,'0')}</span><div class="grow"><h3>${esc(ex(item.exerciseId).name)}</h3><p class="muted small">${item.sets} × ${target(item)} · ${t('rest')} ${restLabel(item)}</p></div><div class="row-controls">${videoButton(ex(item.exerciseId))}${button(icon('up'),'move-plan',`data-id="${item.id}" data-delta="-1" ${i===0?'disabled':''} aria-label="${t('moveUp')}"`,'icon-btn')}${button(icon('down'),'move-plan',`data-id="${item.id}" data-delta="1" ${i===d.items.length-1?'disabled':''} aria-label="${t('moveDown')}"`,'icon-btn')}${button(icon('edit'),'edit-item',`data-id="${item.id}" aria-label="${t('edit')} ${esc(ex(item.exerciseId).name)}"`,'icon-btn')}</div></article>`).join('')||`<div class="empty"><p>${t('emptyDay')}</p></div>`}</div>${button(icon('plus')+t('addExercise'),'add-item','','outline full')}</section>`:''}<div class="bottom-actions">${button(t('editPlan'),'rename-plan','','text-btn')}${button(t('deletePlan'),'delete-plan','','text-btn danger')}</div>`;}
function sessionPage(){
const s=data.active;if(!s)return '';
const e=current(),old=e?previousSets(data.history,e.exerciseId,e.weightMode):[];
if(view.sessionMode!=='exercise')return `<div class="workout-picker"><div class="focus-toolbar">${button(t('back'),'nav','data-page="home"','text-btn')}${button(t('finish'),'finish','','outline')}</div><h1>${esc(s.dayName)}</h1><p class="muted picker-hint">${t('pickExercise')}</p><div class="picker-list">${s.entries.map((x,i)=>{const done=x.sets.filter(z=>z.done).length;return `<article class="picker-row"><button class="picker-select" data-action="current" data-id="${x.id}"><span class="ordinal">${String(i+1).padStart(2,'0')}</span><span><strong>${esc(x.name)}</strong><small>${done}/${x.sets.length} ${t('sets')} · ${x.sets.every(z=>z.done)?t('completed'):x.sets.every(z=>z.skipped)?t('skipped'):t('pending')}</small></span>${icon(x.sets.every(z=>z.done)?'check':'play')}</button>${videoButton(x)}<div class="picker-reorder">${button(icon('up'),'move-session',`data-id="${x.id}" data-delta="-1" ${i===0?'disabled':''} aria-label="${t('moveUp')} ${esc(x.name)}"`,'icon-btn')}${button(icon('down'),'move-session',`data-id="${x.id}" data-delta="1" ${i===s.entries.length-1?'disabled':''} aria-label="${t('moveDown')} ${esc(x.name)}"`,'icon-btn')}</div></article>`;}).join('')}</div><details class="picker-options"><summary>${t('workoutOptions')}</summary><label for="workout-notes">${t('workoutNotes')}</label><textarea id="workout-notes" rows="2" maxlength="20000">${esc(s.notes)}</textarea>${button(t('discard'),'discard','','text-btn danger')}</details></div>`;
return `<section class="focus-exercise"><div class="focus-toolbar">${button(icon('menu')+t('exerciseList'),'pick-exercise','','text-btn')}<div class="focus-actions">${videoButton(e)}${button('⋯','exercise-options',`aria-label="${t('exerciseOptions')}"`,'icon-btn more-button')}</div></div><h1>${esc(e.name)}</h1><p class="focus-target">${e.sets.length} ${t('sets')} · ${target(e)} ${e.repMode==='seconds'?'':t('reps').toLowerCase()}</p><p class="weight-convention">${weightLabel(e)}</p><div class="set-header focus-set-row"><span>${t('set')}</span><span>${t('today')}</span><span></span></div><div class="set-list">${e.sets.map((set,i)=>`<div class="set-row focus-set-row ${set.done?'is-done':''} ${set.skipped?'is-skipped':''}"><span class="set-number">${i+1}</span><div class="set-inputs">${e.weightMode!=='bodyweight'?`<label><input aria-label="${weightLabel(e)} ${t('set')} ${i+1}" data-set="${i}" data-field="weight" type="number" inputmode="decimal" min="0" max="10000" step="0.25" value="${set.weight??old[i]?.weight??''}" ${set.done||set.skipped?'disabled':''}><span>${e.weightMode==='assisted'?t('assistShort'):'kg'}</span></label>`:`<span class="bw">${t('bodyweightShort')}</span>`}<label><input aria-label="${t('reps')} ${t('set')} ${i+1}" data-set="${i}" data-field="reps" type="number" inputmode="numeric" min="1" max="10000" step="1" value="${set.reps??old[i]?.reps??e.repsMin}" ${set.done||set.skipped?'disabled':''}><span>${e.repMode==='seconds'?'sec':t('reps').toLowerCase()}</span></label></div>${set.skipped?`<span class="small">${t('skipped')}</span>`:button(icon('check'),'toggle-set',`data-index="${i}" aria-label="${t(set.done?'undo':'done')} ${t('set')} ${i+1}" aria-pressed="${set.done}"`,'set-check '+(set.done?'checked':''))}</div>`).join('')}</div><section class="focus-timer" aria-label="${t('timer')}"><div><span>${t('rest')}</span><strong id="timer-value">${time(e.restMin)}</strong></div><div>${button(t('addTime'),'timer-add','','text-btn')}${button(data.active.restEndsAt?t('skipRest'):icon('play'),'timer-toggle',`aria-label="${t(data.active.restEndsAt?'skipRest':'startRest')}"`,'outline')}</div></section>${button(t('nextExercise'),'next','','primary full next-button')}</section>`;
}
function exerciseOptions(){const e=current(),old=previousSets(data.history,e.exerciseId,e.weightMode);show(`<h2>${esc(e.name)}</h2><div class="option-buttons">${button(icon('swap')+t('alternative'),'alternatives','','outline full')}${button(t('doLater'),'later',`data-id="${e.id}"`,'outline full')}${button(t(e.sets.some(z=>z.skipped)?'restore':'skipExercise'),'skip-exercise','','outline full')}</div>${e.exerciseNotes||e.notes?`<h3>${t('instructions')}</h3><p class="muted option-notes">${esc(e.exerciseNotes)}${e.notes?'\n'+esc(e.notes):''}</p>`:''}<h3>${t('previous')}</h3><p class="muted">${old.length?old.map((z,i)=>`${t('set')} ${i+1}: ${esc(result(z,e))}`).join('<br>'):t('noPrevious')}</p>`);}
function historyRow(s){const c=counts(s);return `<article class="history-row"><div class="history-icon">${icon('check')}</div><div class="grow"><h3>${esc(s.dayName)}</h3><p class="muted small">${esc(s.planName)} · ${date(s.finishedAt)}</p></div><span class="history-count">${c.done} ${t('sets')}<small>${duration(s)} ${t('minutes')}</small></span>${button(t('details'),'history-detail',`data-id="${s.id}"`,'outline')}</article>`;}
function historyPage(){return pageTitle(t('navHistory'),t('historyTitle'),t('historyIntro'))+`<section class="panel">${[...data.history].reverse().map(historyRow).join('')||`<div class="empty">${icon('history')}<p>${t('emptyHistory')}</p></div>`}</section><section class="panel"><h2>${t('progress')}</h2><p class="muted">${t('progressHelp')}</p><label for="progress-exercise">${t('exercise')}</label><select id="progress-exercise"><option value="">—</option>${data.exercises.filter(e=>data.history.some(s=>s.entries.some(x=>x.exerciseId===e.id&&x.sets.some(z=>z.done)))).map(e=>`<option value="${e.id}">${esc(e.name)}</option>`).join('')}</select><div id="progress-results"></div></section>`;}
function settingsPage(){return pageTitle(t('navSettings'),t('settingsTitle'),'')+`<div class="settings-grid">${accountPanel()}<section class="panel"><h2>${t('storageTitle')}</h2><p class="muted">${t('storageText')}</p><div class="actions">${button(t('export'),'export','','primary')}<label class="button outline" for="import-file">${t('import')}</label><input type="file" id="import-file" accept="application/json,.json" hidden></div><p class="small muted">${t('importText')}</p></section><section class="panel"><h2>${t('language')}</h2><select aria-label="${t('language')}" disabled><option>${t('english')}</option></select><p class="muted">${t('languageHelp')}</p></section><section class="panel"><h2>${t('installTitle')}</h2><p class="muted">${t('installText')}</p></section><section class="panel"><h2>${t('enableSound')}</h2><label class="checkbox"><input id="sound-setting" type="checkbox" ${data.settings.sound?'checked':''}>${t('enableSound')}</label><p class="muted">${t('soundHelp')}</p></section></div><p class="muted small">${t('aboutTitle')} · ${t('aboutText')}</p>${button(t('checkUpdates'),'check-update','','outline')}`;}
function simpleForm(title,label,action,value='',desc=''){show(`<h2>${title}</h2><p class="muted">${desc}</p><form data-form="${action}"><label>${label}<input name="name" required maxlength="100" value="${esc(value)}"></label><div class="dialog-actions">${button(t('cancel'),'close','','outline')}<button class="primary" type="submit">${t('save')}</button></div></form>`);}
function itemEditor(itemId){const item=day().items.find(i=>i.id===itemId),exercise=item?ex(item.exerciseId):null;show(`<h2>${t(item?'edit':'addExercise')}</h2><form data-form="item" data-id="${itemId||''}"><label>${t('existingExercise')}<select name="exerciseId" required>${data.exercises.map(e=>`<option value="${e.id}" ${e.id===exercise?.id?'selected':''}>${esc(e.name)}</option>`).join('')}</select></label><div class="form-grid"><label>${t('sets')}<input name="sets" type="number" min="1" max="100" required value="${item?.sets??3}"></label><label>${t('repMode')}<select name="repMode">${['range','perSide','perLeg','atLeast','seconds'].map(m=>`<option value="${m}" ${m===item?.repMode?'selected':''}>${t(m)}</option>`).join('')}</select></label><label>${t('repsMin')}<input name="repsMin" type="number" min="1" max="10000" required value="${item?.repsMin??8}"></label><label>${t('repsMax')}<input name="repsMax" type="number" min="1" max="10000" required value="${item?.repsMax??12}"></label><label>${t('restMin')}<input name="restMin" type="number" min="0" max="3600" required value="${item?.restMin??90}"></label><label>${t('restMax')}<input name="restMax" type="number" min="0" max="3600" required value="${item?.restMax??120}"></label></div><label>${t('notes')}<textarea name="notes" maxlength="20000">${esc(item?.notes||'')}</textarea></label><p class="muted small">${t('libraryHelp')}</p><div class="dialog-actions">${item?button(t('remove'),'remove-item',`data-id="${item.id}"`,'text-btn danger'):''}${button(t('cancel'),'close','','outline')}<button type="submit" class="primary">${t('save')}</button></div></form><hr>${button(t('addToLibrary'),'new-library','','text-btn')}${exercise?button(t('edit')+' · '+esc(exercise.name),'edit-library',`data-id="${exercise.id}"`,'text-btn'):''}`);}
function libraryEditor(id){const e=ex(id);show(`<h2>${t(e?'edit':'newExercise')}</h2><form data-form="library" data-id="${id||''}"><label>${t('exerciseName')}<input name="name" value="${esc(e?.name||'')}" required maxlength="150"></label><label>${t('weightMode')}<select name="weightMode">${['total','each','bodyweight','assisted'].map(m=>`<option value="${m}" ${m===e?.weightMode?'selected':''}>${t(m)}</option>`).join('')}</select></label><p class="muted small">${t('weightHelp')}</p><label>${t('video')}<input name="video" type="url" value="${esc(e?.video||'')}" maxlength="2000"></label><label>${t('notes')}<textarea name="notes" maxlength="20000">${esc(e?.notes||'')}</textarea></label><label>${t('alternatives')}<select name="alternatives" multiple size="6">${data.exercises.filter(x=>x.id!==id).map(x=>`<option value="${x.id}" ${e?.alternatives.includes(x.id)?'selected':''}>${esc(x.name)}</option>`).join('')}</select></label><p class="muted small">${t('altHelp')}</p><div class="dialog-actions">${button(t('cancel'),'close','','outline')}<button class="primary" type="submit">${t('save')}</button></div></form>`);}
function current(){return data.active?.entries.find(e=>e.id===data.active.currentId)||data.active?.entries[0];}
function unlockAudio(){if(!data.settings.sound)return;try{audioContext ||=new(window.AudioContext||window.webkitAudioContext)();audioContext.resume();}catch{}}
function beep(){if(!audioContext||!data.settings.sound)return;try{const o=audioContext.createOscillator(),g=audioContext.createGain();o.connect(g);g.connect(audioContext.destination);o.frequency.value=660;g.gain.setValueAtTime(.15,audioContext.currentTime);g.gain.exponentialRampToValueAtTime(.001,audioContext.currentTime+.5);o.start();o.stop(audioContext.currentTime+.5);}catch{}}
function updateTimer(){const s=data?.active;if(!s?.restEndsAt)return;const seconds=Math.max(0,Math.ceil((s.restEndsAt-Date.now())/1000));const node=document.querySelector('#timer-value');if(node)node.textContent=time(seconds);if(!seconds){s.restEndsAt=null;persist();beep();toast(t('restDone'));const toggle=document.querySelector('[data-action="timer-toggle"]');if(toggle){toggle.innerHTML=icon('play');toggle.setAttribute('aria-label',t('startRest'));}const msg=document.querySelector('#timer-message');if(msg)msg.textContent=t('restDone');}}
function captureSet(i){const s=current().sets[i];document.querySelectorAll(`[data-set="${i}"]`).forEach(n=>s[n.dataset.field]=n.value===''?null:Number(n.value));}
async function action(a,b){const s=data.active,e=current();switch(a){
case 'sign-in':await persist();await microsoft.signIn();break;
case 'reconnect':await persist();await microsoft.reconnect();break;
case 'sign-out':if(syncBusy){toast(t('syncWorking'));break;}await persist();await writeQueue;clearTimeout(syncTimer);await microsoft.signOut();clearInterval(timerInterval);authError='';render();break;
case 'sync-now':await syncNow(true);break;
case 'cancel-sync-conflict':pendingMerge=null;modal.close();syncState='syncConflict';render();break;
case 'nav':go(b.dataset.page);break;
case 'check-update':await checkForUpdates();break;
case 'open-plan':{const p=data.plans.find(p=>p.id===b.dataset.id);go('plan',{planId:p.id,dayId:p.days[0]?.id});break;}
case 'select-day':view.dayId=b.dataset.id;render();break;
case 'close':modal.close();break;
case 'new-plan':simpleForm(t('newPlan'),t('planName'),'plan','',t('newPlanHelp'));break;
case 'rename-plan':simpleForm(t('editPlan'),t('planName'),'rename-plan',plan().name);break;
case 'add-day':simpleForm(t('addDay'),t('dayName'),'day');break;
case 'rename-day':simpleForm(t('edit'),t('dayName'),'rename-day',day().name);break;
case 'new-library':libraryEditor();break;
case 'edit-library':libraryEditor(b.dataset.id);break;
case 'add-item':itemEditor();break;
case 'edit-item':itemEditor(b.dataset.id);break;
case 'remove-item':if(confirm(t('confirmRemove'))){day().items=day().items.filter(i=>i.id!==b.dataset.id);modal.close();await persist();render();}break;
case 'move-plan':{const list=day().items,i=list.findIndex(x=>x.id===b.dataset.id),j=i+Number(b.dataset.delta);if(j>=0&&j<list.length)[list[i],list[j]]=[list[j],list[i]];await persist();render();break;}
case 'delete-plan':if(s?.planId===plan().id){toast(t('planInUse'));break;}if(confirm(t('confirmDeletePlan'))){data.plans=data.plans.filter(p=>p.id!==plan().id);await persist();go('plans');}break;
case 'start':if(s){toast(t('alreadyActive'));go('session');break;}if(!day().items.length){toast(t('nothingToTrain'));break;}data.active=startSession(plan(),day(),data.exercises);data.active.currentId=data.active.entries[0].id;await persist();unlockAudio();go('session');break;
case 'resume':unlockAudio();go('session');break;
case 'current':s.currentId=b.dataset.id;view.sessionMode='exercise';await persist();render();window.scrollTo(0,0);break;
case 'pick-exercise':view.sessionMode='choose';render();window.scrollTo(0,0);break;
case 'exercise-options':exerciseOptions();break;
case 'timer-toggle':await action(s.restEndsAt?'timer-stop':'timer-start',b);break;
case 'move-session':moveEntry(s,b.dataset.id,Number(b.dataset.delta));await persist();render();break;
case 'later':{modal.close();view.sessionMode='choose';const i=s.entries.findIndex(x=>x.id===b.dataset.id),[entry]=s.entries.splice(i,1);s.entries.push(entry);if(s.currentId===entry.id)s.currentId=s.entries.find(x=>x.id!==entry.id&&x.sets.some(z=>!z.done&&!z.skipped))?.id||entry.id;await persist();render();break;}
case 'toggle-set':{const i=Number(b.dataset.index),set=e.sets[i];if(set.done){set.done=false;s.restEndsAt=null;}else{captureSet(i);if(!Number.isFinite(set.reps)||set.reps<=0||!Number.isInteger(set.reps)||(e.weightMode!=='bodyweight'&&(!Number.isFinite(set.weight)||set.weight<0))){toast(t('validation'));return;}set.done=true;unlockAudio();s.restEndsAt=e.restMin?Date.now()+e.restMin*1000:null;}await persist();render();break;}
case 'timer-start':unlockAudio();s.restEndsAt=Date.now()+e.restMin*1000;await persist();render();break;
case 'timer-add':s.restEndsAt=Math.max(Date.now(),s.restEndsAt||Date.now())+30000;await persist();render();break;
case 'timer-stop':s.restEndsAt=null;await persist();render();break;
case 'next':{const i=s.entries.indexOf(e);s.currentId=s.entries.slice(i+1).concat(s.entries.slice(0,i)).find(x=>x.sets.some(z=>!z.done&&!z.skipped))?.id||e.id;if(s.currentId===e.id)view.sessionMode='choose';await persist();render();window.scrollTo(0,0);break;}
case 'skip-exercise':{modal.close();const restore=e.sets.some(x=>x.skipped);e.sets.forEach(x=>{if(!x.done)x.skipped=!restore;});await persist();render();break;}
case 'alternatives':show(`<h2>${t('changeAlt')}</h2><p class="muted">${t('altText')}</p><div class="alternative-list">${e.alternatives.filter(id=>ex(id)).map(id=>button(`<span>${esc(ex(id).name)}</span>${icon('swap')}`,'swap',`data-id="${id}"`,'alternative-option')).join('')||`<p>${t('noAlt')}</p>`}</div>`);break;
case 'swap':if(swapExercise(s,e,ex(b.dataset.id))){modal.close();await persist();render();}break;
case 'finish':{const c=counts(s);show(`<h2>${t('finishTitle')}</h2><p class="muted">${t('finishText')}</p><div class="finish-stats"><div><strong>${c.done}</strong>${t('completedSets')}</div><div><strong>${c.total-c.done}</strong>${t('openSets')}</div></div><div class="dialog-actions">${button(t('cancel'),'close','','outline')}${button(t('finishSave'),'finish-save','','primary')}</div>`);break;}
case 'finish-save':if(!data.active)return;data.history.push(finishSession(s));data.active=null;await persist();modal.close();go('history');toast(t('newWorkout'));break;
case 'discard':if(confirm(t('confirmDiscard'))){data.active=null;await persist();go('home');}break;
case 'history-detail':{const h=data.history.find(x=>x.id===b.dataset.id);show(`<p class="eyebrow">${t('readOnly')} · ${date(h.finishedAt)}</p><h2>${esc(h.dayName)}</h2><p class="muted">${esc(h.planName)} · ${duration(h)} ${t('minutes')}</p>${h.entries.map(x=>`<div class="history-exercise"><h3>${esc(x.name)}</h3>${x.name!==x.plannedName?`<p class="small muted">${t('planned')}: ${esc(x.plannedName)}</p>`:''}<p>${x.sets.map((z,i)=>`${t('set')} ${i+1}: ${z.done?esc(result(z,x)):t('skipped')}`).join('<br>')}</p></div>`).join('')}${h.notes?`<p class="history-note">${esc(h.notes)}</p>`:''}${button(t('deleteWorkout'),'delete-history',`data-id="${h.id}"`,'text-btn danger')}`);break;}
case 'delete-history':if(confirm(t('confirmDeleteWorkout'))){data.history=data.history.filter(h=>h.id!==b.dataset.id);await persist();modal.close();render();}break;
case 'export':exportData(data);break;
case 'export-recovery':{const snapshot=syncMeta?.recovery?.[Number(b.dataset.index)];if(snapshot)exportData(snapshot.data,'recovery');break;}
}}
app.addEventListener('click',ev=>{const b=ev.target.closest('[data-action]');if(b){ev.preventDefault();action(b.dataset.action,b).catch(error=>{if(['sign-in','reconnect'].includes(b.dataset.action)){authError=error.errorCode||'signInFailed';renderSignIn();}else toast(t('saveError'));});}});
modal.addEventListener('click',ev=>{const b=ev.target.closest('[data-action]');if(b)action(b.dataset.action,b).catch(error=>{if(['sign-in','reconnect'].includes(b.dataset.action)){authError=error.errorCode||'signInFailed';renderSignIn();}else toast(t('saveError'));});});
modal.addEventListener('submit',async ev=>{ev.preventDefault();const f=ev.target,v=new FormData(f),name=String(v.get('name')||'').trim();if(f.dataset.form==='sync-conflicts'){await applyConflictChoices(v);return;}switch(f.dataset.form){
case 'plan':if(!name)return;{const p={id:uid(),name,days:[]};data.plans.push(p);view={page:'plan',planId:p.id};}break;
case 'rename-plan':if(!name)return;plan().name=name;break;
case 'day':if(!name)return;{const d={id:uid(),name,items:[]};plan().days.push(d);view.dayId=d.id;}break;
case 'rename-day':if(!name)return;day().name=name;break;
case 'item':{const item={id:f.dataset.id||uid(),exerciseId:String(v.get('exerciseId')),sets:Number(v.get('sets')),repsMin:Number(v.get('repsMin')),repsMax:Number(v.get('repsMax')),restMin:Number(v.get('restMin')),restMax:Number(v.get('restMax')),repMode:String(v.get('repMode')),notes:String(v.get('notes')).trim()};if(item.repsMax<item.repsMin||item.restMax<item.restMin){toast(t('validation'));return;}const previous=day().items.find(x=>x.id===item.id);if(previous?.exerciseId===item.exerciseId&&previous.alternativeRepRanges)item.alternativeRepRanges=copy(previous.alternativeRepRanges);const i=day().items.findIndex(x=>x.id===item.id);if(i<0)day().items.push(item);else day().items[i]=item;break;}
case 'library':{const video=String(v.get('video')).trim();if(!name)return;if(!safeVideo(video)){toast(t('invalidVideo'));return;}const item={id:f.dataset.id||uid(),name,weightMode:String(v.get('weightMode')),video,notes:String(v.get('notes')).trim(),alternatives:v.getAll('alternatives')};const i=data.exercises.findIndex(e=>e.id===item.id);if(i<0)data.exercises.push(item);else data.exercises[i]=item;break;}
}await persist();modal.close();render();});
app.addEventListener('input',ev=>{const n=ev.target;if(n.dataset.set!==undefined){const value=Number(n.value);current().sets[Number(n.dataset.set)][n.dataset.field]=n.value===''||!Number.isFinite(value)||value<0||value>10000?null:value;persist();}else if(n.id==='workout-notes'){data.active.notes=n.value;persist();}});
app.addEventListener('change',async ev=>{const n=ev.target;if(n.id==='sound-setting'){data.settings.sound=n.checked;unlockAudio();await persist();}if(n.id==='progress-exercise'){document.querySelector('#progress-results').innerHTML=[...data.history].reverse().flatMap(h=>h.entries.filter(e=>e.exerciseId===n.value&&e.sets.some(z=>z.done)).map(e=>`<div class="progress-record"><strong>${date(h.finishedAt)}</strong><span>${e.sets.filter(z=>z.done).map(z=>esc(result(z,e))).join(' · ')}</span></div>`)).join('');}if(n.id==='import-file'&&n.files[0]){try{if(n.files[0].size>25*1024*1024)throw Error();let incoming=JSON.parse(await n.files[0].text());if(validReplica(incoming))incoming=materialize(incoming,data);if(!validBackup(incoming))throw Error();if(confirm(t('confirmImport'))){data=incoming;await persist();render();toast(t('imported'));}}catch{toast(t('invalidBackup'));}n.value='';}});
window.addEventListener('online',()=>{render();scheduleSync();});window.addEventListener('offline',()=>render());
document.addEventListener('visibilitychange',()=>{if(!document.hidden){updateTimer();scheduleSync();}});
try{
 const response=await fetch(new URL('../locales/en.json?v=9',import.meta.url));if(!response.ok)throw Error();dict=await response.json();
 if(await acquireAppLock()){
  const stored=await read();if(stored!==undefined&&!validBackup(stored))throw Error();data=stored||seed();syncMeta=await readSync()||null;if(syncMeta&&!validReplica(syncMeta.replica))throw Error();mirror=shared(data);
  if(!stored)await persist();
  try{await microsoft.initializeMicrosoft();}catch(error){authError=error.errorCode||'signInFailed';}
  if(microsoft.account()&&!accountMismatch())await bindAccount();
  render();timerInterval=setInterval(updateTimer,500);if(microsoft.account())scheduleSync(300);
 }
 if('serviceWorker'in navigator)setupUpdates();
}catch(error){app.innerHTML=`<main><h1>Kudazo Fitness</h1><p>${esc(t('storageError'))}</p><button onclick="location.reload()">${esc(t('recover'))}</button></main>`;}

function renderUpdateNotice(){
 let notice=document.querySelector('#update-notice');
 if(!updateAvailable){notice?.remove();return;}
 if(!notice){notice=document.createElement('aside');notice.id='update-notice';notice.setAttribute('role','status');document.body.append(notice);}
 notice.innerHTML=`<span>${t('newVersionAvailable')}</span><button type="button" class="primary" id="apply-update">${t('loadUpdate')}</button>`;
 notice.querySelector('button').onclick=async()=>{if(data){await persist();await writeQueue;}if(!saveFailed)location.reload();};
}
async function checkForUpdates(){
 if(!navigator.onLine){toast(t('updateNeedsInternet'));return;}
 try{await appRegistration?.update();toast(t(updateAvailable?'newVersionAvailable':'updateChecked'));}catch{toast(t('updateCheckFailed'));}
}
async function setupUpdates(){
 try{
  const alreadyControlled=Boolean(navigator.serviceWorker.controller);
  appRegistration=await navigator.serviceWorker.register(new URL('../sw.js',import.meta.url),{scope:'../',updateViaCache:'none'});
  const notify=()=>{updateAvailable=true;renderUpdateNotice();};
  navigator.serviceWorker.addEventListener('controllerchange',()=>{if(alreadyControlled)notify();});
  const watch=worker=>worker?.addEventListener('statechange',()=>{if(worker.state==='installed'&&alreadyControlled)notify();});
  watch(appRegistration.installing);appRegistration.addEventListener('updatefound',()=>watch(appRegistration.installing));
  if(appRegistration.waiting)notify();
  await appRegistration.update();
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&navigator.onLine)appRegistration.update().catch(()=>{});});
 }catch{/* Training remains available if an update cannot be checked. */}
}

function accountMismatch(){return Boolean(syncMeta?.owner&&microsoft.account()&&syncMeta.owner!==microsoft.account().homeAccountId);}
function renderSignIn(){
 const mismatch=accountMismatch();
 app.innerHTML=`<main class="login-screen"><section class="login-card"><img class="login-logo" src="./icons/icon-192.png?v=9" width="96" height="96" alt=""><p class="eyebrow">${t('appName')}</p><h1>${t('signInTitle')}</h1><p class="muted">${t('signInIntro')}</p>${mismatch?`<p class="auth-error">${t('differentAccount')}</p>${button(t('signOut'),'sign-out','','outline full')}`:button(t('microsoftSignIn'),'sign-in',`${!navigator.onLine?'disabled':''}`,'primary full')}<p class="muted small">${t('rememberSignIn')}</p>${authError?`<p class="auth-error" role="alert">${t('signInFailed')}<br><small>${esc(authError)}</small></p>`:''}${!navigator.onLine?`<p class="muted">${t('signInOffline')}</p>`:''}${button(t('export'),'export','','text-btn')}<p class="muted small">${t('signInExistingData')}</p></section></main>`;
}
function accountPanel(){return `<section class="panel"><h2>${t('accountTitle')}</h2><p class="muted">${esc(microsoft.account()?.username||'')}</p><p class="sync-status" role="status">${t(syncState)}</p><p class="small muted" id="last-sync">${syncMeta?.lastSync?t('lastSync')+' '+new Date(syncMeta.lastSync).toLocaleString('en'):''}</p><div class="actions">${button(t('syncNow'),'sync-now',syncBusy?'disabled':'','primary')}${button(t('reconnect'),'reconnect','','outline')}${button(t('signOut'),'sign-out',syncBusy?'disabled':'','text-btn')}</div><p class="muted small">${t('syncHelp')}</p><details><summary>${t('syncRecovery')}</summary><p class="muted small">${t('syncRecoveryHelp')}</p>${(syncMeta?.recovery||[]).map((snapshot,i)=>button(t('exportRecovery')+' · '+new Date(snapshot.at).toLocaleString('en'),'export-recovery',`data-index="${i}"`,'outline full')).join('')||`<p class="muted small">${t('noRecoveryYet')}</p>`}</details></section>`;}
async function bindAccount(){
 const account=microsoft.account();if(!account||accountMismatch())return;
 if(!syncMeta){const pristine=isDefaultData(data,seed());syncMeta={owner:account.homeAccountId,replica:newReplica(uid(),deviceName()),initialized:false,pristine,lastUploaded:0,lastSync:null,recovery:[],remoteCache:{}};if(!pristine)trackChanges(syncMeta.replica,null,data);await persist();}
 if(syncMeta.initialized&&!data.active&&installPpl(data,syncMeta.replica))await persist();
 syncState=navigator.onLine?'syncPending':'syncOffline';
}
function deviceName(){const ua=navigator.userAgent;return /iPhone/.test(ua)?'iPhone':/iPad/.test(ua)?'iPad':/Android/.test(ua)?'Android':/Windows/.test(ua)?'Windows PC':/Mac/.test(ua)?'Mac':'Browser';}
function scheduleSync(delay=3500){clearTimeout(syncTimer);if(!microsoft.account()||accountMismatch()||!syncMeta||data.active||pendingMerge)return;syncTimer=setTimeout(()=>syncNow(false),delay);}
function editorOpen(){const focused=document.activeElement;return modal.open||['INPUT','TEXTAREA','SELECT'].includes(focused?.tagName);}
function refreshSyncStatus(){document.querySelectorAll('[data-action="sync-now"],[data-action="sign-out"]').forEach(button=>button.disabled=syncBusy);const last=document.querySelector('#last-sync');if(last&&syncMeta?.lastSync)last.textContent=t('lastSync')+' '+new Date(syncMeta.lastSync).toLocaleString('en');const s=document.querySelector('.sync-status');if(s)s.textContent=t(syncState);const node=document.querySelector('#storage-status');if(node)node.textContent=t(syncState);const device=document.querySelector('.device-status');if(device)device.innerHTML=`<i></i>${t(navigator.onLine?syncState:'offline')}`;}
async function syncNow(manual=false){
 clearTimeout(syncTimer);
 if(!syncMeta||!microsoft.account()||accountMismatch()||syncBusy)return;
 if(!navigator.onLine){syncState='syncOffline';refreshSyncStatus();if(manual)toast(t('syncOffline'));return;}
 if(data.active){syncState='syncAfterWorkout';refreshSyncStatus();if(manual)toast(t('syncAfterWorkout'));return;}
 if(editorOpen()){scheduleSync(3000);return;}
 if(pendingMerge){if(manual)showSyncConflicts();return;}
 syncBusy=true;syncState='syncWorking';refreshSyncStatus();
 try{
  await writeQueue;if(saveFailed)throw Error();
  const items=await microsoft.cloudSnapshots(),remotes=[];
  for(const item of items){let remote=syncMeta.remoteCache?.[item.deviceId];if(!remote||remote.id!==item.id||remote.eTag!==item.eTag){const replica=await microsoft.downloadSnapshot(item);if(!validReplica(replica)||replica.deviceId!==item.deviceId||replica.clock[item.deviceId]!==item.sequence)throw new microsoft.SyncError('syncInvalidData');remote={id:item.id,eTag:item.eTag,replica};}remotes.push(remote.replica);syncMeta.remoteCache[item.deviceId]=remote;if(item.deviceId===syncMeta.replica.deviceId)syncMeta.lastUploaded=Math.max(syncMeta.lastUploaded,item.sequence);}
  // Training may have started or an editor opened while the network request was running.
  if(data.active||editorOpen()){syncState='syncPending';scheduleSync();return;}
  if(!items.length&&!syncMeta.initialized&&syncMeta.pristine){trackChanges(syncMeta.replica,null,data);syncMeta.pristine=false;}
  if(!items.length&&syncMeta.replica.clock[syncMeta.replica.deviceId]<=syncMeta.lastUploaded&&GROUPS.some(g=>Object.keys(syncMeta.replica.records[g]).length))syncMeta.replica.clock[syncMeta.replica.deviceId]++;
  const merged=mergeReplicas(syncMeta.replica,remotes);
  if(merged.conflicts.length){pendingMerge=merged;syncState='syncConflict';showSyncConflicts();return;}
  const incomingChanged=await acceptReplica(merged.replica);
  syncMeta.initialized=true;
  const installed=installPpl(data,syncMeta.replica);
  if(installed){await persist();await writeQueue;if(saveFailed)throw Error();}
  await sendPendingSnapshot();
  syncMeta.lastSync=Date.now();syncState='syncDone';await persist();
  if((incomingChanged||installed)&&!data.active&&!editorOpen()){if(view.page==='plan'&&!plan())view={page:'plans'};render();}
  if(manual)toast(t('syncDone'));
 }catch(error){syncState=error.key||'syncFailed';if(manual)toast(t(syncState));}
 finally{syncBusy=false;refreshSyncStatus();if(syncMeta&&syncMeta.replica.clock[syncMeta.replica.deviceId]>syncMeta.lastUploaded&&!pendingMerge&&syncState==='syncDone')scheduleSync();}
}
async function acceptReplica(replica){
 const updated=materialize(replica,data);if(!validBackup(updated))throw new microsoft.SyncError('syncInvalidData');
 const changed=!GROUPS.every(g=>equivalent(updated[g],data[g]));
 if(changed){syncMeta.recovery.push({at:Date.now(),data:copy(data)});syncMeta.recovery=syncMeta.recovery.slice(-3);}
 syncMeta.replica=replica;data=updated;mirror=shared(data);await persist();await writeQueue;if(saveFailed)throw Error();return changed;
}
async function sendPendingSnapshot(){const replica=copy(syncMeta.replica),sequence=replica.clock[replica.deviceId];if(sequence<=syncMeta.lastUploaded)return;await microsoft.uploadSnapshot(replica);syncMeta.lastUploaded=Math.max(syncMeta.lastUploaded,sequence);}
function showSyncConflicts(){if(!pendingMerge)return;show(`<h2>${t('syncConflictTitle')}</h2><p class="muted">${t('syncConflictHelp')}</p><form data-form="sync-conflicts">${pendingMerge.conflicts.map((c,i)=>`<label>${esc(c.candidates.find(x=>x.value)?.value?.name||c.candidates.find(x=>x.value)?.value?.dayName||c.group)}<select name="choice-${i}" required><option value="">${t('chooseVersion')}</option>${c.candidates.map((candidate,j)=>`<option value="${j}">${esc(candidate.deviceName)} · ${candidate.value===null?t('deletedVersion'):candidate.deviceId===syncMeta.replica.deviceId?t('thisDeviceVersion'):t('oneDriveVersion')}</option>`).join('')}</select></label>`).join('')}<div class="dialog-actions">${button(t('cancel'),'cancel-sync-conflict','','outline')}<button class="primary" type="submit">${t('syncResolve')}</button></div></form>`);}
async function applyConflictChoices(values){
 if(!pendingMerge||syncBusy)return;const result=resolveConflicts(pendingMerge,pendingMerge.conflicts.map((_,i)=>Number(values.get('choice-'+i))));
 // Choosing a version is a new edit that causally supersedes both alternatives.
 await acceptReplica(result);pendingMerge=null;modal.close();syncState='syncPending';render();await syncNow(true);
}
async function acquireAppLock(){
 if(!navigator.locks)return true;
 return new Promise(resolve=>navigator.locks.request('kudazo-fitness-editor',{ifAvailable:true},async lock=>{if(!lock){app.innerHTML=`<main class="login-screen"><section class="login-card"><h1>${t('anotherTabTitle')}</h1><p class="muted">${t('anotherTabHelp')}</p><button onclick="location.reload()">${t('recover')}</button></section></main>`;resolve(false);return;}resolve(true);await new Promise(release=>appLockRelease=release);}));
}

function exportData(value,suffix='backup'){const blob=new Blob([JSON.stringify(value,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=`kudazo-fitness-${suffix}-${new Date().toISOString().slice(0,10)}.json`;link.click();setTimeout(()=>URL.revokeObjectURL(url),60000);toast(t('exported'));}
