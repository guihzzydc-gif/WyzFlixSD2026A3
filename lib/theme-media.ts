import type { ThemeId } from './themes';

/** Curated public GIF posts. Keep attribution with the asset; these are not a licence grant. */
export const THEME_MEDIA: Partial<Record<ThemeId, { id:string; source:string; creator:string; fit:'cover'|'contain' }>> = {
  'hello-kitty': { id:'LpAFjWQ952JbhDBN56', source:'https://giphy.com/gifs/sanrioinc-hellokitty-internationaldayofhappiness-hellokittyandfriends-LpAFjWQ952JbhDBN56', creator:'Sanrio', fit:'cover' },
  kuromi: { id:'VvisbeSu3q0EVWGOCR', source:'https://giphy.com/stickers/transparent-VvisbeSu3q0EVWGOCR', creator:'kuromi / Sanrio', fit:'contain' },
  adventure: { id:'lO2GZxwWoaB5LAuYMS', source:'https://giphy.com/gifs/cartoonnetwork-adventure-time-jake-the-dog-finn-human-lO2GZxwWoaB5LAuYMS', creator:'Cartoon Network', fit:'cover' },
  ben10: { id:'nbPuBLfkxFkPtsVG4I', source:'https://giphy.com/gifs/cartoon-network-emea-ninja-ben-10-golpes-nbPuBLfkxFkPtsVG4I', creator:'Cartoon Network EMEA', fit:'cover' },
  gumball: { id:'ZcbO1SXOB4JezA63fX', source:'https://giphy.com/gifs/cartoon-network-emea-gumball-darwin-el-asombroso-mundo-de-ZcbO1SXOB4JezA63fX', creator:'Cartoon Network EMEA', fit:'cover' },
  naruto: { id:'3o7btXJQm5DD8ApubC', source:'https://giphy.com/gifs/3o7btXJQm5DD8ApubC', creator:'Crunchyroll', fit:'cover' },
  'rick-morty': { id:'j7QAW8zhKMu26gSJTm', source:'https://giphy.com/gifs/adultswim-rick-and-morty-adult-swim-walk-through-portal-j7QAW8zhKMu26gSJTm', creator:'Adult Swim', fit:'cover' },
};
export function themeMediaUrl(id:ThemeId, animate=false): string | null {
  const media=THEME_MEDIA[id];
  return media ? `https://media.giphy.com/media/${media.id}/${animate?'giphy.gif':'giphy_s.gif'}` : null;
}
