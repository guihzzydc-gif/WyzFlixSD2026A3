'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, Eye, RotateCcw, SlidersHorizontal, Sparkles } from 'lucide-react';
import { useTheme } from '@/components/theme-provider';
import { THEMES, getTheme, type Theme, type ThemeId } from '@/lib/themes';
import { ThemeGif } from './theme-gif';
import { SitePreview } from './site-preview';
import './appearance.css';

export function AppearanceSettings() {
  const {preference,apply,reset,setPreview,preview,sync,reduced,lowPower,update} = useTheme();
  const [hovered,setHovered] = useState<ThemeId|null>(null);
  const [selected,setSelected] = useState<ThemeId>(preference.theme);
  const touched=useRef(false);
  useEffect(()=>{ if(!touched.current)setSelected(preference.theme); },[preference.theme]);
  const theme=getTheme(selected);
  const current=getTheme(preference.theme);
  const select=(id:ThemeId)=>{touched.current=true;setSelected(id);if(preview)setPreview(id);};
  const status={loading:'Carregando preferência da conta…',saving:'Salvando na sua conta…',saved:'Preferência sincronizada com sua conta.',local:'Salvo neste navegador. A conta será sincronizada quando houver conexão.',unavailable:'O navegador bloqueou o armazenamento. A sincronização com a conta será tentada.'}[sync];
  return <section className="appearance-settings" aria-labelledby="appearance-title">
    <header className="appearance-heading"><div><h2 id="appearance-title">Aparência & Temas</h2><p>Escolha um tema e confira no seu catálogo.</p></div><span className="theme-current"><Check size={13}/>{current.name}</span></header>
    <div className="appearance-studio">
      <div className="studio-screen"><SitePreview theme={theme}/><div className="studio-caption"><Eye size={13}/><span>Prévia de {theme.name}</span><span>{theme.light?'Claro':'Escuro'}</span></div></div>
      <div className="studio-controls"><span className="studio-collection">{theme.interactive?'Temas Interativos':'Coleção de cores'}</span><h3>{theme.name}</h3><p>{theme.description}</p><div className="theme-palette" aria-label="Paleta do tema">{[theme.colors.bg,theme.colors.surface,theme.colors.accent,theme.colors.secondary,theme.colors.text].map((color,i)=><span key={i} style={{backgroundColor:color}} title={color}/>)}</div>
        <button className="theme-button" onClick={()=>apply(selected)} disabled={selected===preference.theme&&!preview}>{selected===preference.theme&&!preview?<><Check size={15}/>Tema aplicado</>:<>Aplicar tema<Sparkles size={15}/></>}</button>
        <button className="theme-button-secondary" onClick={()=>setPreview(preview===selected?null:selected)}><Eye size={15}/>{preview===selected?'Encerrar prévia':'Experimentar no site'}</button>
        <small>A prévia não altera sua escolha salva.</small>
      </div>
    </div>
    <section className="theme-collection" aria-labelledby="colors-title"><div className="theme-section-heading"><div><h3 id="colors-title">Coleção de cores</h3><p>Dez formas de encontrar o seu clima.</p></div><span>10 temas</span></div>
      <div className="color-theme-grid">{THEMES.filter(t=>!t.interactive).map(t=><button key={t.id} className={`color-theme-option ${selected===t.id?'is-selected':''}`} onClick={()=>select(t.id)} aria-pressed={selected===t.id} aria-label={`Visualizar ${t.name}`}><SitePreview theme={t} compact/><span className="theme-option-name">{t.name}{preference.theme===t.id?<Check size={14} aria-label="Aplicado"/>:selected===t.id?<Eye size={14}/>:null}</span></button>)}</div>
    </section>
    <section className="theme-collection" aria-labelledby="interactive-title"><div className="theme-section-heading"><div><h3 id="interactive-title">Temas Interativos</h3><p>Selecione um tema para ver a cena do desenho.</p></div></div>
      <div className="interactive-theme-grid">{THEMES.filter(t=>t.interactive).map(t=><article key={t.id} className="interactive-theme-entry"><button data-theme={t.id} className={`interactive-theme-option ${selected===t.id?'is-selected':''}`} aria-pressed={selected===t.id} aria-label={`Visualizar ${t.name}`} onClick={()=>select(t.id)} onMouseEnter={()=>setHovered(t.id)} onMouseLeave={()=>setHovered(null)} onFocus={()=>setHovered(t.id)} onBlur={()=>setHovered(null)}><div className="interactive-art"><ThemeGif id={t.id} play={preference.effects && !reduced && !lowPower && preference.intensity > 0 && (selected===t.id || hovered===t.id)}/><span className="interactive-badge">{preference.theme===t.id?<><Check size={12}/>Aplicado</>:selected===t.id?<><Eye size={12}/>Em prévia</>:<Sparkles size={12}/>}</span></div><div className="interactive-copy"><h4>{t.name}</h4><p>{t.description}</p><span>Ver no site <Eye size={13}/></span></div></button></article>)}</div>
    </section>
    <section className="appearance-motion" aria-labelledby="motion-title"><div className="theme-section-heading"><div><h3 id="motion-title"><SlidersHorizontal size={17}/> Movimento e efeitos</h3><p>Escolha o ritmo da sua experiência.</p></div></div>
      <div className="motion-controls"><div><label htmlFor="theme-effects">Efeitos especiais</label><p>Detalhes ilustrados e animação ao aplicar um tema.</p></div><button id="theme-effects" className="theme-switch" type="button" role="switch" aria-checked={preference.effects} onClick={()=>update({effects:!preference.effects})}><span/></button></div>
      <div className="motion-controls"><div><label htmlFor="theme-intensity">Intensidade das animações</label><p>{reduced?'Movimento reduzido pelo seu dispositivo.':lowPower?'Efeitos simplificados para este dispositivo.':'Movimentos breves, sem interromper sua navegação.'}</p></div><div className="intensity-control"><input id="theme-intensity" type="range" min="0" max="100" step="10" value={preference.intensity} disabled={!preference.effects||reduced} onChange={e=>update({intensity:Number(e.target.value)})} aria-valuetext={`${preference.intensity}%`}/><output htmlFor="theme-intensity">{preference.intensity}%</output></div></div>
    </section>
    <footer className="appearance-footer"><p role="status" aria-live="polite">{status}</p><button className="theme-button-secondary" onClick={()=>{reset();setSelected('original');}}><RotateCcw size={14}/>Restaurar Original</button></footer>
  </section>;
}
