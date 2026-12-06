import { test as base, expect } from '@playwright/test';
import type { Locator, Page, Route } from '@playwright/test';
import { AppPage } from './appPage';

export interface MobileViewportSize {
  width: number;
  height: number;
}

export interface RuntimeErrorBucket {
  pageErrors: string[];
  consoleErrors: string[];
}

export interface MobileFixtures {
  mobileViewport: MobileViewportSize;
  allowRuntimeErrors: boolean;
  runtimeErrors: RuntimeErrorBucket;
  app: AppPage;
}

export const FORBIDDEN_EMOJI_SOURCE =
  '(\\p{Emoji_Presentation}|[\\u{1F000}-\\u{1FAFF}]|\\p{Extended_Pictographic}\\uFE0F)';

export const test = base.extend<MobileFixtures>({
  mobileViewport: [{ width: 390, height: 844 }, { option: true }],
  allowRuntimeErrors: [false, { option: true }],

  viewport: async ({ mobileViewport }, use) => {
    await use(mobileViewport);
  },

  contextOptions: async ({ contextOptions, mobileViewport }, use) => {
    await use({
      ...contextOptions,
      viewport: mobileViewport,
      hasTouch: true,
      isMobile: true,
      deviceScaleFactor: 2,
    });
  },

  runtimeErrors: [
    async ({ page, allowRuntimeErrors }, use) => {
      const bucket: RuntimeErrorBucket = {
        pageErrors: [],
        consoleErrors: [],
      };

      const onPageError = (err: Error): void => {
        bucket.pageErrors.push(err.stack || err.message || String(err));
      };
      const onConsole = (msg: { type(): string; text(): string }): void => {
        if (msg.type() === 'error') {
          bucket.consoleErrors.push(msg.text());
        }
      };

      page.on('pageerror', onPageError);
      page.on('console', onConsole);

      await use(bucket);

      page.off('pageerror', onPageError);
      page.off('console', onConsole);

      if (!allowRuntimeErrors) {
        expect(bucket.pageErrors, 'Uncaught pageerror(s) during test').toEqual([]);
        expect(bucket.consoleErrors, 'console.error(s) during test').toEqual([]);
      }
    },
    { auto: true },
  ],

  app: async ({ page }, use) => {
    await use(new AppPage(page));
  },
});

export { expect };

export async function assertNoUnicodeEmojis(page: Page, contextLabel = 'screen'): Promise<void> {
  const hits = await page.evaluate((patternSource: string) => {
    const emojiRe = new RegExp(patternSource, 'gu');
    const results: Array<{ text: string; match: string; codepoints: string }> = [];

    const isVisibleEl = (el: Element | null): boolean => {
      let curr: Element | null = el;
      while (curr) {
        if (curr.hasAttribute('hidden')) return false;
        const style = window.getComputedStyle(curr);
        if (style.display === 'none' || style.visibility === 'hidden') return false;
        curr = curr.parentElement;
      }
      return true;
    };

    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node = walker.nextNode();
    while (node) {
      const parent = node.parentElement;
      if (
        parent &&
        !['SCRIPT', 'STYLE', 'NOSCRIPT'].includes(parent.tagName) &&
        isVisibleEl(parent)
      ) {
        const text = node.textContent ?? '';
        const matches = text.match(emojiRe);
        if (matches) {
          for (const m of matches) {
            const cps = Array.from(m)
              .map((ch) => `U+${(ch.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, '0')}`)
              .join(' ');
            results.push({ text: text.trim().slice(0, 60), match: m, codepoints: cps });
          }
        }
      }
      node = walker.nextNode();
    }

    const ariaElements = document.querySelectorAll('[aria-label]');
    for (const el of ariaElements) {
      if (!isVisibleEl(el)) continue;
      const label = el.getAttribute('aria-label') ?? '';
      const matches = label.match(emojiRe);
      if (matches) {
        for (const m of matches) {
          const cps = Array.from(m)
            .map((ch) => `U+${(ch.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, '0')}`)
            .join(' ');
          results.push({ text: `aria-label="${label.slice(0, 60)}"`, match: m, codepoints: cps });
        }
      }
    }

    return results;
  }, FORBIDDEN_EMOJI_SOURCE);

  expect(
    hits,
    `Forbidden Unicode pictorial emoji(s) detected on ${contextLabel}: ${JSON.stringify(hits)}`,
  ).toEqual([]);
}

