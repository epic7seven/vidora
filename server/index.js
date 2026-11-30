import express from 'express';
import fs from 'fs';
import path from 'path';
import os from 'os';
import dns from 'dns/promises';
import { pipeline } from 'stream/promises';
import { spawn } from 'child_process';
import ffmpegPath from 'ffmpeg-static';
import ipaddr from 'ipaddr.js';

const app=express();app.use(express.json({limit:'20kb'}));
const MAX_BYTES=500*1024*1024;
function validateUrl(raw){
  let u;try{u=new URL(raw)}catch{throw new Error('URL 형식이 올바르지 않아.')}
  if(!['http:','https:'].includes(u.protocol))throw new Error('HTTP 또는 HTTPS 링크만 가능해.');
  if(u.username||u.password)throw new Error('인증 정보가 포함된 URL은 지원하지 않아.');
  return u;
}
async function checkPublicHost(host){
  if(host==='localhost'||host.endsWith('.localhost'))throw new Error('로컬 주소는 차단돼.');
  let addresses;
  try{addresses=await dns.lookup(host,{all:true})}catch{throw new Error('호스트 주소를 확인할 수 없어.')}
  if(!addresses.length)throw new Error('주소를 찾을 수 없어.');
  for(const a of addresses){
    let addr;try{addr=ipaddr.parse(a.address)}catch{throw new Error('주소를 확인할 수 없어.')}
    if(addr.range()!=='unicast')throw new Error('사설/예약 IP 주소는 사용할 수 없어.');
  }
}
async function safeFetch(raw, opts={}){
  let u=validateUrl(raw);await checkPublicHost(u.hostname);
  const res=await fetch(u,{...opts,redirect:'manual'});
  if(res.status>=300&&res.status<400){
    const loc=res.headers.get('location');if(!loc)throw new Error('리디렉션 주소가 없어.');
    const next=new URL(loc,u).toString();
    await checkPublicHost(new URL(next).hostname);
    return fetch(next,{...opts,redirect:'manual'});
  }
  return res;
}
app.post('/api/info',async(req,res)=>{
  try{
    const r=await safeFetch(req.body?.url,{method:'GET',headers:{Range:'bytes=0-0'}});
    if(!r.ok&&r.status!==206)throw new Error('직접 다운로드 가능한 파일 응답이 아니야.');
    const type=r.headers.get('content-type')||'';
    if(!type.startsWith('video/')&&!type.includes('octet-stream'))throw new Error('영상 파일 직접 링크가 아니야. 웹페이지 링크나 스트리밍 URL은 지원하지 않아.');
    const size=Number(r.headers.get('content-length'))||null;
    if(size&&size>MAX_BYTES)throw new Error('파일이 500MB 제한을 초과해.');
    const filename=new URL(req.body.url).pathname.split('/').pop()||'video-file';
    if(r.body)r.body.cancel();
    res.json({filename,contentType:type,size});
  }catch(e){res.status(400).json({error:e.message||'링크 확인 실패'});}
});
app.post('/api/download',async(req,res)=>{
  const {url,quality='원본',bitrate='192 kbps',mode='video'}=req.body||{};
  let temp;
  try{
    const r=await safeFetch(url);
    if(!r.ok)throw new Error('파일을 내려받을 수 없어.');
    const type=r.headers.get('content-type')||'';
    if(!type.startsWith('video/')&&!type.includes('octet-stream'))throw new Error('직접 영상 파일 링크만 지원해.');
    const size=Number(r.headers.get('content-length'))||0;if(size>MAX_BYTES)throw new Error('500MB보다 큰 파일은 지원하지 않아.');
    temp=fs.mkdtempSync(path.join(os.tmpdir(),'vidora-'));
    const input=path.join(temp,'input.bin');
    let total=0;
    const meter=new TransformStream({transform(chunk,controller){total+=chunk.length;if(total>MAX_BYTES)throw new Error('500MB 제한 초과');controller.enqueue(chunk)}});
    await pipeline(r.body,meter,fs.createWriteStream(input));
    const output=path.join(temp,mode==='audio'?'output.mp3':'output.mp4');
    const args=mode==='audio'?['-y','-i',input,'-vn','-b:a',bitrate.replace(' kbps','')+'k',output]:['-y','-i',input,'-c:v','libx264','-preset','veryfast','-crf','23','-vf',quality==='720p HD'?'scale=-2:720':quality==='1080p FHD'?'scale=-2:1080':'scale=trunc(iw/2)*2:trunc(ih/2)*2','-c:a','aac','-b:a',bitrate.replace(' kbps','')+'k','-movflags','+faststart',output];
    await new Promise((resolve,reject)=>{const p=spawn(ffmpegPath,args);let err='';p.stderr.on('data',d=>err+=d);p.on('error',reject);p.on('close',code=>code===0?resolve():reject(new Error('FFmpeg 처리 오류: '+err.slice(-500))))});
    res.download(output,mode==='audio'?'vidora-audio.mp3':'vidora-video.mp4',()=>{fs.rmSync(temp,{recursive:true,force:true})});
  }catch(e){if(temp)fs.rmSync(temp,{recursive:true,force:true});res.status(400).json({error:e.message||'처리 실패'});}
});
const dist=path.resolve('dist');if(fs.existsSync(dist)){app.use(express.static(dist));app.get('*',(req,res)=>res.sendFile(path.join(dist,'index.html')))}
app.listen(4177,()=>console.log('VIDORA server running at http://localhost:4177'));
