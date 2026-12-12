(function(){
'use strict';

/* ---------- utilidades ---------- */
const $=(s,r=document)=>r.querySelector(s);
const $$=(s,r=document)=>Array.from(r.querySelectorAll(s));
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>Math.random().toString(36).slice(2,9)+Date.now().toString(36).slice(-5);
const pad=(n,l=2)=>String(n).padStart(l,'0');
const localISO=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const fmtDT=s=>{if(!s)return'';const m=String(s).match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/);if(!m)return String(s);return `${m[3]}/${m[2]}/${m[1]}`+(m[4]?` ${m[4]}:${m[5]}`:'');};
const getP=(o,p)=>p.split('.').reduce((a,k)=>a==null?undefined:a[k],o);
const setP=(o,p,v)=>{const ks=p.split('.');const last=ks.pop();ks.reduce((a,k)=>(a[k]=a[k]||{}),o)[last]=v;};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const hexRGB=h=>[parseInt(h.slice(1,3),16),parseInt(h.slice(3,5),16),parseInt(h.slice(5,7),16)];

/* ---------- catálogos ---------- */
const SEV=[
  {k:'Crítica',c:'#C62828',d:'El equipo no debe operar hasta ser atendido'},
  {k:'Alta',c:'#E65100',d:'Atender antes del próximo servicio'},
  {k:'Media',c:'#B7791F',d:'Programar en el próximo mantenimiento'},
  {k:'Baja',c:'#2E7D32',d:'Seguimiento u observación'}];
const SEVK={};SEV.forEach((s,i)=>SEVK[s.k]=Object.assign({i},s));
const EST=[{k:'Operativo',c:'#2E7D32'},{k:'Operativo con restricción',c:'#B7791F'},{k:'Fuera de servicio',c:'#C62828'}];
const ESTK={};EST.forEach(s=>ESTK[s.k]=s);
const LISTS={
  ORIGENES:['Inspección pre-operacional','Salida de base','Ingreso a base','En ruta / durante el servicio','Reporte del conductor','Inspección programada','Otro'],
  TIPOS:['Tractocamión (cabezote)','Tractocamión + remolque','Remolque / trailer','Modular','Camioneta','Grúa / equipo de izaje','Otro'],
  SISTEMAS:['Motor','Sistema de enfriamiento','Lubricación / fugas','Transmisión / embrague','Diferencial / ejes','Frenos','Sistema de aire','Suspensión','Dirección','Llantas y rines','Sistema eléctrico','Luces y señalización','Quinta rueda / acople','Sistema hidráulico','Chasis / estructura','Cabina / carrocería','Plataforma del remolque','Accesorios y herramientas','GPS / dispositivos','Documentación','Otro'],
  ACCIONES:['Diagnóstico','Revisión','Reparación','Cambio de componente','Ajuste / calibración','Lubricación / recarga de fluidos','Seguimiento']
};
const I={
  up:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M18 15l-6-6-6 6"/></svg>',
  down:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>',
  trash:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6"/></svg>',
  cam:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>'
};

/* ---------- almacenamiento (IndexedDB con respaldo en localStorage) ---------- */
const DB={
  _db:null,
  open(){
    if(this._db)return Promise.resolve(this._db);
    return new Promise((res,rej)=>{
      try{
        const r=indexedDB.open('boom_inspector',1);
        r.onupgradeneeded=()=>r.result.createObjectStore('kv');
        r.onsuccess=()=>{this._db=r.result;res(r.result);};
        r.onerror=()=>rej(r.error);
      }catch(e){rej(e);}
    });
  },
  async get(k){
    try{
      const db=await this.open();
      return await new Promise((res,rej)=>{const q=db.transaction('kv').objectStore('kv').get(k);q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error);});
    }catch(e){
      try{const v=localStorage.getItem('bin_'+k);return v?JSON.parse(v):undefined;}catch(_){return undefined;}
    }
  },
  async set(k,v){
    try{
      const db=await this.open();
      await new Promise((res,rej)=>{const tx=db.transaction('kv','readwrite');tx.objectStore('kv').put(v,k);tx.oncomplete=()=>res();tx.onerror=()=>rej(tx.error);tx.onabort=()=>rej(tx.error);});
      return true;
    }catch(e){
      try{localStorage.setItem('bin_'+k,JSON.stringify(v));return true;}catch(_){return false;}
    }
  }
};

/* ---------- estado ---------- */
/* Logo BOOM (versión blanca para fondo negro) fijo por defecto */
const DEFAULT_LOGO={src:'data:image/png;base64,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',w:420,h:151,plate:false};
let state=null, logo=DEFAULT_LOGO, prefs={}, lastNovId=null;
const urlCache=new Map();

function newNov(){return {id:uid(),sistema:'',componente:'',severidad:'',accion:'',descripcion:'',unidad:'',fotos:[]};}
function blank(p){
  p=p||{};
  return {v:1,rid:uid()+uid(),estado:'Borrador',emitido:'',numero:'',fecha:localISO(new Date()),origen:'',fechaReq:'',
    elabNombre:p.elabNombre||'',elabCargo:p.elabCargo||'',
    areaEmisora:'Área de operaciones y proyectos',areaDestino:'Área de Mantenimiento',
    estadoEquipo:'',
    equipo:{tipo:'',interno:'',placa:'',remolque:'',marca:'',conductor:'',ubicacion:'Base Malambo'},
    novedades:[newNov()],observaciones:'',recNombre:'',recCargo:'',inventario:invBlank()};
}
function normalize(d){
  const b=blank();
  const o=Object.assign({},b,d||{});
  o.equipo=Object.assign({},b.equipo,(d&&d.equipo)||{});
  o.novedades=((d&&d.novedades)||[]).map(n=>{
    const x=Object.assign(newNov(),n||{});
    x.fotos=(x.fotos||[]).filter(f=>f&&(f.src||f.asset)).map(f=>{const o={id:f.id||uid(),w:+f.w||800,h:+f.h||600,caption:f.caption||''};if(f.src)o.src=f.src;if(f.asset)o.asset=String(f.asset);if(f.orig&&Array.isArray(f.marks)&&f.marks.length){o.orig=f.orig;o.marks=f.marks;}return o;});
    return x;
  });
  if(!o.novedades.length)o.novedades=[newNov()];
  o.inventario=invNorm(d&&d.inventario);
  if(!o.rid||typeof o.rid!=='string')o.rid=uid()+uid();
  if(o.estado!=='Emitido')o.estado='Borrador';
  Object.keys(b).forEach(k=>{if(typeof b[k]==='string'&&typeof o[k]!=='string')o[k]=o[k]==null?'':String(o[k]);});
  return o;
}
const hasContent=n=>!!(n.sistema||n.componente.trim()||n.descripcion.trim()||n.fotos.length||n.severidad||n.accion);
const reportNovs=d=>d.novedades.filter(hasContent);
function prioridad(d){let best=null;reportNovs(d).forEach(n=>{const s=SEVK[n.severidad];if(s&&(!best||s.i<best.i))best=s;});return best;}
const findNov=id=>state.novedades.find(n=>n.id===id);
const ident=e=>e.placa||e.interno||e.remolque||'';
/* ---------- Inventario de herramientas y amarres (control de salidas e ingresos) ---------- */
const INV_FIJOS=['Cadenas','Ratches','Eslingas','Ganchos','Malacates','Tensor de cadena'];
const invQ=v=>{const n=Math.round(+v);return isFinite(n)&&n>0?Math.min(n,9999):0;};
const invNt=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/\s+/g,' ').trim();
function invBlank(){return {items:INV_FIJOS.map(n=>({id:uid(),nombre:n,cant:0,fijo:true})),nota:''};}
function invNorm(v){
  if(!v||typeof v!=='object')return invBlank();
  const its=Array.isArray(v.items)?v.items.filter(x=>x&&typeof x==='object'):[];
  const fijos=new Set(INV_FIJOS.map(invNt));
  const out=INV_FIJOS.map(n=>{const x=its.find(y=>invNt(y.nombre)===invNt(n));return {id:(x&&x.id)||uid(),nombre:n,cant:invQ(x&&x.cant),fijo:true};});
  its.forEach(x=>{if(fijos.has(invNt(x.nombre)))return;out.push({id:x.id||uid(),nombre:String(x.nombre||'').slice(0,60),cant:invQ(x.cant),fijo:false});});
  return {items:out,nota:String(v.nota||'').slice(0,300)};
}
const invItems=inv=>((inv&&inv.items)||[]).filter(x=>String(x.nombre||'').trim()&&x.cant>0);
const invTotal=inv=>invItems(inv).reduce((a,x)=>a+x.cant,0);
const hasInv=d=>!!(d&&d.inventario&&(invItems(d.inventario).length||String(d.inventario.nota||'').trim()));
/* la comparación es por placa del cabezote (o N.º interno si el equipo no tiene placa de cabezote) */
const invKey=e=>String((e&&(e.placa||e.interno))||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
function invPrevious(d,reports){
  if(!d||d.origen!=='Ingreso a base')return null;
  const k=invKey(d.equipo);if(!k)return null;
  const t=String(d.fecha||'');let best=null;
  (reports||[]).forEach(r=>{
    if(!r||r.rid===d.rid||r.origen!=='Salida de base'||invKey(r.equipo)!==k||!hasInv(r))return;
    if(t&&r.fecha&&String(r.fecha)>t)return;
    if(!best||String(r.fecha)>String(best.fecha))best=r;
  });
  return best?{rid:best.rid,numero:best.numero||'',fecha:best.fecha||'',inv:invNorm(best.inventario)}:null;
}
function invCompare(cur,prev){
  const rows=[],at=new Map();
  invItems(prev).forEach(x=>{at.set(invNt(x.nombre),rows.length);rows.push({nombre:x.nombre,sal:x.cant,ing:0});});
  invItems(cur).forEach(x=>{const k=invNt(x.nombre);if(at.has(k))rows[at.get(k)].ing=x.cant;else{at.set(k,rows.length);rows.push({nombre:x.nombre,sal:0,ing:x.cant});}});
  rows.forEach(r=>{r.dif=r.ing-r.sal;});
  return {rows,falt:rows.filter(r=>r.dif<0),sob:rows.filter(r=>r.dif>0),sal:rows.reduce((a,r)=>a+r.sal,0),ing:rows.reduce((a,r)=>a+r.ing,0)};
}
function invVerdict(c){
  if(!c.falt.length&&!c.sob.length)return {cls:'ok',txt:'Ingresa completo'};
  const p=[...c.falt.map(r=>`${r.nombre}: falta${-r.dif===1?'':'n'} ${-r.dif}`),...c.sob.map(r=>`${r.nombre}: ${r.dif} de más`)];
  return {cls:c.falt.length?'bad':'warn',txt:(c.falt.length?'Ingresa incompleto · ':'Ingresa con diferencias · ')+p.join(' · ')};
}
const invDif=d=>d===0?'Completo':(d>0?'+':'')+d;
function invHTML(d,prev){
  if(!hasInv(d))return '';
  const inv=d.inventario,nota=String(inv.nota||'').trim(),tt='Inventario de herramientas y amarres';
  const notaH=nota?`<p class="rp-invn"><b>Nota:</b> ${esc(nota)}</p>`:'';
  if(prev){
    const c=invCompare(inv,prev.inv),v=invVerdict(c),dt=c.ing-c.sal;
    return `<section class="rp-sec"><h2>${tt}<i>Comparado con la salida ${esc(prev.numero)} · ${esc(fmtDT(prev.fecha))}</i></h2>
<div class="rp-invb ${v.cls}">${esc(v.txt)}</div>
<div class="rp-tw"><table class="rp-tbl rp-inv"><thead><tr><th>Elemento</th><th class="c">Salió</th><th class="c">Ingresó</th><th class="c">Diferencia</th></tr></thead><tbody>
${c.rows.map(r=>{const k=r.dif<0?'bad':r.dif>0?'warn':'ok';return `<tr class="${k}"><td class="b">${esc(r.nombre)}</td><td class="c">${r.sal}</td><td class="c">${r.ing}</td><td class="c"><span class="rp-df ${k}">${invDif(r.dif)}</span></td></tr>`;}).join('')}
<tr class="tot"><td class="b">Total</td><td class="c">${c.sal}</td><td class="c">${c.ing}</td><td class="c">${dt?(dt>0?'+':'')+dt:''}</td></tr>
</tbody></table></div>${notaH}</section>`;
  }
  const its=invItems(inv),n=invTotal(inv);
  const sub=[`${n} elemento${n===1?'':'s'}`,d.origen==='Salida de base'?'con los que sale el equipo':d.origen==='Ingreso a base'?'sin salida registrada para comparar':''].filter(Boolean).join(' · ');
  return `<section class="rp-sec"><h2>${tt}<i>${esc(sub)}</i></h2>
${its.length?`<div class="rp-tw"><table class="rp-tbl rp-inv"><thead><tr><th>Elemento</th><th class="c">Cantidad</th></tr></thead><tbody>${its.map(x=>`<tr><td class="b">${esc(x.nombre)}</td><td class="c">${x.cant}</td></tr>`).join('')}</tbody></table></div>`:''}${notaH}</section>`;
}

/* --- formulario del inventario (lo usan el artefacto y la App del Inspector; cada uno define invReports()) --- */
const invPrevFor=d=>{try{return invPrevious(d,invReports());}catch(_){return null;}};
function invSal(prev,nombre){if(!prev)return null;const p=invItems(prev.inv).find(y=>invNt(y.nombre)===invNt(nombre));return p?p.cant:0;}
function invHintHTML(x,prev){
  const sal=invSal(prev,x.nombre);if(sal==null)return '';
  const dif=x.cant-sal,k=dif<0?'bad':dif>0?'warn':'ok';
  return `<small class="${k}">Salió: ${sal}${dif<0?` · falta${-dif===1?'':'n'} ${-dif}`:dif>0?` · ${dif} de más`:' ✓'}</small>`;
}
function invRowHTML(x,prev){
  const sal=invSal(prev,x.nombre),bad=sal!=null&&x.cant<sal;
  const q=`<div class="inv-q"><button type="button" data-inv="-" aria-label="Uno menos">−</button><input type="number" inputmode="numeric" min="0" max="9999" step="1" data-invq value="${x.cant||''}" placeholder="0" aria-label="Cantidad de ${esc(x.nombre||'elemento')}"><button type="button" data-inv="+" aria-label="Uno más">+</button></div>`;
  if(x.fijo)return `<div class="inv-r${bad?' bad':''}" data-iid="${esc(x.id)}"><span class="inv-n">${esc(x.nombre)}<span class="inv-h">${invHintHTML(x,prev)}</span></span>${q}</div>`;
  return `<div class="inv-r cu${bad?' bad':''}" data-iid="${esc(x.id)}"><span class="inv-cn"><input type="text" class="nm" data-invn value="${esc(x.nombre)}" placeholder="Nombre del elemento" maxlength="60"><span class="inv-h">${invHintHTML(x,prev)}</span></span>${q}<button type="button" class="inv-x" data-inv="x" title="Quitar elemento" aria-label="Quitar elemento">${I.trash}</button></div>`;
}
function invHintText(prev){
  if(prev)return `Cantidades con las que <b>ingresa</b> el equipo. Se comparan con la salida ${esc(prev.numero)} del ${esc(fmtDT(prev.fecha))}.`;
  if(state.origen==='Ingreso a base')return invKey(state.equipo)?'Cantidades con las que <b>ingresa</b> el equipo. No hay una salida registrada de este cabezote para comparar.':'Cantidades con las que <b>ingresa</b> el equipo. Escribe la placa del cabezote para compararlas con su última salida.';
  if(state.origen==='Salida de base')return 'Cantidades con las que <b>sale</b> el equipo. Al ingreso se comparan contra esta salida.';
  return 'Cantidades de herramientas y amarres que lleva el equipo.';
}
function renderInv(){
  const box=$('#invList');if(!box||!state)return;
  if(!state.inventario)state.inventario=invBlank();
  const prev=invPrevFor(state);
  box.innerHTML=state.inventario.items.map(x=>invRowHTML(x,prev)).join('');
  const nt=$('#invNota');if(nt&&document.activeElement!==nt)nt.value=state.inventario.nota||'';
  invMeta(prev);
}
function invMeta(prev){
  const n=invTotal(state.inventario);
  const m=$('#invMeta');if(m)m.textContent=n?`${n} elemento${n===1?'':'s'}`:'Sin registrar';
  const h=$('#invHint');if(h)h.innerHTML=invHintText(prev);
}
function renderInvHints(){
  if(!$('#invList')||!state||!state.inventario)return;
  const prev=invPrevFor(state);
  $$('#invList .inv-r').forEach(r=>{
    const x=state.inventario.items.find(i=>i.id===r.dataset.iid);if(!x)return;
    const sal=invSal(prev,x.nombre);r.classList.toggle('bad',sal!=null&&x.cant<sal);
    const h=$('.inv-h',r);if(h)h.innerHTML=invHintHTML(x,prev);
  });
  invMeta(prev);
}
function bindInv(){
  const card=$('#invCard');if(!card)return;
  const item=el=>{const r=el.closest('.inv-r');return r&&state.inventario.items.find(i=>i.id===r.dataset.iid);};
  card.addEventListener('click',e=>{
    if(invReadOnly())return;
    const b=e.target.closest('[data-inv]');
    if(b){
      const x=item(b);if(!x)return;
      if(b.dataset.inv==='x'){state.inventario.items=state.inventario.items.filter(i=>i!==x);renderInv();changed();return;}
      x.cant=invQ(x.cant+(b.dataset.inv==='+'?1:-1));
      const inp=$('[data-invq]',b.closest('.inv-r'));if(inp)inp.value=x.cant||'';
      renderInvHints();changed();return;
    }
    if(e.target.closest('#btnAddInv')){
      const x={id:uid(),nombre:'',cant:0,fijo:false};state.inventario.items.push(x);renderInv();
      const r=$(`#invList .inv-r[data-iid="${x.id}"] [data-invn]`);if(r)r.focus();
    }
  });
  card.addEventListener('input',e=>{
    if(invReadOnly())return;
    const t=e.target;
    if(t.id==='invNota'){state.inventario.nota=t.value.slice(0,300);changed();return;}
    const x=item(t);if(!x)return;
    if(t.hasAttribute('data-invq')){x.cant=invQ(t.value);renderInvHints();changed();}
    else if(t.hasAttribute('data-invn')){x.nombre=t.value.slice(0,60);renderInvHints();changed();}
  });
  card.addEventListener('focusout',e=>{const t=e.target;if(t.hasAttribute&&t.hasAttribute('data-invq')){const x=item(t);if(x)t.value=x.cant||'';}});
}

/* ---------- imágenes ---------- */
function loadImg(src){return new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=()=>rej(new Error('img'));i.src=src;});}
function dataURLtoBlob(d){const i=d.indexOf(',');const mime=(d.slice(0,i).match(/data:([^;]+)/)||[])[1]||'application/octet-stream';const bin=atob(d.slice(i+1));const a=new Uint8Array(bin.length);for(let k=0;k<bin.length;k++)a[k]=bin.charCodeAt(k);return new Blob([a],{type:mime});}
let blobImgOK=null;
async function probeBlobImages(){
  try{
    const u=URL.createObjectURL(dataURLtoBlob('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='));
    try{await Promise.race([loadImg(u),sleep(3000).then(()=>{throw new Error('timeout');})]);blobImgOK=true;}finally{URL.revokeObjectURL(u);}
  }catch(_){blobImgOK=false;}
}
function urlFor(p){
  if(!p.src)return p.asset?'/_blob/'+encodeURIComponent(p.asset):'';
  if(blobImgOK===false)return p.src;
  let u=urlCache.get(p.id);
  if(!u){try{u=URL.createObjectURL(dataURLtoBlob(p.src));}catch(_){u=p.src;}urlCache.set(p.id,u);}
  return u;
}
function dropUrl(id){const u=urlCache.get(id);if(u&&u.startsWith('blob:'))URL.revokeObjectURL(u);urlCache.delete(id);}
function clearUrls(){Array.from(urlCache.keys()).forEach(dropUrl);}
function toPhoto(src,nw,nh){
  const MAX=1600,s=Math.min(1,MAX/Math.max(nw,nh));
  const w=Math.max(1,Math.round(nw*s)),h=Math.max(1,Math.round(nh*s));
  const c=document.createElement('canvas');c.width=w;c.height=h;
  const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,w,h);x.imageSmoothingQuality='high';x.drawImage(src,0,0,w,h);
  return {id:uid(),src:c.toDataURL('image/jpeg',0.82),w,h,caption:''};
}
/* Lectura de imágenes sin depender de URLs blob: (algunos visores y vistas previas las bloquean) */
const readAsDataURL=f=>new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=()=>rej(r.error||new Error('no se pudo leer el archivo'));r.readAsDataURL(f);});
async function decodeImage(blob){
  const errs=[];
  if(window.createImageBitmap){
    for(const opt of [{imageOrientation:'from-image'},undefined]){
      try{const bm=opt?await createImageBitmap(blob,opt):await createImageBitmap(blob);return {d:bm,w:bm.width,h:bm.height,close(){try{bm.close();}catch(_){}}};}
      catch(e){errs.push('bitmap: '+errMsg(e));}
    }
  }
  try{const du=await readAsDataURL(blob);const img=await loadImg(du);return {d:img,w:img.naturalWidth,h:img.naturalHeight,du};}
  catch(e){errs.push('data: '+errMsg(e));}
  try{
    const url=URL.createObjectURL(blob);
    try{const img=await loadImg(url);return {d:img,w:img.naturalWidth,h:img.naturalHeight,close(){URL.revokeObjectURL(url);}};}
    catch(e){URL.revokeObjectURL(url);throw e;}
  }catch(e){errs.push('blob: '+errMsg(e));}
  const er=new Error('no se pudo abrir la imagen');er.detail=errs.join(' · ');throw er;
}
async function rasterize(blob){
  const r=await decodeImage(blob);
  try{return toPhoto(r.d,r.w,r.h);}
  catch(e){                                    // lienzo bloqueado: usar el JPG original
    const du=r.du||await readAsDataURL(blob);
    if(/^data:image\/jpe?g/i.test(du)||/jpe?g/i.test(blob.type||''))return {id:uid(),src:du.replace(/^data:[^;,]*/,'data:image/jpeg'),w:r.w,h:r.h,caption:''};
    throw e;
  }finally{if(r.close)r.close();}
}
/* HEIC / HEIF (iPhone, Samsung): libheif 1.23 (WebAssembly) y, de respaldo, heic2any. Todo local, sin internet. */
const libP={};
function loadScript(src,glob){
  if(window[glob])return Promise.resolve(window[glob]);
  if(!libP[src])libP[src]=new Promise((res,rej)=>{
    const s=document.createElement('script');s.src=src;s.async=true;
    s.onload=()=>window[glob]?res(window[glob]):rej(new Error('no se pudo iniciar '+glob));
    s.onerror=()=>{delete libP[src];s.remove();rej(new Error('componente no disponible; abre la app con conexión una vez'));};
    document.head.appendChild(s);
  });
  return libP[src];
}
let heifMod=null;
function getHeif(){
  if(!heifMod){
    heifMod=loadScript('libheif-bundle.js','libheif').then(factory=>new Promise((res,rej)=>{
      try{
        let m=null,ok=false;
        m=factory({onRuntimeInitialized(){ok=true;if(m)res(m);}});
        if(ok)res(m);
        setTimeout(()=>rej(new Error('el decodificador no respondió')),30000);
      }catch(e){rej(e);}
    }));
    heifMod.catch(()=>{heifMod=null;});
  }
  return heifMod;
}
async function decodeHeif(file){
  const lib=await getHeif();
  const imgs=new lib.HeifDecoder().decode(new Uint8Array(await file.arrayBuffer()));
  if(!imgs||!imgs.length)throw new Error('el archivo no contiene una imagen legible');
  try{
    const im=imgs[0],w=im.get_width(),h=im.get_height();
    const c=document.createElement('canvas');c.width=w;c.height=h;
    const ctx=c.getContext('2d'),data=ctx.createImageData(w,h);
    await new Promise((res,rej)=>im.display(data,r=>r?res():rej(new Error('no se pudo decodificar la imagen'))));
    ctx.putImageData(data,0,0);
    return c;
  }finally{imgs.forEach(i=>{try{i.free();}catch(_){}});}
}
async function isHeic(file){
  if(/\.(heic|heif|hif)$/i.test(file.name||'')||/image\/hei[cf]/i.test(file.type||''))return true;
  try{const b=new Uint8Array(await file.slice(0,40).arrayBuffer());return /ftyp(heic|heix|hevc|hevx|heim|heis|mif1|msf1|mif2|avci)/.test(String.fromCharCode.apply(null,b));}catch(_){return false;}
}
const errMsg=e=>!e?'error desconocido':(e.message||(typeof e==='object'?JSON.stringify(e):String(e)));
async function processImage(file,label){
  if(await isHeic(file)){
    try{return await rasterize(file);}catch(_){}               // Safari lo abre directo
    busy(label?`Convirtiendo foto HEIC ${label}…`:'Convirtiendo foto HEIC…');await sleep(30);
    let e1;
    try{const c=await decodeHeif(file);const p=toPhoto(c,c.width,c.height);c.width=c.height=1;return p;}
    catch(e){e1=e;console.warn('libheif:',e);}
    try{
      const h2a=await loadScript('heic2any.min.js','heic2any');
      let out=await h2a({blob:file,toType:'image/jpeg',quality:0.92});if(Array.isArray(out))out=out[0];
      return await rasterize(out);
    }catch(e2){console.warn('heic2any:',e2);throw new Error('foto HEIC no compatible ('+errMsg(e1||e2)+')');}
  }
  try{return await rasterize(file);}
  catch(e){const er=new Error('no se pudo abrir la imagen (archivo dañado o formato no compatible)');er.detail=e.detail||errMsg(e);throw er;}
}
/* ---------- reporte HTML (vista previa y exportación) ---------- */
function equipoFields(d){const e=d.equipo;return [['Tipo de equipo',e.tipo],['Placa cabezote',e.placa],['Placa remolque / trailer',e.remolque],['N.º interno',e.interno],['Marca / modelo',e.marca],['Conductor / operador',e.conductor],['Ubicación',e.ubicacion]].filter(f=>f[1]&&String(f[1]).trim());}
function reporteFields(d){return [['Fecha y hora del reporte',fmtDT(d.fecha)],['Origen de la novedad',d.origen],['Fecha requerida de atención',fmtDT(d.fechaReq)],['Elaborado por',[d.elabNombre,d.elabCargo].filter(Boolean).join(' — ')],['Área que reporta',d.areaEmisora],['Dirigido a',d.areaDestino]].filter(f=>f[1]&&String(f[1]).trim());}
const phAR=p=>{const r=(+p.w||4)/(+p.h||3);return Math.min(1.78,Math.max(0.75,r)).toFixed(4);};
function compUnit(d,n){const u=isCombo(d.equipo)?unitOf(d,n):null;return [n.componente,u&&u.combo?unitLabel(u):''].filter(Boolean).join(' · ');}
const chip=s=>`<span class="rp-chip" style="--c:${s.c}">${esc(s.k)}</span>`;
const gridHTML=f=>`<div class="rp-grid">${f.map(x=>`<div class="rp-f"><span>${esc(x[0])}</span><strong>${esc(x[1])}</strong></div>`).join('')}</div>`;

