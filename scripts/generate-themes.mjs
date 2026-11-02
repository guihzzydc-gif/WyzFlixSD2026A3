import { writeFileSync } from 'node:fs';
import { themeStylesheet } from '../lib/themes.ts';
writeFileSync(new URL('../app/themes.css', import.meta.url), themeStylesheet());
