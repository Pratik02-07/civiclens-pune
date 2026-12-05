const cacheName='civiclens-shell-v2';
const assets=['/','/static/styles.css','/static/app.js','/static/review.js','/static/photos.js','/api/areas'];
self.addEventListener('install',event=>event.waitUntil(caches.open(cacheName).then(c=>c.addAll(assets)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url);
 if(event.request.method!=='GET'||url.origin!==self.location.origin||!assets.includes(url.pathname))return;
 event.respondWith(fetch(event.request).then(async response=>{
   if(response.ok){const cache=await caches.open(cacheName);await cache.put(event.request,response.clone());}
   return response;
 }).catch(()=>caches.match(event.request)));
});