function reportHTML(d,o){
  const L=o.logo,src=o.src,e=d.equipo,novs=reportNovs(d),pr=prioridad(d),est=ESTK[d.estadoEquipo];
  const nf=novs.reduce((a,n)=>a+n.fotos.length,0);
  const id=ident(e)||'—';
  const idSub=[e.placa&&e.remolque?'Remolque '+e.remolque:'',e.tipo].filter(Boolean).join(' · ');
  const logoH=L&&L.src?`<div class="rp-logo${L.plate?' plate':''}"><img src="${L.src}" alt="BOOM"></div>`:`<div class="rp-wm">BOOM<small>Carga extrapesada y extradimensionada</small></div>`;
  const ef=equipoFields(d),rf=reporteFields(d);
  let h=`<article class="rp">
<header class="rp-head">${logoH}
<div class="rp-ttl"><h1>Reporte de novedades de equipo</h1><p>De: ${esc(d.areaEmisora||'—')}<br>Para: <b>${esc(d.areaDestino||'—')}</b></p></div>
<div class="rp-num"><span>Reporte N.º</span><strong>${esc(d.numero||'—')}</strong><em>${esc(fmtDT(d.fecha))}</em></div>
</header>
<div class="rp-body">
<div class="rp-kpis">
<div class="rp-kpi" style="--c:#121212"><span>Equipo</span><strong>${esc(id)}</strong>${idSub?`<em>${esc(idSub)}</em>`:''}</div>
<div class="rp-kpi" style="--c:${est?est.c:'#80807B'}"><span>Estado del equipo</span><strong>${esc(est?est.k:'Sin definir')}</strong></div>
<div class="rp-kpi" style="--c:${pr?pr.c:'#80807B'}"><span>Prioridad</span><strong>${esc(pr?pr.k:'—')}</strong>${pr?`<em>${esc(pr.d)}</em>`:''}</div>
<div class="rp-kpi" style="--c:#FF7900"><span>Novedades</span><strong>${novs.length}</strong><em>${nf} foto${nf===1?'':'s'}</em></div>
</div>`;
  if(ef.length)h+=`<section class="rp-sec"><h2>Identificación del equipo</h2>${gridHTML(ef)}</section>`;
  h+=invHTML(d,o.invPrev||null);
  if(rf.length)h+=`<section class="rp-sec"><h2>Información del reporte</h2>${gridHTML(rf)}</section>`;
  if(novs.length){
    h+=`<section class="rp-sec"><h2>Resumen de novedades<i>${novs.length} novedad${novs.length===1?'':'es'} · ${nf} foto${nf===1?'':'s'}</i></h2>
<div class="rp-tw"><table class="rp-tbl"><thead><tr><th>#</th><th>Sistema</th><th>Componente / ubicación</th><th>Severidad</th><th>Acción solicitada</th><th class="c">Fotos</th></tr></thead><tbody>
${novs.map((n,i)=>{const s=SEVK[n.severidad];return `<tr><td class="n">${i+1}</td><td class="b">${esc(n.sistema||'—')}</td><td>${esc(compUnit(d,n)||'—')}</td><td>${s?chip(s):'—'}</td><td>${esc(n.accion||'—')}</td><td class="c">${n.fotos.length}</td></tr>`;}).join('')}
</tbody></table></div>
<p class="rp-legend"><b>Criterio de severidad:</b> ${SEV.map(s=>`<b style="color:${s.c}">${esc(s.k)}</b> ${esc(s.d.toLowerCase())}`).join(' · ')}.</p></section>
<section class="rp-sec"><h2>Detalle de novedades</h2>
${novs.map((n,i)=>{const s=SEVK[n.severidad];return `<section class="rp-nov">
<header class="rp-nov-h"><div class="rp-nov-n">${i+1}</div><div class="rp-nov-t"><strong>${esc(n.sistema||'Novedad')}</strong>${compUnit(d,n)?`<span>${esc(compUnit(d,n))}</span>`:''}</div>${s?chip(s):''}</header>
<div class="rp-nov-b">
${n.accion?`<div class="rp-meta"><div><span>Acción solicitada</span>${esc(n.accion)}</div></div>`:''}
${n.descripcion.trim()?`<span class="rp-lbl">Descripción</span><p class="rp-desc">${esc(n.descripcion.trim())}</p>`:''}
${n.fotos.length?`<div class="rp-photos">${n.fotos.map((p,j)=>`<figure class="rp-ph"><div style="aspect-ratio:${phAR(p)}"><img src="${src(p)}" data-pid="${esc(p.id)}" alt="Foto ${i+1}.${j+1}"></div><figcaption><b>Foto ${i+1}.${j+1}</b>${esc(p.caption)}</figcaption></figure>`).join('')}</div>`:''}
</div></section>`;}).join('')}
</section>`;
  }else{
    h+=`<section class="rp-sec"><h2>Novedades</h2><p class="rp-empty">Aún no hay novedades registradas.</p></section>`;
  }
  if(d.observaciones.trim())h+=`<section class="rp-sec"><h2>Observaciones generales</h2><p class="rp-obs">${esc(d.observaciones.trim())}</p></section>`;
  h+=`<div class="rp-sign">
<div class="rp-sg"><span>Reportado por</span><div><strong>${esc(d.elabNombre||'Nombre:')}</strong><em>${esc([d.elabCargo,d.areaEmisora].filter(Boolean).join(' · ')||'Cargo:')}</em></div></div>
<div class="rp-sg"><span>Recibido por — ${esc(d.areaDestino||'Área de Mantenimiento')}</span><div><strong>${esc(d.recNombre||'Nombre:')}</strong><em>${esc(d.recCargo||'Cargo:')} · Fecha de recibido: ____/____/______</em></div></div>
</div></div>
<footer class="rp-foot"><div><b>BOOM</b> · Carga extrapesada y extradimensionada · ${esc(d.areaEmisora)}</div><div>Reporte ${esc(d.numero||'—')} · ${esc(fmtDT(d.fecha))}</div></footer>
</article>`;
  return h;
}