export async function assertNoHorizontalOverflow(page: Page, contextLabel = 'screen'): Promise<void> {
  const report = await page.evaluate(() => {
    const innerWidth = window.innerWidth;
    const docScrollWidth = document.documentElement.scrollWidth;
    const bodyScrollWidth = document.body.scrollWidth;

    const offenders: Array<{ tag: string; testId: string | null; right: number }> = [];
    if (docScrollWidth > innerWidth || bodyScrollWidth > innerWidth) {
      for (const el of document.querySelectorAll('*')) {
        const style = window.getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden') continue;
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) continue;
        if (rect.right > innerWidth + 1) {
          offenders.push({
            tag: el.tagName.toLowerCase(),
            testId: el.getAttribute('data-testid'),
            right: Math.round(rect.right * 10) / 10,
          });
          if (offenders.length >= 10) break;
        }
      }
    }

    return { innerWidth, docScrollWidth, bodyScrollWidth, offenders };
  });

  expect(
    report.docScrollWidth,
    `Horizontal overflow on ${contextLabel} (docScrollWidth=${report.docScrollWidth} > innerWidth=${report.innerWidth}). Offenders: ${JSON.stringify(report.offenders)}`,
  ).toBeLessThanOrEqual(report.innerWidth);
  expect(
    report.bodyScrollWidth,
    `Body horizontal overflow on ${contextLabel} (bodyScrollWidth=${report.bodyScrollWidth} > innerWidth=${report.innerWidth})`,
  ).toBeLessThanOrEqual(report.innerWidth);
}

export async function assertMinTouchTarget(
  locator: Locator,
  minPx = 44,
  label = 'control',
): Promise<void> {
  await expect(locator, `Expected ${label} to be visible for touch-target audit`).toBeVisible();
  const box = await locator.boundingBox();
  expect(box, `Expected ${label} to have a non-null bounding box`).not.toBeNull();
  if (!box) return;
  expect(
    box.width,
    `${label} width ${box.width.toFixed(1)}px is below ${minPx}px minimum touch target`,
  ).toBeGreaterThanOrEqual(minPx);
  expect(
    box.height,
    `${label} height ${box.height.toFixed(1)}px is below ${minPx}px minimum touch target`,
  ).toBeGreaterThanOrEqual(minPx);
}

export async function assertAllVisibleTestIdButtonsTouchTargets(
  page: Page,
  testIds: readonly string[],
  minPx = 44,
): Promise<void> {
  let checked = 0;
  for (const id of testIds) {
    const loc = page.getByTestId(id);
    if (await loc.isVisible()) {
      await assertMinTouchTarget(loc, minPx, `[data-testid="${id}"]`);
      checked += 1;
    }
  }
  expect(
    checked,
    `Expected at least one visible control among [${testIds.join(', ')}] to audit touch targets`,
  ).toBeGreaterThan(0);
}

export async function assertNoExternalCdnRequests(
  page: Page,
  options: { blockExternal?: boolean } = {},
): Promise<() => void> {
  const externalUrls: string[] = [];
  const blockExternal = options.blockExternal ?? true;

  await page.route('**/*', async (route: Route) => {
    const rawUrl = route.request().url();
    if (rawUrl.startsWith('data:') || rawUrl.startsWith('blob:') || rawUrl.startsWith('file:')) {
      await route.continue();
      return;
    }
    const parsed = new URL(rawUrl);
    const isLocal =
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1' ||
      parsed.hostname === '::1';
    if (!isLocal) {
      externalUrls.push(rawUrl);
      if (blockExternal) {
        await route.abort('blockedbyclient');
        return;
      }
    }
    await route.continue();
  });

  return () => {
    expect(
      externalUrls,
      `External CDN / non-local network requests detected: ${JSON.stringify(externalUrls)}`,
    ).toEqual([]);
  };
}

export async function assertNoBrokenImages(page: Page, contextLabel = 'screen'): Promise<void> {
  const broken = await page.evaluate(() => {
    const imgs = Array.from(document.querySelectorAll('img'));
    const bad: Array<{ src: string; alt: string }> = [];
    for (const img of imgs) {
      const style = window.getComputedStyle(img);
      if (style.display === 'none' || style.visibility === 'hidden') continue;
      if (!img.complete || img.naturalWidth <= 0) {
        bad.push({ src: img.currentSrc || img.src, alt: img.alt });
      }
    }
    return bad;
  });

  expect(broken, `Broken image(s) found on ${contextLabel}: ${JSON.stringify(broken)}`).toEqual([]);
}

export async function assertNoAdBannersOrInterstitials(
  page: Page,
  contextLabel = 'screen',
): Promise<void> {
  const adElements = await page.evaluate(() => {
    const selectors = [
      '[data-ad-banner]',
      '.ad-banner',
      '.interstitial-ad',
      '.admob-banner',
      'iframe[src*="doubleclick"]',
      'iframe[src*="googlesyndication"]',
      'iframe[src*="adservice"]',
    ];
    const found: string[] = [];
    for (const sel of selectors) {
      if (document.querySelector(sel)) {
        found.push(sel);
      }
    }
    return found;
  });

  expect(
    adElements,
    `Forbidden banner/interstitial ad element(s) detected on ${contextLabel}: ${JSON.stringify(adElements)}`,
  ).toEqual([]);
}
