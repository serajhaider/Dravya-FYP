const {DatabaseSync}=require('node:sqlite');
const db=new DatabaseSync('/home/node/.n8n/database.sqlite',{readOnly:true});
const rows=db.prepare("SELECT e.id,e.startedAt FROM execution_entity e JOIN execution_data d ON d.executionId=e.id WHERE e.workflowId=? AND e.status='success' AND length(d.data)>100000 ORDER BY e.id").all('PBNotttuhuXkHOat');
const keys=['sn','rowTotal','lotDetailID','lotNo','skillName','companyName','countryName','salaryStr','currency','deadLine','deadLineDate','applicationDeadline','applicationDeadlineAt','application_deadline_at','recruitmentStatus','lotStatus','jobStatus','applicationStatus','isOpen','isClosed','isWithdrawn','isCancelled'];
for(const x of rows){
 const a=JSON.parse(db.prepare('SELECT data FROM execution_data WHERE executionId=?').get(x.id).data);
 const get=v=>typeof v==='string' && /^\d+$/.test(v)?a[Number(v)]:v;
 const run=get(get(a[0].resultData).runData);
 const node=k=>get(get(run[k])?.[0]);
 const output=k=>get(get(get(node(k)?.data)?.main)?.[0])||[];
 const extracted=output('Extract Unique DOFE Lots');
 if(!extracted.length)continue;
 const listings=extracted.flatMap(v=>{
 const raw=get(get(get(v).json)?.raw_json); if(!raw)return [];
 return [Object.fromEntries(keys.filter(k=>k in raw).map(k=>[k,get(raw[k])]).filter(([k,v])=>['number','boolean','string'].includes(typeof v)||v===null))];
 });
 console.log(JSON.stringify({execution:x.id,observedAt:new Date(node('Extract Unique DOFE Lots').startTime).toISOString(),extracted:extracted.length,saved:output('Insert New Lots').length,listings}));
}
db.close()
