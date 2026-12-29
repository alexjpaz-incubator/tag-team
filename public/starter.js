// The sets a new collection starts with. Shared by the Worker (which saves them the first time) and the tests.
import { PAIRS } from './labels.js';

// set name, then "Label name: icon" for each label
const SETS = {
  'Hand tools': ['Hammers: hammer', 'Pliers: pliers', 'Screwdrivers: screwdriver', 'Wrenches: wrench', 'Sockets: hexagon-outline', 'Hex Keys: hexagon',
    'Saws: hand-saw', 'Utility Knives: box-cutter', 'Measuring: tape-measure', 'Levels: spirit-level', 'Clamps: clamp', 'Marking: pencil-ruler'],
  'Fasteners': ['Screws: screw-flat-top', 'Wood Screws: screw-lag', 'Machine Screws: screw-machine-flat-top', 'Bolts: screw-machine-round-top', 'Nuts: nut', 'Washers: washer',
    'Nails: nail', 'Wall Anchors: wall', 'Picture Hanging: image-frame', 'Hooks: hook', 'Zip Ties: zip-tie', 'Magnets: magnet'],
  'Power tools': ['Drill: drill', 'Drill Bits: drill-bit', 'Driver Bits: hammer-screwdriver', 'Saw Blades: saw-blade', 'Circular Saw: circular-saw', 'Sanding: texture-box',
    'Tool Batteries: battery', 'Chargers: battery-charging', 'Soldering: soldering-iron'],
  'Plumbing': ['Plumbing: pipe-wrench', 'Pipe Fittings: pipe-disconnected', 'Valves: pipe-valve', 'Faucet Parts: faucet', 'Toilet Parts: toilet', 'Thread Tape: tape-roll', 'Leak Repair: pipe-leak'],
  'Electrical': ['Electrical: lightning-bolt', 'Wire: cable-data', 'Outlets: power-socket-us', 'Switches: light-switch', 'Light Bulbs: lightbulb', 'Extension Cords: power-plug',
    'Fuses: fuse', 'Flashlights: flashlight', 'Batteries: battery'],
  'Paint and glue': ['Paint: palette', 'Brushes: brush', 'Rollers: format-paint', 'Spray Paint: spray', 'Sandpaper: texture-box', 'Caulk: glue', 'Glue: glue', 'Tape: tape-roll'],
  'Safety and yard': ['Safety Gear: hard-hat', 'Safety Glasses: safety-goggles', 'First Aid: medical-bag', 'Cleaning: spray-bottle', 'Garden Tools: shovel', 'Watering: watering-can',
    'Car: car-wrench', 'Bike: bike', 'Oil & Lube: oil'],
  'Around the house': ['Clothes: tshirt-crew', 'Winter Clothes: snowflake', 'Gym Clothes: dumbbell', 'Computer: laptop', 'Music: music', 'Pens & Markers: pen', 'Craft: content-cut',
    'USB Cables: usb', 'Power Adapters: power-plug', 'Christmas: pine-tree', 'Manuals: book-open-variant', 'Donate: hand-heart'],
  'Odds and ends': ['Grab Bag: shopping', 'Travel Sack: sack', 'Random: dice-5', 'Lost & Found: magnify', 'Miscellaneous: dots-horizontal-circle', 'Junk Drawer: dresser',
    'Spare Parts: cog', 'Mystery Cables: help-circle', 'To Sort: sort-variant', 'To Fix: progress-wrench', 'To Return: undo-variant', 'To Donate: hand-heart',
    'Keepsakes: treasure-chest', 'Travel: airplane'],
};
const WRITE_IN = ['dots', 'scallops', 'gingham', 'herringbone', 'chevron', 'honeycomb', 'floral', 'paisley', 'houndstooth', 'dots'];

// [{ name, labels: [{ name, icon, block, ground, pattern }] }], colored so neighbors on a sheet differ.
export function starter() {
  let n = 0;
  const sets = Object.entries(SETS).map(([name, list]) => ({
    name,
    labels: list.map((entry) => {
      const [label, icon] = entry.split(': ');
      const [block, ground] = PAIRS[n++ % 19];
      return { name: label, icon, block, ground, pattern: 'words' };
    }),
  }));
  sets.push({
    name: 'Write-in',
    labels: WRITE_IN.map((pattern, i) => {
      const [block, ground] = PAIRS[19 + (i % 5)];
      return { name: '', icon: 'tag', block, ground, pattern };
    }),
  });
  return sets;
}

// Starter sets that came after the first release, by the name of the fact that records they were handed out.
// A collection that began before one of them gets it once, at the end, unless it already has a set by that name.
const LATER = { 'added-odds-and-ends': ['Odds and ends'] };
export const laterFacts = Object.keys(LATER);

// What a collection is still owed: { facts: the ones to record, sets: the sets to add }.
export function later(haveFacts, haveNames) {
  const facts = laterFacts.filter((fact) => !haveFacts.includes(fact));
  const names = facts.flatMap((fact) => LATER[fact]).filter((name) => !haveNames.includes(name));
  return { facts, sets: starter().filter((set) => names.includes(set.name)) };
}
