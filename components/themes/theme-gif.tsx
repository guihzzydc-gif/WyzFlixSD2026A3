'use client';

import { useEffect, useRef, useState } from 'react';
import { getTheme, type ThemeId } from '@/lib/themes';
import { THEME_MEDIA, themeMediaUrl } from '@/lib/theme-media';

export function ThemeGif({id,play=false}:{id:ThemeId;play?:boolean}) {
  const container=useRef<HTMLDivElement>(null);
  const [visible,setVisible]=useState(false);
  const [failed,setFailed]=useState<string|null>(null);
  const [paused,setPaused]=useState(false);
  const [pageVisible,setPageVisible]=useState(true);
  useEffect(()=>{
    const node=container.current;
    if(!node)return;
    const observer=new IntersectionObserver(([entry])=>setVisible(entry.isIntersecting),{rootMargin:'80px'});
    observer.observe(node);
    const changed=()=>setPageVisible(!document.hidden);
    const retry=()=>setFailed(null);
    changed();document.addEventListener('visibilitychange',changed);
    window.addEventListener('online',retry);
    return ()=>{observer.disconnect();document.removeEventListener('visibilitychange',changed);window.removeEventListener('online',retry);};
  },[]);
  // GIFs cannot be paused with CSS. Unmount the animation and load its still rendition.
  useEffect(()=>{
    setPaused(false);
    if(!play || !visible || !pageVisible)return;
    const timer=setTimeout(()=>setPaused(true),4500);
    return ()=>clearTimeout(timer);
  },[play,visible,pageVisible,id]);
  const src=themeMediaUrl(id,play && visible && pageVisible && !paused);
  const still=themeMediaUrl(id);
  const resolved=failed===src?still:src;
  return <div ref={container} className="theme-gif" data-playing={Boolean(play&&visible&&pageVisible&&!paused)}>
    {visible && resolved && failed!==still ? <img src={resolved} alt={`Cena de ${getTheme(id).name}`} width={480} height={270} decoding="async" referrerPolicy="no-referrer" style={{objectFit:THEME_MEDIA[id]?.fit}} onError={()=>setFailed(resolved)}/> : <div className="theme-gif-unavailable"><span>{getTheme(id).name}</span>{failed&&<small>Imagem indisponível</small>}</div>}
  </div>;
}
