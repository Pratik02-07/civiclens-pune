function photoEditor(container) {
  container.className = 'redactor';
  container.innerHTML = '<p>Tap a face or number plate, or drag across a region to obscure it.</p><canvas aria-label="Preview of the public photo"></canvas><button type="button">Undo last region</button><label><input type="checkbox"> Include this reviewed photo publicly</label>';
  const canvas = container.querySelector('canvas');
  const consent = container.querySelector('input');
  const undo = container.querySelector('button');
  const ctx = canvas.getContext('2d');
  const base = document.createElement('canvas');
  const regions = [];
  let start, version = 0;
  container.hidden = true;
  function draw(extra) {
    ctx.drawImage(base, 0, 0);
    for (const box of extra ? [...regions, extra] : regions) {
      const {x,y,w,h} = box;
      const sample = document.createElement('canvas');
      sample.width = Math.max(1, Math.floor(w / 20));
      sample.height = Math.max(1, Math.floor(h / 20));
      sample.getContext('2d').drawImage(base,x,y,w,h,0,0,sample.width,sample.height);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(sample,x,y,w,h);
    }
    undo.disabled = !regions.length;
  }
  function point(event) {
    const rect = canvas.getBoundingClientRect();
    return [(event.clientX-rect.left)*canvas.width/rect.width,(event.clientY-rect.top)*canvas.height/rect.height];
  }
  function region(end) {
    let [x,y] = start;
    let [u,v] = end;
    if(Math.abs(x-u)+Math.abs(y-v)<6) {
      const r=Math.max(10,canvas.width*.055);
      x-=r;y-=r;u=x+2*r;v=y+2*r;
    }
    const left=Math.max(0,Math.min(x,u)), top=Math.max(0,Math.min(y,v));
    return {x:left,y:top,w:Math.max(1,Math.min(canvas.width,Math.max(x,u))-left),h:Math.max(1,Math.min(canvas.height,Math.max(y,v))-top)};
  }
  canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);start=point(e);consent.checked=false;};
  canvas.onpointermove=e=>{if(start)draw(region(point(e)));};
  canvas.onpointerup=e=>{if(start){regions.push(region(point(e)));start=null;draw();}};
  canvas.onpointercancel=()=>{start=null;draw();};
  undo.onclick=()=>{regions.pop();consent.checked=false;draw();};
  return {
    async load(file) {
      const current=++version;
      consent.checked=false;container.hidden=true;regions.length=0;start=null;
      if(!file)return;
      const image=await createImageBitmap(file);
      try {
        if(current!==version)return;
        const scale=Math.min(1,1024/Math.max(image.width,image.height));
        canvas.width=base.width=Math.max(1,Math.round(image.width*scale));
        canvas.height=base.height=Math.max(1,Math.round(image.height*scale));
        base.getContext('2d').drawImage(image,0,0,base.width,base.height);
        draw();container.hidden=false;
      } finally {image.close();}
    },
    exportPhoto() {
      if(container.hidden || !consent.checked)return null;
      return {jpeg:canvas.toDataURL('image/jpeg',.82).split(',')[1],consent:true};
    }
  };
}
const originalPhoto=photoEditor(document.getElementById('originalEditor'));
const afterPhoto=photoEditor(document.getElementById('afterEditor'));
let spotId, historyVersion=0, requestId;
async function showHistory(id) {
  const version=++historyVersion;
  const r=await fetch('/api/tickets/'+id+'/observations');
  if(!r.ok)throw Error('Could not load the report history.');
  const {ticket,photos}=await r.json();
  if(version!==historyVersion)return;
  el('spot').textContent=ticket.issue_category+' · '+ticket.locality+' · '+ticket.ticket_code;
  const panel=el('comparison');
  panel.replaceChildren();
  const original=photos.find(p=>p.kind==='Original report');
  if(!original){
    const text=document.createElement('p');text.textContent='No public photo with the original report.';panel.append(text);
  }
  for(const p of [original,...photos.filter(p=>p!==original)].filter(Boolean)){
    const figure=document.createElement('figure'), img=document.createElement('img'), caption=document.createElement('figcaption');
    img.alt=p.kind+' at '+ticket.locality;img.src='/api/photos/'+p.id;img.loading='lazy';
    caption.textContent=(p===original?p.kind:'Resident observation · '+p.kind)+' · '+new Date(p.created_at).toLocaleString();
    figure.append(img,caption);panel.append(figure);
  }
}
async function openSpot(id){
  spotId=id;requestId=crypto.randomUUID();
  el('afterFile').value='';afterPhoto.load(null);el('condition').selectedIndex=0;
  el('history').hidden=false;el('history').focus();el('spot').textContent='Loading report…';
  el('comparison').replaceChildren();el('observationStatus').textContent='';
  try{await showHistory(id);}catch(e){if(id===spotId)el('observationStatus').textContent=e.message;}
}
document.getElementById('afterFile').onchange=async e=>{
  const file=e.target.files[0];requestId=crypto.randomUUID();el('observationStatus').textContent='';
  if(file?.size>8*1024**2){await afterPhoto.load(null);el('observationStatus').textContent='Choose a photo under 8 MB.';return;}
  try{await afterPhoto.load(file);}catch{el('observationStatus').textContent='Could not open this image.';}
};
document.getElementById('postObservation').onclick=async()=>{
  const id=spotId, photo=afterPhoto.exportPhoto();
  if(!photo){el('observationStatus').textContent='Choose a follow-up photo and approve the public preview.';return;}
  el('postObservation').disabled=true;
  try{
    const r=await fetch('/api/tickets/'+id+'/observations',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({photo,kind:el('condition').value,request_id:requestId})});
    if(!r.ok)throw Error('Could not publish the observation. Please retry.');
    if(id!==spotId)return;
    el('afterFile').value='';await afterPhoto.load(null);requestId=crypto.randomUUID();
    el('observationStatus').textContent='Resident observation published.';await showHistory(id);
  }catch(e){if(id===spotId)el('observationStatus').textContent=e.message;}
  finally{el('postObservation').disabled=false;}
};
