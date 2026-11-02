'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Heart, Skull, Sparkle, Star } from 'lucide-react';
import type { ThemeId } from '@/lib/themes';

type Accent = { left:number; top:number; width:number; height:number; key:number };

/** Decorations live above the button, never inside its hit target or layout. */
export function ThemeInteractions({theme,enabled,lowPower}:{theme:ThemeId;enabled:boolean;lowPower:boolean}) {
  const pathname=usePathname();
  const [accent,setAccent]=useState<Accent|null>(null);
  useEffect(()=>{
    setAccent(null);
    if(!enabled)return;
    let timer:ReturnType<typeof setTimeout>;
    let sequence=0;
    const clear=()=>{clearTimeout(timer);setAccent(null);};
    const clicked=(event:MouseEvent)=>{
      const target=event.target instanceof Element?event.target.closest<HTMLElement>('button,a[href],[role="button"]'):null;
      if(!target || target.closest('[inert],.site-preview-page') || target.matches(':disabled,[aria-disabled="true"],[role="switch"]'))return;
      const rect=target.getBoundingClientRect();
      if(rect.width<20 || rect.height<20 || rect.width>420 || rect.height>160)return;
      clearTimeout(timer);
      setAccent({left:Math.max(10,Math.min(rect.left,innerWidth-rect.width-10)),top:Math.max(22,rect.top),width:rect.width,height:rect.height,key:++sequence});
      timer=setTimeout(()=>setAccent(null),lowPower?450:950);
    };
    document.addEventListener('click',clicked,true);
    window.addEventListener('scroll',clear,true);
    window.addEventListener('resize',clear);
    return ()=>{clearTimeout(timer);document.removeEventListener('click',clicked,true);window.removeEventListener('scroll',clear,true);window.removeEventListener('resize',clear);};
  },[theme,enabled,lowPower,pathname]);
  if(!accent)return null;
  return <div key={accent.key} className={`theme-click-accent accent-${theme}`} data-low-power={lowPower} style={{left:accent.left,top:accent.top,width:accent.width,height:accent.height}} aria-hidden="true">
    <span className="accent-outline"/>
    {theme==='gumball' && <><i className="gumball-ear ear-left"/><i className="gumball-ear ear-right"/><span className="darwin-bubble"/></>}
    {theme==='hello-kitty' && <><span className="kitty-bow"><i/><b/><i/></span><Heart className="accent-spark" size={13}/></>}
    {theme==='kuromi' && <><Star className="kuromi-star" size={20}/><Skull className="accent-spark" size={14}/></>}
    {theme==='adventure' && <><span className="finn-hat"><i/><i/></span><Star className="accent-spark" size={14}/></>}
    {theme==='ben10' && <span className="omnitrix-badge"><i/></span>}
    {theme === 'naruto' && <>
      <span className="naruto-headband">
        <svg viewBox="0 0 28 18" fill="none" stroke="currentColor" strokeWidth="1.5">
          <path d="M17 5c-6-4-12 2-8 7 3 4 9 1 7-3-1-2-4-2-4 0m4-5 5-2-2 5m-9 5-5 3" />
        </svg>
      </span>
      <span className="naruto-rasengan"><i/><i/></span>
    </>}
    {theme==='rick-morty' && <><span className="portal-orbit"/><Sparkle className="accent-spark" size={17}/></>}
  </div>;
}
