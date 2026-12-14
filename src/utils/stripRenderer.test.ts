import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildStickerTemplate,
  computeStripLayoutGeometry,
  detectStickerTemplate,
  FILTER_PRESETS,
  FRAME_PATTERNS,
  STICKER_TEMPLATES,
  THEME_PALETTES,
} from './stripRenderer';

test('computeStripLayoutGeometry computes valid 50:50 split-friendly bounds for all 4 layouts', () => {
  const classic = computeStripLayoutGeometry('classic-4', 4);
  assert.equal(classic.frames.length, 4);
  assert.ok(classic.height > classic.width);

  const vertical6 = computeStripLayoutGeometry('vertical-6', 6);
  assert.equal(vertical6.frames.length, 6);
  assert.equal(vertical6.frames[5].sourceSlotIndex, 5);

  const collage = computeStripLayoutGeometry('collage-2x2', 4);
  assert.equal(collage.frames.length, 4);
  assert.equal(collage.frames[0].y, collage.frames[1].y);
  assert.ok(collage.frames[2].y > collage.frames[0].y);

  const timeline = computeStripLayoutGeometry('timeline', 4);
  assert.equal(timeline.isTimeline, true);
  assert.equal(timeline.frames.length, 4);
  assert.ok(timeline.frames[0].x < timeline.frames[1].x);
});

test('each 50% split half maintains a portrait-friendly aspect ratio', () => {
  const layouts = ['classic-4', 'vertical-6', 'collage-2x2', 'timeline'] as const;
  for (const layout of layouts) {
    const geom = computeStripLayoutGeometry(layout, 4);
    for (const box of geom.frames) {
      assert.ok(box.x >= 0 && box.y >= 0);
      assert.ok(box.x + box.width <= geom.width);
      assert.ok(box.y + box.height <= geom.height);
      const halfAspect = (box.width / 2) / box.height;
      assert.ok(halfAspect >= 0.65 && halfAspect <= 0.8, `unexpected half aspect ${halfAspect} for ${layout}`);
    }
  }
});

test('all theme palettes, frame patterns, and filter presets are defined', () => {
  assert.equal(Object.keys(THEME_PALETTES).length, 6);
  assert.equal(Object.keys(FILTER_PRESETS).length, 5);
  assert.deepEqual(
    FRAME_PATTERNS.map((p) => p.id),
    ['solid', 'gingham', 'polkadot', 'hearts', 'ribbon']
  );
});

test('buildStickerTemplate generates bounded placements and detectStickerTemplate identifies them', () => {
  const layouts = ['classic-4', 'vertical-6', 'collage-2x2', 'timeline'] as const;
  assert.equal(buildStickerTemplate('none', 'classic-4').length, 0);
  assert.equal(detectStickerTemplate([]), 'none');

  for (const tpl of STICKER_TEMPLATES) {
    if (tpl.id === 'none') continue;
    for (const layout of layouts) {
      const stickers = buildStickerTemplate(tpl.id, layout);
      assert.ok(stickers.length >= 4);
      for (const s of stickers) {
        assert.ok(s.x > 0 && s.x < 1);
        assert.ok(s.y > 0 && s.y < 1);
      }
      assert.equal(detectStickerTemplate(stickers), tpl.id);
    }
  }
});

