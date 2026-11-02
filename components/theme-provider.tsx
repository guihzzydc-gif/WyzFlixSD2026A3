'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { MotionConfig } from 'framer-motion';
import { useAuth } from '@/hooks/use-auth';
import { useDiscordActivity } from '@/contexts/discord-activity-context';
import { APPEARANCE_STORAGE, DEFAULT_APPEARANCE, getTheme, parseAppearance, type Appearance, type ThemeId } from '@/lib/themes';
import { ThemeInteractions } from '@/components/themes/theme-interactions';

type SyncState = 'loading' | 'saving' | 'saved' | 'local' | 'unavailable';
type ThemeContextValue = {
  preference: Appearance; activeTheme: ThemeId; preview: ThemeId | null;
  setPreview: (id:ThemeId|null)=>void; update: (value:Partial<Appearance>)=>void;
  apply: (id:ThemeId)=>void; reset:()=>void; sync:SyncState; reduced:boolean; lowPower:boolean;
};
const ThemeContext = createContext<ThemeContextValue | null>(null);
function read(key:string) { try { return JSON.parse(localStorage.getItem(key)||'null'); } catch { return null; } }
function write(key:string,value:unknown) { try { localStorage.setItem(key,JSON.stringify(value)); return true; } catch { return false; } }

