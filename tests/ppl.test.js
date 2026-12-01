import test from 'node:test';
import assert from 'node:assert/strict';
import {seed} from '../src/data.js';
import {pplTemplate,installPpl,PPL_ID} from '../src/ppl.js';
import {startSession,swapExercise,validBackup,finishSession} from '../src/model.js';
import {newReplica,trackChanges,validReplica,mergeReplicas,materialize} from '../src/sync-model.js';
const deviceA='00000000-0000-4000-8000-000000000001',deviceB='00000000-0000-4000-8000-000000000002';
test('PDF plan contains all 19 prescribed exercises and visually verified rests',()=>{
 const {plan}=pplTemplate();assert.deepEqual(plan.days.map(d=>d.items.length),[6,7,6]);
 const [push,pull,legs]=plan.days;
 assert.deepEqual(push.items.map(r=>[r.sets,r.repsMin,r.repsMax,r.restMin,r.restMax]),[[3,6,8,120,180],[3,10,15,120,180],[3,8,12,120,180],[2,10,15,60,60],[2,10,15,90,120],[2,10,15,90,120]]);
 assert.equal(push.items[3].repMode,'perSide');assert.equal(pull.items[0].restMax,150);
 assert.deepEqual(legs.items[2],{id:'bws-ppl-row-split',exerciseId:'bws-ppl-split',sets:4,repsMin:8,repsMax:12,restMin:60,restMax:60,repMode:'perLeg',notes:'PDF: 4 sets per leg. Rest one minute between legs. Bulgarian split squats are the advanced option.'});
 assert.equal(legs.items[4].repMode,'perLeg');assert.match(legs.items[4].notes,/2–4 sets/);
});
test('existing data gets the plan once, preserving custom exercises, history and active session',()=>{
 const d=seed();d.exercises[0].video='https://youtu.be/customVideo';d.active=startSession(d.plans[0],d.plans[0].days[0],d.exercises);d.history=[finishSession(d.active)];
 const before=structuredClone(d);assert.equal(installPpl(d),true);assert.equal(d.plans.length,2);assert.deepEqual(d.plans[0],before.plans[0]);assert.deepEqual(d.active,before.active);assert.deepEqual(d.history,before.history);assert.deepEqual(d.exercises.slice(0,before.exercises.length),before.exercises);assert.ok(validBackup(d));
 const installed=structuredClone(d);assert.equal(installPpl(d),false);assert.deepEqual(d,installed);
});
test('customized PPL template is kept alongside the new plan and deleted PDF plan stays deleted',()=>{
 const d=seed();d.plans[1].days[0].items.push(structuredClone(d.plans[0].days[0].items[0]));const customized=structuredClone(d.plans[1]);installPpl(d);assert.deepEqual(d.plans.find(p=>p.id==='ppl'),customized);
 d.plans=d.plans.filter(p=>p.id!==PPL_ID);const replica=newReplica(deviceA,'PC');replica.records.plans[PPL_ID]={value:null,clock:{[deviceA]:1}};assert.equal(installPpl(d,replica),false);
});
test('pull-up alternative switches to its own rep range and back, preserving completed sets',()=>{
 const d=seed();installPpl(d);const p=d.plans.find(p=>p.id===PPL_ID),s=startSession(p,p.days[1],d.exercises),e=s.entries[0];e.sets[0]={weight:null,reps:8,done:true,skipped:false};
 const alt=swapExercise(s,e,d.exercises.find(e=>e.id==='bws-ppl-kneeling-lat'));assert.deepEqual([alt.repsMin,alt.repsMax],[10,15]);assert.equal(s.entries[0].sets[0].reps,8);assert.equal(alt.sets.length,2);
 const original=swapExercise(s,alt,d.exercises.find(e=>e.id==='bws-ppl-pullup'));assert.deepEqual([original.repsMin,original.repsMax],[6,10]);d.active=s;assert.ok(validBackup(d));
 original.alternativeRepRanges={'bad':[15,10]};assert.equal(validBackup(d),false);
});
test('concurrent installation on laptop and phone merges without duplicate plans or exercise records',()=>{
 const base=seed(),a=newReplica(deviceA,'PC');trackChanges(a,null,base);const b=newReplica(deviceB,'iPhone');b.clock=structuredClone(a.clock);b.clock[deviceB]=0;b.records=structuredClone(a.records);
 const left=structuredClone(base),right=structuredClone(base);installPpl(left,a);installPpl(right,b);trackChanges(a,base,left);trackChanges(b,base,right);
 assert.ok(validReplica(a));assert.ok(validReplica(b));const merged=mergeReplicas(a,[b]);assert.equal(merged.conflicts.length,0);const result=materialize(merged.replica,base);assert.equal(result.plans.filter(p=>p.id===PPL_ID).length,1);assert.equal(installPpl(result,merged.replica),false);assert.ok(validBackup(result));
});
