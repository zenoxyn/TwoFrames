import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyFallbackFilterToPixels,
  buildStickerTemplate,
  clampedSlotCount,
  computeStripLayoutGeometry,
  detectStickerTemplate,
  FILTER_PRESETS,
  fitTextToWidth,
  FRAME_PATTERNS,
  getFallbackFilterForCssFilter,
  hashImageSource,
  isStripLayoutValidForFrameCount,
  LAYOUT_REQUIRED_FRAME_COUNTS,
  requiredFrameCountForLayout,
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

test('clampedSlotCount never exceeds available photos (no silent duplication)', () => {
  assert.equal(clampedSlotCount('classic-4', 4), 4);
  assert.equal(clampedSlotCount('classic-4', 2), 2);
  assert.equal(clampedSlotCount('vertical-6', 6), 6);
  assert.equal(clampedSlotCount('vertical-6', 4), 4);
  assert.equal(clampedSlotCount('collage-2x2', 3), 3);
  assert.equal(clampedSlotCount('collage-2x2', 6), 4);
  assert.equal(clampedSlotCount('timeline', 6), 6);
  assert.equal(clampedSlotCount('timeline', 1), 1);

  // Geometry follows the clamp and adjusts height.
  const v6with4 = computeStripLayoutGeometry('vertical-6', 4);
  assert.equal(v6with4.frames.length, 4);
  assert.deepEqual(
    v6with4.frames.map((f) => f.sourceSlotIndex),
    [0, 1, 2, 3]
  );
  const v6with6 = computeStripLayoutGeometry('vertical-6', 6);
  assert.ok(v6with4.height < v6with6.height);

  const collage2 = computeStripLayoutGeometry('collage-2x2', 2);
  assert.equal(collage2.frames.length, 2);
  const classic2 = computeStripLayoutGeometry('classic-4', 2);
  assert.equal(classic2.frames.length, 2);
  assert.ok(classic2.height < computeStripLayoutGeometry('classic-4', 4).height);
});

test('layout validity reflects required frame counts', () => {
  assert.deepEqual(LAYOUT_REQUIRED_FRAME_COUNTS, {
    'classic-4': 4,
    'vertical-6': 6,
    'collage-2x2': 4,
    timeline: 1,
  });
  assert.equal(requiredFrameCountForLayout('vertical-6'), 6);
  assert.equal(isStripLayoutValidForFrameCount('vertical-6', 4), false);
  assert.equal(isStripLayoutValidForFrameCount('vertical-6', 6), true);
  assert.equal(isStripLayoutValidForFrameCount('classic-4', 4), true);
  assert.equal(isStripLayoutValidForFrameCount('timeline', 1), true);
});

test('fitTextToWidth shrinks stepwise then ellipsis-truncates at min size', () => {
  const measure = (text: string, size: number) => text.length * size * 0.6;
  const fits = fitTextToWidth('short', 23, 500, measure);
  assert.deepEqual(fits, { text: 'short', fontSize: 23 });

  const shrunk = fitTextToWidth('a long header title here', 23, 200, measure);
  assert.ok(shrunk.fontSize < 23 && shrunk.fontSize >= 12);
  assert.ok(measure(shrunk.text, shrunk.fontSize) <= 200);
  assert.equal(shrunk.text, 'a long header title here');

  const truncated = fitTextToWidth('x'.repeat(40), 23, 60, measure);
  assert.equal(truncated.fontSize, 12);
  assert.ok(truncated.text.endsWith('…'));
  assert.ok(measure(truncated.text, truncated.fontSize) <= 60);
});

test('filter fallback maps css filters and transforms pixels', () => {
  assert.deepEqual(getFallbackFilterForCssFilter(FILTER_PRESETS.bw.cssFilter).kind, 'bw');
  assert.equal(getFallbackFilterForCssFilter(FILTER_PRESETS.vintage.cssFilter).kind, 'sepia');
  assert.equal(getFallbackFilterForCssFilter(FILTER_PRESETS.vintage.cssFilter).sepiaAmount, 0.28);
  assert.equal(
    getFallbackFilterForCssFilter(FILTER_PRESETS['warm-retro'].cssFilter).sepiaAmount,
    0.18
  );
  assert.equal(getFallbackFilterForCssFilter(FILTER_PRESETS['soft-pink'].cssFilter).kind, 'none');
  assert.equal(getFallbackFilterForCssFilter('none').kind, 'none');

  const bw = new Uint8ClampedArray([255, 0, 0, 255, 10, 20, 30, 255]);
  applyFallbackFilterToPixels(bw, 'bw');
  assert.equal(bw[0], bw[1]);
  assert.equal(bw[1], bw[2]);

  const sepia = new Uint8ClampedArray([100, 80, 60, 255]);
  applyFallbackFilterToPixels(sepia, 'sepia', 1);
  // Sepia matrix for (100,80,60): r=.393*100+.769*80+.189*60=112.16...
  assert.ok(Math.abs(sepia[0] - 112) <= 1);
  assert.ok(sepia[0] > sepia[2]);
});

test('hashImageSource is short, stable, and length-sensitive', () => {
  const a = hashImageSource('data:image/jpeg;base64,abc');
  assert.equal(a, hashImageSource('data:image/jpeg;base64,abc'));
  assert.notEqual(a, hashImageSource('data:image/jpeg;base64,abd'));
  assert.ok(a.length < 20);
  assert.ok(a.endsWith('-26'));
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

