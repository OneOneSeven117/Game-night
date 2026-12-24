// Network first, cached copy when offline.
const CACHE='gn3';
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;
  e.respondWith(fetch(e.request).then(r=>{const c=r.clone();if(r.ok)caches.open(CACHE).then(x=>x.put(e.request,c));return r}).catch(()=>caches.match(e.request)));
});
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(['./','index.html','style.css','cast-duel/','cast-duel/titles.json','cast-duel/dm.woff2','cast-duel/anton.woff2','reel-to-reel/','reel-to-reel/style.css','reel-to-reel/game.js','reel-to-reel/peerjs.min.js','reel-to-reel/data.json']))));
// Clear files left over from older versions.
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k))))));
