'use client';

import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Film, Heart, Home, Search, Settings2, Tv } from 'lucide-react';
import { getHomeRows } from '@/lib/kingplus.functions';
import { HeroCarousel } from '@/components/hero-carousel';
import { TitleRow } from '@/components/title-row';
import { useAuth } from '@/hooks/use-auth';
import type { Theme } from '@/lib/themes';

export function SitePreview({theme,compact=false}:{theme:Theme;compact?:boolean}) {
  const {user}=useAuth();
  const viewport=useRef<HTMLDivElement>(null);
  const [scale,setScale]=useState(.5);
  const {data,isPending,isError}=useQuery({
    queryKey:['appearanceHome',user?.id,user?.activeProfileId],
    queryFn:()=>getHomeRows(),enabled:!compact&&Boolean(user?.activeProfileId),staleTime:10*60*1000,retry:false,
  });
  useEffect(()=>{
    if(compact || !viewport.current)return;
    const observer=new ResizeObserver(([entry])=>setScale(entry.contentRect.width/1000));
    observer.observe(viewport.current);return ()=>observer.disconnect();
  },[compact]);
  const hero=data?.heroes[0];
  const row=data?.rows.find(row=>row.items.length>0);
  if(compact)return <div data-theme={theme.id} className="color-theme-sample" aria-hidden="true"><div><span className="sample-brand">W</span><i/><i/></div><div className="sample-content"><span/><span/><b/></div><div className="sample-footer"><i/><i/><i/></div></div>;
  return <div data-theme={theme.id} ref={viewport} className="site-preview-viewport" style={{height:780*scale}} aria-label={`Prévia do catálogo em ${theme.name}`}>
    <div className="site-preview-page" inert style={{transform:`scale(${scale})`}}>
      <aside className="site-preview-rail"><span className="sample-brand">W</span><Home/><Film/><Tv/><Heart/><Settings2/></aside>
      <div className="site-preview-content">
        <nav className="site-preview-nav"><strong>WYZFLIX</strong><span className="is-current">Início</span><span>Filmes</span><span>Séries</span><span>Animes</span><span>Minha lista</span><Search size={18}/></nav>
        {hero ? <HeroCarousel heroes={[hero]} onWatch={()=>{}} playerLoading={false}/> : <div className="site-preview-empty"><Film size={32}/><h3>{isPending?'Carregando seu catálogo…':isError?'O catálogo está indisponível agora.':'Seu catálogo aparece aqui.'}</h3><p>Use “Experimentar no site” para conferir o tema nas suas páginas.</p></div>}
        {row && <TitleRow title={row.title} items={row.items.slice(0,5)} onCardClick={()=>{}}/>}
      </div>
    </div>
  </div>;
}
