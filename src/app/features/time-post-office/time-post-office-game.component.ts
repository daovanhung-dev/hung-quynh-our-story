import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, ElementRef, OnChanges, OnDestroy, SimpleChanges, ViewChild, inject, input, output } from '@angular/core';
import { DomSanitizer, type SafeResourceUrl } from '@angular/platform-browser';
import { TIME_POST_OFFICE_GAME_URL } from './time-post-office.content';

type GameMessage = { readonly type?: unknown; readonly stage?: unknown };
type HostCommand = 'reader-open' | 'reader-close' | 'focus-reward' | 'focus-read-now' | 'activate' | 'suspend';

@Component({
  selector: 'app-time-post-office-game',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="desk-game" [attr.data-inactive]="inactive() ? 'true' : null">
      <iframe #frame [src]="gameUrl" [attr.inert]="inactive() ? '' : null" (load)="onFrameLoad()" tabindex="0"
        [attr.aria-hidden]="inactive() ? 'true' : null"
        title="Giấc mơ của Hùng — thế giới Quỳnh khám phá" allow="autoplay; fullscreen"></iframe>
    </div>
  `,
  styles: [`
    :host,.desk-game{position:absolute;inset:0;display:block;overflow:hidden;background:#070a10}
    :host{opacity:1;transition:opacity .85s cubic-bezier(.2,.7,.25,1)}
    iframe{display:block;width:100%;height:100%;border:0;background:#070a10;transition:opacity .85s cubic-bezier(.2,.7,.25,1)}
    .desk-game[data-inactive='true'] iframe{visibility:hidden;opacity:0;pointer-events:none}
    .desk-game:not([data-inactive='true']) iframe{visibility:visible;opacity:1}
  `]
})
export class TimePostOfficeGameComponent implements OnChanges, OnDestroy {
  readonly inactive = input(false);
  readonly gameComplete = output<void>();
  readonly readLetterNow = output<void>();
  readonly unavailable = output<void>();
  readonly ready = output<void>();
  readonly preloadStage = output<'assets' | 'render'>();

  @ViewChild('frame') private frame?: ElementRef<HTMLIFrameElement>;

  private readonly document = inject(DOCUMENT);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly window = this.document.defaultView;
  private readonly gameUrlValue = new URL(TIME_POST_OFFICE_GAME_URL, this.document.baseURI);
  protected readonly gameUrl: SafeResourceUrl = this.sanitizer.bypassSecurityTrustResourceUrl(this.gameUrlValue.href);
  private readonly gameOrigin = this.gameUrlValue.origin;
  private bridgeReady = false;
  private bridgeTimer?: ReturnType<typeof setTimeout>;

  private readonly onMessage = (event: MessageEvent<GameMessage>): void => {
    if (event.source !== this.frame?.nativeElement.contentWindow || event.origin !== this.gameOrigin) return;
    if (event.data?.type === 'time-post-office:game-complete') this.gameComplete.emit();
    else if (event.data?.type === 'time-post-office:read-letter-now') this.readLetterNow.emit();
    else if (event.data?.type === 'time-post-office:webgl-unavailable') this.unavailable.emit();
    else if (event.data?.type === 'time-post-office:game-ready') this.ready.emit();
    else if (event.data?.type === 'time-post-office:preload-stage') {
      if (event.data.stage === 'assets' || event.data.stage === 'render') this.preloadStage.emit(event.data.stage);
    }
    else if (event.data?.type === 'time-post-office:bridge-ready') {
      this.bridgeReady = true;
      this.clearBridgeTimer();
      this.syncGameActivity();
    }
  };

  constructor() {
    this.window?.addEventListener('message', this.onMessage);
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['inactive']) this.syncGameActivity();
  }

  ngOnDestroy(): void {
    this.window?.removeEventListener('message', this.onMessage);
    this.clearBridgeTimer();
  }

  protected onFrameLoad(): void {
    if (this.bridgeReady) return;
    this.clearBridgeTimer();
    this.bridgeTimer = setTimeout(() => {
      this.bridgeTimer = undefined;
      if (!this.bridgeReady) this.unavailable.emit();
    }, 10_000);
  }

  setReaderAudioMuted(muted: boolean): void {
    this.sendCommand(muted ? 'reader-open' : 'reader-close');
  }

  focusRewardButton(): void {
    this.sendCommand('focus-reward');
  }

  focusReadNowButton(): void {
    this.sendCommand('focus-read-now');
  }

  focusFrame(): void {
    this.frame?.nativeElement.focus();
  }

  private syncGameActivity(): void {
    if (!this.bridgeReady) return;
    this.sendCommand(this.inactive() ? 'suspend' : 'activate');
  }

  private sendCommand(action: HostCommand): void {
    this.frame?.nativeElement.contentWindow?.postMessage(
      { type: 'time-post-office:host-command', action },
      this.gameOrigin
    );
  }

  private clearBridgeTimer(): void {
    if (!this.bridgeTimer) return;
    clearTimeout(this.bridgeTimer);
    this.bridgeTimer = undefined;
  }
}
