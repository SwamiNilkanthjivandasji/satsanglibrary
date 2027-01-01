// Original, self-contained cover images. Embedded Gujarati type works offline.
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
const root = new URL('../', import.meta.url);
const font = readFileSync(new URL('fonts/Bhujmandir_Hari.ttf', root)).toString('base64');
const books = JSON.parse(readFileSync(new URL('books/books.json', root), 'utf8'));
const palettes = [
  ['#244b42', '#102c29'], ['#8c302b', '#481b22'], ['#b17a32', '#69401e'],
  ['#344d6b', '#192b42'], ['#6a384b', '#38202f'], ['#75613b', '#423620'], ['#7b492d', '#43271e'],
];
const titles = [
  ['અક્ષરાનંદ', 'સ્વામીની વાતો'], ['વચનામૃત'], ['કચ્છ લીલા', 'ભુજ'],
  ['અદ્ભુતાનંદ', 'સ્વામીની વાતો'], ['ગુણાતીતાનંદ', 'સ્વામીની વાતો'], ['ગોપાળાનંદ', 'સ્વામીની વાતો'], ['પરચા પ્રકરણ'],
];
mkdirSync(new URL('books/covers/', root), { recursive: true });
books.forEach((file, i) => {
  const [light, dark] = palettes[i];
  const lines = titles[i];
  const title = file.replace(/\.xml$/, '').replaceAll('_', ' ');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="500" viewBox="0 0 360 500" role="img" aria-labelledby="title">
  <title id="title">${title}</title>
  <defs>
    <style>@font-face{font-family:Hari;src:url(data:font/ttf;base64,${font})}text{font-family:Hari,serif;text-anchor:middle;fill:#f5dfaa}</style>
    <linearGradient id="cloth" x2="1" y2="1"><stop stop-color="${light}"/><stop offset="1" stop-color="${dark}"/></linearGradient>
    <linearGradient id="spine"><stop stop-color="#000" stop-opacity=".5"/><stop offset=".5" stop-color="#fff" stop-opacity=".12"/><stop offset="1" stop-color="#000" stop-opacity=".15"/></linearGradient>
    <pattern id="grain" width="5" height="5" patternUnits="userSpaceOnUse"><path d="M0 0h5M0 2h5M0 4h5" stroke="#fff" stroke-opacity=".025"/><path d="M0 0v5M3 0v5" stroke="#000" stroke-opacity=".045"/></pattern>
    <g id="corner" fill="none" stroke="#d5b778" stroke-width="1.1"><path d="M0 36V0h36M6 29V6h23M0 17Q17 17 17 0"/><path d="m10 10 8 8-8 8-8-8z"/></g>
  </defs>
  <rect width="360" height="500" rx="5" fill="url(#cloth)"/>
  <rect width="360" height="500" rx="5" fill="url(#grain)"/>
  <path d="M20 0v500" stroke="#000" stroke-opacity=".3" stroke-width="2"/>
  <rect width="18" height="500" fill="url(#spine)"/>
  <rect x="35" y="23" width="302" height="454" rx="2" fill="none" stroke="#d5b778" stroke-opacity=".75"/>
  <rect x="42" y="30" width="288" height="440" rx="2" fill="none" stroke="#d5b778" stroke-opacity=".35"/>
  <use href="#corner" x="49" y="37"/><use href="#corner" transform="translate(323 37) rotate(90)"/><use href="#corner" transform="translate(323 463) rotate(180)"/><use href="#corner" transform="translate(49 463) rotate(270)"/>
  <text x="186" y="94" font-size="15" opacity=".85">॥ શ્રી સ્વામિનારાયણો વિજયતે ॥</text>
  <g transform="translate(186 163)" fill="none" stroke="#d5b778" stroke-width="1.2">
    <circle r="32" opacity=".45"/><circle r="26" opacity=".6"/>
    <path d="M0 19C-23 10-27-6-19-14-7-13 0 1 0 19ZM0 19C23 10 27-6 19-14 7-13 0 1 0 19ZM0 19C-11 6-10-13 0-23 10-13 11 6 0 19Z"/>
    <path d="M-24 21h48M-16 25h32"/>
  </g>
  ${lines.map((line, j) => `<text x="186" y="${lines.length === 1 ? 284 : 258 + j * 60}" font-size="${line.length > 11 ? 45 : 54}">${line}</text>`).join('')}
  <g fill="none" stroke="#d5b778" opacity=".75"><path d="M112 341h58m32 0h58"/><path d="m186 335 6 6-6 6-6-6z"/></g>
  <text x="186" y="417" font-size="16" opacity=".85">સત્સંગ સાહિત્ય</text>
  <text x="186" y="443" font-size="12" opacity=".6">સત્સંગ પુસ્તકાલય</text>
</svg>`;
  writeFileSync(new URL(`books/covers/${file.replace(/\.xml$/, '.svg')}`, root), svg);
});
console.log(`Created ${books.length} Gujarati book covers.`);
