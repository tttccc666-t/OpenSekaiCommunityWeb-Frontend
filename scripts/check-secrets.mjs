#!/usr/bin/env node
/** Local-only admission guard. Never prints source, matched values or raw errors.
 * Default: scan the Git INDEX blobs changed by the next commit, not working files.
 * --tracked: scan every Git index blob, including unchanged tracked files (CI).
 * --path PATH: scan explicit files/directories within this refactor project.
 * --self-test: exercise rules in memory, without credentials, fixtures or network.
 * Findings are JSON lines containing only file, line and category; exit 1 blocks.
 * Operational errors exit 2. No findings means exit 0 and no output.
 * This is a conservative guard, not a guarantee against every possible secret.
 */
import {readFile,readdir,lstat,realpath} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {dirname,resolve,relative,extname,basename,join,isAbsolute} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

const PROJECT=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const LIMIT=32*1024*1024;
// The deliberately published GPL corresponding-source archive is reviewed by
// identity AND bytes. Other ZIPs are not silently trusted by their extension.
const SOURCE_ZIP='2872e31fdade16b6aef300ed6e402a57e4b2e3bc8548dc6d7f3657af1dbfc5db';
const normalize=file=>file.replaceAll('\\','/');
const report=(file,line,category)=>({file:normalize(file),line,category});
const lineAt=(text,offset)=>1+text.slice(0,offset).split('\n').length-1;
const within=(base,target)=>{const part=relative(base,target);return part===''||!isAbsolute(part)&&part!=='..'&&!part.startsWith('..'+(process.platform==='win32'?'\\':'/'));};
const placeholder=value=>{
  const text=value.trim();
  return !text||/^(?:[x*._-]{3,}|YOUR(?:[_ -][A-Z0-9]+)+|FAKE(?:[_ -][A-Z0-9]+)*|DUMMY(?:[_ -][A-Z0-9]+)*|PLACEHOLDER|REPLACE[_ -]?ME|CHANGEME|TOKEN|ACCESS_TOKEN|REFRESH_TOKEN|CLIENT_SECRET|CORPSECRET|API_KEY|SECRET_KEY|TEST_SECRET|EXAMPLE_SECRET|Bearer|Basic|<[^<>]*>|\{[^{}]*\}|\$\{[^{}]+\}|\$\{\{[^{}]+\}\}|\$[A-Za-z_][A-Za-z0-9_]*)$/i.test(text);
};

export function pathFindings(file){
  const path=normalize(file),name=basename(path).toLowerCase();
  const out=[];
  if(/(?:^|\/)(?:data|uploads|upload-queue|cache|logs|sessions|tmp|temp|backups|node_modules|\.git|\.ssh|\.aws|\.azure)(?:\/|$)/i.test(path))out.push(report(path,0,'RUNTIME_OR_DEPENDENCY_PATH'));
  if(/(?:^|\/)config\/(?![^/]*(?:\.example|\.sample|\.template)(?:\.|$))/i.test(path))out.push(report(path,0,'PRIVATE_CONFIGURATION_PATH'));
  if(/^\.env(?:\.|$)/i.test(name)&&!/^\.env\.(?:example|sample|template)$/i.test(name))out.push(report(path,0,'CREDENTIAL_ENV_FILE'));
  if(/^(?:id_rsa|id_dsa|id_ecdsa|id_ed25519)(?:\.pub)?$/.test(name)&&!name.endsWith('.pub')||/\.(?:pem|key|p12|pfx|ppk|keystore|jks)$/i.test(name)||['.npmrc','.pypirc','.netrc','credentials','credentials.json'].includes(name))out.push(report(path,0,'CREDENTIAL_FILE'));
  if(/\.(?:sqlite3?|db)(?:-(?:wal|shm|journal))?$/i.test(name)||/\.(?:dump|backup|bak|log|csv|ndjson)$/i.test(name)||/\.(?:dump|backup)\.sql$/i.test(name)||/^(?:users?|sessions?|notifications?)(?:[-_](?:dump|export|backup))?\.json$/i.test(name))out.push(report(path,0,'RUNTIME_DATA_OR_EXPORT'));
  if(['.ds_store','thumbs.db','consolehost_history.txt','.bash_history','.zsh_history'].includes(name))out.push(report(path,0,'RUNTIME_PLATFORM_METADATA'));
  if(/rodin/i.test(name)&&/\.(?:otf|ttf|woff2?)$/i.test(name))out.push(report(path,0,'LICENSE_REVIEW_PROPRIETARY_FONT'));
  return out;
}

