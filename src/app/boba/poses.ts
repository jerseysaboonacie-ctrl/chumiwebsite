// Pure timeline math of the product section (PLAN-STAGE2 4): scroll progress p in 0..1 -> one pose. No three here.
export interface Pose {
  /** Visible height in cm. */ frame: number;
  /** Look-at height in cm. */ cy: number;
  pitch: number; yaw: number; roll: number;
  /** 0..1 how far each part has left the cup. */ pearls: number; ice: number; milk: number; shell: number;
  /** 0..1 bump while the pearls land. */ squash: number;
  /** 0..2: the press comes down (0..1; the film is laid at 1) and lifts away (1..2). */ seal: number;
}
export const DEG = Math.PI / 180;

const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));
/** Smootherstep of p over [a, b]. */
export const ease = (a: number, b: number, p: number): number => { const t = clamp01((p - a) / (b - a)); return t * t * t * (t * (t * 6 - 15) + 10); };
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

type Key = readonly [p: number, value: number];
/** Value between keys; each stretch eased, unless `linear` (a turn that must not stop at every key). */
function track(p: number, keys: readonly Key[], linear = false): number {
  const first = keys[0], last = keys[keys.length - 1];
  if (first === undefined || last === undefined) return 0;
  if (p <= first[0]) return first[1];
  for (let i = 1; i < keys.length; i++) {
    const a = keys[i - 1], b = keys[i];
    if (a === undefined || b === undefined || p > b[0]) continue;
    const t = (p - a[0]) / (b[0] - a[0]);
    return lerp(a[1], b[1], linear ? t : ease(0, 1, t));
  }
  return last[1];
}

// Parts leave in the order pearls, ice, milk with shell; they close in reverse: shell, milk, ice, pearls (.08 long, .035 apart).
const part = (p: number, o0: number, o1: number, c0: number): number => ease(o0, o1, p) * (1 - ease(c0, c0 + 0.08, p));

/** The parts' story ends here (as p); the rest of the scroll is the seal. */
export const STORY = 0.95;

export function poseAt(p: number, phone: boolean): Pose {
  const q = Math.min(1, p / STORY);
  const [r1, r2, r3] = phone ? [-3, -3, -4] as const : [-10, -12, -14] as const;
  return {
    frame: track(q, [[0, 12], [0.08, 12.5], [0.3, 20.5], [0.42, 31], [0.5, 33.5], [0.74, 33.5], [0.82, 32], [0.93, 20.5]]),
    cy: track(q, [[0.08, 15.2], [0.3, 8], [0.42, 10.8], [0.5, 10.6], [0.74, 10.6], [0.84, 9.8], [0.93, 8]]),
    pitch: track(q, [[0.08, 24], [0.3, 8], [0.42, 17], [0.5, 19], [0.74, 19], [0.9, 7]]) + 18 * ease(0.885, 1, p), // tilts over the lid so the logo on it reads
    // One full turn first, then a slow drift that never stops until the end.
    yaw: q < 0.3 ? track(q, [[0.08, -30], [0.3, 330]]) : track(q, [[0.3, 330], [0.42, 352], [0.58, 366], [0.74, 388], [0.9, 378], [1, 372]], true),
    roll: track(q, [[0.3, 0], [0.42, r1], [0.5, r2], [0.58, r3], [0.74, r3], [0.9, 0]]),
    pearls: part(q, 0.3, 0.42, 0.845), ice: part(q, 0.4, 0.5, 0.81), milk: part(q, 0.46, 0.58, 0.775), shell: part(q, 0.46, 0.58, 0.74),
    squash: Math.sin(Math.PI * clamp01((q - 0.905) / 0.07)),
    seal: track(p, [[0.885, 0], [0.94, 1], [1, 2]]),
  };
}

/** The camera distance that fits `frame` cm of height, and on a phone `frameWidth` cm of width (12 closed, 20 open). */
export function distance(pose: Pose, aspect: number, phone: boolean): number {
  const width = phone ? lerp(12, 20, Math.max(pose.pearls, pose.shell)) : 0;
  return Math.max(pose.frame, width / aspect) / (2 * Math.tan(12 * DEG));
}

/** When each label is on: from `at`, until the shell starts to close. */
export const LABEL_AT = { pearls: 0.4, ice: 0.48, milk: 0.53, cup: 0.57 } as const;
export const LABELS_OFF = [0.74, 0.77] as const;
export const labelOn = (p: number, at: number): boolean => p >= at && p < LABELS_OFF[0];
