function replace(content:string,before:string,after:string){
  const first=content.indexOf(before);
  if(first<0||content.indexOf(before,first+before.length)>=0)throw Error('Email integration anchor missing or ambiguous.');
  return content.slice(0,first)+after+content.slice(first+before.length);
}
export function emailManifest(file:string,content:string):string{
  switch(file){
    case 'package.json':{
      const manifest=JSON.parse(content) as {scripts:Record<string,string>};
      manifest.scripts['auth:deliver-mail']='node scripts/local-email-deliver.mjs';
      return JSON.stringify(manifest,null,2)+'\n';
    }
    case 'tests/auth-local.test.ts':{
      const names=['0016_two_factor.sql','0015_admin_approval.sql','0014_team_invites.sql','0013_tenant_isolation.sql','0012_google_identity.sql','0011_webhook_receipts.sql','0010_usage_analytics.sql','0009_api_keys.sql','0008_private_storage.sql','0007_notification_reads.sql'];
      let result=content;
      for(const target of ['db','upgrade']){
        const indent=target==='db'?'  ':'    ';
        const anchors=names.map(name=>"await migrate("+target+",['"+name+"']);").concat(target==='db'?'await migrate(db,migrations);':'await migrate(upgrade,migrations.slice(-1));');
        const last=anchors.find(anchor=>result.includes(indent+anchor));
        if(!last)throw Error('Email migration anchor missing.');
        result=replace(result,indent+last,indent+last+"\n"+indent+"await migrate("+target+",['0017_email_delivery.sql']);");
      }
      return result;
    }
    case 'scripts/local-restore-proof.mjs':{
      const end="\n`;\nconst snapshotQuery=";
      const seed=`\nINSERT INTO app_email_delivery(mail_id,payload_digest,operation_id,state,attempts,created_at,updated_at,lease_until)
  VALUES('00000000-0000-4000-8000-000000000001','aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa','00000000-0000-4000-8000-000000000002','claimed',1,1735689600000,1735689600000,1735689630000);
UPDATE app_email_delivery SET state='accepted',provider_id='synthetic-delivery-receipt',updated_at=1735689600001,lease_until=1735689600001 WHERE mail_id='00000000-0000-4000-8000-000000000001';`;
      let result=replace(content,end,seed+end);
      result=replace(result,'  (SELECT count(*) FROM d1_migrations) AS migrations,','  (SELECT count(*) FROM d1_migrations) AS migrations,\n  (SELECT count(*) FROM app_email_delivery WHERE state=\'accepted\' AND attempts=1 AND provider_id=\'synthetic-delivery-receipt\') AS mailReceipt,');
      result=replace(result,'row.sessions!==0','row.sessions!==0||row.mailReceipt!==1');
      const denied="    denied(target,\"UPDATE app_access_audit SET next_state='active' WHERE operation_id='fixture-suspension'\",'access audit immutable');";
      return replace(result,denied,denied+"\n    denied(target,\"UPDATE app_email_delivery SET state='retryable' WHERE mail_id='00000000-0000-4000-8000-000000000001'\",'mail delivery receipt immutable');");
    }
    default:return content;
  }
}
