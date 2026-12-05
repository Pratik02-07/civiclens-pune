const el=id=>document.getElementById(id);
const statusText=text=>el('status').textContent=text;
let areas={},coords,voice,recorder,timer,latest,previewUrl,voiceUrl;
const colors={Critical:'#bf2646',Medium:'#bc7600',Low:'#168257'};
const map=window.L?.map('map').setView([18.5204,73.8567],12);
const pins=map && L.layerGroup().addTo(map);
if(map)L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© OpenStreetMap contributors'}).addTo(map);
async function refresh(fit = false){
 const data=await (await fetch('/api/tickets')).json();
 el('total').textContent = data.total;
 el('critical').textContent = data.counts.Critical || 0;
 el('departments').textContent = data.departments_active;
 const points = [];
 pins?.clearLayers();
 for(const t of data.tickets)if(map && t.lat!=null && t.lng!=null){
 points.push([t.lat,t.lng]);
 const popup=document.createElement('div');
 popup.textContent=[t.issue_category,t.pmc_department,t.ward_office,t.locality,t.severity,t.sightings?'Seen on '+t.sightings+' device(s)':'',t.model_used==='Demo seed'?'Example report':''].filter(Boolean).join(' · ');
 const recheckButton=document.createElement("button");recheckButton.textContent="Recheck this spot";
 recheckButton.onclick=()=>openSpot(t.id);popup.append(document.createElement("br"),recheckButton);
 L.circleMarker([t.lat,t.lng],{radius:8,color:colors[t.severity],fillOpacity:.8}).bindPopup(popup).addTo(pins);}
 if(fit && points.length) map.fitBounds(points,{padding:[32,32],maxZoom:15});
}
refresh(true).catch(()=>el('mapState').textContent='Reports could not be loaded.');
if(!map) el('mapState').textContent='The map is unavailable.';
fetch('/api/areas').then(r=>r.json()).then(data=>{areas=data;for(const key of Object.keys(data))el('area').add(new Option(key,key));}).catch(()=>statusText('Area list unavailable. You can save evidence offline.'));
let locationRequest = 0;
el('area').onchange = () => {
 locationRequest++;
 const selected = el('area').selectedOptions[0];
 coords = selected.dataset.gps ? JSON.parse(selected.dataset.coords) : areas[selected.value];
 el('gpsState').textContent = '';
};
function locate(){
 const request = ++locationRequest;
 const unavailable = () => {
   if(request === locationRequest) el('gpsState').textContent = 'GPS unavailable. Select a Pune area.';
 };
 if(!navigator.geolocation){unavailable();return;}
 el('gpsState').textContent = 'Locating you… You can also select an area.';
 navigator.geolocation.getCurrentPosition(async pos => {
   if(request !== locationRequest) return;
   coords = [pos.coords.latitude,pos.coords.longitude];
   el('area').querySelector('[data-gps]')?.remove();
   const opt = new Option('Current GPS location','Current GPS location',true,true);
   opt.dataset.gps = 'true';
   opt.dataset.coords = JSON.stringify(coords);
   el('area').add(opt);
   el('gpsState').textContent = 'GPS location selected.';
   try {
     const url = new URL('https://nominatim.openstreetmap.org/reverse');
     url.search = new URLSearchParams({format:'json',lat:coords[0],lon:coords[1]});
     const response = await fetch(url,{signal:AbortSignal.timeout(2000)});
     const {address} = await response.json();
     if(request === locationRequest) opt.text = opt.value = address.suburb || address.city || opt.value;
   } catch { /* Raw GPS remains usable offline. */ }
 }, unavailable, {timeout:8000});
}
el('gps').onclick = locate;
const initialRequest = locationRequest;
navigator.permissions?.query({name:'geolocation'}).then(permission => {
 if(permission.state === 'granted' && locationRequest === initialRequest) locate();
}).catch(()=>{});
el('choose').onclick=()=>el('media').click();
let evidence;
el('media').onchange=()=>{evidence=el('media').files[0];showEvidence();};
function showEvidence(){const f=evidence;el('preview').replaceChildren();el('chooseText').textContent=f?'Replace photo or video':'Add photo or video';el('rejection').hidden=true;statusText('');if(previewUrl)URL.revokeObjectURL(previewUrl);if(!f)return;
 const node=document.createElement(f.type.startsWith('video/')?'video':'img');node.alt='Selected evidence';node.controls=true;node.src=previewUrl=URL.createObjectURL(f);el('preview').append(node);};