/* ---------- PDF (jsPDF, A4, texto vectorial) ---------- */
const WIN_EXTRA='€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ';
function pdfSafe(s){
  s=String(s==null?'':s).normalize('NFC').replace(/\r\n?/g,'\n').replace(/\t/g,'  ')
    .replace(/[→⇒➔➜⟶]/g,'->').replace(/←/g,'<-').replace(/≥/g,'>=').replace(/≤/g,'<=').replace(/[✓✔]/g,'OK').replace(/[​-‍﻿️]/g,'');
  let o='';
  for(const ch of s){
    const c=ch.codePointAt(0);
    if(c===10||(c>=32&&c<127)||(c>=160&&c<=255)||WIN_EXTRA.indexOf(ch)>=0){o+=ch;continue;}
    const base=ch.normalize('NFD').replace(/[̀-ͯ]/g,'');
    if(base&&/^[\x20-\x7E]+$/.test(base)){o+=base;continue;}
    if(c>=0x1F000||(c>=0x2600&&c<=0x27BF))continue;
    o+='?';
  }
  return o;
}
function buildPDF(d,L,prev){
  const doc=new window.jspdf.jsPDF({unit:'mm',format:'a4',compress:true});
  doc.setProperties({title:`Reporte de novedades ${pdfSafe(d.numero)}`,subject:'Reporte de novedades de equipo',author:pdfSafe(d.elabNombre||'BOOM'),creator:'BOOM · Área de operaciones y proyectos'});
  const W=210,H=297,M=14,CW=W-2*M,BOT=H-17;
  const K=[18,18,18],O=[255,121,0],G1=[245,245,243],G2=[226,226,222],G3=[128,128,123],TX=[27,27,27],WH=[255,255,255];
  const F=c=>doc.setFillColor(c[0],c[1],c[2]),D=c=>doc.setDrawColor(c[0],c[1],c[2]),TC=c=>doc.setTextColor(c[0],c[1],c[2]);
  const FT=(st,sz)=>{doc.setFont('helvetica',st);doc.setFontSize(sz);};
  const T=pdfSafe;
  const e=d.equipo,novs=reportNovs(d),pr=prioridad(d),est=ESTK[d.estadoEquipo];
  const nf=novs.reduce((a,n)=>a+n.fotos.length,0);
  const id=T(ident(e)||'—');
  let y=0;

  function poly(pts){const s=[];for(let i=1;i<pts.length;i++)s.push([pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]]);doc.lines(s,pts[0][0],pts[0][1],[1,1],'F',true);}
  function stripes(y0,h){F(O);doc.rect(0,y0,W,h,'F');F(K);for(let x=-h;x<W+h;x+=6.4)poly([[x,y0],[x+3.2,y0],[x+3.2-h,y0+h],[x-h,y0+h]]);}
  function fit(txt,maxW,start,min,cs){cs=cs||0;let s=start;for(;s>min;s-=0.5){FT('bold',s);if(doc.getTextWidth(txt)+cs*(txt.length-1)<=maxW)break;}FT('bold',s);return s;}
  function logoBox(x,y0,bw,bh,big){
    if(L&&L.src){
      const p=L.plate?2:0,r=Math.min((bw-2*p)/L.w,(bh-2*p)/L.h),w=L.w*r,h=L.h*r;
      if(L.plate){F(WH);doc.roundedRect(x,y0+(bh-h-2*p)/2,w+2*p,h+2*p,1.4,1.4,'F');}
      try{doc.addImage(L.src,'PNG',x+p,y0+(bh-h)/2,w,h,'logo','FAST');}catch(_){}
      return w+2*p;
    }
    TC(WH);FT('bold',big?24:13);const cs=big?1.1:0.6;doc.text('BOOM',x,y0+bh*(big?0.6:0.75),{charSpace:cs});
    let w=doc.getTextWidth('BOOM')+cs*3;
    if(big){TC(O);FT('bold',5.3);const s='CARGA EXTRAPESADA Y EXTRADIMENSIONADA';doc.text(s,x,y0+bh*0.6+4.8,{charSpace:0.12});w=Math.max(w,doc.getTextWidth(s)+0.12*s.length);}
    return w;
  }
  function headFirst(){
    F(K);doc.rect(0,0,W,34,'F');stripes(34,2.6);
    const lw=logoBox(M,7,46,20,true);
    const nbW=48,nbX=W-M-nbW;
    F(O);doc.roundedRect(nbX,7.5,nbW,19,1.5,1.5,'F');
    TC(K);FT('bold',6.3);doc.text('REPORTE N.º',nbX+nbW-3.5,12,{align:'right'});
    const num=T(d.numero||'—');fit(num,nbW-7,13,7.5);doc.text(num,nbX+nbW-3.5,18.6,{align:'right'});
    FT('bold',7.6);doc.text(T(fmtDT(d.fecha)),nbX+nbW-3.5,23.6,{align:'right'});
    const tx=M+Math.max(lw,30)+8,tw=nbX-6-tx;
    TC(WH);const title='REPORTE DE NOVEDADES DE EQUIPO';fit(title,tw,14,8.5,0.25);doc.text(title,tx,15.6,{charSpace:0.25});
    FT('normal',8);TC([181,181,176]);
    doc.text(doc.splitTextToSize(T('De: '+(d.areaEmisora||'—')),tw)[0],tx,21.6);
    doc.text('Para: ',tx,26);const pw=doc.getTextWidth('Para: ');
    TC(O);FT('bold',8);doc.text(doc.splitTextToSize(T(d.areaDestino||'—'),tw-pw)[0],tx+pw,26);
  }
  function headCont(){
    F(K);doc.rect(0,0,W,14,'F');stripes(14,1.8);
    logoBox(M,2.4,30,9.2,false);
    TC(WH);FT('bold',8);doc.text(T(`Reporte de novedades  ·  ${d.numero||'—'}  ·  ${ident(e)||'—'}`),W-M,8.6,{align:'right'});
    y=23;
  }
  function ensure(h){if(y+h>BOT){doc.addPage();headCont();return true;}return false;}
  function chipAt(s,x,yt){FT('bold',6.4);const tx=s.k.toUpperCase(),w=doc.getTextWidth(tx)+5;F(hexRGB(s.c));doc.roundedRect(x,yt,w,4.4,2.2,2.2,'F');TC(WH);doc.text(tx,x+2.5,yt+3.05);return w;}
  const chipW=s=>{FT('bold',6.4);return doc.getTextWidth(s.k.toUpperCase())+5;};
  function sec(title,right,keep){
    ensure(12+(keep||0));y+=6.8;
    F(O);doc.rect(M,y-3.7,1.4,4.6,'F');
    TC(K);FT('bold',9.5);doc.text(T(title).toUpperCase(),M+3.8,y,{charSpace:0.3});
    if(right){TC(G3);FT('normal',7.5);doc.text(T(right),W-M,y,{align:'right'});}
    y+=3.6;
  }
  function kpis(){
    const tiles=[
      {l:'EQUIPO',v:ident(e)||'—',s:[e.placa&&e.remolque?'Remolque '+e.remolque:'',e.tipo].filter(Boolean).join(' · '),c:K},
      {l:'ESTADO DEL EQUIPO',v:est?est.k:'Sin definir',c:est?hexRGB(est.c):G3},
      {l:'PRIORIDAD',v:pr?pr.k:'—',s:pr?pr.d:'',c:pr?hexRGB(pr.c):G3},
      {l:'NOVEDADES',v:String(novs.length),s:`${nf} foto${nf===1?'':'s'}`,c:O}];
    const ws=[1.15,1.2,1.05,0.75],tot=ws.reduce((a,b)=>a+b,0),gap=3.5,av=CW-gap*3,h=21;let x=M;
    tiles.forEach((t,i)=>{
      const w=av*ws[i]/tot;
      D(G2);doc.setLineWidth(0.25);doc.rect(x,y,w,h,'S');F(t.c);doc.rect(x,y,1.4,h,'F');
      TC(G3);FT('bold',5.9);doc.text(t.l,x+4.2,y+5,{charSpace:0.2});
      TC(t.c);FT('bold',11);let ln=doc.splitTextToSize(T(t.v),w-6.5);
      if(ln.length>1){FT('bold',8.8);ln=doc.splitTextToSize(T(t.v),w-6.5).slice(0,2);}
      doc.text(ln,x+4.2,y+10.6,{lineHeightFactor:1.15});
      if(t.s&&ln.length<2){TC(G3);FT('normal',6.4);doc.text(doc.splitTextToSize(T(t.s),w-6.5).slice(0,2),x+4.2,y+15.2,{lineHeightFactor:1.2});}
      x+=w+gap;
    });
    y+=h+1;
  }
  function grid(fields,cols){
    cols=cols||3;if(!fields.length)return;
    const cw=CW/cols,px=3.2;
    for(let r=0;r<fields.length;r+=cols){
      const row=fields.slice(r,r+cols);FT('bold',8.6);
      const vl=row.map(f=>doc.splitTextToSize(T(f[1]),cw-2*px));
      const rh=6+Math.max.apply(null,vl.map(l=>l.length))*3.7+1.8;
      ensure(rh);
      F(G1);D(G2);doc.setLineWidth(0.25);doc.rect(M,y,CW,rh,'FD');
      row.forEach((f,i)=>{
        const x=M+i*cw;
        if(i>0)doc.line(x,y,x,y+rh);
        TC(G3);FT('bold',5.8);doc.text(T(f[0]).toUpperCase(),x+px,y+4.3,{charSpace:0.15});
        TC(TX);FT('bold',8.6);doc.text(vl[i],x+px,y+8.5,{lineHeightFactor:1.22});
      });
      y+=rh;
    }
    y+=1;
  }
  function summary(){
    const cols=[{h:'#',w:8},{h:'SISTEMA',w:36},{h:'COMPONENTE / UBICACIÓN',w:0},{h:'SEVERIDAD',w:22},{h:'ACCIÓN SOLICITADA',w:36},{h:'FOTOS',w:13,c:1}];
    cols[2].w=CW-cols.reduce((a,c)=>a+c.w,0);
    const header=()=>{F(K);doc.rect(M,y,CW,7,'F');TC(WH);FT('bold',6.2);let x=M;cols.forEach(c=>{doc.text(c.h,c.c?x+c.w/2:x+2.5,y+4.6,{align:c.c?'center':'left'});x+=c.w;});y+=7;};
    ensure(16);header();
    novs.forEach((n,i)=>{
      FT('bold',8);const sis=doc.splitTextToSize(T(n.sistema||'—'),cols[1].w-5);
      FT('normal',8);const com=doc.splitTextToSize(T(compUnit(d,n)||'—'),cols[2].w-5),acc=doc.splitTextToSize(T(n.accion||'—'),cols[4].w-5);
      const nl=Math.max(sis.length,com.length,acc.length),rh=nl*3.53+3.8;
      if(ensure(rh))header();
      if(i%2===1){F([250,250,248]);doc.rect(M,y,CW,rh,'F');}
      D(G2);doc.setLineWidth(0.2);doc.line(M,y+rh,M+CW,y+rh);
      let x=M;const by=y+5;
      TC(O);FT('bold',8.5);doc.text(String(i+1),x+2.5,by);x+=cols[0].w;
      TC(TX);FT('bold',8);doc.text(sis,x+2.5,by,{lineHeightFactor:1.25});x+=cols[1].w;
      FT('normal',8);doc.text(com,x+2.5,by,{lineHeightFactor:1.25});x+=cols[2].w;
      const s=SEVK[n.severidad];if(s)chipAt(s,x+2.5,y+1.9);else{TC(G3);FT('normal',8);doc.text('—',x+2.5,by);}x+=cols[3].w;
      TC(TX);FT('normal',8);doc.text(acc,x+2.5,by,{lineHeightFactor:1.25});x+=cols[4].w;
      doc.text(String(n.fotos.length),x+cols[5].w/2,by,{align:'center'});
      y+=rh;
    });
    y+=4;FT('normal',6.6);TC(G3);
    const leg=T('Criterio de severidad — '+SEV.map(s=>`${s.k}: ${s.d.toLowerCase()}`).join('  ·  ')+'.');
    const ll=doc.splitTextToSize(leg,CW);ensure(ll.length*3+1);FT('normal',6.6);TC(G3);doc.text(ll,M,y,{lineHeightFactor:1.3});y+=ll.length*3+1;
  }
  function novedad(n,i){
    const s=SEVK[n.severidad];
    ensure(11+16);
    F(G1);D(G2);doc.setLineWidth(0.25);doc.rect(M,y,CW,11,'FD');
    F(K);doc.circle(M+6.2,y+5.5,3.6,'F');TC(O);FT('bold',9);doc.text(String(i+1),M+6.2,y+6.75,{align:'center'});
    let cw=0;if(s){cw=chipW(s);chipAt(s,W-M-3-cw,y+3.3);}
    const tx=M+12.5,tw=CW-12.5-cw-6;
    const cu=compUnit(d,n);
    TC(K);FT('bold',10);doc.text(doc.splitTextToSize(T(n.sistema||'Novedad'),tw)[0],tx,cu?y+4.9:y+6.8);
    if(cu){TC(G3);FT('normal',7.6);doc.text(doc.splitTextToSize(T(cu),tw)[0],tx,y+8.8);}
    y+=11+5;
    const bx=M+3.5,bw=CW-7;
    if(n.accion){
      TC(G3);FT('bold',6.2);const lb='ACCIÓN SOLICITADA';doc.text(lb,bx,y,{charSpace:0.15});
      const lw=doc.getTextWidth(lb)+0.15*lb.length+3;TC(TX);FT('bold',8.6);doc.text(T(n.accion),bx+lw,y);y+=5.5;
    }
    if(n.descripcion.trim()){
      ensure(9);TC(G3);FT('bold',6.2);doc.text('DESCRIPCIÓN',bx,y,{charSpace:0.15});y+=1.6;
      FT('normal',9);const lines=doc.splitTextToSize(T(n.descripcion.trim()),bw-4);const LH=4.25;
      lines.forEach(ln=>{
        ensure(LH);
        D([255,201,153]);doc.setLineWidth(0.6);doc.line(bx+0.3,y,bx+0.3,y+LH);
        TC(TX);FT('normal',9);doc.text(ln,bx+3.5,y+3.15);y+=LH;
      });
      y+=1.5;
    }
    if(n.fotos.length){
      y+=2.5;const gap=5,pw=(bw-gap)/2,MAXH=110;
      for(let j=0;j<n.fotos.length;j+=2){
        const pair=n.fotos.slice(j,j+2);
        const dims=pair.map(p=>{const r=Math.min(pw/p.w,MAXH/p.h);return {w:p.w*r,h:p.h*r};});
        FT('normal',7.4);const caps=pair.map(p=>p.caption?doc.splitTextToSize(T(p.caption),pw).slice(0,3):[]);
        const capH=k=>(caps[k].length?7.6+(caps[k].length-1)*3.15:4.4)+5;
        const rowOf=()=>Math.max.apply(null,pair.map((_,k)=>dims[k].h+capH(k)));
        let rowH=rowOf();
        if(y+rowH>BOT){
          const mc=Math.max.apply(null,pair.map((_,k)=>capH(k))),ih=Math.max.apply(null,dims.map(x=>x.h)),av=BOT-y-mc;
          if(av>=55&&av<ih){const sc=av/ih;dims.forEach(x=>{x.w*=sc;x.h*=sc;});rowH=rowOf();}
        }
        ensure(rowH);
        pair.forEach((p,k)=>{
          const x=bx+k*(pw+gap),dm=dims[k];
          try{doc.addImage(p.src,'JPEG',x,y,dm.w,dm.h,'f_'+p.id);}catch(_){F([239,239,236]);doc.rect(x,y,dm.w,dm.h,'F');}
          D(G2);doc.setLineWidth(0.2);doc.rect(x,y,dm.w,dm.h,'S');
          TC(K);FT('bold',6.6);doc.text(`FOTO ${i+1}.${j+k+1}`,x,y+dm.h+4.3,{charSpace:0.15});
          if(caps[k].length){TC([85,85,80]);FT('normal',7.4);doc.text(doc.splitTextToSize(T(p.caption),dm.w>40?dm.w:pw).slice(0,3),x,y+dm.h+7.7,{lineHeightFactor:1.2});}
        });
        y+=rowH;
      }
    }
    y+=4;
  }
  function obs(){
    const txt=d.observaciones.trim();if(!txt)return;
    FT('normal',9);const lines=doc.splitTextToSize(T(txt),CW-12),LH=4.25,BG=[255,246,236];
    sec('Observaciones generales',null,Math.min(lines.length,3)*LH+6);
    const band=h=>{F(BG);doc.rect(M,y,CW,h,'F');F(O);doc.rect(M,y,1.4,h,'F');};
    band(2.8);y+=2.8;
    lines.forEach(ln=>{ensure(LH);band(LH);TC(TX);FT('normal',9);doc.text(ln,M+6,y+3.15);y+=LH;});
    band(2.6);y+=2.6;
  }
  function signs(){
    ensure(42);y+=10;const cw=(CW-16)/2;
    const bl=[
      {h:'REPORTADO POR',n:d.elabNombre,c:[d.elabCargo,d.areaEmisora].filter(Boolean).join(' · '),f:'Fecha: '+fmtDT(d.fecha)},
      {h:'RECIBIDO POR — '+(d.areaDestino||'Área de Mantenimiento').toUpperCase(),n:d.recNombre,c:d.recCargo,f:'Fecha de recibido: ____ / ____ / ________'}];
    bl.forEach((b,i)=>{
      const x=M+i*(cw+16);
      TC(G3);FT('bold',6.2);doc.text(doc.splitTextToSize(T(b.h),cw)[0],x,y,{charSpace:0.15});
      D(K);doc.setLineWidth(0.4);doc.line(x,y+17,x+cw,y+17);
      TC(TX);FT('bold',9);doc.text(T(b.n||'Nombre:'),x,y+21.6);
      TC(G3);FT('normal',7.5);doc.text(doc.splitTextToSize(T(b.c||'Cargo:'),cw)[0],x,y+25.6);doc.text(T(b.f),x,y+29.6);
    });
    y+=32;
  }

  function inventario(){
    if(!hasInv(d))return;
    const inv=d.inventario,nota=String(inv.nota||'').trim();
    let cols,rows,verdict=null,right;
    if(prev){
      const c=invCompare(inv,prev.inv),dt=c.ing-c.sal;verdict=invVerdict(c);
      right=`Comparado con la salida ${prev.numero} · ${fmtDT(prev.fecha)}`;
      cols=[{h:'ELEMENTO',w:0},{h:'SALIÓ',w:26,c:1},{h:'INGRESÓ',w:26,c:1},{h:'DIFERENCIA',w:32,c:1}];
      rows=c.rows.map(r=>({cells:[r.nombre,String(r.sal),String(r.ing),invDif(r.dif)],st:r.dif<0?'bad':r.dif>0?'warn':'ok'}));
      rows.push({cells:['Total',String(c.sal),String(c.ing),dt?(dt>0?'+':'')+dt:''],tot:true});
    }else{
      const its=invItems(inv),n=invTotal(inv);
      right=`${n} elemento${n===1?'':'s'}`+(d.origen==='Salida de base'?' · con los que sale el equipo':d.origen==='Ingreso a base'?' · sin salida registrada para comparar':'');
      cols=[{h:'ELEMENTO',w:0},{h:'CANTIDAD',w:32,c:1}];
      rows=its.map(x=>({cells:[x.nombre,String(x.cant)]}));
    }
    cols[0].w=CW-cols.reduce((a,c)=>a+c.w,0);
    sec('Inventario de herramientas y amarres',right,16+(verdict?9:0));
    if(verdict){
      const col=verdict.cls==='ok'?[30,107,38]:verdict.cls==='bad'?[142,27,27]:[138,90,0],bg=verdict.cls==='ok'?[227,242,229]:verdict.cls==='bad'?[253,236,236]:[255,241,214];
      FT('bold',7.8);const ls=doc.splitTextToSize(T(verdict.txt),CW-8),hh=ls.length*3.6+3.6;
      ensure(hh+2);F(bg);doc.roundedRect(M,y,CW,hh,1.5,1.5,'F');TC(col);FT('bold',7.8);doc.text(ls,M+4,y+4.7,{lineHeightFactor:1.25});y+=hh+3;
    }
    if(rows.length){
      const header=()=>{F(K);doc.rect(M,y,CW,7,'F');TC(WH);FT('bold',6.2);let x=M;cols.forEach(c=>{doc.text(T(c.h),c.c?x+c.w/2:x+2.5,y+4.6,{align:c.c?'center':'left'});x+=c.w;});y+=7;};
      ensure(14);header();
      rows.forEach((r,i)=>{
        const rh=6.4;if(ensure(rh))header();
        if(r.st==='bad'){F([253,236,236]);doc.rect(M,y,CW,rh,'F');}
        else if(r.st==='warn'){F([255,246,224]);doc.rect(M,y,CW,rh,'F');}
        else if(i%2===1&&!r.tot){F([250,250,248]);doc.rect(M,y,CW,rh,'F');}
        if(r.tot){D(K);doc.setLineWidth(0.4);doc.line(M,y,M+CW,y);}else{D(G2);doc.setLineWidth(0.2);doc.line(M,y+rh,M+CW,y+rh);}
        let x=M;const by=y+4.3;
        r.cells.forEach((v,j)=>{
          const c=cols[j];
          if(j===0){TC(TX);FT('bold',8);doc.text(doc.splitTextToSize(T(v),c.w-5)[0]||'',x+2.5,by);}
          else{
            if(prev&&j===3&&!r.tot){TC(r.st==='bad'?[198,40,40]:r.st==='warn'?[154,103,0]:[46,125,50]);FT('bold',8);}
            else{TC(TX);FT(r.tot?'bold':'normal',8);}
            doc.text(T(v),x+c.w/2,by,{align:'center'});
          }
          x+=c.w;
        });
        y+=rh;
      });
    }
    if(nota){FT('normal',8);const nl=doc.splitTextToSize(T('Nota: '+nota),CW);ensure(nl.length*3.6+4);y+=3.2;TC(TX);FT('normal',8);doc.text(nl,M,y+2.6,{lineHeightFactor:1.3});y+=nl.length*3.6+1;}
    y+=2;
  }

  headFirst();y=42;
  kpis();
  const ef=equipoFields(d),rf=reporteFields(d);
  if(ef.length){sec('Identificación del equipo',null,14);grid(ef);}
  inventario();
  if(rf.length){sec('Información del reporte',null,14);grid(rf);}
  if(novs.length){
    sec('Resumen de novedades',`${novs.length} novedad${novs.length===1?'':'es'} · ${nf} foto${nf===1?'':'s'}`,16);summary();
    sec('Detalle de novedades',null,27);novs.forEach(novedad);
  }
  obs();signs();
  const np=doc.getNumberOfPages();
  for(let p=1;p<=np;p++){
    doc.setPage(p);
    D(G2);doc.setLineWidth(0.3);doc.line(M,H-11.5,W-M,H-11.5);F(O);doc.rect(M,H-11.9,18,0.8,'F');
    TC(G3);FT('normal',6.8);
    doc.text(T(`BOOM · Carga extrapesada y extradimensionada · ${d.areaEmisora||''}`),M,H-7.4);
    doc.text(T(`Reporte ${d.numero||'—'}  ·  Página ${p} de ${np}`),W-M,H-7.4,{align:'right'});
  }
  return doc;
}

