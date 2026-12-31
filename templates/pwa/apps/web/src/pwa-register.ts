// Optional module, only registered by the built frontend in a secure context.
// Do not register service workers against the hot-reloading development server.
if(import.meta.env.PROD&&window.isSecureContext&&'serviceWorker' in navigator){
  const register=()=>{void navigator.serviceWorker.register('/pwa-sw.js',{scope:'/'}).catch(()=>undefined)};
  if(document.readyState==='complete')register();
  else window.addEventListener('load',register,{once:true});
}
