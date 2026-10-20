# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: our-home.spec.ts >> welcome darkens the entrance and the greeting wakes the house before entry
- Location: e2e/our-home.spec.ts:84:5

# Error details

```
Error: expect(locator).toHaveClass(expected) failed

Locator: locator('.scene-stage')
Expected pattern: /is-welcome/
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toHaveClass" with timeout 5000ms
  - waiting for locator('.scene-stage')

```

```yaml
- link "Đi tới nội dung chính":
  - /url: "#main-content"
- banner:
  - link "Về khu vực lựa chọn của Hùng và Quỳnh":
    - /url: /events
    - text: Our story
  - navigation "Điều hướng món quà":
    - link "Lựa chọn":
      - /url: /events
    - link "Kỷ niệm":
      - /url: /timeline
    - link "Xem lại":
      - /url: /birthday
    - link "Mở lời nhắn bí mật":
      - /url: /?openMissYouGate=1
- main:
  - main "Ngôi nhà nhỏ của chúng mình.":
    - paragraph: H ♡ Q · Our Little Home
    - heading "Ngôi nhà nhỏ của chúng mình." [level=1]:
      - text: Ngôi nhà nhỏ
      - emphasis: của chúng mình.
    - paragraph: H ♡ Q · Có một nơi đang chờ em về.
    - region "Cửa nhà":
      - group "Chế độ xem ngôi nhà":
        - button "Phòng này" [pressed]
        - button "Toàn nhà"
        - button "Ngoài nhà"
      - button "Đưa phòng về góc ảnh gốc": ↺
      - button "Xoay ngôi nhà sang trái 45 độ": ↶
      - button "Xoay ngôi nhà sang phải 45 độ": ↷
    - navigation "Tương tác trong Cửa nhà":
      - button "Mở cửa vào phòng khách": Cửa
      - button "Đọc tấm biển trước nhà": Biển nhà
      - button "Mở hộp thư ngoài cửa": Hộp thư
    - region "Có một nơi đang chờ em về.":
      - paragraph: Một căn nhà nhỏ, luôn để đèn chờ em.
      - heading "Có một nơi đang chờ em về." [level=2]
      - paragraph: Chạm vào những món đồ trong nhà để xem lời nhắn, ảnh kỷ niệm và những góc nhỏ dành cho em.
      - button "Mở cánh cửa của chúng mình"
      - button "Bỏ qua lời chào"
    - paragraph: Cửa nhà
    - navigation "Các không gian trong nhà":
      - button "⌂ Cửa nhà"
      - button "P Phòng khách"
      - button "C Căn bếp"
      - button "G Góc học tập"
      - button "P Phòng ngủ"
      - button "B Ban công"
    - region "Điều khiển căn nhà":
      - button "Mở hộp quà"
      - button "Tắt chuyển động"
      - button "Xem từ đầu"
      - text: 0/6 góc đã ghé 0/5 dấu ấn 0/5 lá thư đã mở
    - region "Những dấu ấn đã nhặt": Ký ức Quan tâm Cố gắng Lá thư Ánh trăng
    - paragraph: Em có thể đi tới bất kỳ căn phòng nào và mở món quà bất cứ lúc nào.
    - link "Về các lựa chọn":
      - /url: /events
```

# Test source