const normTxt=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/\s+/g,' ').trim();
function hashTxt(s){let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return (h>>>0).toString(36);}
/* ---------- Unidad afectada: tractocamión / tráiler ---------- */
const KW_TR=['trailer','tailer','remolque','semirremolque','cama baja','camabaja','cama alta','cuna','ganso','ganzo','plataforma','king pin','kingpin','mampara','malacate','malacates','rampa','rampas','basculante','basculantes','modular','eje abatible','hubodometro','compuerta','tablas','extensible','faymonville','goldhofer','tianjie','corbatin','trompo','dolly','vigas'];
const KW_CB=['tractocamion','tracto','cabezote','cabina','motor','exhosto','exosto','escape','tanque de combustible','combustible','quinta rueda','parabrisas','limpia parabrisas','plumilla','plumillas','bomper','retrovisor','espejo','espejos','tapa valvulas','radiador','caja de cambios','transmision','embrague','troque','turbo','alternador','bateria','baterias'];
const KIND_LBL={tracto:'Tractocamión',trailer:'Tráiler',otro:'Otro equipo'};
const kwRe=k=>new RegExp('(^|[^a-z0-9])'+normTxt(k).replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'($|[^a-z0-9])');
const KW_TR_RE=KW_TR.map(kwRe),KW_CB_RE=KW_CB.map(kwRe);
function guessUnit(n){
  n=n||{};
  const sc=(t,L)=>L.filter(r=>r.test(t)).length;
  const sis=normTxt(n.sistema),comp=normTxt(n.componente),all=normTxt([n.sistema,n.componente,n.descripcion].join(' '));
  if(sis==='plataforma del remolque')return 'trailer';
  const ct=sc(comp,KW_TR_RE),cc=sc(comp,KW_CB_RE);
  if(ct!==cc)return ct>cc?'trailer':'tracto';
  const at=sc(all,KW_TR_RE),ac=sc(all,KW_CB_RE);
  if(at!==ac)return at>ac?'trailer':'tracto';
  return 'tracto';
}
function isCombo(e){e=e||{};return !!(String(e.placa||'').trim()&&String(e.remolque||'').trim())||/\+/.test(String(e.tipo||''));}
function unitOf(x,n){
  const e=(x&&x.equipo)||{},tipo=String(e.tipo||'');
  const P=String(e.placa||'').trim().toUpperCase(),R=String(e.remolque||'').trim().toUpperCase(),I=String(e.interno||'').trim().toUpperCase();
  const m=String(e.marca||'').split('+').map(v=>v.trim());
  if(isCombo(e)){
    const ex=n&&(n.unidad==='trailer'||n.unidad==='tracto')?n.unidad:'';
    const u=ex||guessUnit(n);
    if(u==='trailer'&&R)return {key:R,kind:'trailer',marca:m.length>1?m[1]:'',pair:P,auto:!ex,combo:true,P,R};
    return {key:P||R||I||'SIN PLACA',kind:'tracto',marca:m[0]||'',pair:R,auto:!ex,combo:!!(P&&R),P,R};
  }
  if(/remolque|trailer|tr[aá]iler|modular/i.test(tipo))return {key:R||P||I||'SIN PLACA',kind:'trailer',marca:e.marca||'',pair:'',P,R};
  if(/tractocami|cabezote/i.test(tipo))return {key:P||I||R||'SIN PLACA',kind:'tracto',marca:e.marca||'',pair:'',P,R};
  return {key:P||R||I||'SIN EQUIPO',kind:tipo?'otro':(R&&!P?'trailer':'tracto'),marca:e.marca||'',pair:'',P,R};
}
const unitLabel=u=>u.kind==='trailer'?`Tráiler ${u.R||u.key}`:`Tractocamión ${u.P||u.key}`;

/* ---------- marcar fotos: flecha, círculo, recuadro y texto ---------- */
const MK_I={
  arrow:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 19L18 6"/><path d="M9 5h10v10"/></svg>',
  circle:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><ellipse cx="12" cy="12" rx="9" ry="7.5"/></svg>',
  rect:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"><rect x="3.5" y="5.5" width="17" height="13" rx="2"/></svg>',
  text:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M5 7V5h14v2M12 5v14M9 19h6"/></svg>',
  undo:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 010 11H11"/></svg>',
  pen:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/></svg>'
};
const MK_COL=[['Rojo','#E53935'],['Amarillo','#FFD600'],['Blanco','#FFFFFF']];
const MK_TOOLS=[['arrow','Flecha'],['circle','Círculo'],['rect','Recuadro'],['text','Texto']];
const MK_HALO='rgba(0,0,0,.62)';

/* dibuja las marcas (coordenadas 0–1) sobre un lienzo de W×H; el grosor es proporcional a la foto */
function mkDraw(x,marks,W,H,sel){
  const S=Math.max(W,H),lw=Math.max(2.5,S*0.0075);
  x.lineCap='round';x.lineJoin='round';
  marks.forEach((m,k)=>{
    const a=m.x1*W,b=m.y1*H,c=m.x2*W,d=m.y2*H;
    const pass=(col,w,head)=>{
      x.strokeStyle=col;x.fillStyle=col;x.lineWidth=w;
      if(m.t==='arrow'){
        const ang=Math.atan2(d-b,c-a),len=Math.hypot(c-a,d-b),hl=Math.min(len*0.5,lw*5.2),sp=0.5;
        const bx=c-Math.cos(ang)*hl*0.75,by=d-Math.sin(ang)*hl*0.75;
        x.beginPath();x.moveTo(a,b);x.lineTo(bx,by);x.stroke();
        x.beginPath();x.moveTo(c,d);x.lineTo(c-Math.cos(ang-sp)*hl,d-Math.sin(ang-sp)*hl);x.lineTo(c-Math.cos(ang+sp)*hl,d-Math.sin(ang+sp)*hl);x.closePath();
        x.lineWidth=head;x.stroke();x.fill();
      }else if(m.t==='circle'){
        x.beginPath();x.ellipse((a+c)/2,(b+d)/2,Math.max(1,Math.abs(c-a)/2),Math.max(1,Math.abs(d-b)/2),0,0,Math.PI*2);x.stroke();
      }else if(m.t==='rect'){
        const l=Math.min(a,c),t=Math.min(b,d),rw=Math.abs(c-a),rh=Math.abs(d-b),r=Math.min(lw*1.6,rw/2,rh/2);
        x.beginPath();x.roundRect?x.roundRect(l,t,rw,rh,r):x.rect(l,t,rw,rh);x.stroke();
      }
    };
    if(m.t==='text'){
      const fs=Math.round(S*0.045);x.font=`800 ${fs}px "Segoe UI",Roboto,Arial,sans-serif`;x.textBaseline='middle';x.textAlign='center';
      x.lineWidth=fs*0.24;x.strokeStyle=MK_HALO;x.strokeText(m.tx,a,b);x.fillStyle=m.c;x.fillText(m.tx,a,b);
    }else{pass(MK_HALO,lw*1.9,lw*1.9);pass(m.c,lw,lw*0.6);}
    if(k===sel){const r=mkBox(x,m,W,H),p=lw*1.6;x.save();x.setLineDash([lw*1.4,lw*1.1]);x.lineWidth=Math.max(1.5,lw*0.45);
      x.strokeStyle='#000';x.strokeRect(r.l-p,r.t-p,r.w+2*p,r.h+2*p);x.lineDashOffset=lw*1.25;x.strokeStyle='#fff';x.strokeRect(r.l-p,r.t-p,r.w+2*p,r.h+2*p);x.restore();}
  });
}
function mkBox(x,m,W,H){
  if(m.t==='text'){const fs=Math.round(Math.max(W,H)*0.045);x.font=`800 ${fs}px "Segoe UI",Roboto,Arial,sans-serif`;const w=x.measureText(m.tx).width;return {l:m.x1*W-w/2,t:m.y1*H-fs*0.6,w,h:fs*1.2};}
  const a=m.x1*W,b=m.y1*H,c=m.x2*W,d=m.y2*H;return {l:Math.min(a,c),t:Math.min(b,d),w:Math.abs(c-a),h:Math.abs(d-b)};
}

const MK={};
function mkUI(){
  if($('#mk'))return;
  const el=document.createElement('div');el.id='mk';el.className='mk';el.hidden=true;
  el.innerHTML=`<div class="mk-top"><button type="button" class="mk-tx" data-mk="cancel">Cancelar</button><b id="mkTtl">Marcar foto</b><button type="button" class="mk-ok" data-mk="ok">Listo</button></div>
<div class="mk-stage" id="mkStage"><canvas id="mkCv"></canvas><p class="mk-hint" id="mkHint"></p></div>
<div class="mk-bar">
<div class="mk-tools">${MK_TOOLS.map(([k,l])=>`<button type="button" data-tool="${k}">${MK_I[k]}<span>${l}</span></button>`).join('')}</div>
<div class="mk-row"><div class="mk-cols">${MK_COL.map(([l,c])=>`<button type="button" data-col="${c}" style="--c:${c}" aria-label="${l}" title="${l}"></button>`).join('')}</div>
<button type="button" class="mk-sm" data-mk="undo">${MK_I.undo}<span>Deshacer</span></button><button type="button" class="mk-sm" data-mk="del">${I.trash}<span id="mkDelTx">Borrar todo</span></button></div>
<div class="mk-txt" id="mkTxt" hidden><input type="text" id="mkTxtIn" maxlength="30" placeholder="Texto corto, ej. Fisura" enterkeyhint="done"><button type="button" class="mk-ok" data-mk="txtok">Poner</button></div>
</div>`;
  document.body.appendChild(el);
  const cv=$('#mkCv');
  el.addEventListener('click',e=>{
    const t=e.target.closest('[data-tool]');if(t){MK.tool=t.dataset.tool;MK.sel=-1;mkTxtHide();mkSync();return;}
    const c=e.target.closest('[data-col]');if(c){MK.col=c.dataset.col;if(MK.sel>=0){mkSnap();MK.marks[MK.sel].c=MK.col;}mkSync();return;}
    const b=e.target.closest('[data-mk]');if(!b)return;const a=b.dataset.mk;
    if(a==='undo'){if(MK.hist.length){MK.marks=MK.hist.pop();MK.sel=-1;mkSync();}}
    else if(a==='del'){if(!MK.marks.length)return;mkSnap();if(MK.sel>=0)MK.marks.splice(MK.sel,1);else MK.marks=[];MK.sel=-1;mkSync();}
    else if(a==='txtok')mkTxtPut();
    else if(a==='ok')mkSave();
    else if(a==='cancel')mkCancel();
  });
  $('#mkTxtIn').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();mkTxtPut();}});
  cv.addEventListener('pointerdown',mkDown);cv.addEventListener('pointermove',mkMove);
  cv.addEventListener('pointerup',mkUp);cv.addEventListener('pointercancel',mkUp);
  window.addEventListener('resize',()=>{if(!el.hidden)mkFit();});
}
async function mkOpen(p,label,onDone){
  mkUI();
  Object.assign(MK,{onDone:onDone||null,p,marks:JSON.parse(JSON.stringify(p.marks||[])),hist:[],sel:-1,tool:MK.tool||'arrow',col:MK.col||MK_COL[0][1],drag:null,pend:null});
  MK.start=JSON.stringify(MK.marks);
  $('#mkTtl').textContent='Marcar foto '+label;
  MK.img=await loadImg(p.orig||p.src);
  $('#mk').hidden=false;document.body.classList.add('mk-on');mkTxtHide();mkFit();mkSync();
}
function mkFit(){
  const st=$('#mkStage'),cv=$('#mkCv'),im=MK.img,dpr=Math.min(2.5,window.devicePixelRatio||1);
  const aw=st.clientWidth-16,ah=st.clientHeight-16,s=Math.min(aw/im.naturalWidth,ah/im.naturalHeight);
  const w=Math.round(im.naturalWidth*s),h=Math.round(im.naturalHeight*s);
  cv.style.width=w+'px';cv.style.height=h+'px';cv.width=Math.round(w*dpr);cv.height=Math.round(h*dpr);mkPaint();
}
function mkPaint(){const cv=$('#mkCv'),x=cv.getContext('2d');x.clearRect(0,0,cv.width,cv.height);x.drawImage(MK.img,0,0,cv.width,cv.height);mkDraw(x,MK.marks,cv.width,cv.height,MK.sel);}
function mkSync(){
  $$('#mk [data-tool]').forEach(b=>b.classList.toggle('on',b.dataset.tool===MK.tool));
  const col=MK.sel>=0?MK.marks[MK.sel].c:MK.col;$$('#mk [data-col]').forEach(b=>b.classList.toggle('on',b.dataset.col===col));
  $('#mk [data-mk=undo]').disabled=!MK.hist.length;$('#mk [data-mk=del]').disabled=!MK.marks.length;
  $('#mkDelTx').textContent=MK.sel>=0?'Borrar marca':'Borrar todo';
  $('#mkHint').textContent=MK.sel>=0?'Arrastra la marca para moverla · elige otro color para cambiarla':(MK.tool==='text'?'Toca la foto donde va el texto':'Arrastra el dedo sobre la foto para marcar el detalle');
  $('#mkHint').classList.toggle('dim',MK.marks.length>0&&MK.sel<0);
  mkPaint();
}
const mkSnap=()=>{MK.hist.push(JSON.parse(JSON.stringify(MK.marks)));if(MK.hist.length>40)MK.hist.shift();};
function mkPos(e){const r=$('#mkCv').getBoundingClientRect();return {x:Math.min(1,Math.max(0,(e.clientX-r.left)/r.width)),y:Math.min(1,Math.max(0,(e.clientY-r.top)/r.height)),r};}
function mkHit(q){
  const cv=$('#mkCv'),x=cv.getContext('2d'),W=cv.width,H=cv.height,tol=Math.max(W,H)*0.035,px=q.x*W,py=q.y*H;
  for(let k=MK.marks.length-1;k>=0;k--){
    const m=MK.marks[k];
    if(m.t==='arrow'){const a=m.x1*W,b=m.y1*H,c=m.x2*W,d=m.y2*H,L2=(c-a)**2+(d-b)**2||1,u=Math.max(0,Math.min(1,((px-a)*(c-a)+(py-b)*(d-b))/L2));
      if(Math.hypot(px-(a+u*(c-a)),py-(b+u*(d-b)))<=tol)return k;continue;}
    const r=mkBox(x,m,W,H);if(px>=r.l-tol&&px<=r.l+r.w+tol&&py>=r.t-tol&&py<=r.t+r.h+tol)return k;
  }
  return -1;
}
function mkDown(e){
  const q=mkPos(e);$('#mkCv').setPointerCapture(e.pointerId);mkTxtHide();
  const k=mkHit(q);
  if(k>=0){mkSnap();MK.sel=k;MK.drag={mode:'move',q,o:Object.assign({},MK.marks[k]),moved:false};mkSync();return;}
  MK.sel=-1;
  if(MK.tool==='text'){MK.pend=q;$('#mkTxt').hidden=false;$('#mkTxtIn').value='';setTimeout(()=>$('#mkTxtIn').focus(),30);mkSync();return;}
  mkSnap();MK.marks.push({t:MK.tool,c:MK.col,x1:q.x,y1:q.y,x2:q.x,y2:q.y});MK.drag={mode:'draw',q};mkSync();
}
function mkMove(e){
  const g=MK.drag;if(!g)return;const q=mkPos(e);
  if(g.mode==='draw'){const m=MK.marks[MK.marks.length-1];m.x2=q.x;m.y2=q.y;}
  else{const m=MK.marks[MK.sel],o=g.o,dx=q.x-g.q.x,dy=q.y-g.q.y;g.moved=true;m.x1=o.x1+dx;m.y1=o.y1+dy;if('x2' in o){m.x2=o.x2+dx;m.y2=o.y2+dy;}}
  mkPaint();
}
function mkUp(e){
  const g=MK.drag;if(!g)return;MK.drag=null;
  if(g.mode==='draw'){const m=MK.marks[MK.marks.length-1],r=mkPos(e).r;
    if(Math.hypot((m.x2-m.x1)*r.width,(m.y2-m.y1)*r.height)<14){MK.marks.pop();MK.hist.pop();}}
  else if(!g.moved)MK.hist.pop();
  mkSync();
}
function mkTxtHide(){const t=$('#mkTxt');if(t)t.hidden=true;MK.pend=null;}
function mkTxtPut(){
  const v=$('#mkTxtIn').value.trim();if(v&&MK.pend){mkSnap();MK.marks.push({t:'text',c:MK.col,tx:v,x1:MK.pend.x,y1:MK.pend.y});}
  $('#mkTxtIn').blur();mkTxtHide();mkSync();
}
function mkClose(){$('#mk').hidden=true;document.body.classList.remove('mk-on');MK.img=null;}
async function mkCancel(){
  if(JSON.stringify(MK.marks)!==MK.start){
    const ok=await modal({title:'Descartar cambios',html:'<p>Las marcas que hiciste en esta foto no se guardarán.</p>',buttons:[{t:'Seguir marcando',v:false},{t:'Descartar',v:true,cls:'primary'}]});
    if(!ok)return;
  }
  mkClose();
}
async function mkSave(){
  const p=MK.p;
  if(JSON.stringify(MK.marks)===MK.start){mkClose();return;}
  busy('Guardando foto…');
  try{
    if(!MK.marks.length){if(p.orig){p.src=p.orig;delete p.orig;delete p.marks;}}
    else{
      const im=MK.img,c=document.createElement('canvas');c.width=p.w;c.height=p.h;const x=c.getContext('2d');
      x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.imageSmoothingQuality='high';x.drawImage(im,0,0,c.width,c.height);
      mkDraw(x,MK.marks,c.width,c.height,-1);
      if(!p.orig)p.orig=p.src;
      p.src=c.toDataURL('image/jpeg',0.85);p.marks=JSON.parse(JSON.stringify(MK.marks));c.width=c.height=1;
    }
    dropUrl(p.id);const cb=MK.onDone;mkClose();if(cb)cb();else{renderNovs();changed();}
  }finally{busy(false);}
}