/** Includes comments/docs: a real literal there is still a leak. */
export function textFindings(file,text){
  const out=[];
  const each=(regex,category,accept=()=>true)=>{
    for(const match of text.matchAll(regex))if(accept(match))out.push(report(file,lineAt(text,match.index),category));
  };
  each(/-----BEGIN (?:[A-Z0-9]+ )?PRIVATE KEY-----/g,'PRIVATE_KEY_MATERIAL');
  each(/-----BEGIN [P]GP PRIVATE KEY BLOCK-----|PuTTY-User-Key-File-[23]:/g,'PRIVATE_KEY_MATERIAL');
  each(/\bLTAI[A-Za-z0-9]{16,24}\b/g,'CREDENTIAL_ALIYUN_ACCESS_KEY');
  each(/\bAIza[A-Za-z0-9_-]{35}(?![A-Za-z0-9_-])/g,'CREDENTIAL_GOOGLE_API_KEY');
  each(/\bGEMINI_API_KEY\s*[:=]\s*["']?([A-Za-z0-9_.-]{10,256})/gi,'CREDENTIAL_GEMINI_CONFIG',match=>!placeholder(match[1]));
  each(/\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/g,'CREDENTIAL_AWS_ACCESS_KEY');
  each(/\bgh[pousr]_[A-Za-z0-9]{30,255}\b|\bgithub_pat_[A-Za-z0-9_]{30,255}\b/g,'CREDENTIAL_GITHUB_TOKEN');
  each(/\bsk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{20,200}\b/g,'CREDENTIAL_API_TOKEN');
  each(/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g,'CREDENTIAL_JWT_LITERAL');
  each(/\b(?:Authorization|Proxy-Authorization)\s*:\s*(?:Bearer|Basic)\s+([A-Za-z0-9._~+/-]{12,}={0,2})\b/gi,'CREDENTIAL_AUTH_HEADER',match=>!placeholder(match[1]));
  const literal=/(?<![A-Za-z0-9_?&])(?:["'`]?)(?:client_?secret|corpsecret|app_?secret|consumer_?secret|secret_?key|access_?key_?secret|api_?key|access_?token|refresh_?token|(?:auth|bearer)_?token|private_?key|signing_?key|secret|token|password)(?:["'`]?)\s*(?:=>|:|=(?!=))\s*(["'`])([^"'`\r\n]*)\1/gi;
  each(literal,'HARDCODED_SECRET_LITERAL',match=>!placeholder(match[2])&&!/^\$\{/.test(match[2]));
  if(/(?:^|\/)\.env(?:\.|$)|\.(?:ya?ml|ini|properties|conf|toml)$/i.test(file)){
    const unquoted=/^\s*(?:-\s*)?(?:client_?secret|corpsecret|app_?secret|secret_?key|access_?key_?secret|api_?key|access_?token|refresh_?token|private_?key|secret|token|password)\s*[:=]\s*([^#\r\n"'`]+)\s*$/gmi;
    each(unquoted,'HARDCODED_CONFIG_SECRET',match=>!placeholder(match[1]));
  }
  const query=/[?&](?:access_token|refresh_token|client_secret|corpsecret|api_key|secret_key|password)=([^\s&"'<>`]+)/gi;
  each(query,'CREDENTIAL_IN_URL',match=>{
    try{return !placeholder(decodeURIComponent(match[1]));}catch{return true;}
  });
  each(/https?:\/\/[^\s\/@:"'<>]+:([^\s\/@"'<>]+)@[^\s/"'<>]+/gi,'CREDENTIAL_BASIC_AUTH_URL',match=>!placeholder(match[1]));
  return out;
}

function binaryMatches(extension,bytes){
  const first=bytes.subarray(0,16),ascii=first.toString('ascii');
  return extension==='.png'&&bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))
    ||['.jpg','.jpeg'].includes(extension)&&first[0]===255&&first[1]===216&&first[2]===255
    ||extension==='.gif'&&/^GIF8[79]a/.test(ascii)
    ||extension==='.mp3'&&ascii.startsWith('ID3')&&bytes.length>10
    ||extension==='.webp'&&ascii.startsWith('RIFF')&&ascii.slice(8,12)==='WEBP'
    ||extension==='.ico'&&bytes.subarray(0,4).equals(Buffer.from([0,0,1,0]))
    ||extension==='.woff2'&&ascii.startsWith('wOF2')
    ||extension==='.woff'&&ascii.startsWith('wOFF')
    ||extension==='.otf'&&ascii.startsWith('OTTO')
    ||extension==='.ttf'&&(bytes.subarray(0,4).equals(Buffer.from([0,1,0,0]))||ascii.startsWith('true'));
}

export function contentFindings(file,bytes,peer=()=>null){
  const path=normalize(file),extension=extname(path).toLowerCase(),out=[];
  if(bytes.length>LIMIT)return [report(path,0,'SCAN_FILE_TOO_LARGE')];
  if(/\.(?:zip|7z|rar|tar|gz|bz2|xz|ipa|apk|pdf|docx?|xlsx?)$/i.test(path)){
    const digest=createHash('sha256').update(bytes).digest('hex');
    if(!path.endsWith('assets/score58-source-v60.zip')||digest!==SOURCE_ZIP)return [report(path,0,'UNREVIEWED_ARCHIVE_OR_DOCUMENT')];
    return out;
  }
  // Known opaque credentials in metadata are blocked even in an image/font.
  if(bytes.includes(0)){
    const raw=bytes.toString('latin1');
    for(const found of textFindings(path,raw))out.push({...found,line:0});
  }
  if(binaryMatches(extension,bytes)){
    if(/(?:^|\/)assets\/fonts59\/Noto[^/]*\.(?:woff2?|otf|ttf)$/i.test(path)){
      const license=peer(normalize(join(dirname(path),'OFL.txt')));
      if(typeof license!=='string'||!license.includes('SIL OPEN FONT LICENSE'))out.push(report(path,0,'LICENSE_MISSING_NOTO_OFL'));
    }
    return out;
  }
  if(/\.(?:exe|dll|so|dylib|bin|dat|class|jar|wasm)$/i.test(path))return [...out,report(path,0,'UNREVIEWED_BINARY')];
  if(/\.(?:png|jpe?g|gif|webp|mp3|ico|woff2?|otf|ttf)$/i.test(path))return [...out,report(path,0,'BINARY_SIGNATURE_MISMATCH')];
  let text;
  try{text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{return [...out,report(path,0,'UNREVIEWED_BINARY')];}
  if(text.includes('\0'))return [...out,report(path,0,'UNREVIEWED_BINARY')];
  out.push(...textFindings(path,text));
  if(/(?:^|\/)assets\/score58\//.test(path)&&!path.endsWith('LICENSE.txt')){
    const marker=path.indexOf('assets/score58/'),license=peer(path.slice(0,marker)+'assets/score58/LICENSE.txt');
    if(typeof license!=='string'||!license.includes('GNU GENERAL PUBLIC LICENSE'))out.push(report(path,0,'LICENSE_MISSING_RENDERER_GPL'));
  }
  return out;
}

function unique(findings){
  const result=new Map();for(const item of findings)result.set(JSON.stringify(item),item);
  return [...result.values()].sort((a,b)=>a.file.localeCompare(b.file)||a.line-b.line||a.category.localeCompare(b.category));
}
function emit(findings){for(const item of unique(findings))process.stdout.write(JSON.stringify(item)+'\n');}
function git(args,{binary=false}={}){
  const result=spawnSync('git',['-c','core.fsmonitor=false','-c','core.untrackedCache=false','-C',PROJECT,...args],{windowsHide:true,maxBuffer:LIMIT+1024*1024,encoding:binary?undefined:'utf8',stdio:['ignore','pipe','pipe']});
  if(result.status!==0||result.error)throw new Error('GIT_READ');
  return result.stdout;
}

async function gitIndex(allTracked=false){
  let root;
  try{root=resolve(git(['rev-parse','--show-toplevel']).trim());}catch{return {findings:[report('.',0,'SCAN_GIT_UNAVAILABLE')],error:true};}
  const sameRoot=process.platform==='win32'?root.toLowerCase()===PROJECT.toLowerCase():root===PROJECT;
  if(!sameRoot)return {findings:[report('.',0,'SCAN_GIT_ROOT_MISMATCH')],error:true};
  const allIndex=git(['ls-files','--stage','-z']).split('\0').filter(Boolean),modes=new Map();
  for(const entry of allIndex){const match=entry.match(/^(\d+) [a-f0-9]+ (\d)\t([\s\S]+)$/);if(match)modes.set(match[3],{mode:match[1],stage:match[2]});}
  const names=allTracked?[...modes.keys()]:git(['diff','--cached','--name-only','--diff-filter=ACMRU','-z']).split('\0').filter(Boolean);
  const cache=new Map();
  const blob=file=>{
    if(cache.has(file))return cache.get(file);
    try{const value=git(['show','--no-ext-diff','--no-textconv',':'+file],{binary:true});cache.set(file,value);return value;}catch{return null;}
  };
  const peer=file=>blob(file)?.toString('utf8')??null;
  const findings=[];
  for(const file of names){
    const mode=modes.get(file);
    if(!mode||mode.stage!=='0'||!['100644','100755'].includes(mode.mode)){findings.push(report(file,0,'UNREVIEWED_GIT_ENTRY'));continue;}
    const denied=pathFindings(file);findings.push(...denied);
    if(denied.some(f=>f.category!=='LICENSE_REVIEW_PROPRIETARY_FONT'))continue;
    const bytes=blob(file);if(!bytes){findings.push(report(file,0,'SCAN_READ_FAILED'));continue;}
    findings.push(...contentFindings(file,bytes,peer));
  }
  return {findings,error:false};
}

async function explicit(paths){
  const files=new Map(),findings=[];let error=false;
  async function walk(target){
    const displayed=normalize(relative(PROJECT,target)||'.');
    if(!within(PROJECT,target)){findings.push(report(displayed,0,'SCAN_PATH_OUTSIDE_PROJECT'));error=true;return;}
    let info;
    try{info=await lstat(target);}catch{findings.push(report(displayed,0,'SCAN_READ_FAILED'));error=true;return;}
    if(info.isSymbolicLink()){findings.push(report(displayed,0,'UNREVIEWED_SYMLINK'));return;}
    if(info.isDirectory()){
      const denied=pathFindings(displayed+'/');
      if(denied.length){findings.push(...denied);return;}
      const actual=await realpath(target);
      if(!within(PROJECT,actual)){findings.push(report(displayed,0,'SCAN_PATH_OUTSIDE_PROJECT'));error=true;return;}
      for(const entry of await readdir(target,{withFileTypes:true}))await walk(join(target,entry.name));
    }else if(info.isFile()){
      const actual=await realpath(target);
      if(!within(PROJECT,actual)){findings.push(report(displayed,0,'SCAN_PATH_OUTSIDE_PROJECT'));error=true;return;}
      files.set(displayed,{target:actual,size:info.size});
    }
    else findings.push(report(displayed,0,'UNREVIEWED_SPECIAL_FILE'));
  }
  for(const value of paths)await walk(resolve(value));
  const loaded=new Map();
  for(const [file,info]of files){
    const denied=pathFindings(file);findings.push(...denied);
    if(denied.some(f=>f.category!=='LICENSE_REVIEW_PROPRIETARY_FONT'))continue;
    if(info.size>LIMIT){findings.push(report(file,0,'SCAN_FILE_TOO_LARGE'));continue;}
    try{loaded.set(file,await readFile(info.target));}catch{findings.push(report(file,0,'SCAN_READ_FAILED'));error=true;}
  }
  const peer=file=>loaded.get(file)?.toString('utf8')??null;
  for(const [file,bytes]of loaded)findings.push(...contentFindings(file,bytes,peer));
  return {findings,error};
}

export function selfTest(){
  let checks=0;
  const expect=(condition)=>{if(!condition)throw new Error('SELF_TEST');checks++;};
  const has=(items,category)=>items.some(item=>item.category===category);
  const key=['client','secret'].join('_'),secret=['not','a','live','credential','0123456789'].join('-');
  expect(has(textFindings('test.php',"'"+key+"' => '"+secret+"'"),'HARDCODED_SECRET_LITERAL'));
  expect(has(textFindings('notes.md','AI'+'za'+'z'.repeat(35)),'CREDENTIAL_GOOGLE_API_KEY'));
  expect(has(textFindings('notes.md',['GEMINI','API','KEY'].join('_')+'='+secret),'CREDENTIAL_GEMINI_CONFIG'));
  expect(has(textFindings('notes.md','// '+key+' = "'+secret+'"'),'HARDCODED_SECRET_LITERAL'));
  for(const value of ['', 'YOUR_SECRET_HERE','FAKE-SECRET','<CLIENT_SECRET>','ACCESS_TOKEN','$value'])expect(textFindings('template.php',"'"+key+"'=>'"+value+"'").length===0);
  expect(textFindings('ref.php',"$config['"+key+"']").length===0);
  expect(textFindings('service.php',"'https://example.invalid/?"+['corp','secret'].join('')+"='.urlencode($config['mail']['value'])").length===0);
  expect(has(textFindings('settings.yml',key+': '+secret),'HARDCODED_CONFIG_SECRET'));
  expect(has(textFindings('.env.example',key.toUpperCase()+'='+secret),'HARDCODED_CONFIG_SECRET'));
  expect(textFindings('ci.yml',key+': '+'${{ secrets.TOKEN }}').length===0);
  expect(has(textFindings('default.php',['pass','word'].join('')+"='"+['pass','word'].join('')+"'"),'HARDCODED_SECRET_LITERAL'));
  expect(has(textFindings('memo.md','Authorization: '+'Bearer '+secret),'CREDENTIAL_AUTH_HEADER'));
  expect(has(textFindings('memo.md','Authorization: '+'Basic '+Buffer.from(secret).toString('base64')),'CREDENTIAL_AUTH_HEADER'));
  expect(has(textFindings('memo.md','-----BEGIN '+'PRIVATE KEY-----'),'PRIVATE_KEY_MATERIAL'));
  expect(has(textFindings('memo.asc','-----BEGIN '+'PGP PRIVATE KEY BLOCK-----'),'PRIVATE_KEY_MATERIAL'));
  expect(has(textFindings('memo.txt','PuTTY-User-'+'Key-File-3: ssh-rsa'),'PRIVATE_KEY_MATERIAL'));
  expect(has(textFindings('memo.md','?'+['corp','secret'].join('')+'='+secret),'CREDENTIAL_IN_URL'));
  expect(textFindings('doc.md','?access_token='+'ACCESS_TOKEN').length===0);
  expect(has(textFindings('x.php',['LTAI','a'.repeat(20)].join('')),'CREDENTIAL_ALIYUN_ACCESS_KEY'));
  expect(has(textFindings('x.php',['ghp_','a'.repeat(35)].join('')),'CREDENTIAL_GITHUB_TOKEN'));
  expect(has(textFindings('x.php',['AKIA','A'.repeat(16)].join('')),'CREDENTIAL_AWS_ACCESS_KEY'));
  expect(has(textFindings('x.php',['sk-','a'.repeat(30)].join('')),'CREDENTIAL_API_TOKEN'));
  expect(has(textFindings('x.php',['eyJ'+'a'.repeat(16),'b'.repeat(16),'c'.repeat(16)].join('.')),'CREDENTIAL_JWT_LITERAL'));
  expect(has(textFindings('x.php','https://reader:'+secret+'@example.invalid'),'CREDENTIAL_BASIC_AUTH_URL'));
  expect(textFindings('x.js',"const checksum='"+'a'.repeat(64)+"';").length===0);
  for(const path of ['legacy/config/app.php','legacy/data/test.sqlite','uploads/chart.zip','legacy/.env','key.pem','auth.db-wal','users.json'])expect(pathFindings(path).length>0);
  for(const path of ['src/Config.php','legacy/api/token.php','.env.example','legacy/assets/score58/source/model.ts','schema.sql'])expect(pathFindings(path).length===0);
  expect(has(pathFindings('legacy/assets/game58/rodin-pro-eb.otf'),'LICENSE_REVIEW_PROPRIETARY_FONT'));
  expect(has(contentFindings('x.bin',Buffer.from([0,4,255,2])),'UNREVIEWED_BINARY'));
  expect(has(contentFindings('backup.zip',Buffer.from('unreviewed')),'UNREVIEWED_ARCHIVE_OR_DOCUMENT'));
  expect(has(contentFindings('assets/score58-source-v60.zip',Buffer.from('wrong bytes')),'UNREVIEWED_ARCHIVE_OR_DOCUMENT'));
  const font=Buffer.from('wOF2'+'\0'.repeat(10));
  expect(has(contentFindings('assets/fonts59/NotoTest.woff2',font),'LICENSE_MISSING_NOTO_OFL'));
  expect(contentFindings('assets/fonts59/NotoTest.woff2',font,()=>['SIL OPEN','FONT LICENSE'].join(' ')).length===0);
  expect(has(contentFindings('assets/score58/example.ts',Buffer.from('export const n=1;')),'LICENSE_MISSING_RENDERER_GPL'));
  expect(contentFindings('assets/score58/example.ts',Buffer.from('export const n=1;'),()=>['GNU GENERAL','PUBLIC LICENSE'].join(' ')).length===0);
  expect(contentFindings('photo.png',Buffer.from([137,80,78,71,13,10,26,10,0,1])).length===0);
  expect(has(contentFindings('misnamed.png',Buffer.from([0,255,0])),'BINARY_SIGNATURE_MISMATCH'));
  expect(has(contentFindings('misnamed.png',Buffer.from('plain text')),'BINARY_SIGNATURE_MISMATCH'));
  expect(has(contentFindings('program.exe',Buffer.from('plain text')),'UNREVIEWED_BINARY'));
  const found=textFindings('unsafe-name\n.php','first\n'+key+'="'+secret+'"');
  expect(found[0].line===2);
  expect(!JSON.stringify(found).includes(secret));
  expect(Object.keys(found[0]).sort().join(',')==='category,file,line');
  expect(parseArgs([]).mode==='staged');
  expect(parseArgs(['--staged']).mode==='staged');
  expect(parseArgs(['--tracked']).mode==='tracked');
  expect(parseArgs(['--self-test']).mode==='self-test');
  expect(parseArgs(['--path','legacy','--path','scripts']).paths.length===2);
  expect(parseArgs(['--tracked','--path','legacy'])===null);
  expect(parseArgs(['--path','legacy','--tracked'])===null);
  expect(parseArgs(['--tracked','--staged'])===null);
  expect(parseArgs(['--path'])===null);
  return checks;
}

export function parseArgs(args){
  if(args.length===0)return {mode:'staged',paths:[]};
  if(args.length===1&&['--staged','--tracked','--self-test','--help'].includes(args[0]))return {mode:args[0].slice(2),paths:[]};
  const paths=[];
  for(let index=0;index<args.length;index++){
    if(args[index]!=='--path'||!args[index+1]||args[index+1].startsWith('--'))return null;
    paths.push(args[++index]);
  }
  return paths.length?{mode:'path',paths}:null;
}

export async function main(args=process.argv.slice(2)){
  const parsed=parseArgs(args);
  if(!parsed){emit([report('.',0,'SCAN_INVALID_ARGUMENTS')]);return 2;}
  if(parsed.mode==='self-test'){
    try{const count=selfTest();emit([report('scripts/check-secrets.mjs',0,'SELF_TEST_PASSED_'+count)]);return 0;}
    catch{emit([report('scripts/check-secrets.mjs',0,'SELF_TEST_FAILED')]);return 2;}
  }
  if(parsed.mode==='help'){
    process.stdout.write('Usage: node scripts/check-secrets.mjs [--staged | --tracked | --path PATH [--path PATH ...] | --self-test]\nExplicit paths must remain inside the refactor project. Default staged mode reads changed Git index blobs; tracked mode reads all Git index blobs for CI. Findings disclose only file, line and category.\n');return 0;
  }
  try{const result=parsed.mode==='path'?await explicit(parsed.paths):await gitIndex(parsed.mode==='tracked');emit(result.findings);return result.error?2:result.findings.length?1:0;}
  catch{emit([report('.',0,'SCAN_OPERATION_FAILED')]);return 2;}
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)process.exitCode=await main();
