import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const design = '../../packages/design';
const tokens = JSON.parse(readFileSync(`${design}/tokens.json`, 'utf8'));

function styleRules(path: string): CSSStyleRule[] {
  const sheet = new CSSStyleSheet();
  // Expose Tailwind's custom at-rule to the browser's CSS parser.
  sheet.replaceSync(readFileSync(path, 'utf8').replace('@theme {', ':root {'));
  return Array.from(sheet.cssRules).filter(
    (rule): rule is CSSStyleRule => rule instanceof CSSStyleRule
  );
}

const theme = styleRules(`${design}/theme.css`)[0].style;
const variables = styleRules(`${design}/variables.css`)[0].style;
const extension = styleRules('src/ui/design-tokens.css');

const colors = {
  'surface-white': '#ffffff',
  'page-canvas': '#f5f5f4',
  'text-primary': '#0c0a09',
  'text-muted': '#6b6561',
  'text-subtle': '#57534d',
  'blueprint-blue': '#0b64e9',
  'status-red-text': '#c21f14',
  'panel-ink-secondary': '#44403c',
  'panel-separator': '#e2e0dd',
  'border-control': '#8a8580',
  'link-secondary': '#0a56c9',
  'panel-blue-tint': '#e8f0fd',
  'panel-selected': '#f7f9fe',
  'grade-a-bg': '#e3f2ee',
  'grade-a-ink': '#0b5f56',
  'grade-b-bg': '#e8f0fd',
  'grade-b-ink': '#0a56c9',
  'grade-c-bg': '#ececea',
  'grade-c-ink': '#44403c',
  'grade-d-bg': '#ffffff',
  'grade-d-ink': '#44403c',
  'grade-d-border': '#8a8580',
  'grade-f-bg': '#ffffff',
  'grade-f-ink': '#44403c',
  'grade-f-border': '#8a8580',
  'panel-warn': '#9a3412',
  'panel-warn-bg': '#fff7ed',
  'panel-warn-border': '#f3d3b8',
};

describe('0.2.6 light panel tokens', () => {
  it.each(Object.entries(colors))(
    'keeps --color-%s in sync with the specification',
    (name, value) => {
      expect(theme.getPropertyValue(`--color-${name}`)).toBe(value);
      expect(variables.getPropertyValue(`--color-${name}`)).toBe(value);
      expect(tokens.color[name]).toMatchObject({ $type: 'color', $value: value });
    }
  );

  it('sets the panel minimum without changing the shared small sizes', () => {
    const sizes = { 'panel-min': '0.75rem', micro: '0.625rem', caption: '0.6875rem' };
    for (const [name, size] of Object.entries(sizes)) {
      expect(theme.getPropertyValue(`--text-${name}`)).toBe(size);
      expect(variables.getPropertyValue(`--text-${name}`)).toBe(size);
      expect(tokens.typography[name].$value.fontSize).toBe(size);
    }
    expect(tokens.typography['panel-min'].$value.lineHeight).toBe(1.4167);
    for (const css of [theme, variables]) {
      expect(css.getPropertyValue('--text-panel-min--line-height')).toBe('1.4167');
    }
  });
});

function luminance(name: keyof typeof colors): number {
  const hex = theme.getPropertyValue(`--color-${name}`);
  function linear(offset: number): number {
    const channel = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  }
  return 0.2126 * linear(1) + 0.7152 * linear(3) + 0.0722 * linear(5);
}

function checkContrast(ink: keyof typeof colors, background: keyof typeof colors, minimum: number) {
  const a = luminance(ink);
  const b = luminance(background);
  const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  expect(ratio, `${ink} on ${background}`).toBeGreaterThanOrEqual(minimum);
}

describe('WCAG 2.x contrast on light panel surfaces', () => {
  it.each(['surface-white', 'page-canvas'] as const)('checks text and controls on %s', (bg) => {
    checkContrast('text-primary', bg, 4.5);
    checkContrast('panel-ink-secondary', bg, 4.5);
    checkContrast('text-subtle', bg, 4.5);
    checkContrast('text-muted', bg, 4.5);
    checkContrast('border-control', bg, 3);
  });

  it('checks secondary links and warnings', () => {
    checkContrast('link-secondary', 'surface-white', 4.5);
    checkContrast('link-secondary', 'panel-blue-tint', 4.5);
    checkContrast('link-secondary', 'panel-selected', 4.5);
    checkContrast('panel-warn', 'surface-white', 4.5);
    checkContrast('panel-warn', 'panel-warn-bg', 4.5);
  });

  it('checks white text on blue and the blue focus ring on both panel surfaces', () => {
    checkContrast('surface-white', 'blueprint-blue', 4.5);
    checkContrast('blueprint-blue', 'surface-white', 3);
    checkContrast('blueprint-blue', 'panel-selected', 3);
  });

  it.each(['a', 'b', 'c', 'd', 'f'] as const)('checks grade %s lettering and borders', (grade) => {
    checkContrast(`grade-${grade}-ink`, `grade-${grade}-bg`, 4.5);
    if (grade === 'd' || grade === 'f') {
      checkContrast(`grade-${grade}-border`, 'surface-white', 3);
    }
  });
});

describe('panel focus', () => {
  const controls = [
    'a',
    'button',
    'input',
    'select',
    'summary',
    'textarea',
    '[tabindex]',
    '[role="option"]',
    '[role="listbox"]',
    '[role="tab"]',
  ];

  function selectors(rule: CSSStyleRule) {
    return rule.selectorText
      .split(',')
      .map((selector) => selector.trim())
      .sort();
  }

  it('draws the ring only for visible focus and removes it otherwise', () => {
    const outlines = extension.filter((rule) => rule.style.outline);
    expect(outlines).toHaveLength(2);
    const [visible, hidden] = outlines;
    expect(selectors(visible)).toEqual(controls.map((s) => `${s}:focus-visible`).sort());
    expect(visible.style.outline).toBe('2px solid var(--color-blueprint-blue)');
    expect(visible.style.getPropertyPriority('outline')).toBe('important');
    expect(visible.style.outlineOffset).toBe('2px');
    expect(selectors(hidden)).toEqual(controls.map((s) => `${s}:focus:not(:focus-visible)`).sort());
    expect(hidden.style.outlineStyle).toBe('none');
    // Resting elevation (box-shadow / --tw-shadow) must survive mouse focus.
    expect(hidden.style.boxShadow).toBe('');
    for (const ring of ['--tw-ring-shadow', '--tw-ring-offset-shadow', '--tw-inset-ring-shadow']) {
      expect(hidden.style.getPropertyValue(ring)).toBe('0 0 #0000');
    }
    expect(hidden.style.getPropertyValue('--tw-shadow')).toBe('');
  });

  it('insets visible focus inside the list after the default offset', () => {
    const offsets = extension.filter((rule) => rule.style.outlineOffset);
    expect(offsets.map((rule) => rule.style.outlineOffset)).toEqual(['2px', '-2px']);
    expect(selectors(offsets[1])).toEqual([
      '[role="listbox"] [role="option"]:focus-visible',
      '[role="listbox"]:focus-visible',
      '[role="option"]:focus-visible',
    ]);
  });
});
