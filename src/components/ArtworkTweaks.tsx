import { useEffect, useRef } from 'react';
import { Pane, type FolderApi } from 'tweakpane';
import { RotateCcw, Sparkles, X } from 'lucide-react';
import type { ArtworkTweakProfile, TweakValue } from '../data/tweaks';

export type TweakValues = Record<string, TweakValue>;
export default function ArtworkTweaks({profile, values, error, onChange, onAction, onRestore, onRefine, onClose}: {
  profile:ArtworkTweakProfile; values:TweakValues|null; error:string;
  onChange:(id:string,value:TweakValue)=>void; onAction:(id:string)=>void;
  onRestore:()=>void; onRefine:()=>void; onClose:()=>void;
}) {
  const container = useRef<HTMLDivElement>(null), pane = useRef<Pane|null>(null);
  const bindings=useRef(new Map<string,{refresh:()=>unknown}>()),latestValues=useRef(values);
  const refreshing=useRef(false);
  latestValues.current=values;
  const params = useRef<TweakValues>({}), callbacks=useRef({onChange,onAction});
  callbacks.current={onChange,onAction};
  const initialized=!!values;
  const refresh=()=>{
    if(!latestValues.current||!pane.current)return;
    // A delayed acknowledgement must not replace text currently being typed
    // into the next field, including another coordinate of the same point.
    const active=document.activeElement?.closest<HTMLElement>('[data-tweak-id]')?.dataset.tweakId;
    refreshing.current=true;
    try { Object.entries(latestValues.current).forEach(([key,value])=>{
        if(key===active)return;
        params.current[key]=structuredClone(value);bindings.current.get(key)?.refresh();
      });
    } finally { refreshing.current=false; }
  };
  useEffect(()=>{
    if(!container.current || !values)return;
    params.current=structuredClone(values);
    const instance=new Pane({container:container.current}); pane.current=instance;
    const folders=new Map<string,FolderApi>();
    const groupFor=(control:ArtworkTweakProfile['controls'][number])=>control.group??(control.type==='color'?'Color & style':'Explore');
    const groups=[...new Set(profile.controls.map(groupFor))].sort((a,b)=>a==='Color & style'?-1:b==='Color & style'?1:0);
    groups.forEach(title=>folders.set(title,instance.addFolder({title,expanded:true})));
    profile.controls.forEach(control=>{
      const options:Record<string,unknown>={label:control.label};
      // Keep pickers in the scrolling panel so every color/position control
      // stays reachable on short screens without a clipped floating popup.
      if(control.type==='color'||control.type==='point')Object.assign(options,{picker:'inline',expanded:false});
      for(const key of ['min','max','step','options','x','y'] as const)if(control[key]!==undefined)options[key]=control[key];
      const binding=folders.get(groupFor(control))!.addBinding(params.current,control.id,options);
      bindings.current.set(control.id,binding);
      binding.element.dataset.tweakId=control.id;
      binding.element.querySelectorAll('input').forEach((input,index)=>{
        input.setAttribute('aria-label',control.type==='point'?`${control.label} ${index===0?'X':'Y'}`:control.type==='color'&&index>0?`${control.label} component ${index}`:control.label);
        if(control.type==='text')input.maxLength=control.maxLength??80;
      });
      binding.element.querySelectorAll('select').forEach(select=>select.setAttribute('aria-label',control.type==='color'?`${control.label} color format`:control.label));
      binding.element.querySelectorAll('button').forEach(button=>button.setAttribute('aria-label',`${control.label} ${control.type==='point'?'position':'color'} picker`));
      binding.on('change',event=>{if(!refreshing.current)callbacks.current.onChange(control.id,event.value as TweakValue);});
    });
    profile.actions?.forEach(action=>{
      const group=action.group??'Start again';
      if(!folders.has(group))folders.set(group,instance.addFolder({title:group,expanded:true}));
      const button=folders.get(group)!.addButton({title:action.label});button.element.dataset.tweakAction=action.id;
      button.on('click',()=>callbacks.current.onAction(action.id));
    });
    container.current.querySelector<HTMLInputElement>('input')?.focus({preventScroll:true});
    return()=>{instance.dispose();pane.current=null;bindings.current.clear();};
  // Values update the existing pane below, keeping pointer drags and focus intact.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[profile,initialized]);
  useEffect(refresh,[values]);
  return <aside className="artwork-tweaks" aria-label="Adjust artwork">
    <div className="tweaks-heading"><h3>Adjust artwork</h3><button className="player-icon" aria-label="Close artwork adjustments" onClick={onClose}><X size={16}/></button></div>
    <div className="tweaks-body">
      <p className="tweaks-note">{profile.refinement}</p>
      <div className="tweakpane-container" ref={container} onBlur={()=>queueMicrotask(refresh)}/>
      {!values&&!error&&<p className="tweaks-status" role="status">Opening controls…</p>}
      {error&&<p className="tweaks-status tweaks-error" role="status">{error}</p>}
      {profile.repairs?.length&&<details className="tweaks-repairs"><summary>Artwork repairs</summary><ul>{profile.repairs.map(repair=><li key={repair}>{repair}</li>)}</ul></details>}
    </div>
    <div className="tweaks-looks"><button className="restore-tweaks refined-tweaks" disabled={!values} onClick={onRefine}><Sparkles size={13}/> Refined settings</button><button className="restore-tweaks" disabled={!values} onClick={onRestore}><RotateCcw size={13}/> Original settings</button></div>
    <p className="tweaks-session">Changes stay in this session.</p>
  </aside>;
}
