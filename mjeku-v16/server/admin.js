// Veprimet e operatorit. Nuk kanë endpoint: thirren nga scripts/ me qasje në databazë.
export async function setVerification(tx,email,role,status){
 if(!['doctor','pharmacy'].includes(role)||!['verified','rejected','pending'].includes(status))throw Error('Roli duhet doctor ose pharmacy; statusi verified, rejected ose pending.')
 return tx(async t=>{
  const [row]=await t('update accounts set verification=$1 where email=$2 and role=$3 returning id,name,verification',status,String(email).trim().toLowerCase(),role)
  if(!row)throw Error('Llogaria nuk u gjet.')
  // A rejected or paused professional leaves every open session.
  if(status!=='verified')await t('delete from sessions where owner=$1',row.id)
  await t("insert into audit_logs(actor,action,target,detail) values(null,'verification',$1,$2)",row.id,JSON.stringify({status}))
  await t('insert into events(owner,body) values($1,$2)',row.id,status==='verified'?'Profili u verifikua. Tani mund të pranosh pacientë.':'Profili nuk është i verifikuar. Kontakto operatorin.')
  return row
 })
}