async function compress(file){
 if(!file.type.startsWith('image/'))return file;
 const img=await createImageBitmap(file);const scale=Math.min(1,1024/Math.max(img.width,img.height));const c=document.createElement('canvas');
 c.width=Math.max(1,Math.round(img.width*scale));c.height=Math.max(1,Math.round(img.height*scale));c.getContext('2d').drawImage(img,0,0,c.width,c.height);img.close();
 return await new Promise(resolve=>c.toBlob(resolve,'image/jpeg',.78))||file;
}
el('record').onclick=async()=>{
 if(recorder?.state==='recording'){recorder.stop();return;}
 try{const stream=await navigator.mediaDevices.getUserMedia({audio:true});const mime=['audio/webm','audio/mp4'].find(t=>MediaRecorder.isTypeSupported(t));
 recorder=new MediaRecorder(stream,mime?{mimeType:mime}:{});const chunks=[];let seconds=0;
 recorder.ondataavailable=e=>chunks.push(e.data);recorder.onstop=()=>{clearInterval(timer);stream.getTracks().forEach(t=>t.stop());voice=new Blob(chunks,{type:recorder.mimeType});if(voiceUrl)URL.revokeObjectURL(voiceUrl);
 el('playback').src=voiceUrl=URL.createObjectURL(voice);el('playback').hidden=el('clear').hidden=false;el('record').textContent='Record again';el('submitReport').disabled=false;};
 recorder.start();el('submitReport').disabled=true;el('record').textContent='Stop · 0s';timer=setInterval(()=>{el('record').textContent='Stop · '+(++seconds)+'s';if(seconds>=10)recorder.stop();},1000);
 }catch{statusText('Microphone unavailable. You can add a written note.');}};
el('clear').onclick=()=>{voice=null;el('playback').removeAttribute('src');el('playback').hidden=el('clear').hidden=true;el('record').textContent='Record voice note';};
function language(id){
 el('ticket').lang=id;
 el('ticket').textContent=id==='mr'?latest.ticket_marathi:latest.ticket_english;
 for(const lang of ['en','mr']) el(lang).setAttribute('aria-pressed',String(id===lang));
 el('copyState').textContent='';
}
el('mr').onclick=()=>language('mr');
el('en').onclick=()=>language('en');
el('copy').onclick=async()=>{
 try{await navigator.clipboard.writeText([latest.ticket_code,el('details').textContent,el('ticket').textContent].join('\n'));el('copyState').textContent='Complaint copied.';}
 catch{el('copyState').textContent='Select the complaint text to copy.';}
};
el('report').onsubmit=async event=>{
 event.preventDefault();
 if(!navigator.onLine){await saveDraft();return;}
 const missingMedia=!evidence, missingArea=!el('area').value;
 if(missingMedia || missingArea){statusText([missingMedia && 'Add a photo or video.',missingArea && 'Choose a location.'].filter(Boolean).join(' '));el(missingMedia?'choose':'area').focus();return;}
 el('rejection').hidden=true;el('submitReport').disabled=true;el('result').hidden=true;
 const steps=['Inspecting visual evidence…','Processing voice and PMC routing…','Drafting Marathi and English ticket…'];let i=0;statusText(steps[i]);const loading=setInterval(()=>statusText(steps[Math.min(++i,2)]),2200);
 try{const fd=new FormData();const file=evidence;if(file.size>(file.type.startsWith('video/')?15:8)*1048576)throw Error('Photo limit is 8 MB. Video limit is 15 MB.');
 fd.set('media',await compress(file),'evidence');if(voice)fd.set('audio',voice,'voice');fd.set('note',el('note').value);fd.set('locality',el('area').value);
 if(coords){fd.set('lat',coords[0]);fd.set('lng',coords[1]);}
 const r=await fetch('/api/analyze',{method:'POST',body:fd});const t=await r.json();if(!r.ok)throw Error(typeof t.detail==='string'?t.detail:'Check your submission.');
 if(!t.is_valid_civic_issue){
   el('rejection').hidden=false;
   el('rejection').textContent='Not a civic issue. '+t.rejection_reason;
   statusText('Replace the photo or video to try again.');
   el('choose').focus();
   return;
 }
 await startReview(t,file,Boolean(el('area').selectedOptions[0]?.dataset.gps));
 statusText('Review your complaint before publishing.');
 }catch(e){statusText(e.message);}finally{clearInterval(loading);el('submitReport').disabled=false;}
};






