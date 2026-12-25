const version='mjeku-shell-1'
const shell=['/','/main.css','/icons.js','/client.js','/config.js','/cities.js','/manifest.webmanifest','/assets/icon192.png','/assets/icon512.png','/assets/consult.webp','/assets/DMSans_400Regular.ttf','/assets/DMSans_700Bold.ttf']
self.addEventListener('install',e=>e.waitUntil(caches.open(version).then(c=>c.addAll(shell))))
self.addEventListener('fetch',e=>{
 const url=new URL(e.request.url)
 if(e.request.method==='GET'&&url.origin===location.origin&&shell.includes(url.pathname))
  e.respondWith(fetch(e.request).catch(()=>caches.match(url.pathname)))
})
