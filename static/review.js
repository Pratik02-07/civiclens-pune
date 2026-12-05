let reviewMap, reviewPin, precise, lookupVersion = 0, publishing = false;
const dbReady = new Promise((resolve,reject)=>{
 const open = indexedDB.open('civiclens-offline',1);
 open.onupgradeneeded = ()=>open.result.createObjectStore('drafts');
 open.onsuccess = ()=>resolve(open.result);
 open.onerror = ()=>reject(open.error);
});
async function draftStore(mode,operation){
 const db = await dbReady;
 return new Promise((resolve,reject)=>{
   const tx = db.transaction('drafts',mode);
   const request = operation(tx.objectStore('drafts'));
   tx.oncomplete = ()=>resolve(request.result);
   tx.onabort = ()=>reject(tx.error);
 });
}
async function saveDraft(){
 try {
   const selected=el('area').selectedOptions[0];
   await draftStore('readwrite',s=>s.put({evidence,voice,note:el('note').value,
     area:selected?.value,coords,gps:Boolean(selected?.dataset.gps)},'current'));
   el('saved').textContent='Saved on this device. Open CivicLens here to continue.';
   el('discard').hidden=false;
 } catch {el('saved').textContent='Could not save on this device. Check available storage.';}
}
el('save').onclick=saveDraft;
el('discard').onclick=async()=>{
 try{await draftStore('readwrite',s=>s.delete('current'));el('discard').hidden=true;el('saved').textContent='Saved copy deleted.';}
 catch{el('saved').textContent='Could not delete the saved copy.';}
};
async function restore(){
 const draft=await draftStore('readonly',s=>s.get('current'));
 if(!draft)return;
 locationRequest++;
 evidence=draft.evidence;showEvidence();el('note').value=draft.note;
 coords=draft.coords;
 if(draft.area){
   let option=Array.from(el('area').options).find(o=>o.value===draft.area);
   if(!option){option=new Option(draft.area,draft.area);el('area').add(option);}
   option.selected=true;
   if(draft.gps){option.dataset.gps='true';option.dataset.coords=JSON.stringify(coords);}
 }
 voice=draft.voice;
 if(voice){el('playback').src=voiceUrl=URL.createObjectURL(voice);el('playback').hidden=el('clear').hidden=false;}
 el('discard').hidden=false;el('saved').textContent='Saved draft restored.';
}
restore().catch(()=>{el('saved').textContent='Device storage unavailable.';});
function connectionState(){
 el('submitReport').textContent=navigator.onLine?'Analyze issue →':'Save offline draft';
}
connectionState();
window.addEventListener('online',connectionState);
window.addEventListener('offline',connectionState);
if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{el('saved').textContent='Offline reopening is unavailable in this browser.';});