/* ---------- Recibir reparación: orden que envía Operaciones por enlace ---------- */
let recs=[],recCur=null,pendingRec=null;
const RV={ok:{t:'Corregida',c:'#2E7D32',i:'✓'},obs:{t:'Con observación',c:'#B7791F',i:'!'},no:{t:'No corregida',c:'#C62828',i:'✕'}};
const RSTC={pend:'#7B4BB3',cola:'#E0A100',env:'#4CAF50'};
const RCHIP={pend:'<span class="chip rcv">Por revisar</span>',cola:'<span class="chip q">Por enviar</span>',env:'<span class="chip ok">Enviada ✓</span>'};
function b64uBytes(s){s=String(s).replace(/-/g,'+').replace(/_/g,'/');while(s.length%4)s+='=';const b=atob(s),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u;}
async function inflateRaw(u){
  if(typeof DecompressionStream==='undefined')throw new Error('Este navegador no puede abrir la orden. Actualízalo e inténtalo de nuevo.');
  const s=new Blob([u]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}
async function parseRec(code){
  const m=String(code||'').match(/BOOMREC1\.([A-Za-z0-9_-]+)/);if(!m)throw new Error('La orden de recepción no es válida.');
  let o;try{o=JSON.parse(new TextDecoder().decode(await inflateRaw(b64uBytes(m[1]))));}catch(_){throw new Error('La orden de recepción está incompleta. Pide que te la envíen de nuevo.');}
  if(!o||!o.o||!Array.isArray(o.it)||!o.it.length)throw new Error('La orden de recepción está vacía.');
  return o;
}
async function loadRecs(){const L=(await DB.get('recs'))||[];if(recCur){const i=L.findIndex(r=>r.o===recCur.o);if(i>=0)L[i]=recCur;}recs=L;}
async function saveRecs(){await DB.set('recs',recs);}
async function addRec(o){
  await loadRecs();
  const ex=recs.find(r=>r.o===o.o);
  if(ex){if(ex.st!=='pend')toast('Esa orden ya la enviaste a Operaciones.','warn');return ex;}
  const r={o:String(o.o),e:String(o.e||''),k:String(o.k||''),d:o.d||'',por:String(o.p||''),it:o.it.map(i=>({k:String(i.k),t:String(i.t||''),s:i.s||'',c:i.c||'',v:i.v||'',r:i.r||'',m:i.m||'',u:i.u||''})),resp:{},st:'pend',recibida:new Date().toISOString()};
  recs.unshift(r);await saveRecs();return r;
}
function renderRecList(){
  const L=recs.filter(r=>r.st==='pend').concat(recs.filter(r=>r.st!=='pend').slice(0,4));
  $('#recCnt').textContent=String(recs.filter(r=>r.st==='pend').length);
  $('#recList').innerHTML=L.length?L.map(r=>{
    const n=r.it.length,dn=r.it.filter(i=>r.resp[i.k]&&r.resp[i.k].v).length;
    return `<div class="i-it" style="--c:${RSTC[r.st]}" data-rec="${esc(r.o)}" role="button" tabindex="0"><i></i><div><b>Recibir reparación · ${esc(r.e)}</b><p>${n} ítem${n===1?'':'s'} de Mantenimiento${r.st==='pend'&&dn?` · ${dn} revisado${dn===1?'':'s'}`:''}</p><small>${esc(r.por?'Enviada por '+r.por+' · ':'')}${esc(when(r.d||r.recibida))}</small>${r.st==='cola'&&r.err?`<small class="i-errs">${esc(r.err)}</small>`:''}</div><div class="r">${RCHIP[r.st]||''}</div></div>`;
  }).join(''):'<div class="i-empty sm">Cuando Operaciones te envíe una orden para recibir reparaciones, ábrela desde WhatsApp y aparecerá aquí.</div>';
}
async function openRec(o){
  await loadRecs();recCur=recs.find(r=>r.o===o);if(!recCur)return;
  renderRec();show('rec');
}
function recItemHTML(it,ix,r,ro){
  const a=r.resp[it.k]||{},sev=SEVK[it.v];
  const fotos=a.fotos||[];
  return `<div class="rec-it${a.v?' v-'+a.v:''}" data-k="${esc(it.k)}" style="--vc:${a.v?RV[a.v].c:'#D5D5D0'}">
<div class="rec-h"><span class="rec-n">${ix+1}</span><div class="rec-ht"><b>${esc([it.s,it.c].filter(Boolean).join(' · ')||'Novedad')}</b><small>${esc([it.u,it.r?'Reporte '+it.r:''].filter(Boolean).join(' · '))}</small></div>${sev?`<span class="rec-sev" style="--c:${sev.c}">${esc(it.v)}</span>`:''}</div>
<p class="rec-tx">${esc(it.t)}</p>
${it.m?`<div class="rec-mt"><b>Mantenimiento reporta:</b> ${esc(it.m)}</div>`:''}
<div class="rec-v">${Object.entries(RV).map(([k,x])=>`<button type="button" data-rv="${k}" style="--c:${x.c}" class="${a.v===k?'on':''}"${ro?' disabled':''}><i>${x.i}</i>${x.t}</button>`).join('')}</div>
${a.v?`<label class="rec-nt"><span>${a.v==='ok'?'Comentario <em>(opcional)</em>':'Qué encontraste'}</span><textarea data-rn rows="2" maxlength="600"${ro?' readonly':''} placeholder="${a.v==='ok'?'Ej.: probado en patio, quedó bien':a.v==='obs'?'Ej.: quedó, pero el pasador tiene juego':'Ej.: el seguro sigue faltando'}">${esc(a.nota||'')}</textarea></label>
<div class="rec-ph">${fotos.map((p,j)=>`<div class="rec-th"><img src="${urlFor(p)}" alt="" data-rpm="${j}">${p.marks&&p.marks.length?'<span class="rec-mk">Marcada</span>':''}${ro?'':`<button type="button" data-rpd="${j}" aria-label="Quitar foto">✕</button>`}</div>`).join('')}${ro?'':`<label class="rec-add"><input type="file" accept="image/*" capture="environment" data-rf hidden>${I.cam}<span>Foto</span></label><label class="rec-add"><input type="file" accept="image/*,.heic,.heif" multiple data-rf hidden>${GAL}<span>Galería</span></label>`}</div>`:''}
</div>`;
}
function renderRec(){
  const r=recCur;if(!r)return;const ro=r.st!=='pend';
  $('#recSub').textContent=[r.e,r.k].filter(Boolean).join(' · ');
  const dn=r.it.filter(i=>r.resp[i.k]&&r.resp[i.k].v).length;
  $('#recBody').innerHTML=`<div class="rec-top"><small>Orden de recepción${r.por?' · '+esc(r.por):''}${r.d?' · '+esc(when(r.d)):''}</small><h2>${esc(r.e)}</h2>
<p>${ro?'Ya enviaste esta recepción a Operaciones.':'Verifica en el equipo cada reparación que Mantenimiento reporta como hecha. Lo que envíes llega a Operaciones como <b>borrador</b>: Operaciones lo revisa y aprueba el recibido.'}</p></div>
${r.it.map((it,ix)=>recItemHTML(it,ix,r,ro)).join('')}`;
  $('#recProg').innerHTML=`<b>${dn} de ${r.it.length}</b> revisado${r.it.length===1?'':'s'}`;
  $('#recSend').hidden=ro;$('#recSend').disabled=!dn;
}
function recSave(){if(!recCur)return;recCur.mod=new Date().toISOString();const i=recs.findIndex(r=>r.o===recCur.o);if(i>=0)recs[i]=recCur;else recs.unshift(recCur);saveRecs();}
async function recAddFiles(k,files){
  const a=recCur.resp[k];if(!a)return;a.fotos=a.fotos||[];
  const list=Array.from(files||[]);
  for(let j=0;j<list.length;j++){
    busy(list.length>1?`Procesando foto ${j+1} de ${list.length}…`:'Procesando foto…');
    try{a.fotos.push(await processImage(list[j],''));}catch(err){toast('No se pudo cargar la foto: '+errMsg(err),'warn');}
  }
  busy(false);recSave();renderRec();
}
function bindRec(){
  $('#recBack').addEventListener('click',()=>{recCur=null;enterHome();});
  const body=$('#recBody');
  body.addEventListener('click',e=>{
    if(!recCur||recCur.st!=='pend')return;
    const card=e.target.closest('.rec-it');if(!card)return;const k=card.dataset.k;
    const v=e.target.closest('[data-rv]');
    if(v){const a=recCur.resp[k]||(recCur.resp[k]={});a.v=a.v===v.dataset.rv?'':v.dataset.rv;if(!a.v&&!(a.fotos||[]).length&&!a.nota)delete recCur.resp[k];recSave();renderRec();
      const nt=$(`.rec-it[data-k="${CSS.escape(k)}"] textarea`);if(nt&&a.v&&a.v!=='ok')nt.focus();return;}
    const pm=e.target.closest('[data-rpm]');
    if(pm){const a=recCur.resp[k],p=a.fotos[+pm.dataset.rpm],ix=recCur.it.findIndex(i=>i.k===k);mkOpen(p,`${ix+1}.${+pm.dataset.rpm+1}`,()=>{recSave();renderRec();});return;}
    const pd=e.target.closest('[data-rpd]');
    if(pd){const a=recCur.resp[k];const p=a.fotos.splice(+pd.dataset.rpd,1)[0];if(p)dropUrl(p.id);recSave();renderRec();return;}
  });
  body.addEventListener('input',e=>{const t=e.target;if(!t.matches('[data-rn]')||!recCur)return;const a=recCur.resp[t.closest('.rec-it').dataset.k];if(a){a.nota=t.value;recSave();}});
  body.addEventListener('change',e=>{const t=e.target;if(!t.matches('[data-rf]')||!recCur)return;const fs=Array.from(t.files||[]);t.value='';recAddFiles(t.closest('.rec-it').dataset.k,fs);});
  $('#recSend').addEventListener('click',recSend);
}
async function recSend(){
  const r=recCur;if(!r)return;
  const falta=r.it.filter(i=>!(r.resp[i.k]&&r.resp[i.k].v));
  const sinNota=r.it.filter(i=>{const a=r.resp[i.k];return a&&(a.v==='obs'||a.v==='no')&&!String(a.nota||'').trim();});
  if(sinNota.length){modal({title:'Falta explicar',html:`<p>Escribe qué encontraste en ${sinNota.length===1?'el ítem':'los ítems'} ${sinNota.map(i=>r.it.indexOf(i)+1).join(', ')} (marcado${sinNota.length===1?'':'s'} con observación o no corregido${sinNota.length===1?'':'s'}).</p>`,buttons:[{t:'Entendido',v:true,cls:'primary'}]});return;}
  const c={ok:0,obs:0,no:0};r.it.forEach(i=>{const a=r.resp[i.k];if(a&&a.v)c[a.v]++;});
  const ok=await modal({title:'Enviar recepción a Operaciones',html:`<p><b>${esc(r.e)}</b>: ${c.ok} corregido${c.ok===1?'':'s'}, ${c.obs} con observación, ${c.no} no corregido${c.no===1?'':'s'}.${falta.length?` <b>${falta.length} sin revisar</b> no se envían.`:''}</p><p style="margin-top:8px">Llega como borrador: Operaciones aprueba el recibido.</p>`,buttons:[{t:'Seguir revisando',v:false},{t:'Enviar',v:true,cls:'primary'}]});
  if(!ok)return;
  await recQueue(r);
}
async function recQueue(r){
  r.st='cola';r.enviadaLocal=new Date().toISOString();if(!r.rid)r.rid=uid()+uid();await saveRecs();
  busy('Enviando recepción…');
  const res=await pushRec(r.o,m=>busy(m));
  busy(false);recCur=null;await enterHome();
  if(res.ok)modal({title:'Recepción enviada',html:`<p>La recepción de <b>${esc(r.e)}</b> llegó cifrada al buzón de Operaciones. Operaciones la verá como <b>borrador</b> en la siguiente hora (de 6 a. m. a 8 p. m.) y aprobará el recibido.</p>`,buttons:[{t:'Entendido',v:true,cls:'primary'}]});
  else modal({title:'Guardada, por enviar',html:`<p>La recepción quedó guardada en el teléfono y se enviará sola cuando haya conexión.</p>${res.err?`<div class="i-err">${esc(res.err)}</div>`:''}`,buttons:[{t:'Entendido',v:true,cls:'primary'}]});
}
function recPayload(r){
  return {v:2,app:'boom-inspector',appv:APPV,tipo:'recepcion',rid:r.rid,orden:r.o,eq:r.e,enviado:r.enviadaLocal||new Date().toISOString(),
    inspector:{nombre:cfg.n,cargo:cfg.c,usuario:cfg.u},
    items:r.it.filter(i=>r.resp[i.k]&&r.resp[i.k].v).map(i=>{const a=r.resp[i.k];return {k:i.k,t:i.t,v:a.v,nota:String(a.nota||'').trim(),fotos:(a.fotos||[]).map(f=>({id:f.id,w:f.w,h:f.h,file:`${f.id}.bin`}))};})};
}
async function pushRec(o,progress){
  const sk='rec:'+o;
  if(sending.has(sk))return {ok:false,err:'Envío en curso'};
  if(!token)return {ok:false,err:'App bloqueada'};
  sending.add(sk);
  try{
    await loadRecs();const r=recs.find(x=>x.o===o);if(!r)throw new Error('recepción no encontrada');
    if(!navigator.onLine)throw Object.assign(new Error('sin señal'),{status:0});
    if(!r.rid)r.rid=uid()+uid();
    r._up=r._up||{};
    const {key,epk}=await repKey(r);await saveRecs();
    if(!r._up._llave){
      progress&&progress('Preparando envío cifrado…');
      await putFile(`entrantes/${r.rid}/llave.json`,utf8b64(JSON.stringify({v:1,alg:'ECDH-ES P-256 + HKDF-SHA256 + AES-256-GCM',epk})),'Envío',false);
      r._up._llave=1;await saveRecs();
    }
    const fotos=r.it.flatMap(i=>{const a=r.resp[i.k];return a&&a.v?(a.fotos||[]):[];});
    for(let k=0;k<fotos.length;k++){
      const f=fotos[k];if(r._up[f.id])continue;
      progress&&progress(`Subiendo foto ${k+1} de ${fotos.length}…`);
      await putFile(`entrantes/${r.rid}/${f.id}.bin`,await encB64(key,fromB64(f.src.slice(f.src.indexOf(',')+1))),'Envío',false);
      r._up[f.id]=1;await saveRecs();
    }
    progress&&progress('Enviando recepción…');
    await putFile(`entrantes/${r.rid}/reporte.bin`,await encB64(key,te.encode(JSON.stringify(recPayload(r)))),'Envío',true);
    r.st='env';r.subido=new Date().toISOString();delete r.err;await saveRecs();
    return {ok:true};
  }catch(e){
    console.warn('envío recepción:',e);const r=recs.find(x=>x.o===o);if(r){r.err=friendly(e);await saveRecs();}
    return {ok:false,err:friendly(e)};
  }finally{sending.delete(sk);}
}
async function recPaste(){
  let txt='';
  try{if(navigator.clipboard&&navigator.clipboard.readText)txt=await navigator.clipboard.readText();}catch(_){}
  if(!/BOOMREC1\./.test(txt)){
    const ok=await modal({title:'Pegar orden de recepción',html:'<p>Pega aquí la orden que te enviaron por WhatsApp.</p><textarea id="recCode" rows="3" style="width:100%;margin-top:8px" placeholder="BOOMREC1.…"></textarea>',buttons:[{t:'Cancelar',v:false},{t:'Abrir orden',v:true,cls:'primary'}],keep:true});
    txt=ok?(window.__recCodeVal||''):'';
  }
  if(!txt)return;
  try{const o=await parseRec(txt);const r=await addRec(o);openRec(r.o);}catch(e){toast(e.message,'warn');}
}
document.addEventListener('input',e=>{if(e.target&&e.target.id==='recCode')window.__recCodeVal=e.target.value;});
window.addEventListener('hashchange',async()=>{
  const h=location.hash||'';if(!/[#&]rec=/.test(h))return;
  try{history.replaceState(null,'',location.pathname+location.search);}catch(_){}
  try{const o=await parseRec(decodeURIComponent(h));if(token&&cfg){const r=await addRec(o);openRec(r.o);}else pendingRec=o;}catch(e){toast(e.message,'warn');}
});

/* ---------- exportación ---------- */
const VIEWER_CSS=`body{margin:0;background:#E7E7E4}
.rv-bar{position:sticky;top:0;z-index:5;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 18px;background:#121212;color:#fff;border-bottom:3px solid #FF7900;font:600 13px/1.3 "Segoe UI",Roboto,Arial,sans-serif}
.rv-bar b{color:#FF7900;letter-spacing:2px}
.rv-bar button{padding:8px 14px;border:0;border-radius:6px;background:#FF7900;color:#121212;font:800 13px "Segoe UI",Roboto,Arial,sans-serif;cursor:pointer}
.rv-wrap{max-width:860px;margin:24px auto;padding:0 12px}
.rv-wrap .rp{box-shadow:0 8px 30px rgba(0,0,0,.15)}
@media print{@page{size:A4;margin:10mm}body{background:#fff}.rv-bar{display:none!important}.rv-wrap{max-width:none;margin:0;padding:0}.rv-wrap .rp{box-shadow:none}}`;
function fileBase(d){
  d=d||state;const f=(d.fecha||'').slice(0,10);
  return ['Reporte_Novedades',d.numero||'SN',ident(d.equipo)||'equipo',f].filter(Boolean).join('_').normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^\w.-]+/g,'_').replace(/_+/g,'_');
}
function download(blob,name){
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.rel='noopener';
  document.body.appendChild(a);a.click();
  setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},8000);
}
async function makePDFBlob(d){await loadScript('jspdf.umd.min.js','jspdf');return buildPDF(d,logo,invPrevFor(d)).output('blob');}
async function doPDF(d){
  busy('Generando PDF…');await sleep(40);let blob;
  try{blob=await makePDFBlob(d);}
  catch(err){busy(false);console.error(err);toast('No se pudo generar el PDF: '+errMsg(err),'warn');return;}
  busy(false);download(blob,fileBase(d)+'.pdf');toast('Reporte PDF descargado');
}
function canShareFiles(){try{return !!(navigator.canShare&&navigator.canShare({files:[new File(['x'],'x.pdf',{type:'application/pdf'})]}));}catch(_){return false;}}
async function doShare(d){
  if(!canShareFiles()){toast('Este navegador no permite compartir archivos. Descarga el PDF y envíalo por WhatsApp.','warn');return;}
  busy('Preparando PDF…');let f;
  try{f=new File([await makePDFBlob(d)],fileBase(d)+'.pdf',{type:'application/pdf'});}
  catch(err){busy(false);toast('No se pudo generar el PDF: '+errMsg(err),'warn');return;}
  busy(false);
  try{await navigator.share({files:[f],title:`Reporte de novedades ${d.numero}`,text:`Reporte de novedades ${d.numero} · ${eqLabel(d.equipo)} · ${movLbl(d.origen)}`});}
  catch(err){if(!err||err.name!=='AbortError')toast('No se pudo compartir. Descarga el PDF y envíalo manualmente.','warn');}
}

