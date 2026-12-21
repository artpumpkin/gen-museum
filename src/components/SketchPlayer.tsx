import { lazy, Suspense, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { ArrowLeft, ArrowRight, Check, Code2, Copy, Download, Expand, Info, Minimize, Pause, Play, RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import type { CollectionItem } from '../types';
import { getBrowserEdition, getInteraction } from '../data/canonical';
import CodeEditor, { codeLanguage } from './CodeEditor';
import runtime from '../data/runtime.json';
import { getAuthorScripts, prepareSketchDocument, stripMuseumControls } from './sketchDocument';
import { getArtworkTweaks, type TweakValue } from '../data/tweaks';
import type { TweakValues } from './ArtworkTweaks';
import './player.css';
const ArtworkTweaks=lazy(()=>import('./ArtworkTweaks'));
type ArtworkPerformance = {fps:number|null;status:'running'|'paused'|'static'|'measuring';mode:'artwork'|'display'};

export default function SketchPlayer({ item, onClose, onNavigate }: { item:CollectionItem; onClose:()=>void; onNavigate?:(direction:-1|1)=>void }) {
  const edition = useMemo(()=>getBrowserEdition(item),[item]);
  const [tab,setTab] = useState<'live'|'code'>(edition?'live':'code');
  const [code,setCode] = useState(''),[original,setOriginal] = useState(''),[html,setHTML] = useState('');
  const [run,setRun] = useState(0),[editing,setEditing] = useState(false),[playing,setPlaying] = useState(true);
  const [ready,setReady] = useState(false),[error,setError] = useState(''),[copied,setCopied] = useState(false),[info,setInfo] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null),dialog = useRef<HTMLDivElement>(null),stage = useRef<HTMLDivElement>(null);
  const expandButton=useRef<HTMLButtonElement>(null);
  const lastFullscreenExit=useRef(0),wasFullscreen=useRef(false),fullscreenFallback=useRef(false);
  const [fullscreen,setFullscreen]=useState(false);
  const [performanceState,setPerformance]=useState<ArtworkPerformance>({fps:null,status:'measuring',mode:'artwork'});
  const editor = useRef<HTMLTextAreaElement>(null),touched = useRef(false);
  const returnFocus = useRef(document.activeElement as HTMLElement|null),footer = useRef<HTMLElement>(null);
  const [footerHeight,setFooterHeight] = useState(48);
  const tweaks=getArtworkTweaks(item.id);
  const [tweaksOpen,setTweaksOpen]=useState(false),[tweakValues,setTweakValues]=useState<TweakValues|null>(null),[tweakError,setTweakError]=useState('');
  const tweakButton=useRef<HTMLButtonElement>(null);
  const close = useRef(onClose); close.current = onClose;
  const exitFallback=()=>{
    fullscreenFallback.current=false;lastFullscreenExit.current=performance.now();setFullscreen(false);
  };
  const observation = (runtime.items as Record<string,{requirements:string[];publicRepair?:string}>)[item.id];
  const ownWindow = observation?.requirements.some((value)=>/camera|microphone/i.test(value));

  useEffect(()=>{
    const previous = returnFocus.current;
    if(editor.current)editor.current.focus({preventScroll:true});else dialog.current?.focus();
    const keyboard = (event:KeyboardEvent)=>{
      if(event.key==='Escape'){event.stopPropagation();if(document.fullscreenElement){void document.exitFullscreen();}else if(fullscreenFallback.current)exitFallback();else if(performance.now()-lastFullscreenExit.current>300)close.current();}
      if(event.key!=='Tab')return;
      const fullscreenRoot=document.fullscreenElement||(fullscreenFallback.current?stage.current:null);
      const nodes = Array.from(dialog.current?.querySelectorAll<HTMLElement>('button:not(:disabled),a[href],textarea,input:not(:disabled),select:not(:disabled),summary,[tabindex="0"]')||[]).filter(node=>node.getClientRects().length>0&&(!fullscreenRoot||fullscreenRoot.contains(node)));
      if(!nodes.length)return;
      if(event.shiftKey&&document.activeElement===nodes[0]){event.preventDefault();nodes[nodes.length-1].focus();}
      else if(!event.shiftKey&&document.activeElement===nodes[nodes.length-1]){event.preventDefault();nodes[0].focus();}
    };
    document.addEventListener('keydown',keyboard);
    return()=>{document.removeEventListener('keydown',keyboard);previous?.focus();};
  },[]);
  useEffect(()=>{
    const changed=()=>{
      const expanded=document.fullscreenElement===stage.current;
      if(fullscreenFallback.current&&!expanded)return;
      if(wasFullscreen.current&&!expanded)lastFullscreenExit.current=performance.now();
      wasFullscreen.current=expanded;
      setFullscreen(expanded);
    };
    document.addEventListener('fullscreenchange',changed);
    return()=>document.removeEventListener('fullscreenchange',changed);
  },[]);
  useEffect(()=>{if(!fullscreen&&lastFullscreenExit.current>0)expandButton.current?.focus({preventScroll:true});},[fullscreen]);
  useEffect(()=>{
    if(!footer.current)return;
    const measure=()=>setFooterHeight(Math.ceil(footer.current?.getBoundingClientRect().height??48));
    const observer=new ResizeObserver(measure);observer.observe(footer.current);measure();
    return()=>observer.disconnect();
  },[]);
  useEffect(()=>{
    const controller = new AbortController();
    const read = async(url?:string)=>{
      if(!url)return '';
      const response = await fetch(url,{signal:controller.signal});
      if(!response.ok)throw new Error('The source could not be loaded.');
      return response.text();
    };
    Promise.all([read(edition?.runtime==='browser'&&edition.sourceFormat!=='html'?undefined:edition?.sourceUrl||item.sourceUrl),read(edition?.entryUrl||item.legacyUrl)]).then(async([source,page])=>{
      let authorSource=edition?.sourceFormat==='html'?stripMuseumControls(source):source;
      if(edition?.runtime==='browser'&&edition.sourceFormat!=='html'){
        const base=new URL('./',new URL(edition.entryUrl,location.origin));
        authorSource=(await Promise.all(getAuthorScripts(page).map(script=>script.src?read(new URL(script.src,base).href):Promise.resolve(script.code??'')))).join('\n\n');
      }
      if(controller.signal.aborted)return;
      const text=authorSource.trim()?authorSource:(!edition&&page?page:authorSource)||'// Source preserved in the private collection archive.';
      setOriginal(text);setHTML(page);
      if(!touched.current)setCode(text);
    }).catch((failure:Error)=>{if(!controller.signal.aborted)setError(failure.message);});
    return()=>controller.abort();
  },[item.id,item.sourceUrl,edition?.entryUrl,edition?.sourceUrl]);
  useEffect(()=>{
    const receive = (event:MessageEvent)=>{
      if(event.source!==frame.current?.contentWindow)return;
      if(event.data?.type==='gen-ready')setReady(true);
      if(event.data?.type==='gen-error'){setReady(true);setError(String(event.data.message));}
      if(event.data?.type==='gen-close'){if(document.fullscreenElement){void document.exitFullscreen();}else if(fullscreenFallback.current)exitFallback();else if(performance.now()-lastFullscreenExit.current>300)close.current();}
      if(event.data?.type==='gen-performance'&&event.data.run===run){
        const {fps,status,mode}=event.data;
        if((fps===null||typeof fps==='number'&&Number.isFinite(fps)&&fps>=0&&fps<=1000)&&['running','paused','static','measuring'].includes(status)&&['artwork','display'].includes(mode))setPerformance({fps,status,mode});
      }
      if(event.data?.type==='gen-tweaks-ready'||event.data?.type==='gen-tweaks-values'){setTweakValues(event.data.values);setTweakError('');}
      if(event.data?.type==='gen-tweaks-error')setTweakError(String(event.data.message));
    };
    window.addEventListener('message',receive);return()=>window.removeEventListener('message',receive);
  },[run]);
  useEffect(()=>{setReady(false);setError('');setPlaying(true);setTweakValues(null);setTweakError('');setPerformance({fps:null,status:'measuring',mode:'artwork'});},[run]);
  useEffect(()=>{if(tab==='live'&&ready&&!tweaksOpen)frame.current?.focus({preventScroll:true});},[tab,ready]);
  const control = (action:string)=>frame.current?.contentWindow?.postMessage({type:'gen-control',action},'*');
  const tweak=(action:string,id?:string,value?:TweakValue)=>frame.current?.contentWindow?.postMessage({type:'gen-tweak',action,id,value},'*');
  const reset = ()=>{touched.current=false;setCode(original);setEditing(false);setRun((value)=>value+1);};
  const apply = ()=>{setEditing(true);setRun((value)=>value+1);setTab('live');};
  const copy = async()=>{try{await navigator.clipboard.writeText(code);setCopied(true);setTimeout(()=>setCopied(false),1500);}catch{editor.current?.focus();editor.current?.select();}};
  const expand = async()=>{
    if(fullscreenFallback.current){exitFallback();return;}
    try{
      if(document.fullscreenElement===stage.current)await document.exitFullscreen();
      else{if(!stage.current?.requestFullscreen)throw new Error('Fullscreen unavailable');await stage.current.requestFullscreen();}
    }catch{
      // Some embedded browsers cannot grant OS fullscreen. Keep the same
      // focused artwork presentation within their full available viewport.
      fullscreenFallback.current=true;setFullscreen(true);
    }
  };
  const srcDoc = useMemo(()=>edition&&html?prepareSketchDocument(html,edition.entryUrl,{artworkId:item.id,run,runtime:edition.runtime,libraryVersion:edition.libraryVersion,surface:edition.surface,sourceFormat:edition.sourceFormat,tweaks,...(editing?{code}:{})}):undefined,[edition,html,item.id,run,editing,code,tweaks]);

  return <div className="sketch-player" role="dialog" aria-modal="true" aria-labelledby="artwork-title" tabIndex={-1} ref={dialog} style={{'--player-footer-height':`${footerHeight}px`} as CSSProperties}>
    {edition&&<div className="iframe-stage" ref={stage} data-expanded={fullscreen} data-runtime={edition.runtime} aria-hidden={tab==='code'}><iframe key={run} ref={frame} title={`${item.title} live artwork`} sandbox="allow-scripts allow-downloads" allow="autoplay; fullscreen" srcDoc={srcDoc}/>{!ready&&!error&&<div className="player-loading" role="status">Opening {item.title}…</div>}<div className="artwork-performance" role="group" aria-label="Artwork performance" data-status={playing?performanceState.status:'paused'} data-mode={performanceState.mode} data-fps={playing&&performanceState.fps!==null?performanceState.fps:undefined} title={performanceState.mode==='display'?'Display refresh rate for this browser animation':'Frames rendered by this artwork per second'}><span className="performance-dot" aria-hidden="true"/><span className="performance-value">{!playing||performanceState.status==='paused'?'Paused':performanceState.status==='static'?'Still':performanceState.fps===null?'—':Math.round(performanceState.fps)}</span>{playing&&performanceState.status!=='paused'&&performanceState.status!=='static'&&<span className="performance-unit">{performanceState.mode==='display'?'display FPS':'FPS'}</span>}</div>{fullscreen&&<button className="exit-fullscreen" aria-label="Exit fullscreen" title="Exit fullscreen" onClick={expand}><Minimize size={17}/></button>}</div>}
    <header className="player-header" aria-hidden={fullscreen} inert={fullscreen}><button className="player-icon" aria-label="Close artwork" onClick={onClose}><X size={18}/></button><div className="player-heading"><span>GEN / {item.category}</span><h2 id="artwork-title">{item.title}</h2></div>{edition&&<div className="player-tabs" role="tablist" aria-label="Artwork view"><button role="tab" aria-selected={tab==='live'} onClick={()=>setTab('live')}>Artwork</button><button role="tab" aria-selected={tab==='code'} onClick={()=>setTab('code')}><Code2 size={14}/> Code</button></div>}<button className="player-icon player-info" aria-label="About this artwork" aria-expanded={info} onClick={()=>setInfo(!info)}><Info size={17}/></button></header>
    {tab==='code'&&<div className="code-stage"><div className="code-topline"><span>{edition?(edition.runtime==='p5'?'p5.js sketch':'Original browser source'):'Preserved source'} · {code.split('\n').length} lines</span><button onClick={copy}>{copied?<Check size={14}/>:<Copy size={14}/>} {copied?'Copied':'Copy'}</button></div><CodeEditor ref={editor} value={code} language={edition?.sourceFormat==='html'?'markup':codeLanguage(item.technologies,edition?.sourceUrl||item.sourceUrl,code)} resetKey={run} onChange={(value)=>{touched.current=true;setCode(value);}}/><div className="code-actions"><span>Edits stay in this session.</span>{edition&&<button className="run-sketch" disabled={!html} onClick={apply}><Play size={14}/> Run changes</button>}</div></div>}
    {info&&!fullscreen&&<aside className="artwork-info"><button className="player-icon" aria-label="Close artwork information" onClick={()=>setInfo(false)}><X size={15}/></button><p>{item.description}</p><p>{edition?(edition.runtime==='p5'?`p5.js ${edition.libraryVersion}`:`${item.technologies.join(' · ')} · original browser artwork`):`${item.technologies.join(' · ')} — preserved in the archive.`}</p>{edition?.repair&&<p>{edition.repair}</p>}{ownWindow&&edition&&<p>This study requires your device permission. <a href={edition.entryUrl} target="_blank" rel="noreferrer">Open in its own window</a></p>}<a href="https://thecodingtrain.com/" target="_blank" rel="noreferrer">With thanks to Daniel Shiffman & The Coding Train ↗</a></aside>}
    {error&&<div className="runtime-error" role="status"><span>{error}</span>{edition&&<button onClick={reset}>Restore the sketch</button>}</div>}
    {tab==='live'&&!fullscreen&&tweaksOpen&&tweaks&&<Suspense fallback={<aside className="artwork-tweaks" role="status">Opening controls…</aside>}><ArtworkTweaks profile={tweaks} values={tweakValues} error={tweakError} onChange={(id,value)=>tweak('set',id,value)} onAction={id=>tweak('action',id)} onRestore={()=>tweak('restore')} onRefine={()=>tweak('refined')} onClose={()=>{setTweaksOpen(false);tweakButton.current?.focus({preventScroll:true});}}/></Suspense>}
    <footer className="player-footer" ref={footer} aria-hidden={fullscreen} inert={fullscreen}><div className="artwork-note"><span className="guide-label">Interact</span>{getInteraction(item)}</div><div className="playback-controls">{edition&&tweaks&&tab==='live'&&<button ref={tweakButton} className="adjust-artwork-button" aria-label="Adjust artwork" title="Adjust artwork" aria-expanded={tweaksOpen} onClick={()=>{setTweaksOpen(!tweaksOpen);if(!tweaksOpen)tweak('refresh');}}><SlidersHorizontal size={16}/><span>Adjust</span></button>}{onNavigate&&<><button aria-label="Previous artwork" onClick={()=>onNavigate(-1)}><ArrowLeft size={16}/></button><button aria-label="Next artwork" onClick={()=>onNavigate(1)}><ArrowRight size={16}/></button></>}{edition&&<>{edition.controls?.pause!==false&&<button aria-label={playing?'Pause artwork':'Play artwork'} onClick={()=>{control(playing?'pause':'play');setPlaying(!playing);}}>{playing?<Pause size={16}/>:<Play size={16}/>}</button>}<button aria-label="Reset artwork" onClick={reset}><RotateCcw size={16}/></button>{edition.surface!=='dom'&&edition.controls?.save!==false&&<button aria-label="Save artwork image" onClick={()=>control('save')}><Download size={16}/></button>}{tab==='live'&&<button ref={expandButton} aria-label="Expand artwork" onClick={expand}><Expand size={16}/></button>}</>}</div></footer>
  </div>;
}
