import type { KingplusSeries, KingplusVod } from "./kingplus";

// The provider puts these titles in general genres instead of its empty Anime category.
// Require animation metadata so live-action adaptations do not enter this fallback.
const animatedTitles = [
  "Attack on Titan", "Shingeki no Kyojin", "Demon Slayer", "Kimetsu no Yaiba",
  "Naruto", "Boruto", "One Piece", "Dragon Ball", "Chainsaw Man", "Digimon",
  "Junji Ito", "Shenmue", "Fruits Basket", "Akame ga Kill", "Death Note",
  "Black Clover", "Hellsing", "Elfen Lied", "Serial Experiments Lain",
  "Jujutsu Kaisen", "The Seven Deadly Sins", "One Punch Man", "Os Cavaleiros do Zodíaco",
  "Saint Seiya", "AJIN", "KONOSUBA", "Campfire Cooking in Another World with My Absurd Skill",
  "TRIGUN", "Gamera", "O Berserker da Gula", "Overlord", "Fullmetal Alchemist",
  "Street Fighter II", "VINLAND SAGA", "A Concierge Pokémon", "Angel Sanctuary",
  "KENGAN ASHURA", "Ninja Kamui", "Crônicas de um Aristocrata em Outro Mundo",
  "Sengoku Basara", "Gakuen Basara", "Fate", "Angels of Death", "Koukaku no Regios",
  "Me Apaixonei pela Vilã", "Gokushufudou", "Hunter x Hunter", "Metallic Rouge",
  "MASHLE", "Reencarnado numa Máquina de Vendas", "The Weakest Tamer",
  "Record of Ragnarok", "Solo Leveling", "The Wrong Way to Use Healing Magic",
  "Baki", "WIND BREAKER", "Re Monster", "Yu Gi Oh", "BUCCHIGIRI",
  "A Sign of Affection", "Garouden", "Ishura", "The Unwanted Undead Adventurer",
  "Dungeon Meshi", "Kaiju No 8", "A Promessa do Golfe", "Gods Game We Play",
  "Shaman King", "A Condition Called Love", "Chillin in Another World",
  "CODE GEASS", "A Journey Through Another World", "Esquadrão Suicida Isekai",
  "Ririsa", "Dr Stone", "Quality Assurance in Another World", "Minha Amiga Nokotan",
  "JoJo s Bizarre Adventure", "Neon Genesis Evangelion", "Kuroko s Basketball",
  "Mushoku Tensei", "The Fable", "Bakugan", "Bye Bye Earth", "Wistoria",
  "VTuber Legend", "Pseudo Harem", "Alya Sometimes Hides Her Feelings in Russian",
  "Berserk", "Full Metal Panic", "Bleach", "Blue Box", "Uzumaki", "GIRLS BAND CRY",
  "Grandpa and Grandma Turn Young Again", "Blue Archive", "TRILLION GAME",
  "Fluffy Paradise", "DEMON LORD 2099", "Cardcaptor Sakura", "Gurazeni",
  "Bloom Into You", "Guyver", "DAN DA DAN", "Nina the Starry Bride",
  "É Sério Que Eu Sou o Mais Forte", "7th Time Loop", "Seirei Gensouki",
  "Kirakira Precure", "BanG Dream", "SAKAMOTO DAYS", "Housing Complex C",
  "The Promised Neverland", "Horimiya", "FARMAGIA", "Skip and Loafer",
  "Frieren", "Babanba Banban Vampire", "Diários de uma Apotecária", "Midori no Hibi",
  "Pokémon", "Vampiro no Jardim", "Meu Casamento Feliz", "Super Cubo",
  "My Hero Academia", "Samurai Champloo", "Lazarus", "Aggretsuko", "Vermeil in Gold",
  "Secrets of the Silent Witch", "Ayakashi", "Villainess Level 99",
  "Supernatural The Animation", "Higurashi", "Quando as Cigarras Choram", "Re Zero",
  "Chobits", "A Princesa Assassina", "Kamisama Hajimemashita", "Ninja Scroll",
  "Cyberpunk Mercenários", "Tekken Bloodline", "A Viagem de Chihiro", "Meu Amigo Totoro",
  "O Castelo Animado", "O Castelo no Céu", "Princesa Mononoke", "Ponyo",
  "O Serviço de Entregas da Kiki", "O Menino e a Garça", "Your Name", "Suzume",
  "Akira", "Ghost in the Shell", "Perfect Blue", "Paprika", "O Túmulo dos Vagalumes",
].map(normalize);

function normalize(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function startsWithTitle(title: string, candidate: string) {
  return title === candidate || title.startsWith(candidate + " ");
}

export function isAnimeTitle(record: KingplusVod | KingplusSeries, categoryName: string) {
  const genre = normalize(record.genre || "");
  const category = normalize(categoryName);
  const title = normalize(record.name);
  if (/\banimes?\b/.test(`${genre} ${category} ${title}`)) return true;

  const animated = /\b(animacao|animation|animated)\b/.test(`${genre} ${category}`);
  if (animated && animatedTitles.some(candidate => startsWithTitle(title, candidate))) return true;

  // Older movie entries omit animation from their genres. Exclude the live-action adaptations.
  if ("stream_id" in record) {
    if (/^dragon ball\b/.test(title)) return !/\bevolution\b/.test(title);
    if (/^naruto\b/.test(title)) return true;
    if (/^one piece\b/.test(title)) return !/\b(live action|a serie)\b/.test(title);
  }
  return false;
}