/* ---------- UI: modal, toast, busy ---------- */
function modal(o){
  return new Promise(res=>{
    const m=$('#modal');
    m.innerHTML=`<div class="mb"><div class="mc" role="dialog" aria-modal="true"><h3>${esc(o.title)}</h3><div class="mx">${o.html||''}</div><div class="mf">${o.buttons.map((b,i)=>`<button type="button" class="btn ${b.cls||'ghost'}" data-i="${i}">${esc(b.t)}</button>`).join('')}</div></div></div>`;
    m.classList.add('on');
    const close=v=>{m.classList.remove('on');m.innerHTML='';m.onclick=null;document.removeEventListener('keydown',onKey);res(v);};
    const onKey=e=>{if(e.key==='Escape')close(undefined);};
    document.addEventListener('keydown',onKey);
    m.onclick=e=>{const b=e.target.closest('[data-i]');if(b)close(o.buttons[+b.dataset.i].v);else if(e.target.classList.contains('mb'))close(undefined);};
  });
}
let toastT=null;
function toast(msg,kind){const t=$('#toast');t.textContent=msg;t.className='on'+(kind?' '+kind:'');clearTimeout(toastT);toastT=setTimeout(()=>{t.className=kind||'';},kind==='warn'?5200:2600);}
function busy(msg){const b=$('#busy');if(msg){$('#busyTx').textContent=msg;b.classList.add('on');}else b.classList.remove('on');}

/* ---------- render del editor ---------- */
const GAL='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg>';
const EYE='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const PEN='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>';
function opts(list,val){
  const l=list.slice();if(val&&l.indexOf(val)<0)l.push(val);
  return `<option value="">Seleccionar…</option>`+l.map(x=>`<option${x===val?' selected':''}>${esc(x)}</option>`).join('');
}
function buildStatic(){
  $$('[data-opts]').forEach(s=>{s.innerHTML=opts(LISTS[s.dataset.opts],'');});
  $('[data-seg="estadoEquipo"]').innerHTML=EST.map(s=>`<button type="button" data-segv="${esc(s.k)}" style="--c:${s.c}"><i></i>${esc(s.k)}</button>`).join('');
}
function fillStatic(){
  $$('#editor [data-k]').forEach(el=>{
    const v=getP(state,el.dataset.k);
    if(el.tagName==='SELECT'&&el.dataset.opts)el.innerHTML=opts(LISTS[el.dataset.opts],v||'');
    el.value=v==null?'':v;
  });
  $$('[data-seg="estadoEquipo"] button').forEach(b=>b.classList.toggle('on',b.dataset.segv===state.estadoEquipo));
  $$('[data-mov]').forEach(b=>b.classList.toggle('on',b.dataset.mov===state.origen));
  $('#elabTx').textContent=[state.elabNombre,state.elabCargo].filter(Boolean).join(' · ')||'—';
  $('#edSub').textContent=`${state.numero||''} · ${movLbl(state.origen)}`;
  refreshUnits();renderInv();
}
const novSub=n=>[n.sistema,n.componente].filter(Boolean).join(' · ')||'Sin clasificar';
function thumbHTML(p,i,j,len){
  return `<div class="thumb" data-pid="${esc(p.id)}"><img src="${urlFor(p)}" alt="" data-act="pmk"><span class="no">${i+1}.${j+1}</span><button type="button" class="mk-open${p.marks&&p.marks.length?' ed':''}" data-act="pmk">${MK_I.pen}${p.marks&&p.marks.length?'Editar marcas':'Marcar'}</button><div class="tb"><button type="button" data-act="pl" title="Mover antes" ${j===0?'disabled':''}>&#8249;</button><button type="button" data-act="pr" title="Mover después" ${j===len-1?'disabled':''}>&#8250;</button><button type="button" class="x" data-act="pdel" title="Quitar foto">&times;</button></div><input type="text" data-pk="caption" value="${esc(p.caption)}" placeholder="Descripción de la foto"></div>`;
}
function novHTML(n,i,total){
  const s=SEVK[n.severidad];
  return `<div class="nov" data-id="${esc(n.id)}" style="--sc:${s?s.c:'#CFCFCA'}">
<div class="nov-h"><span class="nn">${i+1}</span><b>Novedad ${i+1}</b><span class="nt">${esc(novSub(n))}</span>
<button type="button" class="ib" data-act="up" title="Subir" ${i===0?'disabled':''}>${I.up}</button><button type="button" class="ib" data-act="down" title="Bajar" ${i===total-1?'disabled':''}>${I.down}</button><button type="button" class="ib del" data-act="del" title="Eliminar novedad">${I.trash}</button></div>
<div class="nov-b fg">
<label class="fl"><span>Sistema</span><select data-nk="sistema">${opts(LISTS.SISTEMAS,n.sistema)}</select></label>
<label class="fl"><span>Componente / ubicación</span><input type="text" data-nk="componente" value="${esc(n.componente)}" placeholder="Ej.: rueda delantera izquierda"></label>
<div class="fl full"><span>Severidad</span><div class="seg">${SEV.map(x=>`<button type="button" data-act="sev" data-v="${esc(x.k)}" style="--c:${x.c}" class="${n.severidad===x.k?'on':''}" title="${esc(x.d)}"><i></i>${esc(x.k)}</button>`).join('')}</div></div>
<div class="fl full unit-row"><span>Unidad afectada <em class="u-auto"></em></span><div class="seg"><button type="button" data-act="unidad" data-v="tracto" style="--c:#121212"><i></i><span class="u-l">Tractocamión</span></button><button type="button" data-act="unidad" data-v="trailer" style="--c:#121212"><i></i><span class="u-l">Tráiler</span></button></div></div>
<label class="fl full"><span>Acción solicitada a Mantenimiento</span><select data-nk="accion">${opts(LISTS.ACCIONES,n.accion)}</select></label>
<label class="fl full"><span>Descripción de la novedad</span><textarea data-nk="descripcion" rows="4" placeholder="Qué se encontró y en qué condiciones. Un ítem por línea, empezando con guion (-).">${esc(n.descripcion)}</textarea></label>
<div class="fl full"><span>Registro fotográfico <em>(${n.fotos.length})</em></span>
<div class="i-ph" data-drop><label class="btn primary"><input type="file" accept="image/*" capture="environment" data-files hidden>${I.cam}Tomar foto</label><label class="btn ln"><input type="file" accept="image/*,.jpg,.jpeg,.jfif,.png,.webp,.heic,.heif,.hif" multiple data-files hidden>${GAL}Galería</label></div>
${n.fotos.length?`<div class="thumbs">${n.fotos.map((p,j)=>thumbHTML(p,i,j,n.fotos.length)).join('')}</div>`:''}
</div></div></div>`;
}
function renderNovs(){
  const t=state.novedades.length;
  $('#novList').innerHTML=state.novedades.map((n,i)=>novHTML(n,i,t)).join('');
  refreshUnits();
}
function refreshUnits(){
  const e=state.equipo,combo=isCombo(e),P=String(e.placa||'').toUpperCase(),R=String(e.remolque||'').toUpperCase();
  $$('#novList .nov').forEach(nv=>{
    const row=$('.unit-row',nv);if(!row)return;
    row.hidden=!(combo&&P&&R);if(row.hidden)return;
    const n=findNov(nv.dataset.id);if(!n)return;
    const ex=n.unidad==='tracto'||n.unidad==='trailer'?n.unidad:'',u=ex||guessUnit(n);
    $$('[data-act=unidad]',row).forEach(b=>{b.classList.toggle('on',b.dataset.v===u);$('.u-l',b).textContent=b.dataset.v==='trailer'?`Tráiler ${R}`:`Tractocamión ${P}`;});
    $('.u-auto',row).textContent=ex?'':'(sugerida automáticamente; tócala para fijarla)';
  });
}
function renderMeta(){
  const ns=reportNovs(state),nf=ns.reduce((a,n)=>a+n.fotos.length,0);
  $('#novMeta').textContent=`${ns.length} registrada${ns.length===1?'':'s'} · ${nf} foto${nf===1?'':'s'}`;
  const pr=prioridad(state);
  $('#pvInfo').textContent=`${state.numero||''}${pr?' · Prioridad '+pr.k:''}`;
}
function logoInner(big){
  if(logo&&logo.src)return `<div class="${big?'':'brand-logo'}"><img src="${logo.src}" alt="BOOM"></div>`;
  return `<span class="${big?'wm':'brand-wm'}">BOOM</span>`;
}
function renderLogo(){$$('[data-logo]').forEach(el=>{el.innerHTML=logoInner(false);});$$('[data-logo-big]').forEach(el=>{el.innerHTML=logoInner(true);});}

/* ---------- ciclo de cambios ---------- */
let pvT=null,svT=null;
function renderPreview(){$('#preview').innerHTML=reportHTML(state,{logo,src:urlFor,invPrev:invPrevFor(state)});renderMeta();}
function changed(now){
  if(ro)return;
  clearTimeout(pvT);pvT=setTimeout(renderPreview,now?0:140);
  clearTimeout(svT);svT=setTimeout(saveReport,now?50:600);
}
function setBarSt(txt,kind){const b=$('#barSt');b.className='i-st'+(kind?' '+kind:'');$('span',b).textContent=txt;}

/* ---------- fotos ---------- */
async function addFiles(n,files){
  const list=Array.from(files||[]).filter(f=>/^image\//.test(f.type)||/\.(jpe?g|jfif|pjpeg|png|webp|gif|bmp|avif|heic|heif|hif)$/i.test(f.name||'')||!f.type||f.type==='application/octet-stream');
  if(!list.length)return;
  const fails=[];
  for(let k=0;k<list.length;k++){
    const lb=list.length>1?`${k+1} de ${list.length}`:'';
    busy(list.length>1?`Procesando foto ${lb}…`:'Procesando foto…');
    try{n.fotos.push(await processImage(list[k],lb));}catch(err){console.warn(err,err&&err.detail);fails.push({n:list[k].name||'imagen',m:errMsg(err),d:err&&err.detail||''});}
  }
  busy(false);renderNovs();changed();
  if(fails.length)modal({title:fails.length===list.length?'No se pudo cargar la foto':'Algunas fotos no se cargaron',
    html:`<ul>${fails.map(f=>`<li><b>${esc(f.n)}</b>: ${esc(f.m)}${f.d?`<br><small style="color:#888">Detalle: ${esc(f.d)}</small>`:''}</li>`).join('')}</ul>${fails.length<list.length?'<p style="margin-top:10px">Las demás fotos sí se agregaron.</p>':''}`,
    buttons:[{t:'Entendido',v:true,cls:'primary'}]});
}

/* ---------- eventos del formulario ---------- */
function setTab(t){
  document.body.dataset.tab=t;$$('.tabs button').forEach(x=>x.classList.toggle('on',x.dataset.tab===t));
  if(t==='prev')renderPreview();
  $('#btnPrev').innerHTML=t==='prev'?PEN+'Editar':EYE+'Vista previa';
  window.scrollTo(0,0);
}
function bindEditor(){
  const ed=$('#editor');
  bindInv();
  ed.addEventListener('input',e=>{
    const t=e.target;
    if(t.dataset.k){
      let v=t.value;
      if(t.hasAttribute('data-upper')){const up=v.toUpperCase();if(up!==v){const a=t.selectionStart,b=t.selectionEnd;t.value=up;try{t.setSelectionRange(a,b);}catch(_){}}v=up;}
      setP(state,t.dataset.k,v);if(/^equipo\./.test(t.dataset.k))refreshUnits();if(/^(fecha|equipo\.placa|equipo\.interno)$/.test(t.dataset.k))renderInvHints();changed();return;
    }
    const nv=t.closest('.nov');if(!nv)return;const n=findNov(nv.dataset.id);if(!n)return;
    if(t.dataset.nk){n[t.dataset.nk]=t.value;if(t.dataset.nk==='sistema'||t.dataset.nk==='componente')$('.nt',nv).textContent=novSub(n);if(!n.unidad)refreshUnits();changed();}
    else if(t.dataset.pk){const p=n.fotos.find(f=>f.id===t.closest('.thumb').dataset.pid);if(p){p.caption=t.value;changed();}}
  });
  ed.addEventListener('change',e=>{
    const t=e.target;
    if(t.matches('input[type=file][data-files]')){const n=findNov(t.closest('.nov').dataset.id);const fs=Array.from(t.files||[]);t.value='';if(n)addFiles(n,fs);}
  });
  ed.addEventListener('focusin',e=>{const nv=e.target.closest('.nov');if(nv)lastNovId=nv.dataset.id;});
  ed.addEventListener('click',async e=>{
    const mb=e.target.closest('[data-mov]');
    if(mb){state.origen=mb.dataset.mov;fillStatic();changed();return;}
    const sb=e.target.closest('[data-segv]');
    if(sb){const v=sb.dataset.segv;state.estadoEquipo=state.estadoEquipo===v?'':v;fillStatic();changed();return;}
    const b=e.target.closest('[data-act]');if(!b)return;
    const nv=b.closest('.nov');if(!nv)return;lastNovId=nv.dataset.id;
    const n=findNov(nv.dataset.id),i=state.novedades.indexOf(n),L=state.novedades;
    const act=b.dataset.act;
    if(act==='unidad'){n.unidad=b.dataset.v;refreshUnits();changed();return;}
    if(act==='sev'){
      n.severidad=n.severidad===b.dataset.v?'':b.dataset.v;
      $$('[data-act=sev]',nv).forEach(x=>x.classList.toggle('on',x.dataset.v===n.severidad));
      const s=SEVK[n.severidad];nv.style.setProperty('--sc',s?s.c:'#CFCFCA');changed();return;
    }
    if(act==='up'&&i>0){[L[i-1],L[i]]=[L[i],L[i-1]];renderNovs();changed();return;}
    if(act==='down'&&i<L.length-1){[L[i+1],L[i]]=[L[i],L[i+1]];renderNovs();changed();return;}
    if(act==='del'){
      if(hasContent(n)){const ok=await modal({title:`Eliminar novedad ${i+1}`,html:`<p>Se eliminará <b>${esc(novSub(n))}</b>${n.fotos.length?` con ${n.fotos.length} foto(s)`:''}.</p>`,buttons:[{t:'Cancelar',v:false},{t:'Eliminar',v:true,cls:'primary'}]});if(!ok)return;}
      n.fotos.forEach(p=>dropUrl(p.id));L.splice(i,1);if(!L.length)L.push(newNov());renderNovs();changed();return;
    }
    const th=b.closest('.thumb');if(!th)return;
    const F=n.fotos,j=F.findIndex(p=>p.id===th.dataset.pid);if(j<0)return;
    if(act==='pmk'){mkOpen(F[j],`${i+1}.${j+1}`);return;}
    if(act==='pl'&&j>0)[F[j-1],F[j]]=[F[j],F[j-1]];
    else if(act==='pr'&&j<F.length-1)[F[j+1],F[j]]=[F[j],F[j+1]];
    else if(act==='pdel'){dropUrl(F[j].id);F.splice(j,1);}
    else return;
    renderNovs();changed();
  });
  ed.addEventListener('dragover',e=>{const z=e.target.closest('[data-drop]');if(z){e.preventDefault();z.classList.add('over');}});
  ed.addEventListener('dragleave',e=>{const z=e.target.closest('[data-drop]');if(z&&!z.contains(e.relatedTarget))z.classList.remove('over');});
  ed.addEventListener('drop',e=>{
    const z=e.target.closest('[data-drop]');if(!z)return;e.preventDefault();z.classList.remove('over');
    const n=findNov(z.closest('.nov').dataset.id);if(n&&e.dataTransfer.files&&e.dataTransfer.files.length)addFiles(n,e.dataTransfer.files);
  });
  window.addEventListener('dragover',e=>e.preventDefault());
  window.addEventListener('drop',e=>e.preventDefault());
  document.addEventListener('paste',e=>{
    if(document.body.dataset.scr!=='edit'||ro)return;
    const fs=Array.from((e.clipboardData&&e.clipboardData.files)||[]).filter(f=>/^image\//.test(f.type));
    if(!fs.length)return;
    const n=findNov(lastNovId)||state.novedades[state.novedades.length-1];if(!n)return;
    e.preventDefault();addFiles(n,fs);
  });
  $('#btnAddNov').addEventListener('click',()=>{
    const n=newNov();state.novedades.push(n);renderNovs();changed();
    const el=$(`.nov[data-id="${n.id}"]`);if(el){el.scrollIntoView({behavior:'smooth',block:'start'});}
  });
  $$('.tabs button').forEach(b=>b.addEventListener('click',()=>setTab(b.dataset.tab)));
  $('#btnPrev').addEventListener('click',()=>setTab(document.body.dataset.tab==='prev'?'edit':'prev'));
  $('#btnSend').addEventListener('click',sendCurrent);
  $('#btnBack').addEventListener('click',leaveEditor);
  $('#btnRoBack').addEventListener('click',leaveEditor);
  $('#btnRoPdf').addEventListener('click',()=>doPDF(state));
}

/* =====================================================================
   APP DEL INSPECTOR: acceso, reportes en el teléfono y envío a Operaciones
   ===================================================================== */
const APPV='1.4';
const API='https://api.github.com';
let cfg=null,token=null,idx=[],installEvt=null,ro=false,pendingAct=null,sending=new Set();
const MOV={'Ingreso a base':'Ingreso a patio','Salida de base':'Salida de patio'};
const movLbl=o=>MOV[o]||o||'Sin movimiento';
const eqLabel=e=>{e=e||{};return [e.placa,e.remolque].filter(Boolean).join(' + ')||e.interno||'Sin placa';};
const initials=n=>String(n||'').trim().split(/\s+/).filter(Boolean).slice(0,2).map(w=>w[0]).join('').toUpperCase()||'IN';
const firstName=n=>String(n||'').trim().split(/\s+/)[0]||'';
const standalone=()=>!!((window.matchMedia&&matchMedia('(display-mode: standalone)').matches)||navigator.standalone);
const isIOS=()=>/iphone|ipad|ipod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
function show(s){document.body.dataset.scr=s;window.scrollTo(0,0);}
DB.del=async function(k){try{const db=await this.open();await new Promise((res,rej)=>{const tx=db.transaction('kv','readwrite');tx.objectStore('kv').delete(k);tx.oncomplete=()=>res();tx.onerror=()=>rej(tx.error);});}catch(_){try{localStorage.removeItem('bin_'+k);}catch(__){}}};

/* ----- cifrado del acceso (el token solo queda en el teléfono, cifrado con el código del inspector) ----- */
const te=new TextEncoder(),td=new TextDecoder();
const rnd=n=>crypto.getRandomValues(new Uint8Array(n));
const toB64=u=>{let s='';for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode.apply(null,u.subarray(i,i+32768));return btoa(s);};
const fromB64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function pinKey(pin,salt){const k=await crypto.subtle.importKey('raw',te.encode(pin),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:250000,hash:'SHA-256'},k,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);}
async function seal(pin,secret){const salt=rnd(16),iv=rnd(12),k=await pinKey(pin,salt);const ct=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},k,te.encode(secret)));return {salt:toB64(salt),iv:toB64(iv),ct:toB64(ct)};}
async function unseal(pin,s){const k=await pinKey(pin,fromB64(s.salt));return td.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:fromB64(s.iv)},k,fromB64(s.ct)));}
const b64uDec=s=>decodeURIComponent(escape(atob(String(s).replace(/-/g,'+').replace(/_/g,'/'))));
function parseAct(code){
  const m=String(code||'').match(/BOOMINS1\.([A-Za-z0-9_-]+)/);if(!m)throw new Error('El código de activación no es válido.');
  let o;try{o=JSON.parse(b64uDec(m[1]));}catch(_){throw new Error('El código de activación está incompleto. Cópialo de nuevo.');}
  if(!o.t||!o.o||!o.r||!o.n)throw new Error('El código de activación está incompleto.');
  return {raw:'BOOMINS1.'+m[1],n:o.n,c:o.c||'Inspector de equipos',u:o.u||'',o:o.o,r:o.r,b:o.b||'',p:o.p||'INS',t:o.t};
}

