// Things characters can wear: hair, hats, glasses, a cape… made of small boxes.
// They stick to the head or the body, so they move with them. Works on both Minecraft-style and Roblox-style guys.
//
// Sizes are in eighths of the head (or body) width, so the same item fits both kinds of character:
//   head items: x/z from the middle of the head, y up from the neck (the head is 8 tall)
//   body items: x from the middle, y up from the hips (the body is 8 tall), z: the body is 4 deep (front = +2)
//   box: [x, y, z, w, h, d, color]   (x y z = the box's lowest corner)
import * as THREE from 'three';

const BROWN = '#5b3a24', BACON = '#8a5634', BACON2 = '#b0744a', BLACK = '#1d1d1f', WHITE = '#f2f2f2';
const GOLD = '#f2c447', YELLOW = '#f5c400', RED = '#d23a3a';
const H = 'HAIR'; // stands for the character's hair colour (obj.data.hairColor)
export const HAIR_COLORS = ['#5b3a24', '#1d1d1f', '#e8c66a', '#c24a1c', '#f2f2f2', '#ff6fb5', '#4aa3ff', '#7bd389', '#9b59d0'];

export const ACCESSORIES = {
  baconHair: { label: '🥓 Bacon hair', on: 'head', boxes: [
    [-4.3, 6.2, -4.3, 8.6, 1.9, 8.6, BACON],            // the base on top
    [-4.3, 2.2, -4.45, 8.6, 4.4, 1.3, BACON],           // back
    [-4.5, 3.6, -4.3, 1.2, 3.2, 7.0, BACON],            // left side
    [3.3, 3.6, -4.3, 1.2, 3.2, 7.0, BACON],             // right side
    // four wavy strips running front to back, each with a light "bacon fat" stripe
    ...[[-4.3, 0.9], [-2.15, 1.5], [0.0, 1.1], [2.15, 1.6]].flatMap(([x, h], i) => [
      [x, 8.1, -4.3, 2.15, h, 4.2, BACON], [x, 8.1, -0.1, 2.15, h + (i % 2 ? -0.5 : 0.5), 4.7, BACON],
      [x + 0.7, 8.1 + h - 0.05, -4.0, 0.75, 0.25, 3.8, BACON2], [x + 0.7, 8.1 + h + (i % 2 ? -0.5 : 0.5) - 0.05, 0.0, 0.75, 0.25, 4.5, BACON2],
    ]),
    [-4.3, 5.0, 3.3, 6.6, 1.6, 1.4, BACON],             // the big swoop over the forehead
    [-4.3, 4.2, 3.3, 3.0, 1.0, 1.4, BACON],
    [-3.4, 5.8, 4.65, 4.6, 0.35, 0.1, BACON2],
  ] },
  hair: { label: '💇 Short hair', on: 'head', boxes: [
    [-4.25, 6.6, -4.25, 8.5, 1.9, 8.5, H], [-4.25, 3.6, -4.35, 8.5, 3.2, 1, H],
    [-4.35, 4.6, -4.25, 1, 2.2, 6, H], [3.35, 4.6, -4.25, 1, 2.2, 6, H], [-4.25, 6.0, 3.3, 8.5, 0.8, 1, H],
  ] },
  guestCap: { label: '🧢 Guest cap', on: 'head', boxes: [
    [-4.25, 6.4, -4.25, 8.5, 2.3, 8.5, BLACK], [-3.6, 6.3, 4.2, 7.2, 0.5, 3.2, BLACK], [-1.1, 7.2, 4.25, 2.2, 1.0, 0.15, WHITE],
  ] },
  hood: { label: '🧥 Hood', on: 'head', boxes: [
    [-4.6, -0.2, -4.7, 9.2, 9.4, 0.8, BLACK],          // back
    [-4.7, -0.2, -4.7, 0.8, 9.4, 8.4, BLACK],          // sides
    [3.9, -0.2, -4.7, 0.8, 9.4, 8.4, BLACK],
    [-4.7, 8.4, -4.7, 9.4, 0.9, 9.6, BLACK],           // top, reaching over the brow
    [-4.7, 7.2, 3.9, 9.4, 1.4, 1.0, BLACK],
  ] },
  hardHat: { label: '⛑️ Hard hat', on: 'head', boxes: [
    [-4.3, 6.8, -4.3, 8.6, 2.4, 8.6, YELLOW], [-5.0, 6.6, -5.0, 10, 0.5, 10, YELLOW], [-0.6, 9.1, -4.5, 1.2, 0.5, 9, '#e0b000'],
    [-4.25, 5.2, -4.35, 8.5, 1.6, 1, BROWN], // a bit of hair under it
  ] },
  crown: { label: '👑 Crown', on: 'head', boxes: [
    [-3.8, 8.0, -3.8, 7.6, 1.4, 7.6, GOLD],
    ...[[-3.8, -3.8], [2.6, -3.8], [-3.8, 2.6], [2.6, 2.6], [-0.6, 2.6], [-0.6, -3.8], [-3.8, -0.6], [2.6, -0.6]].map(([x, z]) => [x, 9.4, z, 1.2, 1.3, 1.2, GOLD]),
    [-0.5, 8.4, 3.85, 1.0, 0.7, 0.2, RED], [-3.0, 8.4, 3.85, 0.8, 0.6, 0.2, '#3a7bd5'], [2.2, 8.4, 3.85, 0.8, 0.6, 0.2, '#3a7bd5'],
  ] },
  shades: { label: '🕶️ Shades', on: 'head', boxes: [
    [-4.15, 4.6, 4.0, 8.3, 0.5, 0.35, BLACK], [-3.6, 3.4, 4.05, 3.0, 1.4, 0.3, BLACK], [0.6, 3.4, 4.05, 3.0, 1.4, 0.3, BLACK],
    [-3.2, 4.2, 4.36, 0.8, 0.3, 0.05, '#777777'], [1.0, 4.2, 4.36, 0.8, 0.3, 0.05, '#777777'],
  ] },
  cape: { label: '🦸 Cape', on: 'body', boxes: [[-3.8, 0.0, -2.45, 7.6, 7.8, 0.3, RED], [-4.1, 7.4, -2.5, 8.2, 0.6, 0.5, GOLD]] },
  goldChain: { label: '📿 Gold chain', on: 'body', boxes: [[-2.4, 6.9, 2.0, 4.8, 0.45, 0.2, GOLD], [-0.6, 5.6, 2.0, 1.2, 1.3, 0.25, GOLD]] },
  toolBelt: { label: '🧰 Tool belt', on: 'body', boxes: [[-4.1, 0.2, -2.1, 8.2, 1.0, 4.2, '#6b4422'], [1.6, -0.6, 2.0, 1.4, 1.4, 0.6, '#9a9a9a'], [-3.0, -0.8, 2.0, 1.0, 1.6, 0.6, '#c43c2c']] },
  // ---- more hair (they take the hair colour you pick; brown if you pick none) ----
  longHair: { label: '👩 Long hair', on: 'head', boxes: [
    [-4.3, 6.6, -4.3, 8.6, 1.9, 8.6, H], [-4.3, -3.2, -4.6, 8.6, 10.0, 1.3, H],
    [-4.6, -1.5, -4.3, 1.3, 8.4, 6.8, H], [3.3, -1.5, -4.3, 1.3, 8.4, 6.8, H], [-4.3, 6.0, 3.3, 8.6, 0.9, 1.1, H],
  ] },
  ponytail: { label: '🎀 Ponytail', on: 'head', boxes: [
    [-4.25, 6.6, -4.25, 8.5, 1.9, 8.5, H], [-4.25, 3.6, -4.35, 8.5, 3.2, 1, H], [-4.35, 4.6, -4.25, 1, 2.2, 6, H], [3.35, 4.6, -4.25, 1, 2.2, 6, H],
    [-4.25, 6.0, 3.3, 8.5, 0.8, 1, H], [-1.1, 5.2, -5.4, 2.2, 1.0, 1.2, RED], [-1.0, 0.6, -6.2, 2.0, 5.0, 1.9, H], [-0.7, -1.4, -6.0, 1.4, 2.2, 1.5, H],
  ] },
  spiky: { label: '⚡ Spiky hair', on: 'head', boxes: [
    [-4.25, 6.6, -4.25, 8.5, 1.6, 8.5, H], [-4.25, 4.2, -4.35, 8.5, 2.6, 1, H], [-4.35, 5.0, -4.25, 1, 1.8, 6, H], [3.35, 5.0, -4.25, 1, 1.8, 6, H],
    ...[[-3.5, 2.5], [-0.8, 3.2], [1.9, 2.6], [-2.2, -1.0], [0.6, -1.2], [-3.4, -3.6], [1.6, -3.6]].map(([x, z], i) => [x, 8.1, z, 1.8, 1.4 + (i % 3) * 0.6, 1.8, H]),
    [-3.8, 5.8, 3.3, 1.6, 1.6, 1.4, H], [-0.8, 5.4, 3.3, 1.6, 2.0, 1.4, H], [2.2, 5.8, 3.3, 1.6, 1.6, 1.4, H],
  ] },
  afro: { label: '🌀 Afro', on: 'head', boxes: [
    [-5.6, 5.2, -5.6, 11.2, 5.4, 11.2, H], [-5.0, 2.0, -5.4, 10.0, 3.4, 4.6, H], [-5.2, 3.0, -1.0, 1.2, 2.4, 4.6, H], [4.0, 3.0, -1.0, 1.2, 2.4, 4.6, H],
  ] },
  pigtails: { label: '👧 Pigtails', on: 'head', boxes: [
    [-4.25, 6.6, -4.25, 8.5, 1.9, 8.5, H], [-4.25, 3.6, -4.35, 8.5, 3.2, 1, H], [-4.25, 6.0, 3.3, 8.5, 0.8, 1, H],
    [-6.0, 3.2, -1.6, 2.0, 3.6, 2.4, H], [4.0, 3.2, -1.6, 2.0, 3.6, 2.4, H], [-6.4, 0.0, -1.3, 1.8, 3.4, 1.8, H], [4.6, 0.0, -1.3, 1.8, 3.4, 1.8, H],
  ] },
  bun: { label: '🍡 Hair bun', on: 'head', boxes: [
    [-4.25, 6.6, -4.25, 8.5, 1.9, 8.5, H], [-4.25, 3.6, -4.35, 8.5, 3.2, 1, H], [-4.35, 4.6, -4.25, 1, 2.2, 6, H], [3.35, 4.6, -4.25, 1, 2.2, 6, H],
    [-1.7, 8.4, -2.6, 3.4, 2.4, 3.4, H],
  ] },
  mohawk: { label: '🦔 Mohawk', on: 'head', boxes: [[-0.9, 8.0, -4.4, 1.8, 2.8, 8.4, H], [-0.9, 5.0, -4.5, 1.8, 3.0, 1, H], [-0.9, 10.2, -3.0, 1.8, 0.8, 5.6, H]] },
  curly: { label: '➰ Curly hair', on: 'head', boxes: [
    [-4.5, 6.4, -4.5, 9.0, 2.0, 9.0, H], [-4.5, 3.0, -4.7, 9.0, 3.6, 1.3, H], [-4.7, 3.8, -4.5, 1.2, 2.8, 6.4, H], [3.5, 3.8, -4.5, 1.2, 2.8, 6.4, H],
    ...[[-3.8, -3.6], [-0.6, -3.2], [2.4, -3.4], [-2.2, -0.4], [1.2, 0.2], [-3.6, 2.6], [-0.4, 2.8], [2.6, 2.4]].map(([x, z]) => [x, 8.2, z, 1.6, 1.0, 1.6, H]),
    [-4.3, 5.6, 3.6, 2.0, 1.4, 1.2, H], [-1.0, 5.8, 3.6, 2.0, 1.2, 1.2, H], [2.2, 5.6, 3.6, 2.0, 1.4, 1.2, H],
  ] },
  sideFringe: { label: '💁 Side fringe', on: 'head', boxes: [
    [-4.3, 6.6, -4.3, 8.6, 1.9, 8.6, H], [-4.3, 2.8, -4.4, 8.6, 4.0, 1.1, H], [-4.45, 2.6, -4.3, 1.1, 4.2, 7.0, H], [3.35, 2.6, -4.3, 1.1, 4.2, 7.0, H],
    [-4.3, 5.4, 3.3, 8.6, 1.4, 1.2, H], [-0.2, 3.2, 3.3, 4.5, 2.4, 1.2, H],
  ] },
  // ---- more hats ----
  beanie: { label: '🧶 Beanie', on: 'head', boxes: [[-4.4, 6.0, -4.4, 8.8, 3.0, 8.8, '#2c7fb8'], [-4.5, 5.6, -4.5, 9.0, 1.0, 9.0, '#1f5f8b'], [-0.9, 9.0, -0.9, 1.8, 1.2, 1.8, WHITE]] },
  topHat: { label: '🎩 Top hat', on: 'head', boxes: [[-5.4, 7.8, -5.4, 10.8, 0.5, 10.8, BLACK], [-3.6, 8.2, -3.6, 7.2, 5.2, 7.2, BLACK], [-3.65, 8.4, -3.65, 7.3, 0.9, 7.3, RED]] },
  cowboyHat: { label: '🤠 Cowboy hat', on: 'head', boxes: [
    [-6.2, 7.4, -6.2, 12.4, 0.5, 12.4, '#8a5a2b'], [-6.4, 7.8, -6.2, 1.0, 0.8, 12.4, '#8a5a2b'], [5.4, 7.8, -6.2, 1.0, 0.8, 12.4, '#8a5a2b'],
    [-3.6, 7.8, -3.6, 7.2, 3.0, 7.2, '#8a5a2b'], [-3.65, 8.0, -3.65, 7.3, 0.7, 7.3, '#4a2e14'], [-0.8, 10.4, -3.6, 1.6, 0.5, 7.2, '#6e4520'],
  ] },
  witchHat: { label: '🧙 Witch hat', on: 'head', boxes: [
    [-6.0, 7.6, -6.0, 12.0, 0.5, 12.0, '#2b1d3a'], [-3.6, 8.0, -3.6, 7.2, 2.4, 7.2, '#2b1d3a'], [-2.6, 10.4, -2.4, 5.2, 2.2, 5.2, '#2b1d3a'],
    [-1.6, 12.6, -1.4, 3.2, 1.8, 3.2, '#2b1d3a'], [-0.8, 14.4, -0.8, 1.6, 1.4, 1.6, '#2b1d3a'], [-3.65, 8.0, -3.65, 7.3, 0.8, 7.3, '#7e3fb0'],
  ] },
  partyHat: { label: '🥳 Party hat', on: 'head', boxes: [
    [-2.4, 8.0, -2.4, 4.8, 1.4, 4.8, '#ff4fa3'], [-1.7, 9.4, -1.7, 3.4, 1.4, 3.4, '#ffd23f'], [-1.0, 10.8, -1.0, 2.0, 1.4, 2.0, '#3ec1ff'], [-0.5, 12.2, -0.5, 1.0, 1.0, 1.0, WHITE],
  ] },
  pirateHat: { label: '🏴‍☠️ Pirate hat', on: 'head', boxes: [
    [-5.6, 7.6, -3.0, 11.2, 2.6, 6.0, BLACK], [-4.0, 10.2, -1.6, 8.0, 1.0, 3.2, BLACK], [-0.8, 8.4, 3.05, 1.6, 1.4, 0.1, WHITE],
  ] },
  // ---- on the face and head ----
  headphones: { label: '🎧 Headphones', on: 'head', boxes: [[-4.9, 3.0, -1.2, 1.0, 3.0, 2.4, '#222'], [3.9, 3.0, -1.2, 1.0, 3.0, 2.4, '#222'], [-4.6, 5.8, -0.5, 0.6, 3.0, 1.0, '#e33'], [4.0, 5.8, -0.5, 0.6, 3.0, 1.0, '#e33'], [-4.6, 8.4, -0.5, 9.2, 0.6, 1.0, '#e33']] },
  roundGlasses: { label: '👓 Round glasses', on: 'head', boxes: [
    [-3.6, 4.6, 4.05, 3.0, 0.3, 0.2, BLACK], [-3.6, 3.0, 4.05, 3.0, 0.3, 0.2, BLACK], [-3.6, 3.0, 4.05, 0.3, 1.9, 0.2, BLACK], [-0.9, 3.0, 4.05, 0.3, 1.9, 0.2, BLACK],
    [0.6, 4.6, 4.05, 3.0, 0.3, 0.2, BLACK], [0.6, 3.0, 4.05, 3.0, 0.3, 0.2, BLACK], [0.6, 3.0, 4.05, 0.3, 1.9, 0.2, BLACK], [3.3, 3.0, 4.05, 0.3, 1.9, 0.2, BLACK], [-0.6, 4.2, 4.05, 1.2, 0.3, 0.2, BLACK],
  ] },
  eyePatch: { label: '🏴 Eye patch', on: 'head', boxes: [[-4.3, 5.2, -4.3, 8.6, 0.4, 8.6, BLACK], [-3.4, 3.4, 4.05, 2.6, 2.0, 0.3, BLACK]] },
  catEars: { label: '🐱 Cat ears', on: 'head', boxes: [[-3.8, 8.0, -0.6, 2.4, 1.6, 1.2, BLACK], [-3.4, 9.6, -0.6, 1.4, 1.0, 1.2, BLACK], [1.4, 8.0, -0.6, 2.4, 1.6, 1.2, BLACK], [2.0, 9.6, -0.6, 1.4, 1.0, 1.2, BLACK], [-3.2, 8.2, 0.65, 1.2, 1.0, 0.1, '#f39bb5'], [2.0, 8.2, 0.65, 1.2, 1.0, 0.1, '#f39bb5']] },
  bunnyEars: { label: '🐰 Bunny ears', on: 'head', boxes: [[-3.0, 8.0, -0.6, 1.8, 5.2, 1.0, WHITE], [1.2, 8.0, -0.6, 1.8, 5.2, 1.0, WHITE], [-2.6, 8.6, 0.45, 1.0, 4.0, 0.1, '#f39bb5'], [1.6, 8.6, 0.45, 1.0, 4.0, 0.1, '#f39bb5']] },
  horns: { label: '😈 Horns', on: 'head', boxes: [[-3.6, 8.0, -0.6, 1.6, 1.6, 1.6, '#b0201c'], [-4.2, 9.4, -0.4, 1.2, 1.4, 1.2, '#b0201c'], [-4.6, 10.6, -0.2, 0.8, 1.0, 0.8, '#7a1210'], [2.0, 8.0, -0.6, 1.6, 1.6, 1.6, '#b0201c'], [3.0, 9.4, -0.4, 1.2, 1.4, 1.2, '#b0201c'], [3.8, 10.6, -0.2, 0.8, 1.0, 0.8, '#7a1210']] },
  halo: { label: '😇 Halo', on: 'head', boxes: [[-3.4, 10.6, -3.4, 6.8, 0.4, 0.8, GOLD], [-3.4, 10.6, 2.6, 6.8, 0.4, 0.8, GOLD], [-3.4, 10.6, -2.6, 0.8, 0.4, 5.2, GOLD], [2.6, 10.6, -2.6, 0.8, 0.4, 5.2, GOLD]] },
  // ---- on the body ----
  wings: { label: '🪽 Angel wings', on: 'body', boxes: [
    [-1.2, 3.0, -2.6, 2.4, 3.0, 0.6, WHITE], [-6.4, 2.0, -3.2, 5.4, 4.6, 0.5, WHITE], [1.0, 2.0, -3.2, 5.4, 4.6, 0.5, WHITE],
    [-9.4, 3.2, -3.4, 3.2, 4.6, 0.5, WHITE], [6.2, 3.2, -3.4, 3.2, 4.6, 0.5, WHITE], [-11.0, 5.4, -3.5, 1.8, 3.4, 0.5, '#e3e8f0'], [9.2, 5.4, -3.5, 1.8, 3.4, 0.5, '#e3e8f0'],
  ] },
  batWings: { label: '🦇 Bat wings', on: 'body', boxes: [
    [-1.0, 3.4, -2.6, 2.0, 2.4, 0.6, BLACK], [-6.0, 2.6, -3.0, 5.0, 4.0, 0.4, '#2b1d3a'], [1.0, 2.6, -3.0, 5.0, 4.0, 0.4, '#2b1d3a'],
    [-9.6, 1.6, -3.2, 3.6, 5.0, 0.4, '#2b1d3a'], [6.0, 1.6, -3.2, 3.6, 5.0, 0.4, '#2b1d3a'], [-6.2, 6.4, -3.1, 0.6, 1.6, 0.4, BLACK], [5.6, 6.4, -3.1, 0.6, 1.6, 0.4, BLACK],
  ] },
  backpack: { label: '🎒 Backpack', on: 'body', boxes: [[-3.0, 1.4, -4.6, 6.0, 5.8, 2.6, '#3f8f4f'], [-2.4, 1.8, -5.0, 4.8, 2.2, 0.5, '#2f6f3c'], [-2.6, 6.8, -2.1, 1.0, 1.0, 4.2, '#2f6f3c'], [1.6, 6.8, -2.1, 1.0, 1.0, 4.2, '#2f6f3c']] },
  swordOnBack: { label: '🗡️ Sword on back', on: 'body', boxes: [[-0.4, -2.0, -2.8, 0.8, 9.0, 0.4, '#cfd6dd'], [-1.6, 6.8, -2.9, 3.2, 0.6, 0.6, GOLD], [-0.4, 7.4, -2.85, 0.8, 2.2, 0.5, BROWN]] },
  scarf: { label: '🧣 Scarf', on: 'body', boxes: [[-3.4, 7.0, -2.3, 6.8, 1.4, 4.6, '#d23a3a'], [1.0, 3.4, 2.15, 1.6, 3.8, 0.5, '#d23a3a'], [1.0, 3.4, 2.4, 1.6, 0.5, 0.3, WHITE]] },
  bowTie: { label: '🎀 Bow tie', on: 'body', boxes: [[-0.5, 6.8, 2.0, 1.0, 0.8, 0.4, RED], [-2.0, 6.5, 2.0, 1.5, 1.4, 0.35, RED], [0.5, 6.5, 2.0, 1.5, 1.4, 0.35, RED]] },
};

