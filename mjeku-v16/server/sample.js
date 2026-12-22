// Të dhënat fiktive të provës lokale. Krijohen një herë: një rinisje nuk i përsërit.
import {randomBytes} from 'node:crypto'
import {setVerification} from './admin.js'
export const samples={patient:'Arta · Demo',doctor:'Dr. Luan · Demo',pharmacy:'Vita · Demo'}
export const sampleEmail=role=>role+'@sample.invalid'
export async function seed(tx){
 const ids={}
 const fresh=await tx(async t=>{
  let created=false
  for(const [role,name] of Object.entries(samples)){
   // No one can sign in with a password: the hash is random. The preview opens these accounts by role.
   const salt=randomBytes(32).toString('hex')
   const [a]=await t("insert into accounts(email,role,name,city,specialty,lat,lng,password_hash,recovery) values($1,$2,$3,'Vushtrri',$4,42.823,20.967,$5,$6) on conflict(email,role) do nothing returning id",
    sampleEmail(role),role,name,role==='doctor'?'Mjekësi familjare':'',salt+':'+randomBytes(64).toString('hex'),randomBytes(32).toString('hex'))
   ids[role]=a?.id||(await t('select id from accounts where email=$1 and role=$2',sampleEmail(role),role))[0].id
   created||=!!a
  }
  if(!created)return false
  await t("insert into inventory values ($1,'produkti a',30,250),($1,'produkti b',15,400)",ids.pharmacy)
  await t("insert into visits(patient,doctor,slot,reason) values($1,$2,date_trunc('hour',now())+interval '1 day','Kontroll i ri · demo')",ids.patient,ids.doctor)
  const [v]=await t("insert into visits(patient,doctor,slot,reason,status,report) values($1,$2,date_trunc('minute',now())-interval '1 day','Vizitë prove','completed','Raport demonstrues') returning id",ids.patient,ids.doctor)
  const [r]=await t("insert into rx(visit,instructions) values($1,'Vetëm për simulim') returning id",v.id)
  await t("insert into lines values ($1,'produkti a',1),($1,'produkti b',2)",r.id)
  return true
 })
 // The same operator step as for real professionals, and only for these fictive profiles.
 if(fresh)for(const role of ['doctor','pharmacy'])await setVerification(tx,sampleEmail(role),role,'verified')
 return ids
}
