// Draws assets/landing/board.svg, the diagram of the landing page: Morphy's "Opera Game" (Paris, 1858) before 16.Qb8+!!,
// with the move and its mark. Usage: node scripts/build-landing-board.js (only when the pieces or the colours change).
"use strict";
const fs = require("fs");
const path = require("path");
const ROOT = path.resolve(__dirname, "..");
const FEN = "4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4";
const S = 45; // the pieces are drawn on a 45 x 45 square
let squares = "";
let pieces = "";
FEN.split("/").forEach((row, y) => {
  let x = 0;
  for (const c of row) {
    if (/\d/.test(c)) { x += Number(c); continue; }
    const file = `${c === c.toUpperCase() ? "w" : "b"}${c.toUpperCase()}.svg`;
    const svg = fs.readFileSync(path.join(ROOT, "assets/pieces/cburnett", file), "utf8").replace(/<\?xml[^>]*>|<!DOCTYPE[^>]*>/g, "");
    const inner = svg.slice(svg.indexOf(">", svg.indexOf("<svg")) + 1, svg.lastIndexOf("</svg>")).trim();
    pieces += `<g transform="translate(${x * S} ${y * S})">${inner}</g>`;
    x += 1;
  }
});
for (let y = 0; y < 8; y += 1) for (let x = 0; x < 8; x += 1) if ((x + y) % 2) squares += `M${x * S} ${y * S}h${S}v${S}h-${S}z`;
const cx = 1.5 * S;
const out = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 360"><path fill="#fff" d="M0 0h360v360H0z"/><path fill="#b9c5ee" d="${squares}"/>`
  + `<path d="M${cx} ${5 * S}V38" stroke="#1d3fd0" stroke-width="8" fill="none"/><path d="M${cx} 12l17 30h-34z" fill="#1d3fd0"/>${pieces}`
  // The mark sits on the corner of b8, the square the queen goes to.
  + `<g transform="translate(${2 * S - 4} 15) scale(.7)"><circle r="19" fill="#00706e" stroke="#fff" stroke-width="3"/><path d="M-10-11.500h6l-1 15h-4zM-9.500 6h5v5h-5zM3-11.500h6l-1 15h-4zM3.500 6h5v5h-5z" fill="#fff"/></g></svg>\n`;
fs.writeFileSync(path.join(ROOT, "assets/landing/board.svg"), out);
