/**
 * Los bancos de República Dominicana que el panel ofrece al registrar una cuenta (`/admin/ajustes`).
 *
 * Cada uno lleva una insignia (iniciales sobre un color parecido al de la marca) y, si hay archivo, su símbolo oficial:
 * Los bancos con `logo` usan el ícono o símbolo que cada banco publica en su propio sitio (`src/assets/banks/`).
 * Para sumar otro, se guarda el archivo ahí y se escribe su ruta en `logo` (`assets/banks/scotiabank.png`):
 * `app-bank-badge` lo pinta en lugar de la insignia.
 */
export interface BankInfo {
  /** El nombre que se guarda en la cuenta y se muestra al cliente. */
  readonly name: string;
  readonly slug: string;
  readonly initials: string;
  readonly color: string;
  /** Ruta relativa a la base (`assets/banks/x.svg`), si ya existe el archivo. */
  readonly logo?: string;
  /** Otros nombres con los que alguien pudo haberlo escrito antes del selector. */
  readonly aliases?: readonly string[];
}

export const DR_BANKS: readonly BankInfo[] = [
  { name: 'Banreservas', slug: 'banreservas', initials: 'BR', color: '#0b4f9c', logo: 'assets/banks/banreservas.png', aliases: ['banco de reservas', 'reservas'] },
  { name: 'Banco Popular', slug: 'popular', initials: 'BP', color: '#0e6fc2', logo: 'assets/banks/popular.png', aliases: ['popular', 'bpd'] },
  { name: 'BHD', slug: 'bhd', initials: 'BHD', color: '#00954b', logo: 'assets/banks/bhd.png', aliases: ['banco bhd', 'bhd leon', 'bhd león'] },
  { name: 'Scotiabank', slug: 'scotiabank', initials: 'SB', color: '#d3202b', logo: 'assets/banks/scotiabank.svg', aliases: ['scotia', 'scotia bank'] },
  { name: 'Banco Santa Cruz', slug: 'santa-cruz', initials: 'SC', color: '#00833e', logo: 'assets/banks/santa-cruz.png', aliases: ['santa cruz'] },
  { name: 'Banco Promerica', slug: 'promerica', initials: 'PR', color: '#7a2a8c', logo: 'assets/banks/promerica.png', aliases: ['promerica'] },
  { name: 'Banco Caribe', slug: 'caribe', initials: 'CA', color: '#0a8f95', aliases: ['caribe'] },
  { name: 'Banco Vimenca', slug: 'vimenca', initials: 'VM', color: '#c4302b', logo: 'assets/banks/vimenca.svg', aliases: ['vimenca'] },
  { name: 'Banco Lafise', slug: 'lafise', initials: 'LF', color: '#1c6b3a', aliases: ['lafise'] },
  { name: 'Banesco', slug: 'banesco', initials: 'BN', color: '#6bb324', aliases: ['banco banesco'] },
  { name: 'Banco BDI', slug: 'bdi', initials: 'BDI', color: '#14335d', logo: 'assets/banks/bdi.png', aliases: ['bdi'] },
  { name: 'Banco Ademi', slug: 'ademi', initials: 'AD', color: '#e0861a', logo: 'assets/banks/ademi.png', aliases: ['ademi'] },
  { name: 'Citibank', slug: 'citibank', initials: 'CT', color: '#1a5db4', aliases: ['citi'] },
  { name: 'Asociación Popular (APAP)', slug: 'apap', initials: 'AP', color: '#d4252a', aliases: ['apap', 'asociacion popular'] },
  { name: 'Asociación Cibao (ACAP)', slug: 'acap', initials: 'AC', color: '#00a0a8', aliases: ['acap', 'asociacion cibao'] },
  { name: 'Asociación La Nacional', slug: 'la-nacional', initials: 'LN', color: '#243a8f', logo: 'assets/banks/la-nacional.png', aliases: ['la nacional'] },
  { name: 'Banco Adopem', slug: 'adopem', initials: 'AO', color: '#e3a11a', logo: 'assets/banks/adopem.png', aliases: ['adopem'] },
];

const norm = (s: string): string =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/** El banco del catálogo que corresponde a un texto (nombre exacto o alias), o `undefined` si no está. */
export function findBank(name: string): BankInfo | undefined {
  const n = norm(name);
  if (!n) return undefined;
  return DR_BANKS.find((b) => norm(b.name) === n || b.aliases?.some((a) => norm(a) === n));
}

/** Las opciones del selector: el catálogo y, al final, el texto guardado si no está en él (para no perderlo). */
export function bankOptions(current: string): BankInfo[] {
  const value = current.trim();
  if (!value || findBank(value)) return [...DR_BANKS];
  const custom: BankInfo = { name: value, slug: 'custom', initials: initialsOf(value), color: '#5b6573' };
  return [...DR_BANKS, custom];
}

/** Iniciales de un nombre cualquiera, para la insignia de un banco que no está en el catálogo. */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}