function position(){
 if(!el('lat').value || !el('lng').value || !el('lat').validity.valid || !el('lng').validity.valid)
   throw Error('Enter valid latitude and longitude.');
 return {lat:el('lat').valueAsNumber,lng:el('lng').valueAsNumber,precise};
}
async function reviewRequest(action,body){
 const r=await fetch('/api/reviews/'+latest.review_token+'/'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 if(!r.ok){const error=await r.json();throw Error(typeof error.detail==='string'?error.detail:'Check the complaint and location fields.');}
 return r.json();
}
async function locatePin(){
 const version=++lookupVersion;
 el('matches').replaceChildren();el('ward').textContent='Checking ward…';
 try{
   const pin=position();
   reviewPin?.setLatLng([pin.lat,pin.lng]);
   const data=await reviewRequest('location',pin);
   if(version!==lookupVersion)return;
   el('ward').textContent=(data.ward_office?'PMC ward office: '+data.ward_office:'Ward unconfirmed')+
     (precise?'':' · Area preset. Place the pin on the hazard to check nearby reports.');
   for(const report of data.nearby){
     const button=document.createElement('button');
     button.textContent='I see this too · '+report.issue_category+' · '+report.distance_m+' m · '+report.ticket_code;
     button.onclick=()=>publish(report.id);
     el('matches').append(button);
   }
 }catch(e){if(version===lookupVersion)el('ward').textContent=e.message;}
}
function movePin(lat,lng){
 precise=true;el('lat').value=lat.toFixed(6);el('lng').value=lng.toFixed(6);locatePin();
}
for(const id of ['lat','lng'])el(id).oninput=()=>{precise=true;locatePin();};
async function startReview(ticket,file,fromGps){
 latest=ticket;precise=fromGps;
 const summary=el('evidenceSummary');
 summary.replaceChildren();
 for(const [label,value] of [
   ['Visible in the photo or video',ticket.visual_evidence],
   ['Voice note · '+ticket.detected_language,ticket.voice_summary_english],
   ['Needs confirmation',ticket.evidence_limits]
 ]){
   if(!value)continue;
   const title=document.createElement('strong'), detail=document.createElement('p');
   title.textContent=label;detail.textContent=value;summary.append(title,detail);
 }
 summary.hidden=!summary.childElementCount;
 await originalPhoto.load(file.type.startsWith("image/") ? file : null);
 el('result').hidden=false;el('published').hidden=true;el('review').hidden=false;
 el('heading').textContent=ticket.issue_category;el('severity').className=ticket.severity;
 el('severity').textContent=ticket.severity+' · '+ticket.severity_score+'/10';
 el('reason').textContent=ticket.severity_reason;el('code').textContent='';
 el('details').textContent=[ticket.pmc_department,ticket.department_marathi,ticket.recommended_sla_hours+' hour recommended response'].join(' · ');
 el('editMr').value=ticket.ticket_marathi;el('editEn').value=ticket.ticket_english;
 el('place').value=ticket.locality;el('lat').value=ticket.lat??'';el('lng').value=ticket.lng??'';
 el('publishState').textContent='';
 if(window.L){
   if(!reviewMap){
     reviewMap=L.map('reviewMap');
     L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© OpenStreetMap contributors'}).addTo(reviewMap);
     reviewPin=L.marker([18.52,73.85],{draggable:true}).addTo(reviewMap);
     reviewPin.on('dragend',()=>{const p=reviewPin.getLatLng();movePin(p.lat,p.lng);});
     reviewMap.on('click',e=>movePin(e.latlng.lat,e.latlng.lng));
   }
   reviewMap.invalidateSize().setView([ticket.lat??18.52,ticket.lng??73.85],16);
 }
 el('result').focus();await locatePin();
}
async function publish(confirmId=null){
 if(publishing)return;
 publishing=true;el('publish').disabled=true;el('submitReport').disabled=true;
 try{
   const device=localStorage.getItem('civic-device')||crypto.randomUUID();
   localStorage.setItem('civic-device',device);
   const body={...position(),device,locality:el('place').value.trim(),ticket_english:el('editEn').value.trim(),ticket_marathi:el('editMr').value.trim(),confirm:confirmId};
   if(!confirmId)body.photo=originalPhoto.exportPhoto();
   const ticket=await reviewRequest('publish',body);
   latest=ticket;
   el('evidenceSummary').hidden=true;
   el('review').hidden=true;el('published').hidden=false;
   el('heading').textContent=ticket.issue_category;el('severity').className=ticket.severity;
   el('severity').textContent=ticket.severity+' · '+ticket.severity_score+'/10';
   el('reason').textContent=ticket.severity_reason;
   el('code').textContent=ticket.ticket_code;
   el('details').textContent=[ticket.pmc_department,ticket.locality,ticket.ward_office||'Ward unconfirmed'].join(' · ');
   el('mr').click();
   el('share').href='https://wa.me/?text='+encodeURIComponent([ticket.ticket_code,el('details').textContent,ticket.ticket_marathi,ticket.ticket_english,'https://maps.google.com/?q='+ticket.lat+','+ticket.lng].join('\n'));
   el('pmcChat').hidden=!ticket.whatsapp;
   if(ticket.whatsapp)el('pmcChat').href='https://wa.me/'+ticket.whatsapp.replace(/\D/g,'');
   statusText(confirmId?'Sighting recorded on the existing report.':'Published to Civic Pulse.');
   await refresh().catch(()=>el('mapState').textContent='Refresh to load published reports.');
   map?.flyTo([ticket.lat,ticket.lng],15);
 }catch(e){el('publishState').textContent=e.message;}
 finally{publishing=false;el('publish').disabled=false;el('submitReport').disabled=false;}
}
el('publish').onclick=()=>publish();


