// Photos anyone can try. Real embroidery, not ours: the people who took the photos are credited wherever they
// appear.
const licence = "CC BY-SA 4.0";
const at = (f) => new URL(f, import.meta.url).href;
const wiki = "https://commons.wikimedia.org/wiki/File:";
const shawl = {
  by: "Kritzolina, Wikimedia Commons, " + licence,
  licence,
  page: wiki + "Embroidery_on_a_shawl_from_Punjab_01.jpg",
};
const back = { ...shawl, page: wiki + "Embroidery_on_a_shawl_from_Punjab_05.jpg" };
const needle = {
  by: "Sheebamadanloewinger, Wikimedia Commons, " + licence,
  licence,
  page: wiki + "Close-up_of_contemporary_Phulkari_embroidery_technique_.jpg",
};
const satin = {
  by: "Anastasiya Lvova, Wikimedia Commons, " + licence,
  licence,
  page: wiki + encodeURIComponent("Работа_мастерицы_Ярославской_области_Шакуриной_Анастасии_41.jpg"),
};
export const SAMPLES = [
  { src: at("flower-1.jpg"), name: { en: "One flower", hi: "एक फूल" }, ...shawl },
  { src: at("flower-2.jpg"), name: { en: "Another flower", hi: "दूसरा फूल" }, ...shawl },
  { src: at("cloth.jpg"), name: { en: "Many flowers", hi: "कई फूल" }, ...shawl },
  { src: at("tight.jpg"), name: { en: "Too tight to count", hi: "गिनने के लिए बहुत घनी" }, ...needle },
  // ring: a line around the petal that points left, for the tour
  {
    src: at("daisy.jpg"),
    name: { en: "Satin stitch", hi: "साटन का काम" },
    ring: [
      [148, 233],
      [177, 227],
      [224, 229],
      [261, 244],
      [293, 266],
      [299, 291],
      [261, 289],
      [217, 295],
      [180, 284],
      [155, 258],
    ],
    ...satin,
  },
];
// the same shawl turned over, for anyone who has no cloth with them
export const BACK = {
  src: at("back.jpg"),
  name: { en: "The back of the shawl", hi: "शॉल का पिछला हिस्सा" },
  ring: [
    [564, 19],
    [645, 12],
    [746, 23],
    [786, 54],
    [817, 102],
    [867, 147],
    [912, 189],
    [962, 236],
    [1018, 286],
    [1070, 348],
    [1128, 410],
    [1178, 456],
    [1224, 500],
    [1239, 529],
    [1239, 603],
    [1209, 649],
    [1172, 703],
    [1143, 746],
    [1095, 788],
    [1058, 838],
    [1008, 896],
    [962, 939],
    [908, 977],
    [865, 1012],
    [842, 1039],
    [811, 1060],
    [684, 1066],
    [583, 1072],
    [563, 1047],
    [552, 1000],
    [502, 956],
    [464, 896],
    [410, 850],
    [359, 784],
    [323, 763],
    [296, 722],
    [259, 670],
    [224, 655],
    [201, 603],
    [174, 570],
    [178, 533],
    [216, 520],
    [212, 479],
    [154, 475],
    [151, 436],
    [189, 421],
    [228, 379],
    [270, 359],
    [313, 317],
    [359, 288],
    [386, 224],
    [436, 197],
    [467, 128],
    [522, 85],
  ],
  ...back,
};
export const CREDITS = [shawl, needle, satin];
