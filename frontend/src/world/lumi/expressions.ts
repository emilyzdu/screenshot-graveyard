import type { CharacterState } from './character';
import type { Facing } from './lumiController';
import { LUMI_POSES, LUMI_POSE_URLS, type LumiPose } from './poseAssets';
import idleImage from '../illustrated/lumi-idle-restored.png';
import greetingImage from '../illustrated/lumi-expressions/lumi-greeting.png';
import confusedImage from '../illustrated/lumi-expressions/lumi-confused.png';
import celebratingImage from '../illustrated/lumi-expressions/lumi-celebrating.png';
import sleepingImage from '../illustrated/lumi-expressions/lumi-sleeping.png';

export type ExpressionState = Exclude<CharacterState, `moving-${Facing}`> | 'moving';

export const auraPalettes = {
  amber: { label: 'Warm amber', color: '#ffc581', accent: '#ffdfac' },
  gold: { label: 'Warm gold', color: '#ffd87e', accent: '#ffebad' },
  lavender: { label: 'Soft lavender', color: '#c9a4f3', accent: '#e6d5ff' },
  violet: { label: 'Muted violet', color: '#a091cd', accent: '#cec0ec' },
  pearl: { label: 'Lavender white', color: '#e2d3f5', accent: '#f6ecff' },
  radiant: { label: 'Radiant gold', color: '#f9c965', accent: '#fff0b4' },
  delivery: { label: 'Violet and gold', color: '#bd9ae8', accent: '#ffe19b' },
  celebration: { label: 'Gold and soft green', color: '#ffd486', accent: '#bde6b3' },
  cool: { label: 'Cool lavender', color: '#ada5da', accent: '#d6ccf2' },
  ember: { label: 'Dim amber', color: '#e6a76f', accent: '#efcc9e' },
} as const;

export type AuraPalette = keyof typeof auraPalettes;
type Effect = 'none' | 'trail' | 'question' | 'stars' | 'scan' | 'orbit' | 'seal' | 'delivery' | 'confetti' | 'warning' | 'sleep';

interface ExpressionSettings {
  label: string;
  palette: AuraPalette;
  intensity: number;
  effect: Effect;
  motion: { period: number; lift: number; tilt: number };
  behavior: 'loop' | 'one-shot';
  previewMs: number;
  pose?: LumiPose;
  missing: string;
}

function sourcePose(
  file: string, facing: Facing, crop: LumiPose['source']['crop'],
  visibleHeight: number, targetHeight: number, ground: LumiPose['ground'], lantern: LumiPose['lantern'],
): LumiPose {
  const native = [crop[2] - crop[0], crop[3] - crop[1]] as const;
  const scale = targetHeight / visibleHeight;
  return {
    file, facing, native, visual: [native[0] * scale, native[1] * scale], ground, lantern,
    source: { image: LUMI_POSES.down.source.image, crop },
    frameOrder: 0, frameDurationMs: null, status: 'prototype',
  };
}

const restoredIdle = sourcePose('lumi-idle-restored.png', 'down', [42, 8, 414, 345], 331, 43, [197, 340], [326, 244]);
const greeting = sourcePose('lumi-greeting.png', 'down', [458, 104, 660, 286], 175, 42, [105, 190], [173, 139]);
const confused = sourcePose('lumi-confused.png', 'right', [410, 845, 558, 994], 129, 42, [86, 152], [117, 117]);
const celebrating = sourcePose('lumi-celebrating.png', 'down', [686, 88, 886, 287], 191, 43, [102, 207], [171, 139]);
const sleeping = sourcePose('lumi-sleeping.png', 'down', [908, 151, 1102, 296], 129, 34, [104, 141], [160, 111]);