/* ----- pantalla de acceso ----- */
function loginView(mode,msg){
  const c=$('#loginCard');
  $('#loginFoot').innerHTML='Acceso solo para inspectores autorizados por el<br>Área de operaciones y proyectos.';
  if(mode==='act'){
    const a=pendingAct,iosHint=isIOS()&&!standalone();
    c.innerHTML=`${iosHint?`<p><b>Primero instala la app:</b></p><ol><li>Toca <b>Copiar código de activación</b>.</li><li>En Safari toca <b>Compartir</b> y luego <b>Agregar a inicio</b>.</li><li>Abre la app desde el ícono, toca <b>Pegar código</b> y crea tu código de acceso.</li></ol><button type="button" class="btn primary" data-l="copy">Copiar código de activación</button><p style="margin:16px 0 10px;text-align:center;color:#8F8F89">o actívala aquí mismo en el navegador</p>`:''}
      <p>Activación para <b>${esc(a.n)}</b> · ${esc(a.c)}</p>
      <label><span>Crea tu código de acceso (4 a 6 números)</span><input class="pin" id="pin1" type="password" inputmode="numeric" autocomplete="new-password" maxlength="6"></label>
      <label><span>Repite el código</span><input class="pin" id="pin2" type="password" inputmode="numeric" autocomplete="new-password" maxlength="6"></label>
      <button type="button" class="btn ${iosHint?'gh':'primary'}" data-l="activate">Activar app</button><p class="msg">${esc(msg||'')}</p>`;
  }else if(mode==='paste'){
    c.innerHTML=`<p>Esta app aún no está activada en este teléfono. Pega el <b>código de activación</b> que te envió el Área de operaciones y proyectos.</p>
      <label><span>Código de activación</span><textarea id="actCode" rows="3" placeholder="BOOMINS1.…"></textarea></label>
      ${navigator.clipboard&&navigator.clipboard.readText?'<button type="button" class="btn gh" data-l="paste">Pegar código</button>':''}
      <button type="button" class="btn primary" data-l="useCode">Continuar</button><p class="msg">${esc(msg||'')}</p>`;
  }else{
    c.innerHTML=`<label><span>Usuario</span><input value="${esc(cfg.u||cfg.n)}" readonly></label>
      <label><span>Código de acceso</span><input class="pin" id="pinIn" type="password" inputmode="numeric" autocomplete="current-password" maxlength="6"></label>
      <button type="button" class="btn primary" data-l="login">Ingresar</button><p class="msg">${esc(msg||'')}</p>`;
    $('#loginFoot').innerHTML='¿Olvidaste tu código? Pide un nuevo enlace de activación<br>al Área de operaciones y proyectos.';
  }
  show('login');
  const f=$('#pinIn')||$('#pin1')||$('#actCode');if(f&&!(isIOS()&&mode==='act'))setTimeout(()=>f.focus(),150);
}
async function onLoginClick(e){
  const b=e.target.closest('[data-l]');if(!b)return;const a=b.dataset.l;
  if(a==='copy'){try{await navigator.clipboard.writeText(pendingAct.raw);toast('Código copiado. Ahora instala la app desde Compartir → Agregar a inicio.');}catch(_){modal({title:'Copia este código',html:`<textarea style="width:100%;min-height:110px;font-size:12px">${esc(pendingAct.raw)}</textarea>`,buttons:[{t:'Listo',v:1,cls:'primary'}]});}return;}
  if(a==='paste'){try{$('#actCode').value=await navigator.clipboard.readText();}catch(_){toast('No se pudo leer el portapapeles; pega el código manualmente.','warn');}return;}
  if(a==='useCode'){try{pendingAct=parseAct($('#actCode').value);loginView('act');}catch(err){loginView('paste',err.message);}return;}
  if(a==='activate'){
    const p1=$('#pin1').value.trim(),p2=$('#pin2').value.trim();
    if(!/^\d{4,6}$/.test(p1))return loginView('act','El código debe tener de 4 a 6 números.');
    if(p1!==p2)return loginView('act','Los dos códigos no coinciden.');
    busy('Activando…');
    try{
      const a2=pendingAct;
      cfg={n:a2.n,c:a2.c,u:a2.u,o:a2.o,r:a2.r,b:a2.b,p:a2.p,sec:await seal(p1,a2.t),act:new Date().toISOString()};
      await DB.set('cfg',cfg);token=a2.t;pendingAct=null;
    }catch(err){busy(false);return loginView('act','No se pudo activar: '+errMsg(err));}
    busy(false);toast(`App activada para ${cfg.n}`);enterHome();return;
  }
  if(a==='login'){
    const p=$('#pinIn').value.trim();if(!p)return;
    busy('Verificando…');
    try{token=await unseal(p,cfg.sec);}catch(_){busy(false);return loginView('pin','Código incorrecto.');}
    busy(false);enterHome();
  }
}

/* ----- reportes guardados en el teléfono ----- */
async function loadIdx(){idx=(await DB.get('idx'))||[];}
async function saveIdx(){await DB.set('idx',idx);}
function summ(d){const ns=reportNovs(d);return {rid:d.rid,numero:d.numero,eq:eqLabel(d.equipo),mov:movLbl(d.origen),nNov:ns.length,nFotos:ns.reduce((a,n)=>a+n.fotos.length,0),fecha:d.fecha,
  origen:d.origen,placa:d.equipo.placa||'',interno:d.equipo.interno||'',inv:hasInv(d)?d.inventario:null};}
/* el inventario se compara con las salidas registradas en este mismo teléfono (la comparación completa la hace la plataforma) */
function invReports(){return idx.filter(x=>x.inv).map(x=>({rid:x.rid,numero:x.numero,fecha:x.fecha,origen:x.origen,equipo:{placa:x.placa,interno:x.interno},inventario:x.inv}));}
function invReadOnly(){return ro;}
function upsertIdx(d,st){
  let it=idx.find(x=>x.rid===d.rid);
  if(!it){it={rid:d.rid,st:st||'borrador',creado:new Date().toISOString()};idx.unshift(it);}
  Object.assign(it,summ(d));if(st)it.st=st;it.mod=new Date().toISOString();
  return it;
}
async function saveReport(){
  if(!state||ro)return;
  const ok=await DB.set('r:'+state.rid,state);
  upsertIdx(state);await saveIdx();await bumpSeq(state.numero);
  const d=new Date();setBarSt(ok?`Borrador guardado en el teléfono · ${pad(d.getHours())}:${pad(d.getMinutes())}`:'No se pudo guardar el borrador en el teléfono',ok?'':'err');
}
async function nextNumber(){
  const yr=new Date().getFullYear(),pre=(cfg&&cfg.p)||'INS';
  const s=(await DB.get('seq'))||{};let mx=s.y===yr?s.n:0;
  const re=new RegExp('^'+pre+'-'+yr+'-(\\d+)$');
  idx.forEach(x=>{const m=String(x.numero||'').match(re);if(m)mx=Math.max(mx,+m[1]);});
  return `${pre}-${yr}-${pad(mx+1,3)}`;
}
async function bumpSeq(num){
  const m=String(num||'').match(/-(\d{4})-(\d+)$/);if(!m)return;
  const y=+m[1],n=+m[2],s=(await DB.get('seq'))||{};
  if(s.y!==y||(s.n||0)<n)await DB.set('seq',{y,n});
}

/* ----- inicio ----- */
const CHIP={borrador:'<span class="chip bo">Borrador</span>',cola:'<span class="chip q">Por enviar</span>',enviado:'<span class="chip ok">Enviado ✓</span>',plataforma:'<span class="chip pl">En plataforma ✓</span>'};
const STC={borrador:'#8F8F89',cola:'#E0A100',enviado:'#4CAF50',plataforma:'#2E7D32'};
function when(iso){
  if(!iso)return '';const d=new Date(iso.length<=16?iso+':00':iso);if(isNaN(d))return fmtDT(iso);
  const t=new Date(),y=new Date(t.getFullYear(),t.getMonth(),t.getDate()-1),hm=`${pad(d.getHours())}:${pad(d.getMinutes())}`;
  if(d.toDateString()===t.toDateString())return 'Hoy '+hm;if(d.toDateString()===y.toDateString())return 'Ayer '+hm;
  return `${pad(d.getDate())}/${pad(d.getMonth()+1)}/${d.getFullYear()} ${hm}`;
}
function renderHome(){
  $$('[data-av]').forEach(a=>{a.textContent=initials(cfg.n);});
  $('#homeSub').textContent=cfg.c||'Base Malambo';
  let ds='';try{ds=new Date().toLocaleDateString('es-CO',{weekday:'long',day:'numeric',month:'long',year:'numeric'});ds=ds.charAt(0).toUpperCase()+ds.slice(1);}catch(_){}
  $('#helloDate').textContent=ds;$('#helloName').textContent='Hola, '+(firstName(cfg.n)||'inspector');
  const q=idx.filter(x=>x.st==='cola').length,on=navigator.onLine;
  const ni=$('#netInfo');ni.className='i-net'+(on?'':' off');
  ni.innerHTML=`<i></i>${on?'En línea':'Sin señal'}${q?` · ${q} por enviar`:(on?' · todo enviado':'')}`;
  const L=idx.slice().sort((a,b)=>String(b.mod||b.creado).localeCompare(String(a.mod||a.creado)));
  $('#repCnt').textContent=L.length;
  $('#repList').innerHTML=L.length?L.map(x=>`<div class="i-it" style="--c:${STC[x.st]||'#8F8F89'}" data-rid="${esc(x.rid)}" role="button" tabindex="0"><i></i><div><b>${esc(x.numero)} · ${esc(x.eq)}</b><p>${esc(x.mov)} · ${x.nNov} novedad${x.nNov===1?'':'es'} · ${x.nFotos} foto${x.nFotos===1?'':'s'}</p><small>${esc(when(x.fecha))}</small></div><div class="r">${CHIP[x.st]||''}${x.st==='borrador'?`<button type="button" class="del" data-delrid="${esc(x.rid)}" aria-label="Eliminar borrador">${I.trash}</button>`:''}</div></div>`).join('')
    :'<div class="i-empty">Aún no has hecho reportes. Toca <b>Ingreso a patio</b> o <b>Salida de patio</b> para empezar.</div>';
  renderRecList();renderInstall();
  $('#verInfo').textContent=`App del Inspector BOOM · versión ${APPV}`;
}
function renderInstall(){
  const c=$('#installCard');
  if(standalone()){c.hidden=true;return;}
  if(installEvt){c.hidden=false;c.innerHTML='<p><b>Instala la app</b> en tu celular para abrirla desde un ícono, a pantalla completa.</p><button type="button" class="btn primary sm" data-install>Instalar</button>';return;}
  if(isIOS()){c.hidden=false;c.innerHTML='<p><b>Instala la app:</b> en Safari toca <b>Compartir</b> y luego <b>Agregar a inicio</b>.</p>';return;}
  c.hidden=true;
}
async function enterHome(){
  await loadIdx();await loadRecs();renderHome();show('home');
  if(pendingRec){const o=pendingRec;pendingRec=null;try{const r=await addRec(o);openRec(r.o);}catch(e){toast(errMsg(e),'warn');}}
  processQueue();syncReceipts();
}
async function onHomeClick(e){
  const nb=e.target.closest('[data-new]');if(nb){newReport(nb.dataset.new);return;}
  const rc=e.target.closest('[data-rec]');if(rc){openRec(rc.dataset.rec);return;}
  if(e.target.closest('[data-recpaste]')){recPaste();return;}
  const del=e.target.closest('[data-delrid]');
  if(del){
    const it=idx.find(x=>x.rid===del.dataset.delrid);if(!it)return;
    const ok=await modal({title:'Eliminar borrador',html:`<p>Se eliminará el borrador <b>${esc(it.numero)}</b> de <b>${esc(it.eq)}</b>. No se puede deshacer.</p>`,buttons:[{t:'Cancelar',v:false},{t:'Eliminar',v:true,cls:'primary'}]});
    if(!ok)return;idx=idx.filter(x=>x!==it);await saveIdx();await DB.del('r:'+it.rid);renderHome();return;
  }
  const r=e.target.closest('[data-rid]');if(r){openReport(r.dataset.rid);return;}
  if(e.target.closest('[data-install]')&&installEvt){installEvt.prompt();try{await installEvt.userChoice;}catch(_){}installEvt=null;renderInstall();return;}
  if(e.target.closest('[data-menu]'))menu();
}
async function menu(){
  const v=await modal({title:cfg.n,html:`<p>${esc(cfg.c||'')}${cfg.u?` · usuario <b>${esc(cfg.u)}</b>`:''}</p><p style="margin-top:8px;color:#6E6E68">Reportes en este teléfono: ${idx.length}. Versión ${APPV}.</p>`,buttons:[{t:'Cerrar',v:null},{t:'Desactivar teléfono',v:'off'},{t:'Bloquear app',v:'lock',cls:'primary'}]});
  if(v==='lock'){token=null;loginView('pin');}
  if(v==='off'){
    const pend=idx.filter(x=>x.st==='borrador'||x.st==='cola').length;
    const ok=await modal({title:'Desactivar este teléfono',html:`<p>Se quitará el acceso del inspector en este teléfono.${pend?` <b>Hay ${pend} reporte(s) sin enviar</b> que se conservarán, pero no podrán enviarse hasta activar de nuevo.`:''}</p>`,buttons:[{t:'Cancelar',v:false},{t:'Desactivar',v:true,cls:'primary'}]});
    if(!ok)return;await DB.del('cfg');cfg=null;token=null;loginView('paste');
  }
}

