import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, ElementRef, OnDestroy, inject, isDevMode, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { GardenControlsComponent } from './components/garden-controls.component';
import { RoseGardenSceneComponent } from './components/rose-garden-scene.component';
import type { GardenHotspotSelection } from './scene/garden-interactions';

interface LetterFragment {
  readonly text: string;
  readonly weight: 'plain' | 'strong' | 'em';
}
interface LetterParagraph {
  readonly segments: readonly LetterFragment[];
}

/** Small, intentionally restricted Markdown renderer: plain-text fragments; never inject untrusted markup. */
export function parseOctoberLetter(markdown: string): readonly LetterParagraph[] {
  return markdown.trim().replace(/\r\n/g, '\n').split(/\n\s*\n/).map((paragraph) => ({
    segments: paragraph.trim().split(/(\*\*[^*\n]+\*\*|\*[^*\n]+\*)/g).filter(Boolean).map((segment) => {
      if (segment.startsWith('**') && segment.endsWith('**')) {
        return { text: segment.slice(2, -2), weight: 'strong' as const };
      }
      if (segment.startsWith('*') && segment.endsWith('*')) {
        return { text: segment.slice(1, -1), weight: 'em' as const };
      }
      return { text: segment, weight: 'plain' as const };
    })
  }));
}

