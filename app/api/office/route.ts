import {env} from '../../../hostinger-db';
import {timingSafeEqual,createHmac} from 'node:crypto';
export const runtime='nodejs';
function validAdminKey(v:unknown){const expected=process.env.ADMIN_SETUP_KEY||'';if(expected.length<24||typeof v!=='string')return false;const a=Buffer.from(v),b=Buffer.from(expected);return a.length===b.length&&timingSafeEqual(a,b)}
import {names,colors,generate,ics} from '../../shared';
export const dynamic='force-dynamic';
const db=()=>env.DB!;
const reply=(d:any,status=200,headers={})=>Response.json(d,{status,headers:{'Cache-Control':'no-store',...headers}});
let receiptsReady:Promise<void>|undefined;
async function ensureReceipts(){
 if(!receiptsReady)receiptsReady=db().prepare('CREATE TABLE IF NOT EXISTS receipts (supply_id VARCHAR(36) PRIMARY KEY, buyer_id VARCHAR(80) NOT NULL, amount DECIMAL(10,2) NOT NULL, mime VARCHAR(24) NOT NULL, image MEDIUMBLOB NOT NULL, created BIGINT NOT NULL, reimbursed TINYINT(1) NOT NULL DEFAULT 0, reimbursed_at BIGINT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4').run().then(()=>{}).catch(e=>{receiptsReady=undefined;throw e});
 await receiptsReady;
}
function imageMime(bytes:Uint8Array){
 if(bytes.length>3&&bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff)return 'image/jpeg';
 if(bytes.length>8&&bytes[0]===0x89&&[...bytes.slice(1,8)].every((v,i)=>v===[0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a][i]))return 'image/png';
 if(bytes.length>12&&String.fromCharCode(...bytes.slice(0,4))==='RIFF'&&String.fromCharCode(...bytes.slice(8,12))==='WEBP')return 'image/webp';
 return null;
}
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
const feedbackId=(vote:any)=>createHmac('sha256',process.env.ADMIN_SETUP_KEY||'en-equipo').update(vote.shiftId+':'+vote.from).digest('hex').slice(0,32);
const pinOK=(p:any)=>typeof p==='string'&&/^\d{6}$/.test(p);
const hex=(a:ArrayBuffer)=>Array.from(new Uint8Array(a),n=>n.toString(16).padStart(2,'0')).join('');
async function hash(s:string){return hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))}
async function ph(pin:string,salt:string){const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(pin),'PBKDF2',false,['deriveBits']);return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:new TextEncoder().encode(salt),iterations:100000},k,256))}
async function getSession(r:Request){const t=r.headers.get('cookie')?.match(/(?:^|;\s*)office_session=([^;]+)/)?.[1];return t?db().prepare('SELECT * FROM sessions WHERE id=? AND user=? AND expires>?').bind(await hash(t),'office',Date.now()).first<any>():null}
async function login(user:string,member:string){const t=crypto.randomUUID()+crypto.randomUUID();await db().prepare('INSERT INTO sessions VALUES(?,?,?,?)').bind(await hash(t),user,member,Date.now()+604800000).run();return reply({ok:true},200,{'Set-Cookie':`office_session=${t}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=604800`})}
async function uploadReceipt(r:Request){
 const length=Number(r.headers.get('content-length')||0);
 if(length>5500000)return reply({error:'La imagen es demasiado grande (máximo 4 MB).'},413);
 const row=await db().prepare('SELECT * FROM office WHERE id=?').bind('main').first<any>();
 if(!row)return reply({error:'Activa la oficina primero.'},400);
 const d=JSON.parse(row.data),session=await getSession(r),me=d.people.find((p:any)=>p.id===session?.member);
 if(!me)return reply({error:'Entra con tu PIN.'},401);
 const form=await r.formData(),id=clean(form.get('supplyId'),36),amount=clean(form.get('amount'),20),file=form.get('ticket');
 if(!d.supplies.some((s:any)=>s.id===id))return reply({error:'Insumo no encontrado.'},404);
 if(!/^\d{1,7}(\.\d{1,2})?$/.test(amount)||Number(amount)<=0)return reply({error:'Escribe el importe del ticket en pesos.'},400);
 if(!(file instanceof File)||!file.size||file.size>4000000)return reply({error:'Adjunta una imagen JPG, PNG o WebP de máximo 4 MB.'},400);
 const bytes=new Uint8Array(await file.arrayBuffer()),mime=imageMime(bytes);
 if(!mime)return reply({error:'El archivo no es una imagen JPG, PNG o WebP válida.'},400);
 await ensureReceipts();
 const prior=await db().prepare('SELECT buyer_id,reimbursed FROM receipts WHERE supply_id=?').bind(id).first<any>();
 if(prior&&(prior.buyer_id!==me.id||prior.reimbursed))return reply({error:'Este ticket ya está registrado por otra persona o fue reembolsado.'},403);
 if(prior){const saved=await db().prepare('UPDATE receipts SET amount=?,mime=?,image=?,created=? WHERE supply_id=? AND buyer_id=? AND reimbursed=0').bind(amount,mime,Buffer.from(bytes),Date.now(),id,me.id).run();if(!saved.meta.changes)return reply({error:'El ticket cambió; vuelve a intentarlo.'},409)}
 else{try{await db().prepare('INSERT INTO receipts (supply_id,buyer_id,amount,mime,image,created) VALUES (?,?,?,?,?,?)').bind(id,me.id,amount,mime,Buffer.from(bytes),Date.now()).run()}catch{return reply({error:'Alguien registró este ticket antes. Actualiza la página.'},409)}}
 return reply({ok:true});
}
const calendarError=(message:string,status:number)=>new Response('<!doctype html><html lang="es"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Tu calendario · En equipo</title><body style="font-family:system-ui;padding:32px;max-width:560px;margin:auto"><h1>Tu calendario</h1><p>'+message+'</p><a href="/" target="_top">Volver a la oficina</a></body></html>',{status,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}});
export async function GET(r:Request){try{const params=new URL(r.url).searchParams;const exporting=params.get('format')==='ics',receipt=params.get('format')==='receipt';const row=await db().prepare('SELECT * FROM office WHERE id=?').bind('main').first<any>();if(!row)return exporting?calendarError('Activa la oficina antes de exportar turnos.',400):reply({configured:false});const d=JSON.parse(row.data);const s=await getSession(r);const me=d.people.find((p:any)=>p.id===s?.member);
if(receipt){
 if(!me)return reply({error:'Entra con tu PIN para ver el ticket.'},401);
 const id=clean(params.get('id'),36);if(!d.supplies.some((s:any)=>s.id===id))return reply({error:'Insumo no encontrado.'},404);
 await ensureReceipts();const stored=await db().prepare('SELECT buyer_id,mime,image FROM receipts WHERE supply_id=?').bind(id).first<any>();
 if(!stored)return reply({error:'Ticket no encontrado.'},404);
 if(me.id!=='joel'&&me.id!==stored.buyer_id)return reply({error:'Solo el comprador y el administrador pueden ver el ticket.'},403);
 return new Response(new Uint8Array(stored.image),{headers:{'Content-Type':stored.mime,'Content-Disposition':'inline; filename="ticket"','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
}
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
if(!me)return reply({configured:true,people:d.people.map(({pin,salt,...p}:any)=>({...p,ready:!!pin})),me:null,admin:false,isOwner:row.owner==='office'});
await ensureReceipts();
const purchaseRows=await db().prepare('SELECT supply_id,buyer_id,amount,created,reimbursed FROM receipts').all<any>();const purchases=new Map(purchaseRows.map((p:any)=>[p.supply_id,p]));
const admin=me.id==='joel'&&row.owner==='office';
const supplies=d.supplies.map((item:any)=>{const receipt:any=purchases.get(item.id);return {...item,receipt:receipt?{buyer:receipt.buyer_id,reimbursed:!!receipt.reimbursed,...((admin||me.id===receipt.buyer_id)?{amount:Number(receipt.amount),created:Number(receipt.created)}:{})}:null}});
const completed=new Set(d.shifts.filter((shift:any)=>shift.done).map((shift:any)=>shift.id));
const ratings=(d.ratings||[]).filter((vote:any)=>completed.has(vote.shiftId));
const scores=d.people.map((p:any)=>({member:p.id,likes:ratings.filter((v:any)=>v.to===p.id&&v.value===1).length,dislikes:ratings.filter((v:any)=>v.to===p.id&&v.value===-1).length}));
const shiftScores=d.shifts.map((shift:any)=>({shiftId:shift.id,likes:ratings.filter((v:any)=>v.shiftId===shift.id&&v.value===1).length,dislikes:ratings.filter((v:any)=>v.shiftId===shift.id&&v.value===-1).length}));
const feedback=ratings.filter((v:any)=>v.to===me.id&&v.comment).map((v:any)=>({id:feedbackId(v),shiftId:v.shiftId,value:v.value,comment:v.comment,created:v.created,shareable:!!v.shareable,published:!!v.published,hearts:(v.hearts||[]).length}));
const myVotes=ratings.filter((v:any)=>v.from===me.id).map(({from,to,...mine}:any)=>mine);
const profiles=ratings.filter((v:any)=>v.value===1&&v.comment&&v.shareable&&v.published).map((v:any)=>({id:feedbackId(v),member:v.to,shiftId:v.shiftId,comment:v.comment,created:v.created,hearts:(v.hearts||[]).length,hearted:(v.hearts||[]).includes(me.id),canHeart:v.to!==me.id&&v.from!==me.id}));
return reply({configured:true,people:d.people.map(({pin,salt,...p}:any)=>({...p,ready:!!pin})),me:me.id,admin,isOwner:row.owner==='office',shifts:d.shifts,notes:d.notes,supplies,scores,shiftScores,feedback,myVotes,profiles})}catch(e){console.error(e);return reply({error:'No pudimos cargar la oficina. Reintenta en un momento.'},503)}}
export async function POST(r:Request){try{
if(!validRequestOrigin(r))return reply({error:'Origen no válido'},403);
if(r.headers.get('content-type')?.startsWith('multipart/form-data'))return await uploadReceipt(r);
const user='office';if(!user)return reply({error:'Entra con tu PIN para usar la oficina.'},401);
const raw=await r.text();if(raw.length>8000)return reply({error:'Solicitud demasiado grande'},413);const b=JSON.parse(raw);const row=await db().prepare('SELECT * FROM office WHERE id=?').bind('main').first<any>();
if(b.action==='setup'){if(!validAdminKey(b.adminKey))return reply({error:'Introduce la clave de instalación configurada en Hostinger.'},403);if(row)return reply({error:'La oficina ya fue configurada.'},409);if(!pinOK(b.pin))return reply({error:'Elige un PIN de seis dígitos.'},400);if(!/^\d{4}-\d{2}-\d{2}$/.test(b.start)||isNaN(Date.parse(b.start)))return reply({error:'Fecha inválida.'},400);const salt=crypto.randomUUID();const people=names.map((name,i)=>({id:i===0?'joel':crypto.randomUUID(),name,color:colors[i],pin:null as string|null,salt:null as string|null,rotationActive:true}));people[0].salt=salt;people[0].pin=await ph(b.pin,salt);const data={people,shifts:b.generate?generate(clean(b.start,10),people,4,b.mode==='weekly'):[],notes:[],supplies:[],ratings:[]};await db().prepare('INSERT INTO office VALUES(?,?,?,0)').bind('main',user,JSON.stringify(data)).run();return login(user,'joel')}
if(!row)return reply({error:'Activa la oficina primero.'},400);const d=JSON.parse(row.data);
if(b.action==='login'){const k=await hash(user+':'+b.member);const a=await db().prepare('SELECT * FROM attempts WHERE id=?').bind(k).first<any>();if(a&&a.count>=5&&a.until>Date.now())return reply({error:'Demasiados intentos. Espera 10 minutos.'},429);await db().prepare('INSERT INTO attempts VALUES(?,1,?) ON DUPLICATE KEY UPDATE count=CASE WHEN attempts.until<? THEN 1 ELSE attempts.count+1 END,`until`=CASE WHEN attempts.until<? THEN VALUES(`until`) ELSE attempts.until END').bind(k,Date.now()+600000,Date.now(),Date.now()).run();const m=d.people.find((p:any)=>p.id===b.member);if(!m?.pin||!pinOK(b.pin)||await ph(b.pin,m.salt)!==m.pin)return reply({error:'PIN incorrecto o aún sin asignar.'},403);await db().prepare('DELETE FROM attempts WHERE id=?').bind(k).run();return login(user,m.id)}
const session=await getSession(r);const me=d.people.find((p:any)=>p.id===session?.member);const admin=me?.id==='joel'&&row.owner===user;
if(b.action==='logout'){if(session)await db().prepare('DELETE FROM sessions WHERE id=?').bind(session.id).run();return reply({ok:true},200,{'Set-Cookie':'office_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0'})}
if(b.action==='recover'){if(!validAdminKey(b.adminKey))return reply({error:'La clave de recuperación no es válida.'},403);if(row.owner!==user)return reply({error:'Solo el creador puede recuperar el PIN.'},403)}else if(!me)return reply({error:'Entra con tu PIN.'},401);
if(['member','pin','rotationMember','shift','rotate','deleteShift','editSupply','toggleSupply','deleteSupply','reimburse'].includes(b.action)&&!admin)return reply({error:'Solo Joel puede realizar este cambio.'},403);
if(['member','pin','recover'].includes(b.action)){if(!pinOK(b.pin))return reply({error:'Usa un PIN de seis dígitos.'},400);let m=b.action==='member'?null:d.people.find((p:any)=>p.id===(b.action==='recover'?'joel':b.member));if(b.action==='member'){if(!clean(b.name,40))return reply({error:'Escribe un nombre.'},400);m={id:crypto.randomUUID(),name:clean(b.name,40),color:colors[d.people.length%6],rotationActive:b.rotationActive===true};d.people.push(m)}if(!m)return reply({error:'Integrante no encontrado.'},404);m.salt=crypto.randomUUID();m.pin=await ph(b.pin,m.salt);await db().prepare('DELETE FROM sessions WHERE member=?').bind(m.id).run()}
else if(b.action==='rotationMember'){
 const member=d.people.find((p:any)=>p.id===b.id);
 if(!member||typeof b.active!=='boolean')return reply({error:'Integrante o estado no válido.'},400);
 if(!b.active&&d.people.filter((p:any)=>p.id!==member.id&&p.rotationActive!==false).length===0)return reply({error:'Debe quedar al menos una persona en la rotación.'},400);
 member.rotationActive=b.active;
}
else if(b.action==='rotate'){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(b.start)||isNaN(Date.parse(b.start)))return reply({error:'Fecha inválida.'},400);
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Tijuana',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const start=b.start<today?today:b.start;const weeks=Math.min(12,Math.max(1,Math.floor(Number(b.weeks)||4)));
 const end=new Date(start+'T12:00:00');end.setDate(end.getDate()+weeks*7);const endKey=end.getFullYear()+'-'+String(end.getMonth()+1).padStart(2,'0')+'-'+String(end.getDate()).padStart(2,'0');
 const old=d.shifts;const kept=old.filter((s:any)=>!b.replace||s.done||s.date<start||s.date>=endKey);
 const list=generate(start,d.people,weeks,false,kept);
 d.shifts=[...kept,...list.map(s=>({...s,id:old.find((o:any)=>o.date===s.date&&!o.done)?.id||s.id}))];
}
else if(b.action==='shift'){if(!/^\d{4}-\d{2}-\d{2}$/.test(b.date)||isNaN(Date.parse(b.date))||!/^([01]\d|2[0-3]):[0-5]\d$/.test(b.time)||!clean(b.task,120)||!d.people.some((p:any)=>p.id===b.member))return reply({error:'Revisa la fecha, hora, tarea e integrante.'},400);const old=d.shifts.find((s:any)=>s.id===b.id);const value={id:old?.id||crypto.randomUUID(),date:b.date,time:b.time,member:b.member,task:clean(b.task,120),done:old?.done||false};if(old){if(old.member!==value.member||old.date!==value.date||old.task!==value.task)d.ratings=(d.ratings||[]).filter((v:any)=>v.shiftId!==old.id);Object.assign(old,value)}else d.shifts.push(value)}
else if(b.action==='deleteShift'){d.shifts=d.shifts.filter((s:any)=>s.id!==b.id);d.ratings=(d.ratings||[]).filter((v:any)=>v.shiftId!==b.id)}
else if(b.action==='complete'){const s=d.shifts.find((s:any)=>s.id===b.id);if(!s||(!admin&&s.member!==me.id))return reply({error:'Solo puedes completar tus turnos.'},403);s.done=!!b.done}
else if(b.action==='rate'){
 const shift=d.shifts.find((s:any)=>s.id===b.id);
 if(!shift||!shift.done)return reply({error:'Solo puedes evaluar un turno completado.'},400);
 if(shift.member===me.id)return reply({error:'No puedes evaluar tu propio turno.'},403);
 if(b.value!==1&&b.value!==-1)return reply({error:'Elige like o dislike.'},400);
 const old=(d.ratings||[]).find((v:any)=>v.shiftId===shift.id&&v.from===me.id);
 const comment=clean(b.comment,300),shareable=b.shareable===true&&b.value===1&&!!comment;
 if(old){if(old.value!==b.value||old.comment!==comment||!!old.shareable!==shareable)Object.assign(old,{published:false,hearts:[]});Object.assign(old,{value:b.value,comment,shareable,created:Date.now()})}
 else(d.ratings??=[]).push({shiftId:shift.id,from:me.id,to:shift.member,value:b.value,comment,shareable,created:Date.now(),published:false,hearts:[]});
}
else if(b.action==='publishFeedback'){
 if(typeof b.public!=='boolean')return reply({error:'Visibilidad no válida.'},400);
 const vote=(d.ratings||[]).find((v:any)=>feedbackId(v)===b.id&&v.to===me.id);
 if(!vote||!d.shifts.some((s:any)=>s.id===vote.shiftId&&s.done))return reply({error:'Comentario no encontrado.'},404);
 if(b.public&&(!vote.comment||vote.value!==1||!vote.shareable))return reply({error:'Solo puedes publicar comentarios positivos autorizados por quien los escribió.'},400);
 vote.published=!!b.public;
}
else if(b.action==='heartFeedback'){
 const vote=(d.ratings||[]).find((v:any)=>feedbackId(v)===b.id&&v.published&&v.shareable&&v.value===1&&v.comment);
 if(!vote||!d.shifts.some((s:any)=>s.id===vote.shiftId&&s.done))return reply({error:'Comentario público no encontrado.'},404);
 if(vote.to===me.id||vote.from===me.id)return reply({error:'Solo otros compañeros pueden dar corazón a este comentario.'},403);
 if(typeof b.hearted!=='boolean')return reply({error:'Reacción no válida.'},400);
 const hearts=new Set<string>(vote.hearts||[]);if(b.hearted)hearts.add(me.id);else hearts.delete(me.id);vote.hearts=[...hearts];
}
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
else if(b.action==='editSupply'){const s=d.supplies.find((s:any)=>s.id===b.id);if(!s)return reply({error:'Insumo no encontrado.'},404);if(!clean(b.name,80))return reply({error:'Escribe el insumo.'},400);Object.assign(s,{name:clean(b.name,80),quantity:clean(b.quantity,40)||'1 unidad',urgent:!!b.urgent})}
else if(b.action==='toggleSupply'){const s=d.supplies.find((s:any)=>s.id===b.id);if(!s)return reply({error:'Insumo no encontrado.'},404);s.done=!!b.done}
else if(b.action==='deleteSupply'){
 if(!d.supplies.some((s:any)=>s.id===b.id))return reply({error:'Insumo no encontrado.'},404);
 await ensureReceipts();const purchase=await db().prepare('SELECT reimbursed FROM receipts WHERE supply_id=?').bind(b.id).first<any>();
 if(purchase&&!purchase.reimbursed)return reply({error:'Marca el reembolso como pagado antes de eliminar este insumo.'},409);
 d.supplies=d.supplies.filter((s:any)=>s.id!==b.id);
}
else if(b.action==='reimburse'){
 if(!d.supplies.some((s:any)=>s.id===b.id))return reply({error:'Insumo no encontrado.'},404);
 await ensureReceipts();const receipt=await db().prepare('SELECT supply_id FROM receipts WHERE supply_id=?').bind(b.id).first<any>();
 if(!receipt)return reply({error:'Todavía no hay ticket para este insumo.'},404);
 await db().prepare('UPDATE receipts SET reimbursed=?,reimbursed_at=? WHERE supply_id=?').bind(b.paid?1:0,b.paid?Date.now():null,b.id).run();
 return reply({ok:true});
}
else return reply({error:'Acción no válida'},400);
const result=await db().prepare('UPDATE office SET data=?,revision=revision+1 WHERE id=? AND revision=?').bind(JSON.stringify(d),'main',row.revision).run();if(!result.meta.changes)return reply({error:'Alguien actualizó la oficina. Reintenta tu cambio.'},409);if(b.action==='deleteSupply'){try{await ensureReceipts();await db().prepare('DELETE FROM receipts WHERE supply_id=?').bind(b.id).run()}catch(e){console.error('No se pudo limpiar el ticket del insumo eliminado',e)}}if(b.action==='recover')return login(user,'joel');return reply({ok:true});
}catch(e){console.error(e);return reply({error:'No se pudo guardar el cambio. Intenta nuevamente.'},500)}}
