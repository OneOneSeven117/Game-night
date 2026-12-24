// Network first, cached copy when offline.
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;
  e.respondWith(fetch(e.request).then(r=>{const c=r.clone();if(r.ok)caches.open('gn').then(x=>x.put(e.request,c));return r}).catch(()=>caches.match(e.request)));
});
self.addEventListener('install',e=>e.waitUntil(caches.open('gn').then(c=>c.addAll(['./','index.html','style.css','split-map.html','map.js','cast-duel/','cast-duel/titles.json','cast-duel/dm.woff2','cast-duel/anton.woff2']))));