@Component({
  standalone: true,
  imports: [RouterLink, GardenControlsComponent, RoseGardenSceneComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="october-page" [class.is-garden]="entered()" [attr.aria-labelledby]="entered() ? null : 'october-page-title'" [attr.aria-label]="entered() ? 'Khu vườn tặng Quỳnh ngày 20 tháng 10' : null">
      <audio #gardenAudio preload="none" loop hidden aria-hidden="true" tabindex="-1" data-testid="garden-audio"
        (play)="onGardenAudioPlay()" (playing)="onGardenAudioPlaying()" (pause)="onGardenAudioPause()" (error)="onGardenAudioError()">
        <source [src]="musicUrl" type='audio/mp4; codecs="mp4a.40.2"'>
        <source [src]="musicFallbackUrl" type="audio/mpeg">
      </audio>
      @if (!entered() || letterVisible()) {
        <section class="letter-landing" [class.is-overlay]="entered()" aria-label="Bức thư 20 tháng 10">
          <div class="letter-atmosphere" aria-hidden="true"><span>✺</span><span>✦</span><span>❀</span></div>
          <div class="letter-sash"><span>H ♡ Q</span><span>20 · 10 · 2026</span></div>
          @if (entered()) { <button class="close-letter" type="button" (click)="closeLetter()" aria-label="Đóng thư và trở lại khu vườn">Đóng thư ×</button> }
          <div class="letter-wrap">
            <div class="letter-head">
              <div class="envelope-mark" aria-hidden="true">✉ <span>♡</span></div>
              <p class="letter-overline">Một lá thư gửi từ Việt Nam sang Nhật Bản</p>
              <h1 id="october-page-title">Gửi vợ yêu<br><em>giữa mùa thương nhớ.</em></h1>
              <p class="letter-intro">Có những điều dù viết bao nhiêu lần vẫn chưa đủ. Hôm nay, anh gửi vào từng dòng chữ một chút nắng quê nhà và tất cả thương yêu dành cho em.</p>
              <div class="tiny-divider" aria-hidden="true">✦ &nbsp; ♡ &nbsp; ✦</div>
            </div>
            <article class="love-letter" aria-label="Toàn văn bức thư của Hùng gửi Quỳnh" data-testid="october-letter">
              @if (letterLoading()) {
                <p role="status">Đang mở lá thư của chồng…</p>
              } @else if (letterError()) {
                <p role="alert">Chưa mở được nội dung thư. Có thể kết nối đang gián đoạn.</p>
                <button class="soft-button" type="button" (click)="loadLetter()">Thử mở thư lại</button>
              } @else {
                @for (paragraph of paragraphs(); track $index; let first = $first) {
                  <p [class.opening-paragraph]="first">
                    @for (segment of paragraph.segments; track $index) {
                      @switch (segment.weight) {
                        @case ('strong') { <strong>{{ segment.text }}</strong> }
                        @case ('em') { <em>{{ segment.text }}</em> }
                        @default { {{ segment.text }} }
                      }
                    }
                  </p>
                }
              }
            </article>
            <div class="letter-end">
              <span class="signature">Hùng, người luôn hướng về Quỳnh ♡</span>
              <p>Một lời thương, một khung trời, một miền quê chờ hai đứa trở về.</p>
              @if (!entered()) {
                <button class="primary-button" type="button" [disabled]="letterLoading() || letterError()" (click)="enterGarden()" data-testid="enter-garden">
                  Xem khu vườn của chúng ta <span aria-hidden="true">↗</span>
                </button>
                <p class="music-note">Nhạc khu vườn sẽ bắt đầu khi em bước vào. Em có thể tắt bất cứ lúc nào.</p>
              } @else {
                <button class="primary-button" type="button" (click)="closeLetter()">Trở về khu vườn <span aria-hidden="true">↗</span></button>
              }
            </div>
          </div>
          @if (!entered()) { <a class="letter-back" routerLink="/events">← Về trang sự kiện</a> }
        </section>
      }

      @if (entered()) {
        <section class="garden-experience" aria-labelledby="garden-title" data-testid="october-garden">
          <header class="garden-topbar">
            <a class="garden-identity" routerLink="/events" aria-label="Rời khu vườn và về trang sự kiện">
              <span>H ♡ Q</span><small>20 · 10 · 2026</small>
            </a>
            <div class="garden-actions">
              <button type="button" (click)="openLetter()">✉ <span>Mở lại thư</span></button>
              <button type="button" (click)="toggleMotion()" [attr.aria-pressed]="motionOff()">{{ motionOff() ? 'Bật chuyển động' : 'Tạm dừng chuyển động' }}</button>
            </div>
          </header>

          <div class="garden-heading">
            <div><span class="garden-eyebrow">Một món quà nhỏ gửi sang Nhật Bản</span><h1 id="garden-title">Khu vườn của chúng mình</h1></div>
            <p>Chạm vào những điều thân thương, hoặc xoay mô hình để ngắm trọn vẹn vườn nhà.</p>
          </div>

          <div class="garden-scene-wrap" [class.is-fallback]="sceneFallback()">
            <app-rose-garden-scene #gardenScene data-testid="garden-scene"
              [paused]="letterVisible()" [reducedMotion]="motionOff()"
              (hotspot)="onSceneHotspot($event)" (readyEvent)="sceneReady.set(true)" (fallbackEvent)="sceneFallback.set(true)">
            </app-rose-garden-scene>
            @if (sceneReady() && !sceneFallback()) {
              <div class="scene-caption" aria-hidden="true"><span>CHIỀU HÈ · VƯỜN NHÀ</span><span>⌖ Xoay và khám phá</span></div>
            }
          </div>

          <app-garden-controls #gardenControls [musicActive]="musicActive()" [musicPending]="musicPending()"
            [musicError]="musicError()" [musicErrorMessage]="musicErrorMessage()" [nightMode]="nightMode()"
            (resetView)="resetGardenView()" (overview)="showGardenOverview()"
            (musicToggle)="toggleMusic()" (lanternToggle)="toggleLantern()" (openLetter)="openLetter()">
          </app-garden-controls>
          <footer class="garden-footer"><span>Tuổi trẻ là gió và nắng. Còn thương em là một đời.</span><span>H ♡ Q · 20.10.2026</span></footer>
        </section>
      }
    </main>
  `,
  styleUrl: './october-20.page.scss'
})
export class October20Page implements OnDestroy {
  private readonly document = inject(DOCUMENT);
  private readonly abortController = new AbortController();
  protected readonly entered = signal(false);
  protected readonly letterVisible = signal(false);
  protected readonly letterLoading = signal(true);
  protected readonly letterError = signal(false);
  protected readonly paragraphs = signal<readonly LetterParagraph[]>([]);
  protected readonly motionOff = signal(this.document.defaultView?.matchMedia('(prefers-reduced-motion: reduce)').matches ?? false);
  protected readonly musicActive = signal(false);
  protected readonly musicPending = signal(false);
  protected readonly musicError = signal(false);
  protected readonly musicErrorMessage = signal('');
  protected readonly musicUrl = new URL('mp3/Music_20_10.m4a', this.document.baseURI).toString();
  protected readonly musicFallbackUrl = new URL('mp3/Music_20_10.mp3', this.document.baseURI).toString();
  protected readonly sceneReady = signal(false);
  protected readonly sceneFallback = signal(false);
  protected readonly nightMode = signal(false);
  private readonly gardenScene = viewChild<RoseGardenSceneComponent>('gardenScene');
  private readonly gardenControls = viewChild<GardenControlsComponent>('gardenControls');
  private readonly gardenAudio = viewChild<ElementRef<HTMLAudioElement>>('gardenAudio');
  private focusReturnTarget: HTMLElement | null = null;
  private playbackRequest = 0;

  constructor() {
    void this.loadLetter();
  }

  ngOnDestroy(): void {
    this.abortController.abort();
    this.stopAndReleaseMusic();
    this.musicActive.set(false);
  }

  protected async loadLetter(): Promise<void> {
    this.letterLoading.set(true);
    this.letterError.set(false);
    try {
      const url = new URL('content/october-20-letter.md', this.document.baseURI);
      const response = await fetch(url, { signal: this.abortController.signal });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const markdown = await response.text();
      if (!markdown.includes('Gửi người vợ yêu dấu của anh!') || !markdown.includes('Mãi là chồng của vợ.')) throw new Error('Thư không đầy đủ');
      this.paragraphs.set(parseOctoberLetter(markdown));
    } catch (error) {
      if (!this.abortController.signal.aborted) this.letterError.set(true);
    } finally {
      if (!this.abortController.signal.aborted) this.letterLoading.set(false);
    }
  }

  protected enterGarden(): void {
    if (this.letterLoading() || this.letterError()) return;
    this.letterVisible.set(false);
    this.entered.set(true);
    this.playGardenMusic();
    this.document.defaultView?.scrollTo({ top: 0, behavior: 'auto' });
    this.focusAfterRender('.garden-canvas');
  }

  protected openLetter(): void {
    this.focusReturnTarget = this.document.activeElement instanceof HTMLElement ? this.document.activeElement : null;
    this.letterVisible.set(true);
    this.focusAfterRender('.close-letter');
  }

  protected closeLetter(): void {
    this.letterVisible.set(false);
    this.focusAfterRender(null, this.focusReturnTarget);
    this.focusReturnTarget = null;
  }

  protected toggleMotion(): void {
    this.motionOff.update((off) => !off);
  }

  protected onSceneHotspot(selection: GardenHotspotSelection): void {
    this.gardenControls()?.activateHotspot(selection.id);
  }

  protected resetGardenView(): void { this.gardenScene()?.resetView(); }

  protected showGardenOverview(): void { this.gardenScene()?.showOverview(); }

  protected toggleLantern(): void {
    const night = this.gardenScene()?.toggleLantern();
    if (night !== undefined) this.nightMode.set(night);
  }

  protected toggleMusic(): void {
    if (this.musicActive()) {
      this.playbackRequest++;
      this.gardenAudio()?.nativeElement.pause();
      this.musicActive.set(false);
      this.musicPending.set(false);
      this.musicError.set(false);
      this.musicErrorMessage.set('');
      return;
    }
    this.playGardenMusic();
  }

  protected onGardenAudioPlay(): void {
    this.musicPending.set(true);
  }

  protected onGardenAudioPlaying(): void {
    this.musicPending.set(false);
    this.musicActive.set(true);
    this.musicError.set(false);
    this.musicErrorMessage.set('');
  }

  protected onGardenAudioPause(): void {
    this.musicPending.set(false);
    this.musicActive.set(false);
  }

  protected onGardenAudioError(): void {
    const player = this.gardenAudio()?.nativeElement;
    this.reportMusicFailure(undefined, 'media-error', player);
  }

  private playGardenMusic(): void {
    const player = this.gardenAudio()?.nativeElement;
    if (!player) {
      this.reportMusicFailure(new Error('Audio element is unavailable'), 'missing-element');
      return;
    }

    this.musicError.set(false);
    this.musicErrorMessage.set('');
    this.musicPending.set(true);
    this.musicActive.set(false);
    const request = ++this.playbackRequest;
    try {
      const playback = player.play();
      void Promise.resolve(playback).then(() => {
        if (request !== this.playbackRequest) return;
        if (!player.paused) this.onGardenAudioPlaying();
      }).catch((error: unknown) => {
        if (request !== this.playbackRequest) return;
        this.reportMusicFailure(error, 'play-rejected', player);
      });
    } catch (error) {
      if (request === this.playbackRequest) this.reportMusicFailure(error, 'play-threw', player);
    }
  }

  private reportMusicFailure(error: unknown, source: string, player = this.gardenAudio()?.nativeElement): void {
    this.musicPending.set(false);
    this.musicActive.set(false);
    this.musicError.set(true);

    const failure = error instanceof Error ? error : null;
    const mediaError = player?.error;
    const errorName = failure?.name || (mediaError ? `MediaError${mediaError.code}` : 'UnknownError');
    this.musicErrorMessage.set(this.getMusicErrorMessage(errorName, mediaError?.code ?? 0));

    if (isDevMode()) {
      console.warn('[October 20 music] Playback failed', JSON.stringify({
        source,
        errorName,
        errorMessage: failure?.message ?? mediaError?.message ?? '',
        mediaErrorCode: mediaError?.code ?? 0,
        mediaErrorMessage: mediaError?.message ?? '',
        currentSrc: player?.currentSrc ?? '',
        readyState: player?.readyState ?? 0,
        networkState: player?.networkState ?? 0
      }));
    }
  }

  private getMusicErrorMessage(errorName: string, mediaErrorCode: number): string {
    if (errorName === 'NotAllowedError') return 'Trình duyệt đã chặn phát nhạc. Hãy bấm “Bật nhạc” để thử lại.';
    if (errorName === 'NotSupportedError' || mediaErrorCode === 4) return 'Trình duyệt không đọc được tệp nhạc này.';
    if (mediaErrorCode === 2) return 'Chưa tải được tệp nhạc. Hãy kiểm tra kết nối rồi thử lại.';
    if (mediaErrorCode === 3) return 'Tệp nhạc không giải mã được trên trình duyệt này.';
    if (errorName === 'AbortError') return 'Việc tải nhạc đã bị ngắt. Hãy bấm “Bật nhạc” để thử lại.';
    return 'Nhạc chưa phát được. Hãy bấm “Bật nhạc” để thử lại.';
  }

  private stopAndReleaseMusic(): void {
    this.playbackRequest++;
    this.musicPending.set(false);
    const player = this.gardenAudio()?.nativeElement;
    if (!player) return;
    player.pause();
    player.removeAttribute('src');
    player.querySelectorAll('source').forEach((source) => source.removeAttribute('src'));
    player.load();
  }

  private focusAfterRender(selector: string | null, target?: HTMLElement | null): void {
    this.document.defaultView?.setTimeout(() => {
      const next = target ?? (selector ? this.document.querySelector<HTMLElement>(selector) : null);
      next?.focus();
    }, 0);
  }
}
