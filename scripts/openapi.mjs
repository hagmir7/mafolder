import {execFileSync} from 'node:child_process';
import {writeFileSync,mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const routes=JSON.parse(execFileSync('php',['artisan','route:list','--path=api/v1','--json'],{cwd:root+'/backend',encoding:'utf8'}));
const string={type:'string'},integer={type:'integer'},boolean={type:'boolean'};
const object=(properties,required=[])=>({type:'object',properties,required});
const nullable=s=>({...s,type:[s.type,'null']});
const file=object({name:{type:'string',maxLength:240},size:{type:'integer',minimum:1} },['name','size']);
const settings={title:{type:['string','null'],maxLength:100,description:'Optional. If omitted or blank on creation, uses the first filename truncated to 100 characters. Clearing an existing title also restores the filename.'},message:nullable({type:'string',maxLength:3000}),password:nullable({type:'string',minLength:8,maxLength:128}),days:{type:'integer',minimum:1,maximum:30},download_limit:nullable({type:'integer',minimum:1,maximum:100000}),notify:boolean};
const transfer={...settings,id:{type:'string',format:'uuid'},token:string,state:{type:'string',enum:['uploading','processing','ready','failed','expired','revoked','deleted']},expires_at:{type:'string',format:'date-time'},download_count:integer,protected:boolean,files:{type:'array',items:object({id:{type:'string',format:'uuid'},name:string,size:integer,state:string,mime:nullable(string),preview:boolean})}};
delete transfer.password;delete transfer.days;transfer.title={type:'string',maxLength:100};transfer.malware_scanning_enabled=boolean;transfer.files.items.properties.malware_scanned=nullable(boolean);
const error=object({message:string,errors:{type:'object',additionalProperties:{type:'array',items:string}}});
const schemas={Error:error,Transfer:object(transfer),CreateTransfer:object({...settings,files:{type:'array',minItems:1,maxItems:100,items:file}},['files']),EditTransfer:object({...settings,state:{type:'string',enum:['revoked']}}),User:object({id:integer,name:string,email:{type:'string',format:'email'},email_verified_at:nullable({type:'string',format:'date-time'}),is_admin:boolean,suspended:boolean,notify_downloads:boolean}),Download:object({url:{type:'string',format:'uri'},expires_at:{type:'string',format:'date-time'},replayed:boolean},['url','expires_at'])};
const ref=name=>({'$ref':'#/components/schemas/'+name});
const json=schema=>({'application/json':{schema}});
const paths={};
for(const route of routes){
 const path='/'+route.uri;paths[path]??={};
 for(const method of route.method.split('|').filter(m=>m!=='HEAD')){
  const action=route.action.split('@').at(-1);const admin=path.includes('/admin/');const auth=path.includes('/auth/');
  const op={operationId:route.action.split('\\').at(-1).replace('@','_')+'_'+method.toLowerCase(),tags:[admin?'Admin':auth?'Authentication':path.includes('/public/')?'Recipient':'Transfers'],summary:action.replace(/([A-Z])/g,' $1'),parameters:[],responses:{'200':{description:'Successful response',content:json({type:'object'})},'401':{description:'Session authentication required',content:json(ref('Error'))},'403':{description:'Not authorized',content:json(ref('Error'))},'404':{description:'Not found',content:json(ref('Error'))},'409':{description:'Lifecycle or idempotency conflict',content:json(ref('Error'))},'410':{description:'Expired, revoked, unavailable, or download limit reached',content:json(ref('Error'))},'419':{description:'CSRF session/token mismatch',content:json(ref('Error'))},'422':{description:'Validation failed',content:json(ref('Error'))},'423':{description:'Transfer password required',content:json(ref('Error'))},'429':{description:'Rate limited',content:json(ref('Error'))}},security:admin||auth&&!['login','register','forgot','reset'].includes(action)?[{session:[]}]:[{session:[]},{}]};
  for(const name of path.matchAll(/\{(\w+)\}/g))op.parameters.push({name:name[1],in:'path',required:true,schema:name[1]==='action'?{type:'string',enum:['init','sign','parts','complete','abort']}:string});
  if(method==='GET' && ['index','transfers','users','activity','reports','auditLog'].includes(action)){op.parameters.push({name:'page',in:'query',schema:{type:'integer',minimum:1}});if(['index','transfers','users'].includes(action))op.parameters.push({name:'q',in:'query',schema:string});if(action==='index')op.parameters.push({name:'state',in:'query',schema:transfer.state});}
  if(!path.includes('/public/')&&!admin&&path.includes('/transfers/{transfer}')){op.parameters.push({name:'X-Management-Token',in:'header',schema:string,description:'Separate guest management credential. Never include in a URL. Registered owners use their session.'});op.security=[{session:[]},{guestManagement:[]}];}
  if(!['GET','HEAD'].includes(method)){op.parameters.push({name:'X-XSRF-TOKEN',in:'header',required:true,schema:string,description:'URL-decoded XSRF-TOKEN cookie obtained from GET /sanctum/csrf-cookie. Required on every mutation, including guests.'});}
  let body;
  if(action==='store')body=path==='/api/v1/contact'?object({name:{type:'string',maxLength:100},email:{type:'string',format:'email',maxLength:254},topic:{type:'string',enum:['support','privacy','copyright','abuse','feedback']},message:{type:'string',minLength:20,maxLength:5000}},['name','email','topic','message']):ref('CreateTransfer');if(action==='update')body=ref('EditTransfer');
  if(action==='upload') {body=object({partNumber:{type:'integer',minimum:1,maximum:10000}});op.description='init returns a single PUT URL or multipart handle. sign requires partNumber. parts reconciles provider state. complete validates size and seals the object; duplicate completion is harmless. abort fails the transfer and queues cleanup. Multipart provider IDs and object keys are never accepted from the browser.';}
  if(['login','register','forgot','reset'].includes(action)){const fields={email:{type:'string',format:'email'}};if(action!=='forgot')fields.password={type:'string',minLength:action==='login'?1:12};if(['register','reset'].includes(action))fields.password_confirmation=string;if(action==='register')fields.name=string;if(action==='reset')fields.token=string;body=object(fields,Object.keys(fields));}
  if(action==='profile')body=object({name:string,notify_downloads:boolean,current_password:string,password:{type:'string',minLength:12},password_confirmation:string});
  if(action==='unlock')body=object({password:{type:'string',maxLength:128}},['password']);
  if(action==='download'){body=object({idempotency_key:{type:'string',format:'uuid'}},['idempotency_key']);op.responses['200'].content=json(ref('Download'));op.description='target is a transfer file UUID or archive. One new authorization consumes one count. Same-key retries within the authorization TTL consume no additional count. Expired keys require a new key.';}
  if(action==='report')body=object({reason:{type:'string',minLength:10,maxLength:3000},email:nullable({type:'string',format:'email'})},['reason']);
  if(action==='suspend')body=object({suspended:boolean},['suspended']);
  if(body)op.requestBody={required:true,content:json(body)};
  if(['show','finalize','update'].includes(action)&&!auth)op.responses['200'].content=json(object({data:ref('Transfer')}));
  if(action==='show'&&path.includes('/public/')){op.responses['200'].content=json({anyOf:[object({data:ref('Transfer')},['data']),object({state:{type:'string',enum:['uploading','processing']},data:ref('Transfer'),delayed:boolean},['state','data','delayed'])]});op.description='Pending transfers expose filenames and preparation states only after password authorization. Downloads open after preparation. Malware scanning is optional and disabled by default; malware_scanned records true only when a file actually passed a scan. delayed is true after 90 seconds of processing.';}
  if(action==='store'){op.responses['201']={description:'Created. Guest management credential is returned once.',content:json(object({data:ref('Transfer'),management_token:nullable(string)}))};delete op.responses['200'];}
  if(action==='register'||action==='report'){op.responses['201']=op.responses['200'];delete op.responses['200'];}
  if(path==='/api/v1/contact'){op.tags=['Contact'];op.responses['201']={description:'Received in the operator support inbox.',content:json(object({message:string},['message']))};}
  if(action==='messages'){op.parameters.push({name:'page',in:'query',schema:{type:'integer',minimum:1}},{name:'q',in:'query',schema:{type:'string',maxLength:100}});}
  if(['logout','destroy'].includes(action)){op.responses['204']={description:'Completed, no response body'};delete op.responses['200'];}
  if(path.startsWith('/api/v1/storage/')){
    op.tags=['Private local storage'];op.security=[];op.parameters=op.parameters.filter(p=>p.name!=='X-XSRF-TOKEN');
    op.parameters.push({name:'expires',in:'query',required:true,schema:integer},{name:'signature',in:'query',required:true,schema:string});
    op.description='Expiring signed capability issued by an authorized application endpoint. Does not use session cookies or CSRF headers. Never accepts an unsigned request.';
    delete op.requestBody;
    if(method==='PUT'){op.requestBody={required:true,content:{'application/octet-stream':{schema:{type:'string',format:'binary'}}}};op.responses['200']={description:'Exact-size part saved privately.',headers:{ETag:{schema:string}}};}
    else{op.responses['200']={description:'Private file bytes. Authorization and download counts are checked before this URL is issued.',content:{'application/octet-stream':{schema:{type:'string',format:'binary'}},'image/png':{schema:{type:'string',format:'binary'}}}};for(const name of ['key','name','inline','mime'])op.parameters.push({name,in:'query',required:true,schema:string});}
  }
  if(path.startsWith('/api/v1/device-sessions')){
    op.tags=['Phone to PC'];op.description='One-transfer phone-to-PC connection, expiring after ten minutes. Does not bypass passwords or download limits.';
    delete op.requestBody;
    if(action==='store'){op.responses['201']={description:'Connection created; raw credentials returned once. Only upload_token belongs in the phone QR fragment.',content:json(object({id:{type:'string',format:'uuid'},upload_token:string,receiver_token:string,expires_at:{type:'string',format:'date-time'}},['id','upload_token','receiver_token','expires_at']))};}
    else{
      const header=['receive','destroy'].includes(action)?'X-Receiver-Token':'X-Pairing-Token';
      op.parameters.push({name:header,in:'header',required:true,schema:string});
      op.security=[];
      if(action==='deliver'){op.parameters.push({name:'X-Management-Token',in:'header',schema:string,description:'Required for guest transfer ownership. Account owners use their session.'});op.requestBody={required:true,content:json(object({transfer_id:{type:'string',format:'uuid'}},['transfer_id']))};}
      if(action!=='destroy')op.responses['200'].content=json(object({state:{type:'string',enum:action==='deliver'?['delivered']:action==='inspect'?['waiting','delivered']:['waiting','received']},expires_at:{type:'string',format:'date-time'},transfer_token:string},['state']));
    }
  }
  paths[path][method.toLowerCase()]=op;
 }
}
mkdirSync(root+'/docs',{recursive:true});
writeFileSync(root+'/docs/openapi.json',JSON.stringify({openapi:'3.1.0',info:{title:'MaFolder first-party REST API',version:'1.0.0',description:'Cookie-authenticated first-party application API. Initialize CSRF at /sanctum/csrf-cookie. Bytes are binary units. Private metadata must not be publicly cached.'},servers:[{url:'http://localhost:8000'}],paths,components:{securitySchemes:{session:{type:'apiKey',in:'cookie',name:'parcel_session'},guestManagement:{type:'apiKey',in:'header',name:'X-Management-Token'}},schemas}},null,2)+'\n');
console.log(`Documented ${Object.values(paths).reduce((n,p)=>n+Object.keys(p).length,0)} operations from implemented routes.`);