export function ThemeProvider({ children }:{ children:React.ReactNode }) {
  const { user, loading } = useAuth();
  const { wyzToken, isDiscordActivity } = useDiscordActivity();
  const pathname = usePathname();
  const [reducedMotion,setReducedMotion] = useState(false);
  const [preference,setPreference] = useState<Appearance>(DEFAULT_APPEARANCE);
  const [preview,setPreview] = useState<ThemeId|null>(null);
  const [sync,setSync] = useState<SyncState>('loading');
  const [ready,setReady] = useState(false);
  const [lowPower,setLowPower] = useState(false);
  const [activation,setActivation] = useState(0);
  const owner = user?.id || 'guest';
  const ownerRef = useRef(owner); ownerRef.current = owner;
  const valueRef = useRef(preference); valueRef.current = preference;
  const revision = useRef(0);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const saveChain = useRef(Promise.resolve());
  const key = `${APPEARANCE_STORAGE}.${owner}`;
  const headers = useCallback((): Record<string,string> => ({ 'Content-Type':'application/json', 'X-Appearance-Owner':owner, ...(isDiscordActivity && wyzToken ? { Authorization:`Bearer ${wyzToken}` } : {}) }),[owner,isDiscordActivity,wyzToken]);

  const save = useCallback((value:Appearance, expectedOwner:string, expectedRevision:number) => {
    if (expectedOwner==='guest') return;
    saveChain.current = saveChain.current.catch(()=>{}).then(async()=>{
      if (ownerRef.current!==expectedOwner || revision.current!==expectedRevision) return;
      setSync('saving');
      try {
        const response = await fetch('/api/user/appearance',{ method:'PUT',headers:headers(),body:JSON.stringify(value) });
        if (!response.ok) throw new Error('save');
        if (ownerRef.current===expectedOwner && revision.current===expectedRevision) {
          write(`${APPEARANCE_STORAGE}.${expectedOwner}.pending`,false);
          setSync('saved');
        }
      } catch { if (ownerRef.current===expectedOwner) setSync('local'); }
    });
  },[headers]);

  useEffect(()=>{
    const media=window.matchMedia('(prefers-reduced-motion: reduce)');
    const changed=()=>setReducedMotion(media.matches);
    changed(); media.addEventListener('change',changed);
    return ()=>media.removeEventListener('change',changed);
  },[]);
  useEffect(()=>{
    const nav = navigator as Navigator & { deviceMemory?:number; connection?:{saveData?:boolean} };
    setLowPower(Boolean(nav.connection?.saveData || (nav.deviceMemory && nav.deviceMemory<=4) || (nav.hardwareConcurrency && nav.hardwareConcurrency<=4)));
  },[]);

  useEffect(()=>{
    if (loading) return;
    const controller = new AbortController();
    clearTimeout(saveTimer.current);
    const local = parseAppearance(read(key));
    revision.current++;
    const currentRevision = revision.current;
    setPreference(local); setPreview(null); setReady(true);
    try { localStorage.setItem(`${APPEARANCE_STORAGE}.active`,owner); } catch {}
    if (owner==='guest') { setSync('local'); return; }
    if (read(`${key}.pending`)) { save(local,owner,currentRevision); return; }
    setSync('loading');
    fetch('/api/user/appearance',{ headers:headers(),signal:controller.signal,cache:'no-store' })
      .then(async response=>{ if (!response.ok) throw new Error('load'); return response.json(); })
      .then(data=>{
        if (controller.signal.aborted || revision.current!==currentRevision || ownerRef.current!==owner) return;
        const value = parseAppearance(data.appearance);
        setPreference(value); write(key,value); setSync('saved');
      }).catch(()=>{ if (!controller.signal.aborted && revision.current===currentRevision) setSync('local'); });
    return ()=>controller.abort();
  },[owner,loading,key,headers,save]);

  useEffect(()=>{ setPreview(null); },[pathname]);
  useEffect(()=>()=>clearTimeout(saveTimer.current),[]);
  useEffect(()=>{
    const onOnline = ()=>{ if(read(`${key}.pending`)) save(valueRef.current,owner,revision.current); };
    const onStorage = (event:StorageEvent)=>{
      if(event.key!==key || !event.newValue) return;
      let raw:unknown;
      try { raw=JSON.parse(event.newValue); } catch { return; }
      const value = parseAppearance(raw);
      revision.current++; setPreference(value); setPreview(null);
      setSync(owner==='guest'||read(`${key}.pending`)?'local':'saved');
    };
    window.addEventListener('online',onOnline); window.addEventListener('storage',onStorage);
    return ()=>{ window.removeEventListener('online',onOnline); window.removeEventListener('storage',onStorage); };
  },[key,owner,save]);

  const update = useCallback((patch:Partial<Appearance>)=>{
    const value = parseAppearance({...valueRef.current,...patch});
    valueRef.current=value; revision.current++;
    setPreference(value); setPreview(null);
    const stored = write(key,value);
    write(`${key}.pending`,owner!=='guest');
    setSync(stored?'local':'unavailable');
    clearTimeout(saveTimer.current);
    const currentRevision=revision.current;
    saveTimer.current=setTimeout(()=>save(value,owner,currentRevision),300);
  },[key,owner,save]);
  const apply = (id:ThemeId)=>{ update({theme:id}); setActivation(n=>n+1); };
  const activeTheme = preview || preference.theme;
  const theme = getTheme(activeTheme);
  const reduced = Boolean(reducedMotion);
  const effects = preference.effects && !reduced && preference.intensity>0;
  useEffect(()=>{
    if (!ready) return;
    const root=document.documentElement;
    root.dataset.theme=activeTheme;
    root.dataset.effects=effects?'on':'off';
    root.dataset.motion=theme.motion;
    root.dataset.power=lowPower?'low':'full';
    root.style.setProperty('--t-intensity',String(preference.intensity/100));
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content',activeTheme==='original'?theme.colors.accent:theme.colors.bg);
  },[ready,activeTheme,effects,theme,preference.intensity,lowPower]);

  return <ThemeContext.Provider value={{ preference,activeTheme,preview,setPreview,update,apply,reset:()=>{update(DEFAULT_APPEARANCE);setActivation(n=>n+1);},sync,reduced,lowPower }}>
    <MotionConfig reducedMotion={reduced || !preference.effects?'always':'user'}>
      {children}
      <ThemeInteractions theme={activeTheme} enabled={ready && effects && theme.interactive} lowPower={lowPower}/>
      {ready && effects && activation>0 && theme.interactive && <div key={`${activation}-${activeTheme}`} className={`theme-activation theme-activation-${theme.motion}`} aria-hidden="true"><span className="theme-activation-ring"/></div>}
      {preview && <div className="theme-preview-bar" role="region" aria-label="Prévia do tema"><span>Prévia de <strong>{theme.name}</strong></span><button onClick={()=>setPreview(null)}>Cancelar</button><button className="theme-button" onClick={()=>apply(preview)}>Aplicar tema</button></div>}
    </MotionConfig>
  </ThemeContext.Provider>;
}
export function useTheme() { const context=useContext(ThemeContext); if(!context) throw new Error('ThemeProvider ausente'); return context; }
