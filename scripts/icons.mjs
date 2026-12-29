// Writes public/icons.js: the pictures a label can carry. Run `npm run icons` after changing the list.
// Most come from Material Design Icons (Apache 2.0, https://pictogrammers.com); the ones under OWN are drawn here.
import * as mdi from '@mdi/js';
import { writeFileSync } from 'node:fs';

// name in Material Design Icons, then extra words to find it by
const PICKED = `
hammer|mallet
pliers
screwdriver
wrench|spanner
pipe-wrench|plumbing
hammer-screwdriver|tools
hammer-wrench|tools
tools
toolbox
hand-saw
saw-blade
circular-saw
box-cutter|utility knife
axe
pickaxe
tape-measure|measuring
ruler
ruler-square
pencil-ruler|marking
spirit-level
screw-flat-top|wood screw
screw-round-top
screw-lag
screw-machine-flat-top|machine screw
screw-machine-round-top|bolt
bolt
nut|hex
hexagon|hex key allen
hexagon-outline|socket
nail
hook|hanger
image-frame|picture hanging
pin|push pin tack
paperclip
magnet
anchor
wall|anchors drywall
ladder
pipe|plumbing
pipe-valve|plumbing
pipe-leak|plumbing
pipe-disconnected|fittings
valve
faucet|tap sink
water|drop
water-pump
toilet
shower-head
power-plug|electrical
power-socket-us|outlet
light-switch
lightbulb
lightbulb-cfl
lightbulb-fluorescent-tube
flashlight|torch
lightning-bolt|electrical
flash|electrical
fuse
cable-data|wire cord
ethernet-cable|network
usb|cable
battery
battery-charging|charger
car-battery
soldering-iron
format-paint|paint roller
brush|paint
spray|spray paint
spray-bottle|cleaning
palette|paint color
bucket|pail
texture-box|sandpaper
broom|cleaning
vacuum|cleaning
hard-hat|safety
safety-goggles|glasses
fire-extinguisher|safety
medical-bag|first aid
smoke-detector
lock
key
key-chain
door
garage
window-closed
shovel|garden
rake|garden
watering-can|garden
mower|lawn
sprout|garden seeds
flower|garden
tree|garden
pine-tree|christmas
leaf|garden
grass
wheel-barrow|garden
car|auto
car-wrench|auto repair
oil|lubricant
tire|wheel
bike|bicycle
gas-cylinder|propane
fire|camping grill
grill
tent|camping
fan
thermometer
air-filter|furnace
snowflake|winter
scissors-cutting|craft
content-cut|scissors
pencil
pen
marker
lead-pencil
needle|sewing
ruler-square-compass|drafting
package-variant-closed|box storage
archive|box storage
tag|label
bag-personal|backpack
bag-suitcase|luggage
tshirt-crew|clothes
hanger|clothes
shoe-sneaker|shoes
hat-fedora
glasses
laptop|computer
monitor|computer
cellphone|phone
headphones|audio
camera|photo
printer
router-wireless|network
remote-tv
gamepad-variant|games
music|notes
guitar-acoustic|music
book-open-variant|manuals books
file-document|papers
notebook
gift|wrapping
party-popper
candle
dumbbell|gym
basketball|sports
soccer|sports
tennis|sports
fish|fishing
ski
dog|pet
cat|pet
paw|pet
baby-bottle
toy-brick|toys lego
teddy-bear|toys
silverware-fork-knife|kitchen
pot|kitchen cooking
coffee|kitchen
food-apple|food
bottle-wine
pill|medicine
bandage|first aid
hand-heart|donate
recycle
trash-can
star
heart
home
shopping|grab bag
sack|bag
basket
dice-5|random
magnify|lost and found search
help-circle|unknown mystery
dots-horizontal-circle|miscellaneous other
dresser|junk drawer
cog|spare parts gear
sort-variant|to sort
undo-variant|to return
puzzle|pieces
inbox|incoming
airplane|travel
passport|travel
briefcase|work
treasure-chest|keepsakes
progress-wrench|to fix
shape|assorted
`;

// Drawn for this app, in a 24 by 24 box unless `box` says otherwise.
const OWN = {
  'drill': { words: 'power drill driver', d: 'M3,6H13A1,1 0 0 1 14,7V7.5H16V6.5H17.5V7.75H22V9.25H17.5V10.5H16V9.5H14V11A1,1 0 0 1 13,12H10.5L11.5,17H13V20H5V17H6.6L5.6,12H3A1,1 0 0 1 2,11V7A1,1 0 0 1 3,6Z' },
  'drill-bit': { words: 'drill bits', d: 'M10,2H14V7H10ZM10,8L14,10V12.5L10,10.5ZM10,12L14,14V16.5L10,14.5ZM10,16L14,18V19L12,22L10,19Z' },
  'washer': { words: 'washers ring', d: 'M12,2A10,10 0 0 1 12,22A10,10 0 0 1 12,2ZM12,8A4,4 0 0 0 12,16A4,4 0 0 0 12,8Z' },
  'zip-tie': { words: 'zip ties cable tie', d: 'M10,7A6,6 0 0 1 10,19A6,6 0 0 1 10,7ZM10,8.8A4.2,4.2 0 0 0 10,17.2A4.2,4.2 0 0 0 10,8.8ZM13.5,5H18.5V10H13.5ZM16.8,1.5H18.5V5H16.8Z' },
  'glue': { words: 'glue bottle adhesive caulk', d: 'M11,2H13L14,6H10ZM9,7H15A1,1 0 0 1 16,8V20A2,2 0 0 1 14,22H10A2,2 0 0 1 8,20V8A1,1 0 0 1 9,7Z' },
  'clamp': { words: 'clamps c-clamp', d: 'M5,3H17V6H8V18H17V21H5ZM13,10.5H18V8H20V16H18V13.5H13Z' },
  'tape-roll': { words: 'tape roll duct masking', box: 256, d: 'M120,32a88,88,0,0,0,0,176H232a8,8,0,0,0,8-8V184a8,8,0,0,0-8-8H187.9A88,88,0,0,0,120,32Zm0,50a38,38,0,1,1,0,76a38,38,0,1,1,0-76Z' },
};

const icons = {};
const missing = [];
for (const line of PICKED.trim().split('\n')) {
  const [name, words = ''] = line.split('|');
  const key = 'mdi' + name.split('-').map((part) => part[0].toUpperCase() + part.slice(1)).join('');
  if (!mdi[key]) { missing.push(name); continue; }
  icons[name] = { d: mdi[key], words };
}
if (missing.length) throw new Error(`Not in Material Design Icons: ${missing.join(', ')}`);
Object.assign(icons, OWN);

const lines = Object.entries(icons).map(([name, icon]) => `  ${JSON.stringify(name)}: ${JSON.stringify(icon)},`);
writeFileSync(new URL('../public/icons.js', import.meta.url), `// Made by scripts/icons.mjs: change the list there, not this file.
// Material Design Icons, Apache 2.0, https://pictogrammers.com. A few are drawn for this app.
export const ICONS = {
${lines.join('\n')}
};
`);
console.log(`${lines.length} icons`);