/* ----- formulario ----- */
async function newReport(mov){
  clearUrls();ro=false;document.body.classList.remove('ro');
  state=blank({elabNombre:cfg.n,elabCargo:cfg.c});state.origen=mov||'';state.numero=await nextNumber();
  fillStatic();renderNovs();renderPreview();setBarSt('Borrador nuevo · se guarda solo en el teléfono','new');
  $('#barEdit').hidden=false;$('#barRo').hidden=true;
  show('edit');setTab('edit');
}
async function openReport(rid){
  const it=idx.find(x=>x.rid===rid),d=await DB.get('r:'+rid);
  if(!it||!d){toast('No se encontró el reporte en este teléfono.','warn');return;}
  if(it.st==='borrador'){
    clearUrls();ro=false;document.body.classList.remove('ro');state=normalize(d);
    fillStatic();renderNovs();renderPreview();setBarSt('Borrador guardado en el teléfono');
    $('#barEdit').hidden=false;$('#barRo').hidden=true;show('edit');setTab('edit');
  }else sentView(rid);
}
async function viewReadOnly(rid){
  const d=await DB.get('r:'+rid);if(!d)return;
  clearUrls();ro=true;document.body.classList.add('ro');state=normalize(d);
  renderPreview();setBarSt(`Reporte ${movLbl(state.origen).toLowerCase()} · enviado, solo lectura`);
  $('#barEdit').hidden=true;$('#barRo').hidden=false;$('#btnRoBack').dataset.rid=rid;
  document.body.dataset.tab='prev';show('edit');
}
async function leaveEditor(){
  if(ro){const rid=$('#btnRoBack').dataset.rid;ro=false;document.body.classList.remove('ro');if(rid){sentView(rid);return;}}
  else if(idx.some(x=>x.rid===state.rid)||hasData())await saveReport();
  await loadIdx();renderHome();show('home');
}
function hasData(){const e=state.equipo;return !!(e.placa||e.remolque||e.interno||e.marca||e.conductor||state.observaciones||state.estadoEquipo||reportNovs(state).length);}
function issues(){
  const out=[],e=state.equipo;
  if(!state.origen)out.push('Movimiento en patio (ingreso o salida)');
  if(!state.estadoEquipo)out.push('Estado del equipo');
  const ns=reportNovs(state);
  if(!ns.length)out.push('Al menos una novedad');
  state.novedades.forEach((n,i)=>{if(!hasContent(n))return;if(!n.descripcion.trim())out.push(`Descripción de la novedad ${i+1}`);if(!n.severidad)out.push(`Severidad de la novedad ${i+1}`);});
  if(ns.length&&!ns.some(n=>n.fotos.length))out.push('Fotos de las novedades');
  if(!hasInv(state))out.push('Inventario de herramientas y amarres');
  return out;
}

/* ----- envío a Operaciones (buzón privado; la plataforma lo recoge cada hora) ----- */
async function sendCurrent(){
  if(!ident(state.equipo)){await modal({title:'Falta la placa',html:'<p>Escribe la placa del cabezote, del remolque o el N.º interno del equipo antes de enviar.</p>',buttons:[{t:'Entendido',v:1,cls:'primary'}]});setTab('edit');return;}
  const iss=issues(),ns=reportNovs(state),nf=ns.reduce((a,n)=>a+n.fotos.length,0);
  const ok=await modal({title:iss.length?'Revisa antes de enviar':'Enviar a Operaciones',
    html:(iss.length?`<p>Faltan estos datos:</p><ul class="i-ml">${iss.map(x=>`<li>${esc(x)}</li>`).join('')}</ul><p style="margin-top:10px">`:'<p>')+`Se enviará el reporte <b>${esc(state.numero)}</b> de <b>${esc(eqLabel(state.equipo))}</b> con ${ns.length} novedad${ns.length===1?'':'es'} y ${nf} foto${nf===1?'':'s'}. Después de enviarlo ya no podrás modificarlo.</p>`,
    buttons:[{t:iss.length?'Volver al formulario':'Cancelar',v:false},{t:iss.length?'Enviar de todas formas':'Enviar',v:true,cls:'primary'}]});
  if(!ok){if(iss.length)setTab('edit');return;}
  clearTimeout(svT);await saveReport();
  const it=upsertIdx(state,'cola');it.enviado=new Date().toISOString();await saveIdx();
  const rid=state.rid;
  sentView(rid,{phase:'sending',msg:'Preparando envío…'});
  const res=await pushReport(rid,m=>sentView(rid,{phase:'sending',msg:m}));
  sentView(rid,res.ok?{}:{phase:'queued',err:res.err});
}
async function gh(method,path,body){
  const r=await fetch(API+path,{method,cache:'no-store',headers:Object.assign({'Authorization':'Bearer '+token,'Accept':'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},body?{'Content-Type':'application/json'}:{}),body:body?JSON.stringify(body):undefined});
  let j=null;try{j=await r.json();}catch(_){}
  if(!r.ok){const e=new Error((j&&j.message)||('HTTP '+r.status));e.status=r.status;throw e;}
  return j;
}
/* Buzón de Operaciones: repositorio público en GitHub, pero todo viaja cifrado (solo la importación tiene la llave privada) */
const BUZON={"o":"boom-operaciones","r":"boom-inspector-buzon","pub":{"kty":"EC","x":"Hqv4d51TjMRcpWdfp5aPKQ9w540uGyOMMP5sglu5-uw","y":"4hQLqF0Khj_81qnpommcIdQhwUs2nLhXLntmwsUdux4","crv":"P-256"}};
const cpath=p=>`/repos/${encodeURIComponent(BUZON.o)}/${encodeURIComponent(BUZON.r)}/contents/${p.split('/').map(encodeURIComponent).join('/')}`;
async function putFile(path,b64,msg,overwrite){
  const body={message:msg,content:b64};
  try{return await gh('PUT',cpath(path),body);}
  catch(e){
    if(e.status!==422&&e.status!==409)throw e;
    const cur=await gh('GET',cpath(path));
    if(!overwrite)return cur;                          // ya estaba subido (reintento)
    body.sha=cur.sha;return await gh('PUT',cpath(path),body);
  }
}
const utf8b64=s=>btoa(unescape(encodeURIComponent(s)));
/* cifrado: ECDH P-256 efímera + HKDF-SHA256 + AES-256-GCM; la clave del reporte se conserva para reintentos */
async function repKey(d){
  if(d._enc&&d._enc.k&&d._enc.epk)return {key:await crypto.subtle.importKey('raw',fromB64(d._enc.k),'AES-GCM',false,['encrypt']),epk:d._enc.epk};
  const pub=await crypto.subtle.importKey('jwk',BUZON.pub,{name:'ECDH',namedCurve:'P-256'},false,[]);
  const eph=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveBits']);
  const bits=await crypto.subtle.deriveBits({name:'ECDH',public:pub},eph.privateKey,256);
  const hk=await crypto.subtle.importKey('raw',bits,'HKDF',false,['deriveBits']);
  const raw=new Uint8Array(await crypto.subtle.deriveBits({name:'HKDF',hash:'SHA-256',salt:te.encode(d.rid),info:te.encode('boom-inspector-v1')},hk,256));
  const j=await crypto.subtle.exportKey('jwk',eph.publicKey),epk={kty:j.kty,crv:j.crv,x:j.x,y:j.y};
  d._enc={k:toB64(raw),epk};
  return {key:await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt']),epk};
}
async function encB64(key,bytes){
  const iv=rnd(12),ct=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},key,bytes));
  const out=new Uint8Array(12+ct.length);out.set(iv,0);out.set(ct,12);return toB64(out);
}
function payloadOf(d,sentAt){
  const data=JSON.parse(JSON.stringify(d));
  delete data._up;delete data._enc;data.novedades=reportNovs(data);data.estado='Borrador';data.emitido='';
  data.novedades.forEach(n=>{n.fotos=n.fotos.map(f=>({id:f.id,w:f.w,h:f.h,caption:f.caption||'',file:`${f.id}.bin`}));});
  return {v:2,app:'boom-inspector',appv:APPV,rid:d.rid,numero:d.numero,enviado:sentAt,
    inspector:{nombre:cfg.n,cargo:cfg.c,usuario:cfg.u},movimiento:movLbl(d.origen),data};
}
function friendly(e){
  if(!navigator.onLine)return 'Sin señal en este momento.';
  if(e&&(e.status===401||e.status===403))return 'El acceso de esta app fue revocado o venció. Pide un nuevo enlace de activación.';
  if(e&&e.status===404)return 'No se encontró el buzón de Operaciones o la llave no tiene acceso a él. Avisa al Área de operaciones y proyectos.';
  return 'No se pudo conectar ('+errMsg(e)+').';
}
async function pushReport(rid,progress){
  if(sending.has(rid))return {ok:false,err:'Envío en curso'};
  if(!token)return {ok:false,err:'App bloqueada'};
  sending.add(rid);
  try{
    const d=await DB.get('r:'+rid),it=idx.find(x=>x.rid===rid);if(!d||!it)throw new Error('reporte no encontrado');
    if(!navigator.onLine)throw Object.assign(new Error('sin señal'),{status:0});
    d._up=d._up||{};
    const {key,epk}=await repKey(d);await DB.set('r:'+rid,d);
    if(!d._up._llave){
      progress&&progress('Preparando envío cifrado…');
      await putFile(`entrantes/${rid}/llave.json`,utf8b64(JSON.stringify({v:1,alg:'ECDH-ES P-256 + HKDF-SHA256 + AES-256-GCM',epk})),'Envío',false);
      d._up._llave=1;await DB.set('r:'+rid,d);
    }
    const fotos=reportNovs(d).flatMap(n=>n.fotos);
    for(let k=0;k<fotos.length;k++){
      const f=fotos[k];if(d._up[f.id])continue;
      progress&&progress(`Subiendo foto ${k+1} de ${fotos.length}…`);
      await putFile(`entrantes/${rid}/${f.id}.bin`,await encB64(key,fromB64(f.src.slice(f.src.indexOf(',')+1))),'Envío',false);
      d._up[f.id]=1;await DB.set('r:'+rid,d);
    }
    progress&&progress('Enviando reporte…');
    await putFile(`entrantes/${rid}/reporte.bin`,await encB64(key,te.encode(JSON.stringify(payloadOf(d,it.enviado||new Date().toISOString())))),'Envío',true);
    it.st='enviado';it.subido=new Date().toISOString();delete it.err;await saveIdx();
    return {ok:true};
  }catch(e){
    console.warn('envío:',e);const it=idx.find(x=>x.rid===rid);if(it){it.err=friendly(e);await saveIdx();}
    return {ok:false,err:friendly(e)};
  }finally{sending.delete(rid);}
}
let qBusy=false;
async function processQueue(){
  if(qBusy||!token||!navigator.onLine)return;qBusy=true;
  try{
    for(const it of idx.filter(x=>x.st==='cola')){
      const r=await pushReport(it.rid);
      if(document.body.dataset.scr==='home')renderHome();
      if(document.body.dataset.scr==='sent'&&$('#sentBody').dataset.rid===it.rid)sentView(it.rid,r.ok?{}:{phase:'queued',err:r.err});
      if(!r.ok)break;
    }
    await loadRecs();
    for(const r of recs.filter(x=>x.st==='cola')){
      const res=await pushRec(r.o);
      if(document.body.dataset.scr==='home')renderHome();
      if(!res.ok)break;
    }
  }finally{qBusy=false;}
}
/* limpieza: 15 días después de enviado, el reporte cifrado se borra del buzón (ya fue importado; la copia sigue en el teléfono) */
const LIMPIAR_DIAS=15;let cleanBusy=false;
async function syncReceipts(){
  if(cleanBusy||!token||!navigator.onLine)return;cleanBusy=true;
  try{
    const lim=Date.now()-LIMPIAR_DIAS*864e5;
    const viejos=idx.filter(x=>x.st==='enviado'&&!x.limpio&&x.subido&&Date.parse(x.subido)<lim).slice(0,3);
    for(const it of viejos){
      let list=[];
      try{list=await gh('GET',cpath(`entrantes/${it.rid}`));}catch(e){if(e.status===404){it.limpio=true;continue;}throw e;}
      for(const f of (Array.isArray(list)?list:[]))await gh('DELETE',cpath(f.path),{message:'Limpieza',sha:f.sha});
      it.limpio=true;
    }
    if(viejos.length)await saveIdx();
    await loadRecs();
    const rv=recs.filter(x=>x.st==='env'&&!x.limpio&&x.rid&&x.subido&&Date.parse(x.subido)<lim).slice(0,3);
    for(const r of rv){
      let list=[];
      try{list=await gh('GET',cpath(`entrantes/${r.rid}`));}catch(e){if(e.status===404){r.limpio=true;continue;}throw e;}
      for(const f of (Array.isArray(list)?list:[]))await gh('DELETE',cpath(f.path),{message:'Limpieza',sha:f.sha});
      r.limpio=true;
    }
    if(rv.length)await saveRecs();
  }catch(e){console.warn('limpieza',e);}finally{cleanBusy=false;}
}

/* ----- pantalla de enviado ----- */
const OK_SVG='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const Q_SVG='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
async function sentView(rid,o){
  o=o||{};const it=idx.find(x=>x.rid===rid);if(!it)return;
  const d=await DB.get('r:'+rid);if(!d)return;
  const pr=prioridad(d),b=$('#sentBody');b.dataset.rid=rid;
  const ph=o.phase||(it.st==='cola'?'queued':'done');
  const head=ph==='sending'?`<div class="i-ok s"><span class="spin"></span></div><h2>Enviando…</h2><p class="i-num">${esc(it.numero)} · ${esc(it.eq)}</p><p>${esc(o.msg||'')}</p>`
    :ph==='queued'?`<div class="i-ok q">${Q_SVG}</div><h2>Guardado, por enviar</h2><p class="i-num">${esc(it.numero)} · ${esc(it.eq)}</p><p>Quedó en cola en el teléfono y se enviará solo cuando haya conexión.</p>${(o.err||it.err)?`<div class="i-err">${esc(o.err||it.err)}</div>`:''}`
    :`<div class="i-ok">${OK_SVG}</div><h2>${it.st==='plataforma'?'Ya está en la plataforma':'Reporte enviado'}</h2><p class="i-num">${esc(it.numero)} · ${esc(it.eq)}</p><p>${it.st==='plataforma'?'Operaciones ya lo tiene en la plataforma de Reporte de novedades.':`Quedó enviado a Operaciones con sus ${it.nNov} novedad${it.nNov===1?'':'es'} y ${it.nFotos} foto${it.nFotos===1?'':'s'}. Viajó cifrado y llega a la plataforma en la siguiente hora (de 6 a. m. a 8 p. m.).`}</p>`;
  b.innerHTML=head+`<div class="i-sum"><div><span>Movimiento</span><b>${esc(it.mov)}</b></div><div><span>Estado del equipo</span><b>${esc(d.estadoEquipo||'—')}</b></div><div><span>Prioridad</span><b>${pr?esc(pr.k):'—'}</b></div><div><span>${it.st==='cola'?'Guardado':'Enviado'}</span><b>${esc(when(it.subido||it.enviado))}</b></div></div>`
    +(ph==='sending'?'':`${ph==='queued'&&navigator.onLine?'<button type="button" class="btn dark" data-s="retry">Reintentar ahora</button>':''}<button type="button" class="btn primary" data-s="pdf">Descargar PDF</button>${canShareFiles()?'<button type="button" class="btn wa" data-s="share">Compartir por WhatsApp</button>':''}<button type="button" class="btn ln" data-s="view">Ver reporte</button><button type="button" class="btn ln" data-s="home">Volver al inicio</button>`)
    +'<p class="i-foot">Si no hay señal, el reporte queda en cola en el teléfono y se envía solo cuando vuelva la conexión.</p>';
  $('#sentSub').textContent=ph==='sending'?'Enviando reporte':ph==='queued'?'Por enviar':'Reporte enviado';
  $$('[data-av]').forEach(a=>{a.textContent=initials(cfg.n);});
  show('sent');
}
async function onSentClick(e){
  const b=e.target.closest('[data-s]');if(!b)return;const rid=$('#sentBody').dataset.rid,a=b.dataset.s;
  if(a==='home'){await loadIdx();renderHome();show('home');return;}
  if(a==='view'){viewReadOnly(rid);return;}
  const d=normalize(await DB.get('r:'+rid));
  if(a==='pdf')doPDF(d);
  if(a==='share')doShare(d);
  if(a==='retry'){sentView(rid,{phase:'sending',msg:'Reintentando…'});const r=await pushReport(rid,m=>sentView(rid,{phase:'sending',msg:m}));sentView(rid,r.ok?{}:{phase:'queued',err:r.err});}
}

/* ---------- inicio de la app ---------- */
async function init(){
  buildStatic();bindEditor();bindRec();renderLogo();
  $('#loginCard').addEventListener('click',onLoginClick);
  $('#loginCard').addEventListener('keydown',e=>{if(e.key==='Enter'){const b=$('#loginCard [data-l=login],#loginCard [data-l=activate],#loginCard [data-l=useCode]');if(b&&e.target.tagName!=='TEXTAREA')b.click();}});
  $('#scrHome').addEventListener('click',onHomeClick);
  $('#scrSent').addEventListener('click',onSentClick);
  window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvt=e;if(document.body.dataset.scr==='home')renderInstall();});
  window.addEventListener('online',()=>{if(document.body.dataset.scr==='home')renderHome();processQueue();syncReceipts();});
  window.addEventListener('offline',()=>{if(document.body.dataset.scr==='home')renderHome();});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){processQueue();syncReceipts();}});
  setInterval(()=>{processQueue();syncReceipts();},90000);
  await probeBlobImages();
  const h=location.hash||'';
  if(/[#&]rec=/.test(h)){
    try{pendingRec=await parseRec(decodeURIComponent(h));}catch(err){toast(err.message,'warn');}
    try{history.replaceState(null,'',location.pathname+location.search);}catch(_){}
  }
  if(/[#&]act=/.test(h)){
    try{pendingAct=parseAct(decodeURIComponent(h));}catch(err){toast(err.message,'warn');}
    try{history.replaceState(null,'',location.pathname+location.search);}catch(_){}
  }
  cfg=await DB.get('cfg');
  if(pendingAct){
    if(cfg){const ok=await modal({title:'Nueva activación',html:`<p>Este teléfono ya está activado para <b>${esc(cfg.n)}</b>. ¿Reemplazar por <b>${esc(pendingAct.n)}</b>? Los reportes guardados en el teléfono se conservan.</p>`,buttons:[{t:'Cancelar',v:false},{t:'Reemplazar',v:true,cls:'primary'}]});if(!ok)pendingAct=null;}
    if(pendingAct){loginView('act');return;}
  }
  if(!cfg){loginView('paste');return;}
  loginView('pin');
}
if('serviceWorker' in navigator&&location.protocol==='https:'&&!window.__NO_SW){
  window.addEventListener('load',()=>{navigator.serviceWorker.register('sw.js').catch(e=>console.warn('sw',e));});
  const hadCtl=!!navigator.serviceWorker.controller;let reloaded=false;
  navigator.serviceWorker.addEventListener('controllerchange',()=>{if(!hadCtl||reloaded||pendingAct||document.body.dataset.scr==='edit'||document.body.dataset.scr==='sent')return;reloaded=true;location.reload();});
}
window.__INSP={get recs(){return recs;},get state(){return state;},get idx(){return idx;},get cfg(){return cfg;},parseAct,payloadOf,pushReport,syncReceipts,saveIdx};
init();
})();
