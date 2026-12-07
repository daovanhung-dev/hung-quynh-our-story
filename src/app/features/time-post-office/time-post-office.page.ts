import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, ViewChild, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TimePostOfficeFallbackSceneComponent } from './time-post-office-fallback-scene.component';
import { TimePostOfficeGameComponent } from './time-post-office-game.component';
import { TimePostOfficePhotoGalleryComponent } from './time-post-office-photo-gallery.component';
import { TimePostOfficeSceneComponent } from './time-post-office-scene.component';
import {
  parseTimePostOfficeLetter,
  TIME_POST_OFFICE_LETTER_URL,
  TIME_POST_OFFICE_MUSIC_URL,
  TIME_POST_OFFICE_NUMBER_LABEL,
  TIME_POST_OFFICE_OPENING_DURATION_MS,
  TIME_POST_OFFICE_HANDOFF_DURATION_MS,
  TIME_POST_OFFICE_RECIPIENT,
  TIME_POST_OFFICE_SENDER,
  TIME_POST_OFFICE_SPOKEN_LINE,
  TIME_POST_OFFICE_SUBTITLE,
  TIME_POST_OFFICE_VOICE_DURATION_SECONDS,
  TIME_POST_OFFICE_VOICE_URL,
  TIME_POST_OFFICE_WARP_DURATION_MS,
  type TimePostOfficeExperiencePhase,
  type TimePostOfficeLetter
} from './time-post-office.content';

