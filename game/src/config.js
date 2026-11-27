// Golden Hour Flight — world and flight tuning constants.
// One clear job: every number the game balances on lives here.

export const WORLD = {
  // Playable island area: terrain spans -2400..2400 on x and z.
  size: 4800,
  // Soft turn-back boundary (metres from centre).
  boundRadius: 2500,
  // Sea level.
  seaLevel: 0,
  // Highest terrain point (metres).
  maxHeight: 230,
};

export const SKY = {
  // Warm golden-hour palette.
  sunColor: 0xffd9a0,
  sunIntensity: 2.4,
  sunPosition: [-1400, 620, -900],
  hemiSky: 0xffe3b3,
  hemiGround: 0x4a5a6a,
  hemiIntensity: 0.9,
  fogColor: 0xf2b879,
  fogDensity: 0.00042,
  // Sky dome gradient stops (top -> horizon).
  skyTop: '#2e4a7a',
  skyMid: '#e8915a',
  skyHorizon: '#ffd9a0',
};

export const PLANE = {
  // Flight envelope (metres per second).
  minSpeed: 16,
  cruiseSpeed: 46,
  maxSpeed: 78,
  // How fast speed chases the throttle target.
  accel: 14,
  // Stall: below this speed the nose drops and lift fades.
  stallSpeed: 24,
  // Control authority (radians per second at full deflection).
  pitchRate: 0.85,
  rollRate: 1.9,
  yawRate: 0.45,
  // Banked turns pull the nose around.
  turnFromBank: 0.55,
  // Fuel: 1.0 is a full tank; drains with throttle.
  fuelCapacity: 1.0,
  fuelDrain: 0.0042,
  lowFuelAt: 0.25,
  // Start pose: above the bay, heading for ring 1.
  startPos: { x: -420, y: 150, z: 900 },
  startYaw: -0.5,
};

export const RUNWAY = {
  // Flat strip on the south-east flats.
  center: { x: 620, z: 620 },
  heading: Math.PI / 2, // runs east-west
  length: 420,
  width: 34,
};

export const RINGS = {
  count: 10,
  radius: 19,
  passScore: 100,
  courseScore: 500,
  landingScore: 250,
};

export const GAME = {
  title: 'GOLDEN HOUR FLIGHT',
  subtitle: 'Fly the Meridian Isles at sunset',
  // Ring course: [x, y, z] waypoints over the bay, the gap, the lighthouse, the city.
  course: [
    [-260, 165, 620],
    [60, 150, 240],
    [330, 190, -120],
    [180, 210, -520],
    [-220, 175, -760],
    [-640, 150, -420],
    [-820, 185, 60],
    [-560, 160, 480],
    [-120, 145, 780],
    [330, 150, 760],
  ],
};

export const COLORS = {
  planeCream: 0xf3e6c8,
  planeTeal: 0x1f6f6b,
  planeAccent: 0xd96c2c,
  canopyGlass: 0x1b2f45,
  ringGold: 0xffc861,
  ringNext: 0xffe9a8,
  terrainGrass: 0x6f8f4f,
  terrainRock: 0x8a7a68,
  terrainSand: 0xd9c08a,
  ocean: 0x2a6f8f,
  runway: 0x3a3f46,
  building: 0xcfc4ae,
  buildingGlass: 0x2c4a63,
};
