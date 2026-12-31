// Only the selected PWA overlay is applied, on freshly rendered files.
function insert(content:string,anchor:string,addition:string):string{
  if(!content.includes(anchor))throw Error('PWA integration anchor missing.');
  return content.replace(anchor,addition+anchor);
}
export function pwaManifest(file:string,content:string):string{
  if(file==='apps/web/index.html'){
    const head=insert(content,'</head>','<link rel="manifest" href="/pwa.webmanifest" /><link rel="apple-touch-icon" href="/pwa-icon-192.png" />');
    return insert(head,'</body>','<script type="module" src="/src/pwa-register.ts"></script>');
  }
  if(file==='package.json'){
    const manifest=JSON.parse(content) as {scripts:Record<string,string>};
    if(manifest.scripts['test:pwa'])throw Error('PWA script collision.');
    manifest.scripts['test:pwa']='playwright test --config playwright.pwa.config.ts';
    return JSON.stringify(manifest,null,2)+'\n';
  }
  if(file==='.github/workflows/ci.yml'){
    const anchor='      - run: npm run test:e2e\n';
    if(!content.includes(anchor))throw Error('PWA CI integration anchor missing.');
    return content.replace(anchor,anchor+'      - run: npm run test:pwa\n');
  }
  return content;
}
export function pwaIcon(path:string,text:string):Buffer{
  const size=path.includes('-192.')?192:512;
  const encoded=text.trim(),bytes=Buffer.from(encoded,'base64');
  if(bytes.toString('base64')!==encoded||bytes.length<24||
     !bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))||
     bytes.toString('ascii',12,16)!=='IHDR'||bytes.readUInt32BE(16)!==size||bytes.readUInt32BE(20)!==size)throw Error('Invalid bundled PWA icon.');
  return bytes;
}
