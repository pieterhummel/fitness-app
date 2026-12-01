// Workout prescriptions from the three user-provided Jeremy Ethier PDFs.
// Instructions are short paraphrases; PDF documents and tutorial prose are not bundled.
const prefix='bws-ppl-';
export const PPL_ID='bws-ppl-v1';
const exercise=(key,name,weightMode='total',notes='',alternatives=[])=>({id:prefix+key,name,weightMode,notes,video:'',alternatives:alternatives.map(k=>prefix+k)});
const item=(key,sets,setsMax,repsMin,repsMax,restMin,restMax=restMin,repMode='range',extra='')=>({id:prefix+'row-'+key,exerciseId:prefix+key,sets,repsMin,repsMax,restMin,restMax,repMode,notes:`PDF: ${sets===setsMax?sets:sets+'–'+setsMax} sets${repMode==='perSide'?' per arm':repMode==='perLeg'?' per leg':''}. ${extra}`.trim()});
export function pplTemplate(){
 const exercises=[
  exercise('incline','Incline Barbell Bench Press'),
  exercise('shoulder','Standing Dumbbell Shoulder Press','each'),
  exercise('flat','Paused Flat Dumbbell Press','each'),
  exercise('lateral','Lean-Away Dumbbell Lateral Raise','each','Complete both arms; rest one minute between arms.'),
  exercise('fly','Seated Decline Cable Flies with Supination'),
  exercise('triceps','Incline Dumbbell Overhead Extensions','each'),
  exercise('pullup','Pull-Ups','bodyweight','Alternative: kneeling lat pulldowns, 10–15 reps.',['kneeling-lat']),
  exercise('kneeling-lat','Kneeling Lat Pulldowns','total','Alternative to pull-ups: use 10–15 reps.',['pullup']),
  exercise('row','Barbell Row'),
  exercise('reverse-lat','Reverse Grip Lat Pulldowns'),
  exercise('rear-row','Chest Supported Rear Delt Row','total','Use a wide grip with the barbell; keep your chest supported.'),
  exercise('curl','Narrow Grip Barbell Curl'),
  exercise('kneeling-face','Kneeling Face Pulls'),
  exercise('lying-face','Lying Face Pulls'),
  exercise('back-squat','Back Squats','total','Front squats are the other option in the PDF.',['front-squat']),
  exercise('front-squat','Front Squats','total','Alternative to back squats.',['back-squat']),
  exercise('hip-thrust','Hip Thrusts'),
  exercise('split','Split Squats','each','Four sets per leg; rest one minute between legs. Bulgarian split squats are the advanced option.',['bulgarian']),
  exercise('bulgarian','Bulgarian Split Squats','each','Advanced option: four sets per leg. The PDF also describes using one dumbbell in the hand opposite the working leg for two sets.',['split']),
  exercise('ghr','Glute Ham Raise','bodyweight'),
  exercise('standing-calf','Standing Single Leg Calf Raise','total','Complete both legs. Log added weight.'),
  exercise('seated-calf','Seated Calf Raise')
 ];
 const pullup=item('pullup',3,4,6,10,120,150,'range','Kneeling lat pulldown alternative: 10–15 reps.');
 pullup.alternativeRepRanges={[prefix+'pullup']:[6,10],[prefix+'kneeling-lat']:[10,15]};
 const plan={id:PPL_ID,name:'Push / Pull / Legs · Jeremy Ethier',descriptionKey:'pplPdfNote',days:[
  {id:prefix+'push',name:'Push',items:[item('incline',3,4,6,8,120,180),item('shoulder',3,4,10,15,120,180),item('flat',3,4,8,12,120,180),item('lateral',2,3,10,15,60,60,'perSide','Rest one minute between arms.'),item('fly',2,3,10,15,90,120),item('triceps',2,3,10,15,90,120)]},
  {id:prefix+'pull',name:'Pull',items:[pullup,item('row',3,4,10,15,120,150),item('reverse-lat',3,4,8,12,120),item('rear-row',3,4,10,15,120),item('curl',2,3,8,12,90,120),item('kneeling-face',2,2,10,15,90),item('lying-face',2,2,10,15,90)]},
  {id:prefix+'legs',name:'Legs',items:[item('back-squat',3,4,6,10,120,180),item('hip-thrust',3,4,12,15,120,180),item('split',4,4,8,12,60,60,'perLeg','Rest one minute between legs. Bulgarian split squats are the advanced option.'),item('ghr',3,4,10,15,120),item('standing-calf',2,4,6,10,90,120,'perLeg'),item('seated-calf',2,2,10,15,90)]}
 ]};
 return {plan,exercises};
}
export function installPpl(data,replica){
 // A record, including a deletion tombstone, means this account already received it.
 if(data.plans.some(p=>p.id===PPL_ID)||Object.hasOwn(replica?.records?.plans||{},PPL_ID))return false;
 const {plan,exercises}=pplTemplate();
 // Only remove the untouched empty placeholder from the original app version.
 data.plans=data.plans.filter(p=>!(p.id==='ppl'&&p.name==='Push / Pull / Legs'&&p.noteKey==='pplNote'&&p.days.length===3&&p.days.every((d,i)=>d.id==='ppl-'+i&&d.name===['Push','Pull','Legs'][i]&&d.items.length===0)));
 // Isolated IDs leave all existing exercises, links and notes intact.
 for(const e of exercises)if(!data.exercises.some(x=>x.id===e.id))data.exercises.push(e);
 data.plans.push(plan);return true;
}