@Component({
  standalone: true,
  imports: [RouterLink, TimePostOfficeSceneComponent, TimePostOfficeFallbackSceneComponent, TimePostOfficeGameComponent, TimePostOfficePhotoGalleryComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="post-office-page">
      <div class="post-office-shell" [attr.aria-hidden]="immersive() ? 'true' : null" [inert]="immersive()">
        <a class="back-link" routerLink="/events">← <span>Về Our-Story</span></a>

        <header class="post-office-heading">
          <p class="eyebrow">OUR-STORY · TIME POST OFFICE</p>
          <h1>Bưu điện<br><em>xuyên thời gian</em></h1>
          <p class="intro">Có những tâm tư, chồng muốn gửi lại cho vợ qua năm tháng.</p>
        </header>

        <section class="dispatch" aria-labelledby="dispatch-heading">
          <div class="dispatch-heading">
            <span class="dispatch-heading__ornament" aria-hidden="true">✦</span>
            <h2 id="dispatch-heading">Thư đang chờ em</h2>
            <p>Một lá thư được gửi từ nơi sâu thẳm trong lòng chồng.</p>
          </div>

          @if (letterLoading()) {
            <p class="load-status" role="status">Đang tìm thư trong bưu điện…</p>
          } @else if (letterError()) {
            <div class="load-error" role="alert">
              <p>Chưa tải được bức thư. Em có thể thử lại nhé.</p>
              <button class="secondary-action" type="button" (click)="loadLetter()">Thử tải lại</button>
            </div>
          } @else if (letter(); as loadedLetter) {
            <ol class="letter-list" aria-label="Danh sách thư">
              <li>
                <button #letterCard class="letter-card" type="button" (click)="beginExperience()">
                  <span class="letter-card__envelope" aria-hidden="true">
                    <span class="letter-card__envelope-flap"></span>
                    <span class="letter-card__wax">H<span>Q</span></span>
                  </span>
                  <span class="letter-card__body">
                    <span class="letter-card__meta">
                      <span>{{ numberLabel }}</span>
                      <time [attr.datetime]="loadedLetter.writtenDateIso">{{ loadedLetter.writtenDateLabel }}</time>
                    </span>
                    <span class="letter-card__title">{{ loadedLetter.title }}</span>
                    <span class="letter-card__to">Từ {{ sender }} <span aria-hidden="true">→</span> {{ recipient }}</span>
                    <span class="letter-card__open">Bước vào ký ức <span aria-hidden="true">↗</span></span>
                  </span>
                  <span class="letter-card__corner" aria-hidden="true">01</span>
                </button>
              </li>
            </ol>
            <p class="post-office-note">Ngày viết thư được giữ nguyên theo lịch Việt Nam.</p>
          }
        </section>
        <p class="sr-only" aria-live="polite" aria-atomic="true">{{ announcement() }}</p>
      </div>

      @if (immersive()) {
        <section class="experience" [attr.data-phase]="phase()" role="dialog" aria-modal="true" aria-label="Bước vào tâm trí của chồng" tabindex="-1">
          @if (gameMounted()) {
            <app-time-post-office-game #gameFrame [inactive]="phase() !== 'game'"
              (gameComplete)="onGameComplete()" (readLetterNow)="onReadLetterNow()" (unavailable)="onGameUnavailable()"
              (ready)="onGameReady()" (preloadStage)="onGamePreloadStage($event)" />
          }

          @if (!gameStarted() && !gameUnavailable()) {
            @if (!sceneFallback()) {
              <app-time-post-office-scene
                [phase]="phase()"
                [reducedMotion]="reducedMotion()"
                [zoomProgress]="zoomProgress()"
                (sceneReady)="onSceneReady()"
                (sceneUnavailable)="onSceneUnavailable()"
                (zoomProgressChange)="setZoomProgress($event)"
                (zoomComplete)="completeZoom()" />
            } @else {
              <app-time-post-office-fallback-scene [phase]="phase()" [approach]="0" [zoomProgress]="zoomProgress()"
                (zoomProgressChange)="setZoomProgress($event)" (zoomComplete)="completeZoom()" />
            }
          }

          @if (phase() === 'gameFallback') {
            <section class="game-fallback" aria-labelledby="game-fallback-title" role="status">
              <p class="eyebrow">MỘT CÁNH CỬA KHÁC</p>
              <h2 id="game-fallback-title">Màn chơi 3D chưa thể mở</h2>
              <p>Trình duyệt hoặc thiết bị này chưa sẵn sàng cho hành trình WebGL2. Lá thư vẫn đang chờ em ở đây.</p>
              <button class="game-fallback-action" type="button" (click)="openFallbackLetter()">Mở bức thư <span aria-hidden="true">↗</span></button>
            </section>
          }

          @if (phase() !== 'void' && phase() !== 'warp') {
            <button class="experience-exit" type="button" (click)="exitExperience()" aria-label="Trở về danh sách thư">← <span>Danh sách thư</span></button>
          }

          @if (phase() === 'loading') {
            <div class="experience-loading" aria-live="polite">
              <span class="loading-orbit" aria-hidden="true"></span>
              <p>Đang mở cánh cửa ký ức…</p>
              <button class="experience-text-button" type="button" (click)="exitExperience()">Quay lại danh sách thư</button>
            </div>
          }

          @if (phase() === 'reveal') {
            <div class="voice-caption" aria-live="polite" aria-atomic="true">
              <span class="voice-caption__label">Một giọng nói xa xăm</span>
              <p>{{ subtitle }}</p>
              @if (voiceError()) {
                <button class="experience-text-button" type="button" (click)="retryNarration()">Chạm để nghe lời dẫn</button>
                <button class="experience-text-button" type="button" (click)="skipNarration()">Chuyển sang bước phóng gần</button>
              }
            </div>
          }

          @if (phase() === 'zoom' || phase() === 'gameLoading') {
            <div class="zoom-ui" aria-labelledby="zoom-heading">
              @if (phase() === 'zoom') {
                <p class="eyebrow">SAU LỜI DẪN</p>
                <h2 id="zoom-heading">Tiến gần hơn</h2>
                <p>Cuộn xuống hoặc kéo lên để tiến về phía bức thư. Em cũng có thể dùng thanh trượt.</p>
                <label class="zoom-slider-label" for="memory-zoom"><span>Khoảng cách đến bức thư</span><span>{{ zoomPercent() }}%</span></label>
                <input id="memory-zoom" class="zoom-slider" type="range" min="0" max="100" step="1"
                  [value]="zoomPercent()" (input)="onZoomInput($event)" aria-describedby="zoom-hint" />
                <p id="zoom-hint" class="zoom-hint">Lăn chuột xuống · Kéo lên · Chạm và kéo trên thanh trượt</p>
                <p class="dream-preload-status" role="status" aria-live="polite">
                  <span class="dream-preload-status__light" [class.is-ready]="gameReady()" aria-hidden="true"></span>
                  {{ gamePreloadMessage() }}
                </p>
              } @else {
                <p class="eyebrow">GIẤC MƠ ĐANG HIỆN RA</p>
                <h2 id="zoom-heading">{{ gameReady() ? 'Đang mở lối vào' : 'Hùng đang dệt giấc mơ' }}</h2>
                <p class="dream-preload-status" role="status" aria-live="polite">
                  <span class="dream-preload-status__light" [class.is-ready]="gameReady()" aria-hidden="true"></span>
                  {{ gamePreloadMessage() }}
                </p>
              }
            </div>
          }

          @if (phase() === 'game') {
            <button class="game-music-toggle" type="button" [attr.aria-pressed]="musicPlaying()" (click)="toggleBackgroundMusic()">
              <span aria-hidden="true">♫</span> {{ musicPlaying() ? 'Tắt nhạc nền' : 'Bật nhạc nền' }}
            </button>
          }

          @if (phase() === 'opening') {
            <div class="game-reward-reveal" role="status" aria-live="polite">
              <div class="reward-envelope" aria-hidden="true">
                <span class="reward-envelope__fold"></span>
                <span class="reward-envelope__flap"></span>
                <span class="reward-envelope__seal">H<span>Q</span></span>
              </div>
              <p class="eyebrow">HÀNH TRÌNH ĐÃ KHÉP LẠI</p>
              <p class="game-reward-reveal__copy">Một lá thư chồng gửi em đang chờ phía bên kia.</p>
            </div>
          }

          @if (phase() === 'handoff') {
            <div class="reader-handoff-curtain" aria-hidden="true"></div>
          }

          @if (phase() === 'reading' && letter(); as loadedLetter) {
            <div class="reader-backdrop">
              <article class="letter-reader" aria-labelledby="reader-title" tabindex="-1">
                <header class="reader-heading">
                  <p class="eyebrow">BỨC THƯ SỐ 1 · {{ loadedLetter.writtenDateLabel }}</p>
                  <button class="reader-close" type="button" (click)="closeReader()" aria-label="Khép thư và trở lại phong bì">×</button>
                  <h2 #readerTitle id="reader-title" tabindex="-1">{{ loadedLetter.title }}</h2>
                  <time class="letter-date" [attr.datetime]="loadedLetter.writtenDateIso">{{ loadedLetter.writtenDateText }}</time>
                </header>

                <div class="letter-copy">
                  @for (block of loadedLetter.blocks; track $index) {
                    @if (block.type === 'paragraph') {
                      <p class="letter-paragraph">
                        @for (segment of block.segments; track $index) {
                          @if (segment.style === 'bold') {
                            <strong>{{ segment.text }}</strong>
                          } @else if (segment.style === 'italic') {
                            <em>{{ segment.text }}</em>
                          } @else {
                            <span>{{ segment.text }}</span>
                          }
                        }
                      </p>
                    } @else {
                      <app-time-post-office-photo-gallery [images]="block.images" />
                    }
                  }
                </div>

                <footer class="letter-footer">
                  <div class="music-track">
                    <span class="music-mark" aria-hidden="true">♫</span>
                    <span><strong>Hãy Về Đây Bên Anh</strong><small>{{ musicStatusText() }}</small></span>
                  </div>
                  <div class="music-controls">
                    <button class="music-toggle" type="button" [attr.aria-pressed]="musicPlaying()" (click)="toggleBackgroundMusic()">
                      {{ musicPending() ? 'Đang tải nhạc…' : musicPlaying() ? 'Tạm dừng' : musicError() ? 'Thử phát lại' : 'Phát nhạc' }}
                    </button>
                    <label class="music-volume">Âm lượng
                      <input type="range" min="0" max="1" step="0.05" [value]="musicVolume()" (input)="setMusicVolume($event)" />
                    </label>
                  </div>
                  @if (musicError()) { <p class="music-error" role="status">{{ musicError() }}</p> }
                  <button class="reader-list-action" type="button" (click)="exitExperience()">Về danh sách thư</button>
                </footer>
                <p class="letter-endmark" aria-hidden="true">H ♡ Q</p>
              </article>
            </div>
          }

          <p class="sr-only" aria-live="polite" aria-atomic="true">{{ announcement() }}</p>
        </section>
      }
      <audio #backgroundAudio class="audio-element" preload="none" loop></audio>
      <audio #voiceAudio class="audio-element" preload="auto" (ended)="onVoiceEnded()" (error)="onVoiceError()"></audio>
    </main>
  `,
  styleUrl: './time-post-office.page.scss'
})
export class TimePostOfficePage {
  protected readonly letter = signal<TimePostOfficeLetter | null>(null);
  protected readonly letterLoading = signal(true);
  protected readonly letterError = signal(false);
  protected readonly immersive = signal(false);
  protected readonly phase = signal<TimePostOfficeExperiencePhase>('idle');
  protected readonly gameMounted = signal(false);
  protected readonly gameStarted = signal(false);
  protected readonly gameReady = signal(false);
  protected readonly gamePreloadStage = signal<'assets' | 'render'>('assets');
  protected readonly gameUnavailable = signal(false);
  protected readonly zoomProgress = signal(0);
  protected readonly sceneFallback = signal(false);
  protected readonly reducedMotion = signal(false);
  protected readonly voiceError = signal(false);
  protected readonly announcement = signal('');
  protected readonly musicPlaying = signal(false);
  protected readonly musicPending = signal(false);
  protected readonly musicError = signal('');
  protected readonly musicVolume = signal(.32);
  protected readonly subtitle = TIME_POST_OFFICE_SUBTITLE;
  protected readonly spokenLine = TIME_POST_OFFICE_SPOKEN_LINE;
  protected readonly numberLabel = TIME_POST_OFFICE_NUMBER_LABEL;
  protected readonly sender = TIME_POST_OFFICE_SENDER;
  protected readonly recipient = TIME_POST_OFFICE_RECIPIENT;

  @ViewChild('letterCard') private letterCard?: ElementRef<HTMLButtonElement>;
  @ViewChild(TimePostOfficeGameComponent) private gameFrame?: TimePostOfficeGameComponent;
  @ViewChild('readerTitle') private readerTitle?: ElementRef<HTMLHeadingElement>;
  @ViewChild('backgroundAudio') private backgroundAudio?: ElementRef<HTMLAudioElement>;
  @ViewChild('voiceAudio') private voiceAudio?: ElementRef<HTMLAudioElement>;

  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly audioSources = new Set<AudioScheduledSourceNode>();
  private letterAbortController?: AbortController;
  private mediaQuery?: MediaQueryList;
  private transitionTimer?: ReturnType<typeof setTimeout>;
  private narrationTimer?: ReturnType<typeof setTimeout>;
  private focusTimer?: ReturnType<typeof setTimeout>;
  private musicFadeTimer?: ReturnType<typeof setInterval>;
  private audioContext?: AudioContext;
  private musicRequest = 0;
  private destroyed = false;
  private previousBodyOverflow = '';
  private gameCompleted = false;
  private readerReturnPhase: 'game' | 'gameFallback' = 'gameFallback';
  private readerReturnFocus: 'gameMenu' | 'reward' | 'fallback' = 'fallback';

  private readonly onReducedMotionChange = (event: MediaQueryListEvent): void => this.reducedMotion.set(event.matches);
  private readonly onDocumentKeydown = (event: KeyboardEvent): void => {
    if (!this.immersive()) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      this.exitExperience();
      return;
    }
    if (event.key !== 'Tab') return;
    const root = this.document.querySelector<HTMLElement>('.experience');
    if (!root) return;
    const focusable = [...root.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), [tabindex="0"]')]
      .filter((element) => element.getAttribute('aria-hidden') !== 'true' && element.offsetParent !== null);
    if (!focusable.length) {
      event.preventDefault();
      root.focus();
      return;
    }
    const first = focusable[0];
    const last = focusable.at(-1)!;
    if (event.shiftKey && (this.document.activeElement === first || !root.contains(this.document.activeElement))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && this.document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  constructor() {
    const view = this.document.defaultView;
    this.mediaQuery = view?.matchMedia('(prefers-reduced-motion: reduce)');
    this.reducedMotion.set(this.mediaQuery?.matches ?? false);
    this.mediaQuery?.addEventListener?.('change', this.onReducedMotionChange);
    if (this.mediaQuery && !this.mediaQuery.addEventListener) this.mediaQuery.addListener(this.onReducedMotionChange as (event: MediaQueryListEvent) => void);
    void this.loadLetter();
    this.destroyRef.onDestroy(() => {
      this.destroyed = true;
      this.letterAbortController?.abort();
      this.mediaQuery?.removeEventListener?.('change', this.onReducedMotionChange);
      if (this.mediaQuery && !this.mediaQuery.removeEventListener) this.mediaQuery.removeListener(this.onReducedMotionChange as (event: MediaQueryListEvent) => void);
      this.document.defaultView?.removeEventListener('keydown', this.onDocumentKeydown);
      this.restoreBodyScroll();
      this.clearTimers();
      this.stopAudio();
    });
  }

  protected async loadLetter(): Promise<void> {
    this.letterAbortController?.abort();
    const controller = new AbortController();
    this.letterAbortController = controller;
    this.letter.set(null);
    this.letterLoading.set(true);
    this.letterError.set(false);

    try {
      const url = new URL(TIME_POST_OFFICE_LETTER_URL, this.document.baseURI);
      const response = await fetch(url, { signal: controller.signal });
      if (!response.ok) throw new Error(`Letter request failed with ${response.status}`);
      const loadedLetter = parseTimePostOfficeLetter(await response.text());
      if (controller.signal.aborted) return;
      this.letter.set(loadedLetter);
    } catch {
      if (controller.signal.aborted) return;
      this.letterError.set(true);
    } finally {
      if (!controller.signal.aborted) this.letterLoading.set(false);
    }
  }

  protected beginExperience(): void {
    if (this.immersive() || !this.letter()) return;
    this.immersive.set(true);
    this.phase.set('loading');
    this.gameMounted.set(true);
    this.gameStarted.set(false);
    this.gameReady.set(false);
    this.gamePreloadStage.set('assets');
    this.gameUnavailable.set(false);
    this.gameCompleted = false;
    this.readerReturnPhase = 'gameFallback';
    this.zoomProgress.set(0);
    this.sceneFallback.set(false);
    this.voiceError.set(false);
    this.announcement.set('Cánh cửa ký ức đang mở. Nhấn Escape để trở về danh sách thư.');
    this.lockBodyScroll();
    this.document.defaultView?.addEventListener('keydown', this.onDocumentKeydown);
    this.primeAudioFromGesture();
    this.queueFocus(() => this.document.querySelector<HTMLElement>('.experience-loading button')?.focus());
  }

  protected onSceneReady(): void {
    if (this.phase() !== 'loading') return;
    if (this.reducedMotion()) {
      this.enterBlackVoid();
      return;
    }
    this.phase.set('warp');
    this.announcement.set('Không gian đang lao qua một dòng ký ức.');
    this.playWarpSound();
    this.transitionTimer = setTimeout(() => this.enterBlackVoid(), TIME_POST_OFFICE_WARP_DURATION_MS);
  }

  protected onSceneUnavailable(): void {
    this.sceneFallback.set(true);
    if (this.phase() === 'loading') this.onSceneReady();
  }

  protected setZoomProgress(value: number): void {
    this.zoomProgress.set(Math.max(0, Math.min(1, value)));
  }

  protected zoomPercent(): number {
    return Math.round(this.zoomProgress() * 100);
  }

  protected onZoomInput(event: Event): void {
    const value = Number((event.currentTarget as HTMLInputElement).value);
    if (!Number.isFinite(value)) return;
    this.setZoomProgress(value / 100);
    if (this.sceneFallback() && value >= 100) this.completeZoom();
  }

  protected completeZoom(): void {
    if (this.phase() !== 'zoom' || this.zoomProgress() < .995) return;
    if (this.sceneFallback() || this.gameUnavailable()) {
      this.gameUnavailable.set(true);
      this.phase.set('gameFallback');
      this.announcement.set('Trình duyệt này chưa hỗ trợ hành trình 3D. Có thể mở trực tiếp bức thư.');
      return;
    }
    if (!this.gameReady()) {
      this.phase.set('gameLoading');
      this.announcement.set('Đang chuẩn bị những chi tiết cuối cùng trong giấc mơ của Hùng.');
      return;
    }
    this.enterGame();
  }

  private enterGame(): void {
    if (this.gameUnavailable() || !this.gameReady()) return;
    this.gameStarted.set(true);
    this.phase.set('game');
    this.announcement.set('Giấc mơ của Hùng đã sẵn sàng. Quỳnh có thể bắt đầu khám phá.');
    this.startBackgroundMusic(true);
    this.queueFocus(() => this.gameFrame?.focusFrame());
  }

  protected onGameComplete(): void {
    if (this.phase() !== 'game' || !this.gameStarted() || this.gameCompleted) return;
    this.gameCompleted = true;
    this.readerReturnPhase = 'game';
    this.readerReturnFocus = 'reward';
    this.gameFrame?.setReaderAudioMuted(true);
    this.beginRewardLetterReveal();
  }

  protected onReadLetterNow(): void {
    if (this.phase() !== 'game' || !this.gameReady() || this.gameCompleted) return;
    this.readerReturnPhase = 'game';
    this.readerReturnFocus = 'gameMenu';
    this.gameFrame?.setReaderAudioMuted(true);
    this.beginRewardLetterReveal();
  }

  protected onGameReady(): void {
    this.gameReady.set(true);
    this.gamePreloadStage.set('render');
    this.announcement.set('Giấc mơ của Hùng đã được chuẩn bị xong.');
    if (this.phase() === 'gameLoading' && this.zoomProgress() >= .995) this.enterGame();
  }

  protected onGamePreloadStage(stage: 'assets' | 'render'): void {
    this.gamePreloadStage.set(stage);
  }

  protected gamePreloadMessage(): string {
    if (this.gameReady()) return 'Giấc mơ đã sẵn sàng. Em có thể tiếp tục.';
    return this.gamePreloadStage() === 'render'
      ? 'Đang chuẩn bị ánh sáng và chi tiết cuối cùng…'
      : 'Đang đánh thức những vật thể trong giấc mơ của Hùng…';
  }

  protected onGameUnavailable(): void {
    this.gameUnavailable.set(true);
    this.gameReady.set(false);
    this.gameMounted.set(false);
    if (this.phase() === 'game' || this.phase() === 'gameLoading') {
      this.phase.set('gameFallback');
      this.announcement.set('Đồ họa 3D chưa thể tiếp tục. Em vẫn có thể mở bức thư.');
    }
  }

  protected openFallbackLetter(): void {
    if (this.phase() !== 'gameFallback') return;
    this.readerReturnPhase = 'gameFallback';
    this.readerReturnFocus = 'fallback';
    this.gameFrame?.setReaderAudioMuted(true);
    this.startBackgroundMusic(true);
    this.beginRewardLetterReveal();
  }

  private beginRewardLetterReveal(): void {
    this.clearTransitionTimer();
    this.phase.set('opening');
    this.announcement.set('Hành trình đã khép lại. Món quà cuối cùng đang mở ra.');
    this.playWaxSound();
    this.transitionTimer = setTimeout(() => {
      this.phase.set('handoff');
      this.announcement.set('Lá thư đang hiện ra.');
      this.transitionTimer = setTimeout(() => {
        this.phase.set('reading');
        this.announcement.set('Bức thư đã mở. Có thể cuộn để đọc đến cuối thư.');
        this.queueFocus(() => this.readerTitle?.nativeElement.focus());
      }, this.reducedMotion() ? 0 : TIME_POST_OFFICE_HANDOFF_DURATION_MS);
    }, this.reducedMotion() ? 0 : TIME_POST_OFFICE_OPENING_DURATION_MS);
  }

  protected closeReader(): void {
    if (this.phase() !== 'reading') return;
    this.phase.set(this.readerReturnPhase);
    this.announcement.set(this.readerReturnPhase === 'game'
      ? this.readerReturnFocus === 'gameMenu'
        ? 'Đã khép thư. Em có thể bắt đầu giấc mơ hoặc đọc lại thư từ menu.'
        : 'Đã khép thư. Em vẫn có thể nhận lại món quà ở màn kết thúc.'
      : 'Đã khép thư. Em vẫn có thể mở lại lá thư.');
    if (this.readerReturnPhase === 'game') {
      this.gameFrame?.setReaderAudioMuted(false);
      this.queueFocus(() => this.readerReturnFocus === 'gameMenu'
        ? this.gameFrame?.focusReadNowButton()
        : this.gameFrame?.focusRewardButton());
    } else {
      this.gameFrame?.setReaderAudioMuted(false);
      this.queueFocus(() => this.document.querySelector<HTMLElement>('.game-fallback-action')?.focus());
    }
  }

  protected exitExperience(): void {
    if (!this.immersive()) return;
    this.clearTimers();
    this.document.defaultView?.removeEventListener('keydown', this.onDocumentKeydown);
    this.pauseBackgroundMusic(true);
    this.voiceAudio?.nativeElement.pause();
    this.voiceAudio?.nativeElement.removeAttribute('src');
    this.voiceAudio?.nativeElement.load();
    this.stopEffects();
    this.closeAudioContext();
    this.phase.set('idle');
    this.immersive.set(false);
    this.gameMounted.set(false);
    this.gameStarted.set(false);
    this.gameReady.set(false);
    this.gamePreloadStage.set('assets');
    this.gameUnavailable.set(false);
    this.gameCompleted = false;
    this.readerReturnPhase = 'gameFallback';
    this.readerReturnFocus = 'fallback';
    this.sceneFallback.set(false);
    this.zoomProgress.set(0);
    this.restoreBodyScroll();
    this.announcement.set('Đã trở về danh sách thư.');
    this.queueFocus(() => this.letterCard?.nativeElement.focus());
  }

  protected toggleBackgroundMusic(): void {
    if (this.musicPlaying() || this.musicPending()) this.pauseBackgroundMusic(false);
    else this.startBackgroundMusic(false);
  }

  protected setMusicVolume(event: Event): void {
    const value = Number((event.currentTarget as HTMLInputElement).value);
    if (!Number.isFinite(value)) return;
    const volume = Math.max(0, Math.min(1, value));
    this.musicVolume.set(volume);
    const audio = this.backgroundAudio?.nativeElement;
    if (audio && !this.musicFadeTimer) audio.volume = volume;
  }

  protected onVoiceEnded(): void {
    if (this.phase() === 'reveal') this.enterZoom();
  }

  protected onVoiceError(): void {
    if (this.phase() !== 'reveal') return;
    this.voiceError.set(true);
    this.clearNarrationTimer();
    this.announcement.set('Lời dẫn chưa phát được. Em có thể thử nghe lại hoặc chuyển sang bước phóng gần.');
  }

  protected retryNarration(): void {
    if (!this.voiceAudio) return;
    const voice = this.voiceAudio.nativeElement;
    this.clearNarrationTimer();
    this.resetMediaPosition(voice);
    voice.muted = false;
    this.voiceError.set(false);
    void voice.play().then(() => {
      if (this.phase() !== 'reveal' || this.voiceError()) return;
      this.announcement.set('Đang phát lời dẫn tiếng Anh.');
      this.scheduleNarrationFallback();
    }).catch(() => this.onVoiceError());
  }

  protected skipNarration(): void {
    this.enterZoom();
  }

  protected musicStatusText(): string {
    if (this.musicError()) return 'Chưa phát được';
    if (this.musicPending()) return 'Đang chuẩn bị';
    return this.musicPlaying() ? 'Đang phát nền' : 'Sẵn sàng phát';
  }

  private enterBlackVoid(): void {
    if (!this.immersive()) return;
    this.clearTransitionTimer();
    this.stopEffects();
    this.pauseBackgroundMusic(true);
    const voice = this.voiceAudio?.nativeElement;
    if (voice) {
      voice.pause();
      this.resetMediaPosition(voice);
      voice.muted = true;
    }
    if (this.backgroundAudio) this.backgroundAudio.nativeElement.muted = true;
    this.phase.set('void');
    this.announcement.set('');
    this.queueFocus(() => this.document.querySelector<HTMLElement>('.experience')?.focus());
    this.transitionTimer = setTimeout(() => this.enterReveal(), 3000);
  }

  private enterReveal(): void {
    if (!this.immersive()) return;
    this.clearTransitionTimer();
    this.phase.set('reveal');
    this.announcement.set(this.spokenLine);
    this.playNarration();
  }

  private playNarration(): void {
    const voice = this.voiceAudio?.nativeElement;
    if (!voice) {
      this.enterZoom();
      return;
    }
    this.clearNarrationTimer();
    this.voiceError.set(false);
    voice.muted = false;
    this.resetMediaPosition(voice);
    void voice.play().then(() => {
      if (this.phase() !== 'reveal' || this.voiceError()) return;
      this.announcement.set(this.spokenLine);
      this.scheduleNarrationFallback();
    }).catch(() => this.onVoiceError());
  }

  private enterZoom(): void {
    if (this.phase() !== 'reveal') return;
    this.clearNarrationTimer();
    const voice = this.voiceAudio?.nativeElement;
    if (voice) {
      voice.pause();
      voice.muted = true;
      this.resetMediaPosition(voice);
    }
    this.zoomProgress.set(0);
    this.phase.set('zoom');
    this.announcement.set('Lời dẫn đã kết thúc. Cuộn xuống hoặc kéo lên để tiến gần bức thư.');
    this.queueFocus(() => this.document.querySelector<HTMLInputElement>('#memory-zoom')?.focus());
  }

  private primeAudioFromGesture(): void {
    const voice = this.voiceAudio?.nativeElement;
    const music = this.backgroundAudio?.nativeElement;
    if (!voice || !music) return;
    const voiceUrl = new URL(TIME_POST_OFFICE_VOICE_URL, this.document.baseURI).href;
    const musicUrl = new URL(TIME_POST_OFFICE_MUSIC_URL, this.document.baseURI).href;
    voice.src = voiceUrl;
    voice.load();
    music.src = musicUrl;
    music.load();
    voice.muted = true;
    music.muted = true;
    const unlock = (audio: HTMLAudioElement): void => {
      try {
        void audio.play().then(() => {
          const isVoiceNowPlaying = audio === voice && this.phase() === 'reveal';
          const isMusicNowPlaying = audio === music && (this.musicPlaying() || this.musicPending());
          if (isVoiceNowPlaying || isMusicNowPlaying) return;
          audio.pause();
          this.resetMediaPosition(audio);
          audio.muted = true;
        }).catch(() => { audio.muted = false; });
      } catch {
        audio.muted = false;
      }
    };
    unlock(voice);
    unlock(music);
    this.ensureAudioContext();
  }

  private startBackgroundMusic(fadeIn: boolean): void {
    const audio = this.backgroundAudio?.nativeElement;
    if (!audio) return;
    const source = new URL(TIME_POST_OFFICE_MUSIC_URL, this.document.baseURI).href;
    this.musicError.set('');
    this.musicPending.set(true);
    this.musicPlaying.set(false);
    if (audio.src !== source) {
      audio.src = source;
      audio.load();
    }
    const request = ++this.musicRequest;
    if (fadeIn) audio.volume = 0;
    else audio.volume = this.musicVolume();
    audio.muted = false;
    try {
      void audio.play().then(() => {
        if (request !== this.musicRequest || this.destroyed) return;
        this.musicPending.set(false);
        this.musicPlaying.set(true);
        if (fadeIn) this.fadeMusicIn(audio);
      }).catch((error: unknown) => {
        if (request !== this.musicRequest || this.destroyed) return;
        this.musicPending.set(false);
        this.musicPlaying.set(false);
        this.musicError.set(error instanceof DOMException && error.name === 'NotAllowedError'
          ? 'Trình duyệt đã chặn nhạc. Em chạm “Phát nhạc” để thử lại nhé.'
          : 'Bài nhạc chưa phát được. Em có thể thử lại nhé.');
      });
    } catch {
      if (request !== this.musicRequest || this.destroyed) return;
      this.musicPending.set(false);
      this.musicPlaying.set(false);
      this.musicError.set('Bài nhạc chưa phát được. Em có thể thử lại nhé.');
    }
  }

  private fadeMusicIn(audio: HTMLAudioElement): void {
    if (this.musicFadeTimer) clearInterval(this.musicFadeTimer);
    let step = 0;
    const steps = 24;
    this.musicFadeTimer = setInterval(() => {
      step += 1;
      audio.volume = Math.min(this.musicVolume(), this.musicVolume() * step / steps);
      if (step >= steps) {
        clearInterval(this.musicFadeTimer);
        this.musicFadeTimer = undefined;
        audio.volume = this.musicVolume();
      }
    }, 80);
  }

  private pauseBackgroundMusic(resetPosition: boolean): void {
    this.musicRequest += 1;
    if (this.musicFadeTimer) clearInterval(this.musicFadeTimer);
    this.musicFadeTimer = undefined;
    this.musicPending.set(false);
    const audio = this.backgroundAudio?.nativeElement;
    audio?.pause();
    if (resetPosition && audio) this.resetMediaPosition(audio);
    this.musicPlaying.set(false);
  }

  private resetMediaPosition(audio: HTMLMediaElement): void {
    try { audio.currentTime = 0; } catch { /* Metadata may not be available yet. */ }
  }

  private scheduleNarrationFallback(): void {
    this.clearNarrationTimer();
    this.narrationTimer = setTimeout(() => {
      if (this.phase() === 'reveal') this.enterZoom();
    }, Math.ceil((TIME_POST_OFFICE_VOICE_DURATION_SECONDS + .8) * 1000));
  }

  private playWarpSound(): void {
    const context = this.ensureAudioContext();
    if (!context) return;
    const now = context.currentTime;
    const duration = TIME_POST_OFFICE_WARP_DURATION_MS / 1000;
    const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * duration), context.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let index = 0; index < samples.length; index += 1) {
      const progress = index / samples.length;
      const breathe = Math.sin(Math.PI * Math.min(1, progress * 1.14));
      samples[index] = (Math.random() * 2 - 1) * (.18 + breathe * .34);
    }
    const noise = context.createBufferSource();
    noise.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(520, now);
    filter.frequency.exponentialRampToValueAtTime(5200, now + 1.08);
    filter.frequency.exponentialRampToValueAtTime(1700, now + 3.9);
    filter.frequency.exponentialRampToValueAtTime(180, now + duration);
    const gain = context.createGain();
    gain.gain.setValueAtTime(.0001, now);
    gain.gain.exponentialRampToValueAtTime(.026, now + .82);
    gain.gain.exponentialRampToValueAtTime(.072, now + 1.25);
    gain.gain.exponentialRampToValueAtTime(.045, now + 3.5);
    gain.gain.exponentialRampToValueAtTime(.0001, now + duration - .08);
    noise.connect(filter).connect(gain).connect(context.destination);
    this.trackAudioSource(noise);
    noise.start(now);
    noise.stop(now + duration);

    const bass = context.createOscillator();
    const bassGain = context.createGain();
    bass.type = 'sine';
    bass.frequency.setValueAtTime(72, now);
    bass.frequency.exponentialRampToValueAtTime(42, now + 4.8);
    bass.frequency.exponentialRampToValueAtTime(28, now + duration);
    bassGain.gain.setValueAtTime(.0001, now);
    bassGain.gain.exponentialRampToValueAtTime(.044, now + 1.1);
    bassGain.gain.exponentialRampToValueAtTime(.062, now + 3.7);
    bassGain.gain.exponentialRampToValueAtTime(.0001, now + duration - .08);
    bass.connect(bassGain).connect(context.destination);
    this.trackAudioSource(bass);
    bass.start(now);
    bass.stop(now + duration);

    const chime = context.createOscillator();
    const chimeGain = context.createGain();
    chime.type = 'sine';
    chime.frequency.setValueAtTime(660, now + .88);
    chime.frequency.exponentialRampToValueAtTime(880, now + 1.16);
    chime.frequency.exponentialRampToValueAtTime(392, now + 2.1);
    chimeGain.gain.setValueAtTime(.0001, now);
    chimeGain.gain.setValueAtTime(.0001, now + .86);
    chimeGain.gain.exponentialRampToValueAtTime(.012, now + 1.12);
    chimeGain.gain.exponentialRampToValueAtTime(.0001, now + 2.45);
    chime.connect(chimeGain).connect(context.destination);
    this.trackAudioSource(chime);
    chime.start(now + .86);
    chime.stop(now + 2.5);
  }

  private playWaxSound(): void {
    const context = this.ensureAudioContext();
    if (!context) return;
    const now = context.currentTime;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = 'triangle';
    oscillator.frequency.setValueAtTime(740, now);
    oscillator.frequency.exponentialRampToValueAtTime(230, now + .22);
    gain.gain.setValueAtTime(.0001, now);
    gain.gain.exponentialRampToValueAtTime(.08, now + .018);
    gain.gain.exponentialRampToValueAtTime(.0001, now + .24);
    oscillator.connect(gain).connect(context.destination);
    this.trackAudioSource(oscillator);
    oscillator.start(now);
    oscillator.stop(now + .25);
  }

  private ensureAudioContext(): AudioContext | undefined {
    if (this.audioContext) {
      if (this.audioContext.state === 'suspended') void this.audioContext.resume();
      return this.audioContext;
    }
    const view = this.document.defaultView;
    if (!view?.AudioContext) return undefined;
    try {
      this.audioContext = new view.AudioContext();
      if (this.audioContext.state === 'suspended') void this.audioContext.resume();
      return this.audioContext;
    } catch {
      return undefined;
    }
  }

  private trackAudioSource(source: AudioScheduledSourceNode): void {
    this.audioSources.add(source);
    source.addEventListener('ended', () => this.audioSources.delete(source), { once: true });
  }

  private stopEffects(): void {
    for (const source of this.audioSources) {
      try { source.stop(); } catch { /* Already stopped. */ }
    }
    this.audioSources.clear();
  }

  private closeAudioContext(): void {
    if (!this.audioContext) return;
    void this.audioContext.close().catch(() => undefined);
    this.audioContext = undefined;
  }

  private stopAudio(): void {
    this.pauseBackgroundMusic(true);
    const voice = this.voiceAudio?.nativeElement;
    voice?.pause();
    if (voice) {
      voice.removeAttribute('src');
      voice.load();
    }
    this.stopEffects();
    this.closeAudioContext();
  }

  private lockBodyScroll(): void {
    const body = this.document.body;
    this.previousBodyOverflow = body.style.overflow;
    body.style.overflow = 'hidden';
  }

  private restoreBodyScroll(): void {
    this.document.body.style.overflow = this.previousBodyOverflow;
  }

  private queueFocus(focus: () => void): void {
    if (this.focusTimer) clearTimeout(this.focusTimer);
    this.focusTimer = setTimeout(() => {
      this.focusTimer = undefined;
      if (!this.destroyed) focus();
    }, 0);
  }

  private clearTransitionTimer(): void {
    if (this.transitionTimer) clearTimeout(this.transitionTimer);
    this.transitionTimer = undefined;
  }

  private clearNarrationTimer(): void {
    if (this.narrationTimer) clearTimeout(this.narrationTimer);
    this.narrationTimer = undefined;
  }

  private clearTimers(): void {
    this.clearTransitionTimer();
    this.clearNarrationTimer();
    if (this.focusTimer) clearTimeout(this.focusTimer);
    this.focusTimer = undefined;
    if (this.musicFadeTimer) clearInterval(this.musicFadeTimer);
    this.musicFadeTimer = undefined;
  }
}
