/* global self, fetch, Response, URL */

// No cache, storage, background sync, session handling or replay. Navigation
// remains network-first; only a generic document is returned when offline.
const offlinePage='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Offline / Офлайн</title><style>body{font:1rem system-ui;margin:2rem;max-width:36rem;line-height:1.5}a{color:inherit}</style></head><body><main><h1>You are offline</h1><p>No private data is available offline. Reconnect to continue.</p><p lang="uk">Ви офлайн. Підключіться до мережі, щоб працювати з даними.</p><a href="/">Try again / Спробувати знову</a></main></body></html>';

function isAppDocument(request){
  if(request.method!=='GET'||request.mode!=='navigate')return false;
  const url=new URL(request.url);
  if(url.origin!==self.location.origin)return false;
  return ['/', '/login','/register','/forgot-password','/reset-password','/app'].includes(url.pathname)||url.pathname.startsWith('/app/');
}
self.addEventListener('fetch',event=>{
  if(!isAppDocument(event.request))return;
  event.respondWith(fetch(event.request,{cache:'no-store'}).catch(()=>new Response(offlinePage,{
    status:503,
    headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'"},
  })));
});
