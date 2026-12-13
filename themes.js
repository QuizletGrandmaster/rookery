// Piece sets & board presets. Piece sets and textured boards are downloaded from the lichess (lila) open-source repo.
export const PIECE_SETS = {
  cburnett: 'Lichess (Cburnett)', merida: 'Merida', alpha: 'Alpha', anarcandy: 'Anarcandy', caliente: 'Caliente', california: 'California',
  cardinal: 'Cardinal', celtic: 'Celtic', chess7: 'Chess7', chessnut: 'Chessnut', companion: 'Companion', cooke: 'Cooke',
  dubrovny: 'Dubrovny', fantasy: 'Fantasy', firi: 'Firi', fresca: 'Fresca', gioco: 'Gioco', governor: 'Governor', horsey: 'Horsey',
  icpieces: 'IC Pieces', 'kiwen-suwi': 'Kiwen-suwi', kosal: 'Kosal', leipzig: 'Leipzig', letter: 'Letter', maestro: 'Maestro',
  'minimal-warmth': 'Minimal Warmth', monarchy: 'Monarchy', mpchess: 'MPChess', papercut: 'Papercut', pirouetti: 'Pirouetti',
  pixel: 'Pixel', reillycraig: 'Reilly Craig', rhosgfx: 'Rhosgfx', riohacha: 'Riohacha', 'shahi-ivory-brown': 'Shahi Ivory',
  violet: 'Violet Outline', chessboart: 'Chessboard', shapes: 'Shapes', spatial: 'Spatial', staunty: 'Staunty', tatiana: 'Tatiana', totoy: 'Totoy', xkcd: 'XKCD',
};
const urls = {}, cache = {};
// Each piece set is one JSON pack of base64 images; they become blob: URLs at runtime.
export function loadSet(set) {
  return cache[set] || (cache[set] = fetch(`sets/${set}.json`).then(r => r.json()).then(j => {
    const o = {}; for (const k in j) { const [mime, b64] = j[k].split(','); o[k] = URL.createObjectURL(new Blob([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], { type: mime })); }
    urls[set] = o; return o;
  }));
}
export const pieceUrl = (set, key) => (urls[set] || {})[key] || '';

// Textured boards (images from the web)
const img = (id, name, file) => ({ id, name, img: 'boards/' + file, group: 'Textures' });
// Classic flat colour checkerboards (generated with CSS)
const col = (id, name, l, d, group = 'Colors') => ({ id, name, l, d, group });
export const BOARDS = [
  col('green', 'Green', '#eeeed2', '#769656'), col('brown', 'Brown', '#f0d9b5', '#b58863'), col('blue', 'Blue', '#dee3e6', '#8ca2ad'),
  col('purple', 'Purple', '#e6dcf0', '#9070b0'), col('grey', 'Grey', '#e0e0e0', '#9a9a9a'), col('ic', 'IC', '#ececec', '#c1c18e'),
  img('wood', 'Wood', 'wood.jpg'), img('wood2', 'Wood 2', 'wood2.jpg'), img('wood3', 'Wood 3', 'wood3.jpg'), img('wood4', 'Wood 4', 'wood4.jpg'),
  img('maple', 'Maple', 'maple.jpg'), img('maple2', 'Maple 2', 'maple2.jpg'), img('leather', 'Leather', 'leather.jpg'),
  img('blue-marble', 'Blue Marble', 'blue-marble.jpg'), img('marble', 'Marble', 'marble.jpg'), img('blue2', 'Blue 2', 'blue2.jpg'),
  img('blue3', 'Blue 3', 'blue3.jpg'), img('canvas', 'Canvas', 'canvas2.jpg'), img('metal', 'Metal', 'metal.jpg'),
  img('olive', 'Olive', 'olive.jpg'), img('grey-tex', 'Grey Texture', 'grey.jpg'), img('horsey', 'Horsey', 'horsey.jpg'),
  img('green-plastic', 'Green Plastic', 'green-plastic.png'), img('pink-pyramid', 'Pink Pyramid', 'pink-pyramid.png'),
  img('purple-diag', 'Purple Diagonal', 'purple-diag.png'),
  img('newspaper', 'Newspaper', 'newspaper.svg'), img('chessboart', 'Chessboard Art', 'chessboart.svg'),
  col('tournament', 'Tournament', '#f2f2e6', '#3b7a57'), col('coral', 'Coral', '#f9e0d0', '#e07a5f'), col('ice', 'Ice', '#e8f4fb', '#7fb3d5'),
  col('midnight', 'Midnight', '#7a86a8', '#2c3250'), col('sand', 'Sand', '#f4e4bc', '#cda55f'), col('forest', 'Forest', '#cfd8b0', '#4f6d3a'),
  col('rose', 'Rose', '#fbe3e8', '#d77a96'), col('lavender', 'Lavender', '#ece6f7', '#a594d3'), col('mint', 'Mint', '#e1f5ea', '#6fc2a0'),
  col('sunset', 'Sunset', '#ffe6c7', '#e8744f'), col('ocean', 'Ocean', '#cfeaf0', '#2f8aa5'), col('slate', 'Slate', '#cfd4da', '#5d6b7a'),
  col('chocolate', 'Chocolate', '#e8cfb0', '#6b4226'), col('cherry', 'Cherry', '#f6dcd5', '#9b2d3b'), col('lemon', 'Lemon', '#fff8c9', '#d9c44a'),
  col('teal', 'Teal', '#d3eeee', '#2a8c8c'), col('amber', 'Amber', '#fbe9c1', '#d08a2e'), col('graphite', 'Graphite', '#b9b9b9', '#3a3a3a'),
  col('neon', 'Neon Night', '#2a2f4a', '#6d28d9'), col('bw', 'Black & White', '#ffffff', '#222222'), col('sepia', 'Sepia', '#efe0c6', '#9c7a52'),
  col('peach', 'Peach', '#ffe9dc', '#f2a48b'), col('olive-flat', 'Olive Flat', '#e6e8c8', '#8a9a4b'), col('sky', 'Sky', '#e3f1ff', '#5aa0e0'),
  col('plum', 'Plum', '#eadbe8', '#7b4a7b'), col('dusk', 'Dusk', '#c9bfd8', '#4b3f72'), col('terracotta', 'Terracotta', '#f3ddc9', '#c1663f'),
  col('wine', 'Wine', '#efd6d6', '#722f37'), col('steel', 'Steel Blue', '#d6dee8', '#46607f'), col('grass', 'Grass', '#e9f5cf', '#6fae3d'),
  col('hotpink', 'Hot Pink', '#ffe0ef', '#e0569b'), col('gold', 'Gold & Ivory', '#fff5dc', '#c9a227'), col('pastel', 'Pastel', '#fdf2f8', '#c7d2fe'),
];
export const boardById = (id) => BOARDS.find(b => b.id === id) || BOARDS[0];
export function boardBackground(b, custom) {
  if (b.id === 'custom' && custom) b = { l: custom[0], d: custom[1] };
  if (b.img) return `url(${b.img}) center/100% 100%`;
  return `conic-gradient(${b.d} 25%, ${b.l} 0 50%, ${b.d} 0 75%, ${b.l} 0) 0 0/25% 25%`;
}
