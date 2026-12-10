export type ColorScheme = 'light' | 'dark';

/** SVG gradient stops take colour and opacity separately, so glows are not plain `Colors` entries. */
export type GlowColor = { color: string; opacity: number };
export type LaunchGlows = { top: GlowColor; bottom: GlowColor; corner: GlowColor };

export type Colors = {
  /** Mix palette (source of truth: mix.css). Legacy keys further down point at the nearest of these. */
  bg: string;
  sf: string;
  soft: string;
  mu: string;
  /** Main button fill; always ink, never red. */
  act: string;
  onAct: string;
  /** Training tint and ink. */
  oT: string;
  oI: string;
  /** Nutrition tint and ink. */
  gT: string;
  gI: string;
  /** Brand red: done, progress and the logo only. */
  red: string;
  done: string;
  rT: string;
  rI: string;
  /** Red text for destructive actions and alarms; never a fill. */
  redI: string;
  scrim: string;

  ground: string;
  surface: string;
  field: string;
  fieldBorder: string;
  ink: string;
  ink2: string;
  muted: string;
  line: string;
  lineStrong: string;

  primary: string;
  onPrimary: string;

  accent: string;
  accentSoft: string;
  onAccent: string;

  trainingInk: string;
  training: string;
  trainingSoft: string;
  onTraining: string;

  nutritionInk: string;
  nutrition: string;
  nutritionSoft: string;
  onNutrition: string;

  infoInk: string;
  infoSoft: string;

  /** Quiet tinted fill for hints, tiles and the idle number badge. */
  subtle: string;
  stepIdle: string;
  stepLine: string;
  stepRing: string;
  actionSoft: string;
  actionInk: string;

  warning: string;
  warningSoft: string;
  /** Glyph and tinted badge for a notice that needs the user's attention, such as an entry that was not saved. */
  cautionInk: string;
  cautionSoft: string;
  success: string;
  successSoft: string;
  error: string;
  errorSoft: string;

  segmentSelected: string;
  tabSelected: string;
  /** Fill of a quiet pill button, such as Back on the not-saved-offline state. */
  quietPill: string;
  avatar: string;
  qrTile: string;
  qrInk: string;
  onAvatar: string;

  glassFill: string;
  glassBorder: string;

  wordmarkInk: string;
  wordmarkAccent: string;
  wordmarkMarkTop: string;
  wordmarkMarkBottom: string;

  launchMarkDeep: string;
  launchRing: string;
  launchUp: string;

  /** Workout format hues (web `--gf-format-*`): chip ink and its tinted fill. */
  fmtStandard: string;
  fmtStandardSoft: string;
  fmtForTime: string;
  fmtForTimeSoft: string;
  fmtAmrap: string;
  fmtAmrapSoft: string;
  fmtEmom: string;
  fmtEmomSoft: string;
  fmtTabata: string;
  fmtTabataSoft: string;

  macroProtein: string;
  macroCarbs: string;
  macroFat: string;
  macroFiber: string;
};


const mixLight = {
  bg: '#FAF9F7',
  sf: '#FFFFFF',
  soft: '#F1EEEA',
  mu: '#6B6863',
  act: '#141414',
  onAct: '#FFFFFF',
  oT: '#FFF0E2',
  oI: '#B4500C',
  gT: '#EEF6E3',
  gI: '#3F7D2A',
  red: '#D2342A',
  done: '#D2342A',
  rT: '#FBE7E5',
  rI: '#C8382F',
  redI: '#B42318',
  scrim: 'rgba(20,20,20,0.35)',
  fmtStandard: '#C2510C',
  fmtStandardSoft: '#C2510C1A',
  fmtForTime: '#2563EB',
  fmtForTimeSoft: '#2563EB1A',
  fmtAmrap: '#7C3AED',
  fmtAmrapSoft: '#7C3AED1A',
  fmtEmom: '#0F766E',
  fmtEmomSoft: '#0F766E1A',
  fmtTabata: '#BE185D',
  fmtTabataSoft: '#BE185D1A',
  line: '#ECE9E4',
  ink: '#141414',
};

const mixDark = {
  bg: '#0E0E10',
  sf: '#1B1B1F',
  soft: '#2A2A2F',
  mu: '#A6A6AD',
  act: '#F5F5F7',
  onAct: '#0E0E10',
  oT: '#3A2414',
  oI: '#F7A863',
  gT: '#243319',
  gI: '#A9D673',
  red: '#D2342A',
  done: '#E5483D',
  rT: '#3A1A17',
  rI: '#F0645A',
  redI: '#F2705F',
  scrim: 'rgba(0,0,0,0.6)',
  fmtStandard: '#F28C38',
  fmtStandardSoft: '#F28C3829',
  fmtForTime: '#60A5FA',
  fmtForTimeSoft: '#60A5FA29',
  fmtAmrap: '#A78BFA',
  fmtAmrapSoft: '#A78BFA29',
  fmtEmom: '#2DD4BF',
  fmtEmomSoft: '#2DD4BF29',
  fmtTabata: '#F472B6',
  fmtTabataSoft: '#F472B629',
  line: 'rgba(255,255,255,0.08)',
  ink: '#F5F5F7',
};

