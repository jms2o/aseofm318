import {env} from '../../../hostinger-db';
import {timingSafeEqual} from 'node:crypto';
export const runtime='nodejs';
function validAdminKey(v:unknown){const expected=process.env.ADMIN_SETUP_KEY||'';if(expected.length<24||typeof v!=='string')return false;const a=Buffer.from(v),b=Buffer.from(expected);return a.length===b.length&&timingSafeEqual(a,b)}
import {names,colors,generate,ics} from '../../shared';
export const dynamic='force-dynamic';
const db=()=>env.DB!;
const reply=(d:any,status=200,headers={})=>Response.json(d,{status,headers:{'Cache-Control':'no-store',...headers}});
function validRequestOrigin(r:Request){
 const origin=r.headers.get('origin');
 if(!origin||r.headers.get('sec-fetch-site')?.match(/^(cross-site|same-site)$/))return false;
 try{
  const source=new URL(origin);
  if(!['http:','https:'].includes(source.protocol)||source.pathname!=='/'||source.search||source.hash)return false;
  // Next.js may see an internal URL after Hostinger's reverse proxy. Compare the
  // browser origin with the public Host instead of the rewritten Request URL.
  return [r.headers.get('host'),r.headers.get('x-forwarded-host')?.split(',')[0]]
   .filter((host):host is string=>!!host)
   .some(host=>{try{return new URL(source.protocol+'//'+host.trim()).host===source.host}catch{return false}});
 }catch{return false}
}
const clean=(v:any,n=200)=>typeof v==='string'?v.trim().slice(0,n):'';
const pinOK=(p:any)=>typeof p==='string'&&/^\d{6}$/.test(p);
const hex=(a:ArrayBuffer)=>Array.from(new Uint8Array(a),n=>n.toString(16).padStart(2,'0')).join('');
async function hash(s:string){return hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))}
async function ph(pin:string,salt:string){const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(pin),'PBKDF2',false,['deriveBits']);return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:new TextEncoder().encode(salt),iterations:100000},k,256))}
async function getSession(r:Request){const t=r.headers.get('cookie')?.match(/(?:^|;\s*)office_session=([^;]+)/)?.[1];return t?db().prepare('SELECT * FROM sessions WHERE id=? AND user=? AND expires>?').bind(await hash(t),'office',Date.now()).first<any>():null}
async function login(user:string,member:string){const t=crypto.randomUUID()+crypto.randomUUID();await db().prepare('INSERT INTO sessions VALUES(?,?,?,?)').bind(await hash(t),user,member,Date.now()+604800000).run();return reply({ok:true},200,{'Set-Cookie':`office_session=${t}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=604800`})}
const calendarError=(message:string,status:number)=>new Response('<!doctype html><html lang="es"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Tu calendario · En equipo</title><body style="font-family:system-ui;padding:32px;max-width:560px;margin:auto"><h1>Tu calendario</h1><p>'+message+'</p><a href="/" target="_top">Volver a la oficina</a></body></html>',{status,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}});
export async function GET(r:Request){try{const params=new URL(r.url).searchParams;const exporting=params.get('format')==='ics';const row=await db().prepare('SELECT * FROM office WHERE id=?').bind('main').first<any>();if(!row)return exporting?calendarError('Activa la oficina antes de exportar turnos.',400):reply({configured:false});const d=JSON.parse(row.data);const s=await getSession(r);const me=d.people.find((p:any)=>p.id===s?.member);
if(exporting){
 if(!me)return calendarError('Entra con tu PIN en este navegador y vuelve a abrir el turno para exportarlo.',401);
 const scope=params.get('scope');let items:any[]=[],eventNotes:any[]=[];
 if(scope==='turn'){items=d.shifts.filter((s:any)=>s.id===params.get('id'))}
 else if(scope==='note'){eventNotes=d.notes.filter((n:any)=>n.id===params.get('id')&&n.date)}
 else if(scope==='mine'){const from=params.get('from')||new Intl.DateTimeFormat('en-CA',{timeZone:'America/Tijuana',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());if(!/^\d{4}-\d{2}-\d{2}$/.test(from))return calendarError('La fecha de exportación no es válida.',400);items=d.shifts.filter((s:any)=>s.member===me.id&&s.date>=from)}
 else if(scope==='month'){const month=params.get('month')||'';if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))return calendarError('El mes de exportación no es válido.',400);items=d.shifts.filter((s:any)=>s.date.slice(0,7)===month);eventNotes=d.notes.filter((n:any)=>n.date?.slice(0,7)===month)}
 else return calendarError('Selecciona los turnos que quieres exportar desde la oficina.',400);
 if(!items.length&&!eventNotes.length)return calendarError('No hay turnos ni notas para exportar en esta selección.',404);
 return new Response(ics(items,d.people,eventNotes),{headers:{'Content-Type':'text/calendar; charset=utf-8','Content-Disposition':'attachment; filename="en-equipo-calendario.ics"','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
}
return reply({configured:true,people:d.people.map(({pin,salt,...p}:any)=>({...p,ready:!!pin})),me:me?.id||null,admin:me?.id==='joel'&&row.owner==='office',isOwner:row.owner==='office',...(me?{shifts:d.shifts,notes:d.notes,supplies:d.supplies}:{})})}catch{return reply({error:'No pudimos cargar la oficina. Reintenta en un momento.'},503)}}
export async function POST(r:Request){try{
if(!validRequestOrigin(r))return reply({error:'Origen no válido'},403);
const user='office';if(!user)return reply({error:'Entra con tu PIN para usar la oficina.'},401);
const raw=await r.text();if(raw.length>8000)return reply({error:'Solicitud demasiado grande'},413);const b=JSON.parse(raw);const row=await db().prepare('SELECT * FROM office WHERE id=?').bind('main').first<any>();
if(b.action==='setup'){if(!validAdminKey(b.adminKey))return reply({error:'Introduce la clave de instalación configurada en Hostinger.'},403);if(row)return reply({error:'La oficina ya fue configurada.'},409);if(!pinOK(b.pin))return reply({error:'Elige un PIN de seis dígitos.'},400);if(!/^\d{4}-\d{2}-\d{2}$/.test(b.start)||isNaN(Date.parse(b.start)))return reply({error:'Fecha inválida.'},400);const salt=crypto.randomUUID();const people=names.map((name,i)=>({id:i===0?'joel':crypto.randomUUID(),name,color:colors[i],pin:null as string|null,salt:null as string|null}));people[0].salt=salt;people[0].pin=await ph(b.pin,salt);const data={people,shifts:b.generate?generate(clean(b.start,10),people,4,b.mode==='weekly'):[],notes:[],supplies:[]};await db().prepare('INSERT INTO office VALUES(?,?,?,0)').bind('main',user,JSON.stringify(data)).run();return login(user,'joel')}
if(!row)return reply({error:'Activa la oficina primero.'},400);const d=JSON.parse(row.data);
if(b.action==='login'){const k=await hash(user+':'+b.member);const a=await db().prepare('SELECT * FROM attempts WHERE id=?').bind(k).first<any>();if(a&&a.count>=5&&a.until>Date.now())return reply({error:'Demasiados intentos. Espera 10 minutos.'},429);await db().prepare('INSERT INTO attempts VALUES(?,1,?) ON DUPLICATE KEY UPDATE count=CASE WHEN attempts.until<? THEN 1 ELSE attempts.count+1 END,`until`=CASE WHEN attempts.until<? THEN VALUES(`until`) ELSE attempts.until END').bind(k,Date.now()+600000,Date.now(),Date.now()).run();const m=d.people.find((p:any)=>p.id===b.member);if(!m?.pin||!pinOK(b.pin)||await ph(b.pin,m.salt)!==m.pin)return reply({error:'PIN incorrecto o aún sin asignar.'},403);await db().prepare('DELETE FROM attempts WHERE id=?').bind(k).run();return login(user,m.id)}
const session=await getSession(r);const me=d.people.find((p:any)=>p.id===session?.member);const admin=me?.id==='joel'&&row.owner===user;
if(b.action==='logout'){if(session)await db().prepare('DELETE FROM sessions WHERE id=?').bind(session.id).run();return reply({ok:true},200,{'Set-Cookie':'office_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0'})}
if(b.action==='recover'){if(!validAdminKey(b.adminKey))return reply({error:'La clave de recuperación no es válida.'},403);if(row.owner!==user)return reply({error:'Solo el creador puede recuperar el PIN.'},403)}else if(!me)return reply({error:'Entra con tu PIN.'},401);
if(['member','pin','shift','rotate','deleteShift'].includes(b.action)&&!admin)return reply({error:'Solo Joel puede administrar el equipo y los turnos.'},403);
if(['member','pin','recover'].includes(b.action)){if(!pinOK(b.pin))return reply({error:'Usa un PIN de seis dígitos.'},400);let m=b.action==='member'?null:d.people.find((p:any)=>p.id===(b.action==='recover'?'joel':b.member));if(b.action==='member'){if(!clean(b.name,40))return reply({error:'Escribe un nombre.'},400);m={id:crypto.randomUUID(),name:clean(b.name,40),color:colors[d.people.length%6]};d.people.push(m)}if(!m)return reply({error:'Integrante no encontrado.'},404);m.salt=crypto.randomUUID();m.pin=await ph(b.pin,m.salt);await db().prepare('DELETE FROM sessions WHERE member=?').bind(m.id).run()}
else if(b.action==='rotate'){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(b.start)||isNaN(Date.parse(b.start)))return reply({error:'Fecha inválida.'},400);
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Tijuana',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const start=b.start<today?today:b.start;const weeks=Math.min(12,Math.max(1,Math.floor(Number(b.weeks)||4)));
 const end=new Date(start+'T12:00:00');end.setDate(end.getDate()+weeks*7);const endKey=end.getFullYear()+'-'+String(end.getMonth()+1).padStart(2,'0')+'-'+String(end.getDate()).padStart(2,'0');
 const old=d.shifts;const kept=old.filter((s:any)=>!b.replace||s.done||s.date<start||s.date>=endKey);
 const list=generate(start,d.people,weeks,false,kept);
 d.shifts=[...kept,...list.map(s=>({...s,id:old.find((o:any)=>o.date===s.date&&!o.done)?.id||s.id}))];
}
else if(b.action==='shift'){if(!/^\d{4}-\d{2}-\d{2}$/.test(b.date)||isNaN(Date.parse(b.date))||!/^([01]\d|2[0-3]):[0-5]\d$/.test(b.time)||!clean(b.task,120)||!d.people.some((p:any)=>p.id===b.member))return reply({error:'Revisa la fecha, hora, tarea e integrante.'},400);const old=d.shifts.find((s:any)=>s.id===b.id);const value={id:old?.id||crypto.randomUUID(),date:b.date,time:b.time,member:b.member,task:clean(b.task,120),done:old?.done||false};if(old)Object.assign(old,value);else d.shifts.push(value)}
else if(b.action==='deleteShift')d.shifts=d.shifts.filter((s:any)=>s.id!==b.id);
else if(b.action==='complete'){const s=d.shifts.find((s:any)=>s.id===b.id);if(!s||(!admin&&s.member!==me.id))return reply({error:'Solo puedes completar tus turnos.'},403);s.done=!!b.done}
else if(b.action==='note'){
 const body=clean(b.body,400),date=clean(b.date,10);
 if(!body)return reply({error:'Escribe tu mensaje.'},400);
 if(date&&(!/^\d{4}-\d{2}-\d{2}$/.test(date)||Number.isNaN(Date.parse(date))||new Date(date+'T00:00:00Z').toISOString().slice(0,10)!==date))return reply({error:'Elige una fecha válida para la nota.'},400);
 const existing=b.id?d.notes.find((n:any)=>n.id===b.id):null;
 if(b.id&&(!existing||(!admin&&existing.member!==me.id)))return reply({error:'Solo puedes editar tus notas.'},403);
 const fields={body,date:date||null,sticker:['✨','🧡','🙌','🧹','☕','🌿','💡','🎉'].includes(b.sticker)?b.sticker:'✨',color:['yellow','peach','lilac','green'].includes(b.color)?b.color:'yellow'};
 if(existing)Object.assign(existing,fields);else d.notes.unshift({id:crypto.randomUUID(),member:me.id,...fields,created:Date.now()});
}
else if(b.action==='deleteNote')d.notes=d.notes.filter((n:any)=>n.id!==b.id||(!admin&&n.member!==me.id));
else if(b.action==='supply'){if(!clean(b.name,80))return reply({error:'Escribe el insumo.'},400);d.supplies.unshift({id:crypto.randomUUID(),member:me.id,name:clean(b.name,80),quantity:clean(b.quantity,40)||'1 unidad',urgent:!!b.urgent,done:false})}
else if(b.action==='toggleSupply'){const s=d.supplies.find((s:any)=>s.id===b.id);if(s)s.done=!!b.done}
else if(b.action==='deleteSupply')d.supplies=d.supplies.filter((s:any)=>s.id!==b.id||(!admin&&s.member!==me.id));
else return reply({error:'Acción no válida'},400);
const result=await db().prepare('UPDATE office SET data=?,revision=revision+1 WHERE id=? AND revision=?').bind(JSON.stringify(d),'main',row.revision).run();if(!result.meta.changes)return reply({error:'Alguien actualizó la oficina. Reintenta tu cambio.'},409);if(b.action==='recover')return login(user,'joel');return reply({ok:true});
}catch(e){console.error(e);return reply({error:'No se pudo guardar el cambio. Intenta nuevamente.'},500)}}
