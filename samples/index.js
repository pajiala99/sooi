// Photos anyone can try. Real embroidery, not ours: the people who took the photos are credited wherever they appear.
const licence = "CC BY-SA 4.0", at = (f) => new URL(f, import.meta.url).href, wiki = "https://commons.wikimedia.org/wiki/File:";
const shawl = { by: "Kritzolina, Wikimedia Commons, " + licence, licence, page: wiki + "Embroidery_on_a_shawl_from_Punjab_01.jpg" }, back = { ...shawl, page: wiki + "Embroidery_on_a_shawl_from_Punjab_05.jpg" }, needle = { by: "Sheebamadanloewinger, Wikimedia Commons, " + licence, licence, page: wiki + "Close-up_of_contemporary_Phulkari_embroidery_technique_.jpg" };
const satin = { by: "Anastasiya Lvova, Wikimedia Commons, " + licence, licence, page: wiki + encodeURIComponent("Работа_мастерицы_Ярославской_области_Шакуриной_Анастасии_41.jpg") };
export const SAMPLES = [
  { src: at("flower-1.jpg"), name: { en: "One flower", hi: "एक फूल" }, ...shawl },
  { src: at("flower-2.jpg"), name: { en: "Another flower", hi: "दूसरा फूल" }, ...shawl },
  { src: at("cloth.jpg"), name: { en: "Many flowers", hi: "कई फूल" }, ...shawl },
  { src: at("tight.jpg"), name: { en: "Too tight to count", hi: "गिनने के लिए बहुत घनी" }, ...needle },
  { src: at("daisy.jpg"), name: { en: "Satin stitch", hi: "साटन का काम" }, ...satin },
];
export const BACK = { src: at("back.jpg"), name: { en: "The back of the shawl", hi: "शॉल का पिछला हिस्सा" }, ...back };      // the same shawl turned over, for anyone who has no cloth with them
export const CREDITS = [shawl, needle, satin];
