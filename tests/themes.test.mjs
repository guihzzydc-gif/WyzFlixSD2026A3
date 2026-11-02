import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { THEME_MEDIA, themeMediaUrl } from '../lib/theme-media.ts';
import { THEMES, THEME_IDS, parseAppearance, themeStylesheet, themeBootstrap, APPEARANCE_STORAGE, themeFocusColor } from '../lib/themes.ts';
function luminance(hex) { const [r,g,b]=hex.slice(1).match(/../g).map(c=>parseInt(c,17)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return .2126*r+.7152*g+.0722*b; }
function contrast(a,b) { const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05); }
test('17 complete themes, seven interactive motion identities',()=>{
  assert.equal(THEMES.length,17); assert.equal(new Set(THEME_IDS).size,17);
  assert.equal(THEMES.filter(t=>t.interactive).length,7);
  assert.equal(new Set(THEMES.filter(t=>t.interactive).map(t=>t.motion)).size,7);
});
test('Original keeps the actual WyzFlix red and white button text',()=>{
  assert.equal(THEMES[0].colors.accent,'#B41844');
  assert.equal(THEMES[0].colors.onAccent,'#FFFFFF');
  assert.match(readFileSync('app/icon.svg','utf8'),/#b41844/i);
});
test('seven curated GIFs have source attribution and separate static renditions',()=>{
  assert.equal(Object.keys(THEME_MEDIA).length,7);
  for(const theme of THEMES.filter(t=>t.interactive)) {
    assert.match(THEME_MEDIA[theme.id].source,/^https:\/\/giphy.com\/(gifs|stickers)\//);
    assert.match(themeMediaUrl(theme.id),/\/giphy_s.gif$/);
    assert.match(themeMediaUrl(theme.id,true),/\/giphy.gif$/);
  }
  assert.equal(themeMediaUrl('original'),null);
});
for(const t of THEMES) test(`${t.name}: WCAG AA text, muted text and button contrast`,()=>{
  for(const bg of [t.colors.bg,t.colors.surface,t.colors.raised]) {
    assert.ok(contrast(t.colors.text,bg)>=4.5,`text on ${bg}`);
    assert.ok(contrast(t.colors.muted,bg)>=4.5,`muted on ${bg}: ${contrast(t.colors.muted,bg)}`);
    assert.ok(contrast(themeFocusColor(t),bg)>=3,`focus on ${bg}`);
  }
  assert.ok(contrast(t.colors.onAccent,t.colors.accent)>=4.5,'button');
});
test('preferences accept only known themes and bounded, finite intensity',()=>{
  assert.deepEqual(parseAppearance(null),{theme:'original',effects:true,intensity:50});
  assert.equal(parseAppearance({theme:'<script>',intensity:Infinity}).theme,'original');
  assert.equal(parseAppearance({theme:'kuromi',intensity:200}).intensity,100);
  assert.equal(parseAppearance({intensity:-1}).intensity,0);
});
test('generated CSS matches the source of truth',()=>assert.equal(readFileSync('app/themes.css','utf8'),themeStylesheet()));
test('pre-paint bootstrap restores only the active account and rejects injected theme names',()=>{
  const run=(data)=>{const root={dataset:{},style:{setProperty(){}}};vm.runInNewContext(themeBootstrap,{localStorage:{getItem:k=>data[k]||null},document:{documentElement:root}});return root.dataset;};
  assert.equal(run({[APPEARANCE_STORAGE+'.active']:'alice',[APPEARANCE_STORAGE+'.alice']:JSON.stringify({theme:'ben10'})}).theme,'ben10');
  assert.equal(run({[APPEARANCE_STORAGE+'.active']:'bob',[APPEARANCE_STORAGE+'.alice']:JSON.stringify({theme:'ben10'})}).theme,undefined);
  assert.equal(run({[APPEARANCE_STORAGE+'.guest']:JSON.stringify({theme:'bad" onclick="evil'})}).theme,undefined);
});
test('pre-paint bootstrap tolerates blocked storage',()=>assert.doesNotThrow(()=>vm.runInNewContext(themeBootstrap,{localStorage:{getItem(){throw new Error('blocked');}}})));

test('Every theme uses dark surfaces',()=>{ for(const t of THEMES){ assert.equal(t.light,false,t.id); for(const c of [t.colors.bg,t.colors.surface,t.colors.raised]) assert.ok(luminance(c)<.1,t.id); } });
