// Filtro básico de apodos inapropiados (el servidor aplica la misma regla).
const BLOCK = /(put[ao]|mierd|maric|malparid|hijueput|gonorre|pirob|verga|pene|vagin|sexo|porn|nazi|hitler|idiot|estupid|imbecil|perra|zorra|fuck|shit|bitch|dick|cock|pussy|nigg|cono|pendej|cabron|culer|marihuan|cocain|violad|suicid)/;

export function normalizeName(t: string) {
  return t
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function nameAllowed(t: string) {
  const n = normalizeName(t).replace(/[013457]/g, (c) => ({ '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't' })[c] as string);
  return !BLOCK.test(n);
}

export function validateNickname(t: string): string | null {
  const v = t.trim();
  if (v.length < 2) return 'El apodo necesita al menos 2 letras.';
  if (v.length > 16) return 'Máximo 16 caracteres.';
  if (!nameAllowed(v)) return 'Ese apodo no está permitido. Prueba otro.';
  return null;
}

const ADJ = ['Veloz', 'Dorado', 'Crocante', 'Parrandero', 'Brillante', 'Valiente', 'Risueño', 'Astuto', 'Galáctico', 'Bailarín'];
const NOUN = ['Buñuelo', 'Natilla', 'Tamal', 'Farolito', 'Pandebono', 'Aguinaldo', 'Villancico', 'Colibrí', 'Arequipe', 'Tiple'];
export function randomNickname() {
  const n = NOUN[Math.floor(Math.random() * NOUN.length)];
  const a = ADJ[Math.floor(Math.random() * ADJ.length)];
  return `${n} ${a}`.slice(0, 16);
}
