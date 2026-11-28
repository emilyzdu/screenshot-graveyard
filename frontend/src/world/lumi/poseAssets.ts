import type { Facing } from './lumiController';
import north from '../illustrated/lumi-directional/lumi-north.png';
import south from '../illustrated/lumi-directional/lumi-south.png';
import east from '../illustrated/lumi-directional/lumi-east.png';
import west from '../illustrated/lumi-directional/lumi-west.png';

type Point = readonly [x: number, y: number];
type Size = readonly [width: number, height: number];
type Crop = readonly [left: number, top: number, right: number, bottom: number];
export type LumiArtVariant = 'svg' | 'restored' | 'spatial' | 'directional';

export interface LumiPose {
  readonly file: string;
  readonly facing: Facing;
  readonly native: Size;
  readonly visual: Size;
  readonly ground: Point;
  readonly lantern: Point;
  readonly source: { readonly image: string; readonly crop: Crop };
  readonly frameOrder: 0;
  readonly frameDurationMs: null;
  readonly status: 'prototype';
}

const SOURCE = 'art-source/characters/lumi_movement_sprite_sheet.png';

function pose(
  file: string, facing: Facing, native: Size, visibleHeight: number, ground: Point, lantern: Point, crop: Crop,
): LumiPose {
  const scale = 42 / visibleHeight;
  return {
    file, facing, native, visual: [native[0] * scale, native[1] * scale], ground, lantern,
    source: { image: SOURCE, crop }, frameOrder: 0, frameDurationMs: null, status: 'prototype',
  };
}

// Anchor coordinates are native pixels. The ground point is projected a few
// pixels below the opaque body and can lie just outside the native crop.
export const LUMI_POSES: Readonly<Record<Facing, LumiPose>> = {
  up: /* @__PURE__ */ pose('lumi-north.png', 'up', [191, 203], 186, [91, 210], [28, 140], [1130, 68, 1321, 271]),
  down: /* @__PURE__ */ pose('lumi-south.png', 'down', [107, 98], 93, [53, 102], [81, 84], [552, 576, 659, 674]),
  right: /* @__PURE__ */ pose('lumi-east.png', 'right', [121, 92], 87, [61, 98], [105, 70], [544, 460, 665, 552]),
  left: /* @__PURE__ */ pose('lumi-west.png', 'left', [118, 95], 84, [59, 96], [18, 72], [720, 691, 838, 786]),
};

export const LUMI_DIRECTIONS: readonly Facing[] = ['up', 'down', 'right', 'left'];
export const LUMI_FACING_LABEL: Readonly<Record<Facing, string>> = {
  up: 'North', down: 'South', right: 'East', left: 'West',
};
export const LUMI_POSE_URLS: Readonly<Record<Facing, string>> = {
  up: north, down: south, right: east, left: west,
};

export const LUMI_PORTRAIT = {
  file: 'lumi-portrait.png',
  native: [332, 216],
  source: { image: 'frontend/src/world/illustrated/lumi-idle-restored.png', crop: [8, 2, 340, 218] },
} as const;

export function poseOffsets(frame: LumiPose) {
  const scale = frame.visual[1] / frame.native[1];
  return {
    left: -frame.ground[0] * scale,
    top: -frame.ground[1] * scale,
    lightX: (frame.lantern[0] - frame.ground[0]) * scale,
    lightY: (frame.lantern[1] - frame.ground[1]) * scale * 0.12,
  };
}

export function lumiPreviewVariant(value: string | null): LumiArtVariant | null {
  return value === 'svg' || value === 'restored' || value === 'spatial' || value === 'directional' ? value : null;
}