```ts
  1   | import { expect, test } from '@playwright/test';
  2   | import sharp from 'sharp';
  3   | 
  4   | async function changedPixelRatio(before: Buffer, after: Buffer): Promise<number> {
  5   |   const first = await sharp(before).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  6   |   const second = await sharp(after).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  7   |   if (first.info.width !== second.info.width || first.info.height !== second.info.height) return 1;
  8   |   let changed = 0;
  9   |   for (let index = 0; index < first.data.length; index += first.info.channels) {
  10  |     const difference = Math.abs(first.data[index] - second.data[index])
  11  |       + Math.abs(first.data[index + 1] - second.data[index + 1])
  12  |       + Math.abs(first.data[index + 2] - second.data[index + 2]);
  13  |     if (difference > 24) changed += 1;
  14  |   }
  15  |   return changed / (first.info.width * first.info.height);
  16  | }
  17  | 
  18  | async function expectNoHorizontalOverflow(page: import('@playwright/test').Page): Promise<void> {
  19  |   await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  20  | }
  21  | 
  22  | async function expectSceneReady(page: import('@playwright/test').Page): Promise<string> {
  23  |   const stage = page.locator('.scene-stage');
  24  |   await expect.poll(() => stage.getAttribute('data-render-status')).toMatch(/ready|fallback/);
  25  |   const status = await stage.getAttribute('data-render-status') ?? 'fallback';
  26  |   if (status === 'fallback') {
  27  |     await expect.poll(() => page.locator('.room-art').evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true);
  28  |   }
  29  |   return status;
  30  | }
  31  | 
  32  | test('direct route opens the house and every room remains freely accessible', async ({ page }) => {
  33  |   await page.goto('/our-home');
  34  |   await expect(page.getByRole('heading', { name: /Ngôi nhà nhỏ/i })).toBeVisible();
  35  |   await expect(page.locator('.welcome-card')).toBeVisible();
  36  |   await expect.poll(() => page.locator('.scene-stage').evaluate((stage) => {
  37  |     const bounds = stage.getBoundingClientRect();
  38  |     return bounds.top < window.innerHeight && bounds.bottom > 0;
  39  |   })).toBe(true);
  40  |   await expect(page.getByRole('button', { name: /Mở cánh cửa của chúng mình/i })).toBeVisible();
  41  |   await page.getByRole('button', { name: 'Bỏ qua lời chào' }).click();
  42  |   await expect(page.locator('.scene-stage')).toHaveAttribute('data-room-id', 'living');
  43  |   const initialStatus = await expectSceneReady(page);
  44  |   await expect(page.locator('.scene-interactions .interaction-button')).toHaveCount(3);
  45  |   const worldId = await page.locator('.scene-stage').getAttribute('data-house-instance-id');
  46  |   expect(worldId).toBeTruthy();
  47  |   if (initialStatus === 'ready') {
  48  |     const initialView = await page.locator('.scene-stage').getAttribute('data-view-degrees');
  49  |     await page.getByRole('button', { name: 'Xoay ngôi nhà sang phải 45 độ' }).click();
  50  |     await expect.poll(() => page.locator('.scene-stage').getAttribute('data-view-degrees')).not.toBe(initialView);
  51  |     await page.getByRole('button', { name: 'Đưa phòng về góc ảnh gốc' }).click();
  52  |   }
  53  | 
  54  |   for (const [id, title] of [
  55  |     ['entrance', 'Cửa nhà'], ['living', 'Phòng khách'], ['kitchen', 'Căn bếp'],
  56  |     ['study', 'Góc học tập'], ['bedroom', 'Phòng ngủ'], ['balcony', 'Ban công']
  57  |   ]) {
  58  |     await page.locator(`[data-room-nav="${id}"]`).click();
  59  |     await expect(page.locator('.scene-stage')).toHaveAttribute('data-room-id', id);
  60  |     const status = await expectSceneReady(page);
  61  |     await expect(page.locator('.scene-interactions .interaction-button')).toHaveCount(3);
  62  |     if (status === 'ready') {
  63  |       await expect(page.locator('.house-canvas')).toHaveAttribute('data-world-model', 'connected-house');
  64  |       await expect(page.locator('.scene-stage')).toHaveAttribute('data-house-instance-id', worldId!);
  65  |     }
  66  |     else await expect(page.locator('.room-art')).toHaveAttribute('data-room-art', id);
  67  |     await expect(page.getByText(new RegExp(title, 'i')).first()).toBeVisible();
  68  | 
  69  |     if (id === 'kitchen') {
  70  |       await page.locator('[data-hotspot-id="tea"]').click();
  71  |       await expect(page.locator('.reveal-art--tea')).toBeVisible();
  72  |       await expect(page.locator('.tea-steam').first()).toHaveCSS('animation-name', /tea-steam-rise$/);
  73  |       await page.keyboard.press('Escape');
  74  |     }
  75  |     if (id === 'bedroom') {
  76  |       await page.locator('[data-hotspot-id="pillow"]').click();
  77  |       await expect(page.locator('.pillow-cushion')).toHaveCSS('animation-name', /pillow-hug$/);
  78  |       await expect(page.locator('.pillow-heart')).toHaveCSS('animation-name', /pillow-heart-pop$/);
  79  |       await page.keyboard.press('Escape');
  80  |     }
  81  |   }
  82  | });
  83  | 
  84  | test('welcome darkens the entrance and the greeting wakes the house before entry', async ({ page }, testInfo) => {
  85  |   await page.goto('/our-home');
  86  |   const scene = page.locator('.scene-stage');
  87  |   const wash = page.locator('.scene-wash');
> 88  |   await expect(scene).toHaveClass(/is-welcome/);
      |                       ^ Error: expect(locator).toHaveClass(expected) failed
  89  |   await expect.poll(() => wash.evaluate((element) => getComputedStyle(element, '::after').opacity)).toBe('0.66');
  90  |   const openDoor = page.getByRole('button', { name: 'Mở cánh cửa của chúng mình' });
  91  |   if (testInfo.project.name === 'mobile') await openDoor.tap();
  92  |   else {
  93  |     await openDoor.focus();
  94  |     await page.keyboard.press('Enter');
  95  |   }
  96  |   await expect(page.getByText('Vợ iu về nhà rồi! 🏡❤️')).toBeVisible();
  97  |   await expect(scene).toHaveClass(/is-waking/);
  98  |   await expect.poll(() => wash.evaluate((element) => getComputedStyle(element, '::after').animationName)).toMatch(/entrance-wake/);
  99  |   const enterHome = page.getByRole('button', { name: 'Vào nhà của chúng mình' });
  100 |   if (testInfo.project.name === 'mobile') await enterHome.tap();
  101 |   else {
  102 |     await enterHome.focus();
  103 |     await page.keyboard.press('Enter');
  104 |   }
  105 |   await expect(scene).toHaveAttribute('data-room-id', 'living');
  106 | 
  107 |   await page.goto('/events');
  108 |   await page.evaluate(() => localStorage.removeItem('hq:our-home:progress:v1'));
  109 |   await page.emulateMedia({ reducedMotion: 'reduce' });
  110 |   await page.goto('/our-home');
  111 |   await page.getByRole('button', { name: 'Mở cánh cửa của chúng mình' }).click();
  112 |   await expect.poll(() => wash.evaluate((element) => getComputedStyle(element, '::after').animationName)).toBe('none');
  113 |   await expect.poll(() => wash.evaluate((element) => getComputedStyle(element, '::after').opacity)).toBe('0');
  114 | });
  115 | 
  116 | test('mobile users can change house views, turn the room and still use its object actions', async ({ page }, testInfo) => {
  117 |   test.skip(testInfo.project.name !== 'mobile', 'Runs in the mobile project.');
  118 |   await page.setViewportSize({ width: 390, height: 844 });
  119 |   await page.goto('/our-home');
  120 |   await page.getByRole('button', { name: 'Bỏ qua lời chào' }).click();
  121 |   const stage = page.locator('.scene-stage');
  122 |   await expectSceneReady(page);
  123 |   await page.getByRole('button', { name: 'Toàn nhà' }).click({ noWaitAfter: true });
  124 |   await expect(stage).toHaveAttribute('data-view-mode', 'overview');
  125 |   const minimap = page.locator('[data-house-minimap]');
  126 |   await expect(minimap).toBeVisible();
  127 |   await expectNoHorizontalOverflow(page);
  128 |   const worldId = await stage.getAttribute('data-house-instance-id');
  129 |   await minimap.locator('[data-minimap-room="bedroom"]').tap();
  130 |   await expect(stage).toHaveAttribute('data-focus-room', 'bedroom');
  131 |   await expect(stage).toHaveAttribute('data-house-instance-id', worldId!);
  132 |   await page.getByRole('button', { name: 'Toàn nhà' }).tap({ noWaitAfter: true });
  133 |   await expect(stage).toHaveAttribute('data-view-mode', 'overview');
  134 |   await page.getByRole('button', { name: 'Ngoài nhà' }).click({ noWaitAfter: true });
  135 |   await expect(stage).toHaveAttribute('data-view-mode', 'exterior');
  136 |   await page.getByRole('button', { name: 'Phòng này' }).click({ noWaitAfter: true });
  137 |   await expect(stage).toHaveAttribute('data-view-mode', 'focus');
  138 |   await page.locator('[data-room-nav="kitchen"]').tap();
  139 |   const status = await expectSceneReady(page);
  140 |   if (status === 'ready') {
  141 |     const initialView = await page.locator('.scene-stage').getAttribute('data-view-degrees');
  142 |     await page.getByRole('button', { name: 'Xoay ngôi nhà sang trái 45 độ' }).tap();
  143 |     await expect.poll(() => page.locator('.scene-stage').getAttribute('data-view-degrees')).not.toBe(initialView);
  144 |   }
  145 |   await page.locator('[data-hotspot-id="tea"]').tap();
  146 |   await expect(page.locator('.reveal-art--tea')).toBeVisible();
  147 |   await expect(page.locator('.scene-stage')).toHaveAttribute('data-room-id', 'kitchen');
  148 | });
  149 | 
  150 | test('one connected house persists while focus, overview and exterior cameras change', async ({ page }, testInfo) => {
  151 |   test.skip(testInfo.project.name !== 'desktop', 'The mobile view controls are covered before room navigation.');
  152 |   test.setTimeout(60_000);
  153 |   await page.setViewportSize({ width: 1366, height: 1000 });
  154 |   await page.emulateMedia({ reducedMotion: 'reduce' });
  155 |   await page.goto('/our-home');
  156 |   await page.getByRole('button', { name: 'Bỏ qua lời chào' }).click();
  157 |   await expectSceneReady(page);
  158 |   const stage = page.locator('.scene-stage');
  159 |   const worldId = await stage.getAttribute('data-house-instance-id');
  160 |   expect(worldId).toBeTruthy();
  161 | 
  162 |   for (const roomId of ['kitchen', 'bedroom', 'balcony', 'study', 'living']) {
  163 |     await page.locator(`[data-room-nav="${roomId}"]`).click();
  164 |     await expect(stage).toHaveAttribute('data-focus-room', roomId);
  165 |     await expect(stage).toHaveAttribute('data-house-instance-id', worldId!);
  166 |   }
  167 | 
  168 |   // Room navigation scrolls toward the lower page; return to the scene controls below the sticky masthead.
  169 |   await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  170 |   await page.getByRole('button', { name: 'Toàn nhà' }).click({ noWaitAfter: true });
  171 |   await expect(stage).toHaveAttribute('data-view-mode', 'overview');
  172 |   const startingDegrees = Number(await stage.getAttribute('data-view-degrees'));
  173 |   const rotateRight = page.getByRole('button', { name: 'Xoay ngôi nhà sang phải 45 độ' });
  174 |   for (let turn = 0; turn < 8; turn += 1) await rotateRight.click({ noWaitAfter: true });
  175 |   const completedDegrees = Number(await stage.getAttribute('data-view-degrees'));
  176 |   const wraparoundDistance = Math.min(Math.abs(completedDegrees - startingDegrees), 360 - Math.abs(completedDegrees - startingDegrees));
  177 |   expect(wraparoundDistance).toBeLessThanOrEqual(1);
  178 |   await page.getByRole('button', { name: 'Ngoài nhà' }).click({ noWaitAfter: true });
  179 |   await expect(stage).toHaveAttribute('data-view-mode', 'exterior');
  180 |   await page.getByRole('button', { name: 'Phòng này' }).click({ noWaitAfter: true });
  181 |   await expect(stage).toHaveAttribute('data-view-mode', 'focus');
  182 |   await expect(stage).toHaveAttribute('data-house-instance-id', worldId!);
  183 | });
  184 | 
  185 | test('reference and focus presets redraw portal visibility even when the camera pose is unchanged', async ({ page }, testInfo) => {
  186 |   test.skip(testInfo.project.name !== 'desktop', 'Canvas visibility comparison runs in the desktop project.');
  187 |   await page.setViewportSize({ width: 1200, height: 1000 });
  188 |   await page.emulateMedia({ reducedMotion: 'reduce' });
```