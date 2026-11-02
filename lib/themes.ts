/** The only source of truth for palettes, component shapes and motion identities. */
export const THEME_IDS = ['original', 'midnight', 'sakura', 'royal', 'emerald', 'crimson', 'white', 'amoled', 'cyberpunk', 'golden', 'hello-kitty', 'kuromi', 'adventure', 'ben10', 'gumball', 'naruto', 'rick-morty'] as const;
export type ThemeId = typeof THEME_IDS[number];
export type Appearance = { theme: ThemeId; effects: boolean; intensity: number };
export const DEFAULT_APPEARANCE: Appearance = { theme: 'original', effects: true, intensity: 50 };
export const APPEARANCE_STORAGE = 'wyz.appearance.v1';
export function parseAppearance(value: unknown): Appearance {
  if (!value || typeof value !== 'object') return { ...DEFAULT_APPEARANCE };
  const v = value as Record<string, unknown>;
  return {
    theme: THEME_IDS.includes(v.theme as ThemeId) ? v.theme as ThemeId : 'original',
    effects: typeof v.effects === 'boolean' ? v.effects : true,
    intensity: typeof v.intensity === 'number' && Number.isFinite(v.intensity) ? Math.max(0, Math.min(100, Math.round(v.intensity))) : 50,
  };
}
export type Theme = {
  id: ThemeId; name: string; description: string; interactive: boolean; light: boolean;
  colors: { bg: string; surface: string; raised: string; text: string; muted: string; border: string; accent: string; onAccent: string; secondary: string };
  radius: string; font: string; display: string; motion: string;
};
const sans = '"Segoe UI Variable", "Segoe UI", Arial, sans-serif';
const rounded = '"Trebuchet MS", "Segoe UI", sans-serif';
const cinema = '"Arial Narrow", "Impact", "Segoe UI", sans-serif';
function theme(id: ThemeId, name: string, description: string, colors: string[], options: Partial<Pick<Theme, 'interactive' | 'light' | 'radius' | 'font' | 'display' | 'motion'>> = {}): Theme {
  const [bg, surface, raised, text, muted, border, accent, onAccent, secondary] = colors;
  return { id, name, description, colors: { bg, surface, raised, text, muted, border, accent, onAccent, secondary }, interactive: false, light: false, radius: '12px', font: sans, display: cinema, motion: 'cinema', ...options };
}
export const THEMES: Theme[] = [
  theme('original', 'Original', 'O WyzFlix de sempre. Preto e vermelho.', ['#08090B','#14161A','#24272D','#F4F5F7','#A5ADB9','#454C58','#B41844','#FFFFFF','#E61E53']),
  theme('midnight', 'Midnight Blue', 'O silêncio azul de uma sessão à meia-noite.', ['#070E1D','#101D33','#1C2F4C','#EEF4FF','#A4B7D5','#415979','#8AB9FF','#07152B','#7193D8']),
  theme('sakura', 'Sakura Pink', 'Rosa suave sobre ameixa escura.', ['#170E16','#261922','#392532','#FFF0F6','#C9A8BB','#80566E','#F3A0C5','#351023','#BE9CE0'], { radius: '20px', display: rounded }),
  theme('royal', 'Royal Purple', 'Violeta profundo com acabamento de veludo.', ['#110B1B','#21162F','#342244','#F6EFFF','#BAA8CF','#69517F','#C8A1FF','#1D0A34','#E0A4D7'], { radius: '16px' }),
  theme('emerald', 'Emerald', 'Verde mineral, calmo e preciso.', ['#061510','#10271F','#1C3B30','#EBFFF5','#9FBEB1','#406958','#6AE0AE','#062018','#8DCBB4']),
  theme('crimson', 'Crimson', 'Vermelho de cinema, intenso e sofisticado.', ['#17090E','#2B131C','#42232D','#FFF0F3','#D0A8B6','#815062','#FF8BA7','#310914','#DCA3AC']),
  theme('white', 'Pure White', 'Branco preciso sobre carvão. Sempre escuro.', ['#101114','#1B1D22','#292C33','#F5F6FA','#B7BEC9','#626C7C','#F1F4FA','#16191F','#A8BDD9'], { radius: '8px', display: sans }),
  theme('amoled', 'AMOLED', 'Preto absoluto. O conteúdo ocupa a cena.', ['#000000','#000000','#151515','#FFFFFF','#B0B0B0','#555555','#FFFFFF','#000000','#AFAFAF'], { radius: '6px' }),
  theme('cyberpunk', 'Cyberpunk', 'Ciano elétrico e magenta em linhas digitais.', ['#090A16','#121426','#22253D','#F0F7FF','#A9B5D4','#505E86','#5EF4E8','#062322','#F390DF'], { radius: '3px', display: cinema, motion: 'signal' }),
  theme('golden', 'Golden Luxury', 'Dourado acetinado sobre preto quente.', ['#100E09','#201B12','#342D1E','#FFF8E5','#C2B493','#796B4A','#E6C779','#251B05','#CBAA66'], { radius: '8px', display: 'Georgia, "Times New Roman", serif' }),
  theme('hello-kitty', 'Hello Kitty', 'Laços rosa e detalhes delicados no escuro.', ['#1A1019','#2A1C29','#3C2939','#FFF1F8','#D0B0C6','#88617D','#F5A7CF','#38132B','#D1B3EE'], { interactive: true, radius: '24px', font: rounded, display: rounded, motion: 'hearts' }),
  theme('kuromi', 'Kuromi', 'Um pouco de atitude. Um toque de magia.', ['#140D1E','#261832','#3B274B','#FFF1FF','#C4A8D3','#79558D','#D1A2FF','#251039','#F6A6CD'], { interactive: true, radius: '14px', display: cinema, motion: 'stars' }),
  theme('adventure', 'Hora de Aventura', 'Uma noite em Ooo. Verde, azul e amarelo.', ['#101B16','#1A2B22','#293C30','#F4F8DF','#B5C8AF','#607F61','#B5DF8B','#1A3016','#F0C969'], { interactive: true, radius: '18px', font: rounded, display: rounded, motion: 'clouds' }),
  theme('ben10', 'Ben 10', 'Ative o relógio. Transforme sua sessão.', ['#070E08','#132116','#233929','#EEFFE8','#A8C6A5','#52734D','#9AEC51','#152B08','#C5F5B5'], { interactive: true, radius: '6px', display: cinema, motion: 'omnitrix' }),
  theme('gumball', 'O Incrível Mundo de Gumball', 'Azul do Gumball, laranja do Darwin e um toque de caos.', ['#0B1721','#162938','#243D4F','#EDF8FF','#AEC7D9','#527E99','#80D1FA','#102B3B','#FFB071'], { interactive: true, radius: '22px', font: rounded, display: rounded, motion: 'bounce' }),
  theme('naruto', 'Naruto', 'Laranja, bandana azul e detalhes de chakra.', ['#111318','#192333','#293544','#F5EEE3','#C2C7CD','#657387','#FFAD55','#271507','#8ED8F7'], { interactive: true, radius: '9px', display: cinema, motion: 'chakra' }),
  theme('rick-morty', 'Rick and Morty', 'Sua próxima sessão, em outra dimensão.', ['#071419','#10272D','#1E3C41','#F0FFE8','#AEC6C2','#4E7977','#B3EB65','#172B08','#78D5DF'], { interactive: true, radius: '28px', display: rounded, motion: 'portal' }),
];
export function getTheme(id: ThemeId): Theme { return THEMES.find(t => t.id === id) || THEMES[0]; }
export function themeFocusColor(t: Theme): string { return t.id === 'original' ? '#FF7999' : t.colors.accent; }
function hsl(hex: string) {
  const [r,g,b] = hex.slice(1).match(/../g)!.map(c => parseInt(c,16) / 255);
  const max = Math.max(r,g,b), min = Math.min(r,g,b), d = max-min, l = (max+min)/2;
  let h = 0;
  if (d) h = max === r ? ((g-b)/d+6)%6 : max === g ? (b-r)/d+2 : (r-g)/d+4;
  const s = d ? d/(1-Math.abs(2*l-1)) : 0;
  return `${(h*60).toFixed(2)} ${(s*100).toFixed(2)}% ${(l*100).toFixed(2)}%`;
}
export function themeTokens(t: Theme): Record<string,string> {
  const c = t.colors;
  const result: Record<string,string> = {};
  for (const [key,value] of Object.entries(c)) result[`--t-${key.replace(/[A-Z]/g, x => '-'+x.toLowerCase())}`] = value;
  result['--t-focus'] = themeFocusColor(t);
  result['--t-accent-text'] = themeFocusColor(t);
  const semantic = { background:c.bg, foreground:c.text, card:c.surface, 'card-foreground':c.text, popover:c.raised, 'popover-foreground':c.text, primary:c.accent, 'primary-foreground':c.onAccent, secondary:c.raised, 'secondary-foreground':c.text, muted:c.raised, 'muted-foreground':c.muted, accent:c.raised, 'accent-foreground':c.text, border:c.border, input:c.border, ring:c.accent, destructive:t.light?'#B32636':'#FF9DA9', 'destructive-foreground':t.light?'#FFFFFF':'#310510' };
  for (const [key,value] of Object.entries(semantic)) result[`--${key}`] = hsl(value);
  result['--ring'] = hsl(themeFocusColor(t));
  Object.assign(result, { '--t-radius':t.radius, '--radius':t.radius, '--t-font':t.font, '--t-display':t.display, '--t-shadow':t.light?'0 4px 18px #1923330a':'0 4px 18px #00000018', '--t-ease':t.motion==='bounce'?'cubic-bezier(.34,1.56,.64,1)':'cubic-bezier(.22,1,.36,1)', 'color-scheme':t.light?'light':'dark' });
  // Tailwind neutral utilities are deliberately part of the theme contract.
  const scales = { 50:c.text, 100:c.text, 200:c.text, 300:c.text, 400:c.muted, 500:c.muted, 600:c.muted, 700:c.border, 800:c.raised, 900:c.surface, 950:c.bg };
  for (const family of ['neutral','zinc','gray','slate']) for (const [step,value] of Object.entries(scales)) result[`--color-${family}-${step}`] = value;
  return result;
}
export function themeStylesheet() {
  return '/* Generated from lib/themes.ts by scripts/generate-themes.mjs. */\n' + THEMES.map(t => `${t.id==='original'?':root, ':''}[data-theme="${t.id}"] {\n${Object.entries(themeTokens(t)).map(([k,v])=>`  ${k}: ${v};`).join('\n')}\n}`).join('\n');
}
/** Fixed script, no user strings interpolated into executable code. Runs before paint. */
export const themeBootstrap = `(()=>{try{const s=localStorage.getItem('${APPEARANCE_STORAGE}.active')||'guest';const p=JSON.parse(localStorage.getItem('${APPEARANCE_STORAGE}.'+s)||'null');const ids=${JSON.stringify(THEME_IDS)};if(p&&ids.includes(p.theme)){document.documentElement.dataset.theme=p.theme;document.documentElement.dataset.effects=p.effects===false?'off':'on';document.documentElement.style.setProperty('--t-intensity',String(Number.isFinite(p.intensity)?Math.max(0,Math.min(100,p.intensity))/100:.5));}}catch{}})();`;