const mats = new Map();
function mat(color) {
  if (!mats.has(color)) mats.set(color, new THREE.MeshStandardMaterial({ color, roughness: color === GOLD ? 0.35 : 0.75, metalness: color === GOLD ? 0.6 : 0 }));
  return mats.get(color);
}
const unit = new THREE.BoxGeometry(1, 1, 1);

// put the character's chosen things on (obj.data.wear = ['baconHair', 'shades', …]); safe to call again after a change
export function dressUp(obj) {
  const J = obj.rig && obj.rig.J, d = obj.rig && obj.rig.d;
  if (!J || !d) return;
  for (const g of obj.wearGroups || []) g.parent && g.parent.remove(g);
  obj.wearGroups = [];
  for (const name of obj.data.wear || []) {
    const a = ACCESSORIES[name]; if (!a) continue;
    const head = a.on === 'head';
    // a Minecraft-style head has a second, slightly bigger layer (the hat layer): go around it
    const k = head && obj.type === 'pixel' ? 1.07 : 1;
    const sx = (head ? d.headW : d.bodyW) / 8 * k, sy = (head ? d.headH : d.bodyH) / 8 * (head ? k : 1), sz = (head ? d.headD / 8 : d.bodyD / 4) * k;
    const g = new THREE.Group(); g.name = 'wear:' + name;
    for (const [x, y, z, w, h, dd, color] of a.boxes) {
      const m = new THREE.Mesh(unit, mat(color === H ? obj.data.hairColor || BROWN : color));
      m.scale.set(w * sx, h * sy, dd * sz);
      m.position.set((x + w / 2) * sx, (y + h / 2) * sy, (z + dd / 2) * sz);
      m.castShadow = true; m.receiveShadow = true;
      g.add(m);
    }
    if (head && k !== 1) g.position.y = -(k - 1) * d.headH / 2; // keep it centred on the head
    (head ? J.head : J.body).add(g);
    obj.wearGroups.push(g);
  }
}