const macros = {
  macroProtein: '#3563C9',
  macroCarbs: '#7A4FD0',
  macroFat: '#B53C7E',
  macroFiber: '#2E9CB0',
};

const shared = {
  accent: '#D2342A',
  onAccent: '#FFFFFF',
  training: '#F28C38',
  nutrition: '#8CC152',
  onTraining: '#141414',
  onNutrition: '#141414',
  avatar: '#141414',
  onAvatar: '#F6F4F0',
  // A QR code must be dark on white to scan, so its tile is the same in both schemes.
  qrTile: '#FFFFFF',
  qrInk: '#141414',
  wordmarkAccent: '#C8382F',
  launchRing: '#F4A08A',
};

export const lightColors: Colors = {
  ...shared,
  ...macros,
  ...mixLight,
  // Legacy aliases: nearest Mix value, so existing screens compile until their redesign task lands.
  ground: mixLight.bg,
  surface: mixLight.sf,
  field: mixLight.soft,
  fieldBorder: mixLight.line,
  ink2: mixLight.ink,
  muted: mixLight.mu,
  lineStrong: mixLight.line,
  primary: mixLight.act,
  onPrimary: mixLight.onAct,
  accent: mixLight.done,
  accentSoft: mixLight.rT,
  trainingInk: mixLight.oI,
  trainingSoft: mixLight.oT,
  nutritionInk: mixLight.gI,
  nutritionSoft: mixLight.gT,
  subtle: mixLight.soft,
  stepIdle: mixLight.soft,
  actionSoft: mixLight.rT,
  actionInk: mixLight.redI,
  warningSoft: mixLight.oT,
  success: mixLight.gI,
  successSoft: mixLight.gT,
  error: mixLight.redI,
  errorSoft: mixLight.rT,
  segmentSelected: mixLight.sf,
  quietPill: mixLight.soft,
  tabSelected: mixLight.rT,
  infoInk: '#3563C9',
  infoSoft: '#E8EEFB',
  stepLine: '#E4E1DC',
  stepRing: '#CFCAC3',
  warning: '#B4500C',
  cautionInk: '#A15C00',
  cautionSoft: '#FBEFD9',
  glassFill: 'rgba(255,255,255,0.58)',
  glassBorder: 'rgba(255,255,255,0.85)',
  wordmarkInk: '#141414',
  wordmarkMarkTop: '#8E1F18',
  wordmarkMarkBottom: '#D2342A',
  launchMarkDeep: '#8E1F18',
  launchUp: '#C8382F',
};

export const darkColors: Colors = {
  ...shared,
  ...macros,
  ...mixDark,
  // Legacy aliases: nearest Mix value, so existing screens compile until their redesign task lands.
  ground: mixDark.bg,
  surface: mixDark.sf,
  field: mixDark.soft,
  fieldBorder: mixDark.line,
  ink2: mixDark.ink,
  muted: mixDark.mu,
  lineStrong: mixDark.line,
  primary: mixDark.act,
  onPrimary: mixDark.onAct,
  accent: mixDark.done,
  accentSoft: mixDark.rT,
  trainingInk: mixDark.oI,
  trainingSoft: mixDark.oT,
  nutritionInk: mixDark.gI,
  nutritionSoft: mixDark.gT,
  subtle: mixDark.soft,
  stepIdle: mixDark.soft,
  actionSoft: mixDark.rT,
  actionInk: mixDark.redI,
  warningSoft: mixDark.oT,
  success: mixDark.gI,
  successSoft: mixDark.gT,
  error: mixDark.redI,
  errorSoft: mixDark.rT,
  segmentSelected: mixDark.sf,
  quietPill: mixDark.soft,
  tabSelected: mixDark.rT,
  infoInk: '#8EAAEB',
  infoSoft: '#1B2640',
  stepLine: '#3A3A3C',
  stepRing: '#48484A',
  warning: '#F7A863',
  cautionInk: '#F0A84B',
  cautionSoft: 'rgba(240,168,75,0.16)',
  glassFill: 'rgba(44,44,48,0.52)',
  glassBorder: 'rgba(255,255,255,0.14)',
  wordmarkInk: '#F4F2EE',
  wordmarkMarkTop: '#E5483D',
  wordmarkMarkBottom: '#B8322A',
  launchMarkDeep: '#7A1A14',
  launchUp: '#E5483D',
};

export const launchGlowColors: Record<ColorScheme, LaunchGlows> = {
  light: {
    top: { color: '#FFE7D3', opacity: 1 },
    bottom: { color: '#E4F2D3', opacity: 1 },
    corner: { color: '#FDE4E1', opacity: 1 },
  },
  dark: {
    top: { color: '#F28C38', opacity: 0.16 },
    bottom: { color: '#8CC152', opacity: 0.12 },
    corner: { color: '#E5483D', opacity: 0.1 },
  },
};
