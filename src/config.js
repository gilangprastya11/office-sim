// World constants shared by every module.
export const TILE = 16;
export const COLS = 48;
export const FLOOR_ROWS = 18; // rows per floor; floor 2 is rows 18-35 (reached only by elevator)
export const ROWS = FLOOR_ROWS * 2;
export const W = COLS * TILE; // 768
export const H = FLOOR_ROWS * TILE; // 288, one floor on screen
export const WORLD_H = ROWS * TILE;
export const FLOOR2_COST = 60000;
export const FLOOR2_RENT = 700;
export const POD_COST = 8000;
export const WING_X = 35;     // first column of the East Wing (locked until expanded)
export const EXPAND_COST = 20000;

// Time: game minutes that pass per real second at 1x speed.
export const MIN_PER_SEC = 4;
export const DAY_START = 500;  // 08:20, staff start arriving
export const WORK_START = 540; // 09:00
export const WORK_END = 1080;  // 18:00
export const MEETING_AT = 630; // 10:30 daily heads meeting
export const MEETING_END = 665;
export const PARTY_AT = 900;   // 15:00 birthday party
export const PARTY_END = 925;
export const TRAIN_MIN = 120;  // length of a training session in game minutes

export const SIM_HZ = 60;
export const WALK_SPEED = 30;  // px per real second at 1x
export const CEO_SPEED = 44;
export const CATCH_RADIUS = 56; // px, CEO catches slackers inside this

export const BANKRUPT_AT = -5000;
export const WIN_CASH = 500000;
export const SAVE_KEY = 'cornerOffice.save.v3';
export const OLD_SAVE_KEYS = ['cornerOffice.save.v2', 'cornerOffice.save.v1'];