export const expressionRegistry: Record<ExpressionState, ExpressionSettings> = {
  idle: { label: 'Idle', palette: 'amber', intensity: 0.64, effect: 'none', motion: { period: 5200, lift: 3, tilt: 0 },
    behavior: 'loop', previewMs: 1100, pose: restoredIdle, missing: 'No aligned blink frames. Other facings use the original neutral direction pose.' },
  moving: { label: 'Moving', palette: 'amber', intensity: 0.74, effect: 'trail', motion: { period: 2600, lift: 3.1, tilt: 1.4 },
    behavior: 'loop', previewMs: 1600, missing: 'One original movement pose per direction. No matching sequence or independent lantern sway.' },
  curious: { label: 'Curious', palette: 'gold', intensity: 0.79, effect: 'question', motion: { period: 4100, lift: 2.5, tilt: 3 },
    behavior: 'loop', previewMs: 1650, missing: 'No distinct attentive face. Uses the neutral directional pose with a tilt.' },
  greeting: { label: 'Greeting', palette: 'gold', intensity: 0.83, effect: 'stars', motion: { period: 950, lift: 5, tilt: 1.5 },
    behavior: 'one-shot', previewMs: 1700, pose: greeting, missing: 'Original smile exists only in the three-quarter front view. No matching wave frames.' },
  analyzing: { label: 'Analyzing', palette: 'lavender', intensity: 0.76, effect: 'scan', motion: { period: 4700, lift: 1.5, tilt: 0 },
    behavior: 'loop', previewMs: 2300, missing: 'The scan sheet depicts screenshot ghosts. No matching focused Lumi face.' },
  thinking: { label: 'Thinking', palette: 'violet', intensity: 0.53, effect: 'orbit', motion: { period: 6400, lift: 2, tilt: -1.5 },
    behavior: 'loop', previewMs: 2200, missing: 'No matching thoughtful Lumi face. Uses a slower float and orbiting sparks.' },
  confused: { label: 'Confused', palette: 'pearl', intensity: 0.57, effect: 'question', motion: { period: 3400, lift: 1.8, tilt: -3.5 },
    behavior: 'loop', previewMs: 1900, pose: confused, missing: 'The source puzzled expression is only available in the right three-quarter view.' },
  blessing: { label: 'Blessing', palette: 'radiant', intensity: 0.94, effect: 'seal', motion: { period: 1250, lift: 3.5, tilt: 1 },
    behavior: 'one-shot', previewMs: 1850, missing: 'The closed-eye blessing gesture overlaps painted magic. The gold seal previews exact-version approval only.' },
  delivering: { label: 'Delivering', palette: 'delivery', intensity: 0.74, effect: 'delivery', motion: { period: 2800, lift: 3.5, tilt: 2 },
    behavior: 'loop', previewMs: 2400, missing: 'No clean, matched delivery gesture. The violet-gold trail indicates work in progress.' },
  celebrating: { label: 'Celebrating', palette: 'celebration', intensity: 0.87, effect: 'confetti', motion: { period: 1140, lift: 5.5, tilt: -1.5 },
    behavior: 'one-shot', previewMs: 1750, pose: celebrating, missing: 'Original joyful face exists only in the three-quarter front view.' },
  concerned: { label: 'Concerned', palette: 'cool', intensity: 0.32, effect: 'warning', motion: { period: 5600, lift: 1.2, tilt: -2 },
    behavior: 'loop', previewMs: 1950, missing: 'No clean, matched worried face. Uses restrained motion and a low-intensity warning cue.' },
  sleeping: { label: 'Sleeping', palette: 'ember', intensity: 0.28, effect: 'sleep', motion: { period: 7200, lift: 1.3, tilt: 0 },
    behavior: 'loop', previewMs: 2650, pose: sleeping, missing: 'Original closed eyes exist only in the three-quarter front rest pose.' },
};

export const expressionStates = Object.keys(expressionRegistry) as ExpressionState[];

export function resolveExpression(state: ExpressionState, facing: Facing) {
  const expression = expressionRegistry[state];
  const source = expression.pose?.facing === facing ? expression.pose : null;
  const neutral = facing === 'down' && state !== 'moving' ? restoredIdle : LUMI_POSES[facing];
  return { expression, pose: source ?? neutral, sourceRestored: Boolean(source) };
}

const expressionImages: Record<string, string> = {
  'lumi-idle-restored.png': idleImage,
  'lumi-greeting.png': greetingImage,
  'lumi-confused.png': confusedImage,
  'lumi-celebrating.png': celebratingImage,
  'lumi-sleeping.png': sleepingImage,
};

export function assetUrl(pose: LumiPose) {
  return expressionImages[pose.file] ?? LUMI_POSE_URLS[pose.facing];
}

export const cues = {
  none: [], trail: ['✦', '·', '·'], question: ['?'], stars: ['✧', '✦', '✧'],
  scan: ['·', '✧', '·'], orbit: ['·', '·', '·'], seal: ['◇', '✧', '✦', '·'],
  delivery: ['✧', '·', '✦'], confetti: ['✦', '✧', '✦', '·', '✧'],
  warning: ['!'], sleep: ['z', 'z'],
} as const;
