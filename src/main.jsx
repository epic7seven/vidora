import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Link2, Download, Settings2, History, ShieldCheck, FileVideo, Music2, CheckCircle2, AlertCircle, Loader2, Clipboard, Trash2, Moon, Sparkles, ChevronDown } from 'lucide-react';
import './style.css';

const qualities = ['원본', '720p HD', '1080p FHD'];
const bitrates = ['128 kbps', '192 kbps', '256 kbps', '320 kbps'];
function App(){
  const [url,setUrl]=useState('');
  const [info,setInfo]=useState(null);
  const [quality,setQuality]=useState('원본');
  const [bitrate,setBitrate]=useState('192 kbps');
  const [format,setFormat]=useState('MP4');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [history,setHistory]=useState([]);
  const [tab,setTab]=useState('download');
  const [progress,setProgress]=useState(0);
  const [mode,setMode]=useState('video');

  const analyze=async()=>{
    setError('');setInfo(null);
    if(!url.trim()){setError('먼저 영상 링크를 입력해줘.');return;}
    setBusy(true);
    try{
      const r=await fetch('/api/info',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url})});
      const data=await r.json();
      if(!r.ok)throw new Error(data.error||'링크를 확인할 수 없어.');
      setInfo(data);
    }catch(e){setError(e.message||'요청에 실패했어. 직접 다운로드 가능한 영상 파일 링크인지 확인해줘.');}
    finally{setBusy(false);}
  };
  const download=async()=>{
    if(!info)return;
    setBusy(true);setProgress(0);setError('');
    try{
      const payload={url,quality,bitrate,format,mode};
      const r=await fetch('/api/download',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
      if(!r.ok){let d={};try{d=await r.json()}catch{};throw new Error(d.error||'다운로드에 실패했어.');}
      const blob=await r.blob();
      const name=(info.filename||'video').replace(/\.[^.]+$/,'')+(mode==='audio'?'.mp3':'.mp4');
      const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();URL.revokeObjectURL(a.href);
      setHistory(h=>[{name,size:formatBytes(blob.size),date:new Date().toLocaleString(),status:'완료'},...h]);
    }catch(e){setError(e.message||'처리 중 오류가 발생했어.');}
    finally{setBusy(false);setProgress(100);}
  };
  const formatBytes=n=>{if(!n)return '알 수 없음';const u=['B','KB','MB','GB'];let i=0;while(n>=1024&&i<u.length-1){n/=1024;i++;}return `${n.toFixed(i?1:0)} ${u[i]}`};
  const paste=async()=>{try{setUrl(await navigator.clipboard.readText());}catch{setError('클립보드 접근이 안 돼. 직접 붙여넣어줘.')}};
  const reset=()=>{setInfo(null);setUrl('');setError('');};
  return <div className="app">
    <header className="top"><div className="brand"><div className="logo"><FileVideo size={21}/></div><span>VIDORA</span><small>VIDEO TOOL</small></div><div className="top-right"><span className="secure"><ShieldCheck size={14}/> 직접 파일 링크만 지원</span><button className="iconbtn" title="다크 모드"><Moon size={18}/></button></div></header>
    <main>
      <section className="hero"><div className="eyebrow"><Sparkles size={14}/> SIMPLE VIDEO TOOL</div><h1>원하는 영상,<br/><span>간편하게 저장.</span></h1><p>다운로드가 허용된 직접 영상 링크를 붙여넣어 시작해.</p></section>
      <div className="tabs"><button className={tab==='download'?'active':''} onClick={()=>setTab('download')}><Download size={16}/> 다운로드</button><button className={tab==='history'?'active':''} onClick={()=>setTab('history')}><History size={16}/> 기록 <span className="count">{history.length}</span></button></div>
      {tab==='download'?<section className="panel">
        <div className="input-title">영상 링크</div><div className="urlbox"><Link2 size={18}/><input value={url} onChange={e=>{setUrl(e.target.value);setInfo(null)}} placeholder="https://example.com/video.mp4" onKeyDown={e=>e.key==='Enter'&&analyze()}/><button className="paste" onClick={paste}><Clipboard size={15}/> 붙여넣기</button></div>
        <button className="primary" onClick={analyze} disabled={busy}>{busy?<Loader2 className="spin" size={17}/>:<Sparkles size={17}/>} 링크 분석</button>
        {error&&<div className="error"><AlertCircle size={16}/>{error}</div>}
        {info&&<div className="filecard"><div className="fileicon"><FileVideo size={24}/></div><div className="filemeta"><strong>{info.filename||'영상 파일'}</strong><span>{info.contentType} · {formatBytes(info.size)}</span><span className="valid"><CheckCircle2 size={13}/> 직접 영상 파일 링크 확인됨</span></div></div>}
        <div className="divider"/>
        <div className="sectionhead"><div><Settings2 size={17}/><strong>저장 설정</strong></div><span>옵션</span></div>
        <div className="field"><label>저장 유형</label><div className="segmented"><button className={mode==='video'?'selected':''} onClick={()=>setMode('video')}><FileVideo size={15}/> 영상</button><button className={mode==='audio'?'selected':''} onClick={()=>setMode('audio')}><Music2 size={15}/> 음성 추출</button></div></div>
        {mode==='video'&&<div className="field"><label>화질</label><div className="choices">{qualities.map(q=><button key={q} className={quality===q?'selected':''} onClick={()=>setQuality(q)}>{q}</button>)}</div><small className="hint">직접 파일 링크는 원본 다운로드가 가능해. 변환 선택은 서버의 FFmpeg 지원 여부에 따라 달라.</small></div>}
        <div className="field"><label>오디오 비트레이트</label><div className="choices">{bitrates.map(b=><button key={b} className={bitrate===b?'selected':''} onClick={()=>setBitrate(b)}>{b}</button>)}</div></div>
        <div className="field"><label>파일 형식</label><div className="choices">{(mode==='audio'?['MP3']:['MP4']).map(f=><button key={f} className={format===f?'selected':''} onClick={()=>setFormat(f)}>{f}</button>)}</div></div>
        <button className="download" onClick={download} disabled={!info||busy}><Download size={18}/>{busy?'처리 중...':'다운로드 시작'}<span>→</span></button>
        {busy&&<div className="progress"><div/></div>}
        <p className="notice"><ShieldCheck size={14}/> 다운로드 권한이 있는 파일만 이용해줘. 사이트 페이지 URL이나 스트리밍 링크는 지원하지 않아.</p>
      </section>:<section className="panel history-panel"><div className="sectionhead"><div><History size={17}/><strong>다운로드 기록</strong></div>{history.length>0&&<button className="clear" onClick={()=>setHistory([])}><Trash2 size={14}/> 기록 삭제</button>}</div>{history.length===0?<div className="empty"><History size={28}/><strong>아직 기록이 없어</strong><span>다운로드를 완료하면 이곳에 표시돼.</span></div>:history.map((h,i)=><div className="historyitem" key={i}><FileVideo size={20}/><div><strong>{h.name}</strong><span>{h.size} · {h.date}</span></div><CheckCircle2 className="done" size={17}/></div>)}</section>}
      <footer><span>VIDORA <b>1.0</b></span><span>다운로드 권한을 존중해줘.</span></footer>
    </main>
  </div>
}
createRoot(document.getElementById('root')).render(<App/>);
