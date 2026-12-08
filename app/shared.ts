export const names=['Joel','Beatriz','Orlando','Diana','Gloria','René'];
export const colors=['#d85f30','#8561ad','#418899','#ae7b28','#63865b','#b55f86'];
export const dateKey=(d:Date)=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
export const taskForDay=(day:number)=>day===2||day===4?'Lavado de baño':'Aseo general';
const weekKey=(date:string)=>{const d=new Date(date+'T12:00:00');d.setDate(d.getDate()-(d.getDay()+6)%7);return dateKey(d)};
function shuffled<T>(items:T[]){const copy=[...items];for(let i=copy.length-1;i>0;i--){const j=Math.floor(crypto.getRandomValues(new Uint32Array(1))[0]/4294967296*(i+1));[copy[i],copy[j]]=[copy[j],copy[i]]}return copy}
export function generate(start:string,people:any[],weeks=4,_legacy=false,history:any[]=[]){
 people=people.filter(p=>p.rotationActive!==false);
 if(!people.length)return [];
 const end=new Date(start+'T12:00:00');end.setDate(end.getDate()+Math.min(12,Math.max(1,Math.floor(weeks)))*7);
 const records=history.filter(s=>s.date<dateKey(end)).map(s=>({...s}));const output:any[]=[];
 const cursor=new Date(start+'T12:00:00');
 while(cursor<end){
  const wk=weekKey(dateKey(cursor));const slots:string[]=[];
  while(cursor<end&&weekKey(dateKey(cursor))===wk){const date=dateKey(cursor);if(cursor.getDay()%6!==0&&!records.some(s=>s.date===date))slots.push(date);cursor.setDate(cursor.getDate()+1)}
  if(!slots.length)continue;
  const prior=records.filter(s=>s.date<slots[0]);const used=new Set(records.filter(s=>weekKey(s.date)===wk).map(s=>s.member));
  const count=(id:string)=>prior.filter(s=>s.member===id).length;
  // Prefer people with fewer turns; one turn per week whenever the roster allows it.
  const candidates=shuffled(people).sort((a,b)=>Number(used.has(a.id))-Number(used.has(b.id))||count(a.id)-count(b.id));
  const chosen:any[]=[];const loads=new Map<string,number>();
  for(let i=0;i<slots.length;i++){const ranked=shuffled(candidates).sort((a,b)=>(Number(used.has(a.id))+(loads.get(a.id)||0))-(Number(used.has(b.id))+(loads.get(b.id)||0))||count(a.id)-count(b.id));const p=ranked[0];chosen.push(p);loads.set(p.id,(loads.get(p.id)||0)+1)}
  let best:any[]=[],score=Infinity,ties=0;
  function search(remaining:any[],order:any[]){if(remaining.length){for(let i=0;i<remaining.length;i++)search(remaining.filter((_,j)=>j!==i),[...order,remaining[i]]);return}
   let value=0;const simulated=[...prior];
   order.forEach((p,i)=>{const task=taskForDay(new Date(slots[i]+'T12:00:00').getDay());const own=simulated.filter(s=>s.member===p.id).sort((a,b)=>a.date.localeCompare(b.date));const previous=own.at(-1);const taskCount=own.filter(s=>s.task===task).length;
    value+=taskCount*30+(previous?.task===task?12:0)+(previous&&new Date(previous.date+'T12:00:00').getDay()===new Date(slots[i]+'T12:00:00').getDay()?4:0);simulated.push({member:p.id,date:slots[i],task})});
   if(value<score){score=value;best=order;ties=1}else if(value===score){ties++;if(crypto.getRandomValues(new Uint32Array(1))[0]/4294967296<1/ties)best=order}
  }
  search(chosen,[]);
  best.forEach((p,i)=>{const s={id:crypto.randomUUID(),date:slots[i],member:p.id,time:'16:00',task:taskForDay(new Date(slots[i]+'T12:00:00').getDay()),done:false};output.push(s);records.push(s)});
 }
 return output;
}
export function ics(shifts:any[],people:any[],notes:any[]=[]){
 const esc=(s:string)=>s.replace(/\\/g,'\\\\').replace(/\n/g,'\\n').replace(/,/g,'\\,').replace(/;/g,'\\;');
 const stamp=new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');
 const events=shifts.flatMap(s=>{const end=new Date(s.date+'T'+s.time);end.setMinutes(end.getMinutes()+30);return ['BEGIN:VEVENT','UID:'+s.id+'@en-equipo','DTSTAMP:'+stamp,'DTSTART:'+s.date.replaceAll('-','')+'T'+s.time.replace(':','')+'00','DTEND:'+dateKey(end).replaceAll('-','')+'T'+String(end.getHours()).padStart(2,'0')+String(end.getMinutes()).padStart(2,'0')+'00','SUMMARY:'+esc(s.task+' · '+people.find(p=>p.id===s.member)?.name),'END:VEVENT']});
 const noteEvents=notes.filter(n=>/^\d{4}-\d{2}-\d{2}$/.test(n.date||'')).flatMap(n=>{const end=new Date(n.date+'T12:00:00Z');end.setUTCDate(end.getUTCDate()+1);return ['BEGIN:VEVENT','UID:note-'+n.id+'@en-equipo','DTSTAMP:'+stamp,'DTSTART;VALUE=DATE:'+n.date.replaceAll('-',''),'DTEND;VALUE=DATE:'+end.toISOString().slice(0,10).replaceAll('-',''),'SUMMARY:'+esc((n.sticker||'📝')+' Nota de '+(people.find(p=>p.id===n.member)?.name||'Equipo')),'DESCRIPTION:'+esc(n.body||''),'END:VEVENT']});
 return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//En equipo//Aseo//ES',...events,...noteEvents,'END:VCALENDAR'].map(s=>{let o='',line='';for(const c of s){if(new TextEncoder().encode(line+c).length>73){o+=line+'\r\n';line=' '}line+=c}return o+line}).join('\r\n')+'\r\n'
}
