import { brand } from '@full-saas/ui/brand';

function escapeHtml(value:string){
  return value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
}
// Generate static metadata from the same brand config served by the React home.
export function renderPublicMetadata(html:string,config=brand){
  const name=escapeHtml(config.name),description=escapeHtml(config.publicDescription.en);
  return html.replace(/<title>[^<]*<\/title>/u,()=>`<title>${name}</title>`)
    .replace('</head>',()=>`<meta name="description" content="${description}" /><meta property="og:title" content="${name}" /><meta property="og:description" content="${description}" /><meta property="og:type" content="website" /></head>`);
}
