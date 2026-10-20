import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, HostListener, computed, inject, input, output, signal } from '@angular/core';
import { GARDEN_MESSAGES } from '../content/garden-messages';
import type { GardenHotspotId } from '../scene/garden-interactions';

@Component({
  selector: 'app-garden-controls',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="camera-controls" role="group" aria-label="Điều khiển góc nhìn khu vườn">
      <button type="button" (click)="resetView.emit()"><span aria-hidden="true">⟲</span> Về góc nhìn ban đầu</button>
      <button type="button" (click)="overview.emit()"><span aria-hidden="true">◇</span> Xem toàn cảnh</button>
      <button type="button" (click)="musicToggle.emit()" [disabled]="musicPending()" [attr.aria-pressed]="musicActive()">
        {{ musicPending() ? 'Đang mở nhạc…' : musicActive() ? 'Tắt nhạc' : 'Bật nhạc' }}
      </button>
    </div>
    <details class="hotspot-menu">
      <summary aria-label="Mở các lời nhắn trong khu vườn">Lời nhắn quanh vườn <span aria-hidden="true">⌄</span></summary>
      <div class="hotspot-menu-panel" role="group" aria-label="Chọn một lời nhắn trong khu vườn">
        @for (message of gardenMessages; track message.id) {
          <button class="hotspot-button" type="button" [attr.data-hotspot-id]="message.id" (click)="activateHotspot(message.id, $event)">{{ message.buttonLabel }}</button>
        }
      </div>
    </details>
    <div class="garden-content-grid">
      <section class="garden-dream-card" aria-labelledby="garden-dream-title">
        <span class="garden-dream-mark" aria-hidden="true">♡</span>
        <div><span class="garden-eyebrow">ĐIỀU CHỒNG MONG ƯỚC</span><h2 id="garden-dream-title">Một nơi bình yên của hai đứa mình</h2>
          <p>Chồng muốn chúng mình mãi bên nhau, cùng vun đắp một mái ấm bình yên và xây cho vợ một khu vườn như thế này trong tương lai.</p>
        </div>
      </section>
      <section class="music-card" aria-label="Bản nhạc ngày 20 tháng 10">
        <div class="music-card-heading"><span class="music-note-mark" aria-hidden="true">♫</span><div><small>GỬI VỢ YÊU</small><h2>Bài hát của chúng mình</h2></div></div>
        <div class="track-details"><span aria-hidden="true">♫</span><div><strong>Nhạc ngày 20 tháng 10</strong><small>Một giai điệu dịu dàng cho khu vườn</small></div></div>
        @if (musicError()) {
          <p class="music-error" role="alert" data-testid="garden-music-error">{{ musicErrorMessage() }}</p>
        } @else if (musicPending()) {
          <p class="music-state" role="status" data-testid="garden-music-loading">Đang mở bản nhạc khu vườn…</p>
        } @else if (musicActive()) {
          <p class="music-state" role="status" data-testid="garden-music-status">Đang phát nhạc khu vườn.</p>
        } @else {
          <p class="music-off">Bản nhạc sẽ bắt đầu khi mình vào vườn.</p>
        }
        <button class="music-toggle" type="button" (click)="musicToggle.emit()" [disabled]="musicPending()" [attr.aria-pressed]="musicActive()">
          {{ musicPending() ? 'Đang mở nhạc…' : musicActive() ? 'Tắt nhạc' : 'Bật nhạc' }}
        </button>
      </section>
    </div>
    @if (activeMessage(); as message) {
      <div class="dialog-backdrop" (click)="closeHotspot()">
        <section class="hotspot-dialog" role="dialog" aria-modal="true" aria-labelledby="hotspot-dialog-title" (click)="$event.stopPropagation()" (keydown)="trapDialogFocus($event)">
          <button class="hotspot-dialog-close" type="button" aria-label="Đóng lời nhắn" (click)="closeHotspot()">×</button>
          <span class="dialog-flower" aria-hidden="true">{{ hotspotSymbol(message.id) }}</span>
          <p class="garden-eyebrow">HÙNG ♡ QUỲNH · 20/10</p><h2 id="hotspot-dialog-title">{{ message.title }}</h2>
          <p class="dialog-message">{{ message.message }}</p>
          @if (message.id === 'lantern') { <button class="dialog-secondary" type="button" (click)="lanternToggle.emit()">{{ nightMode() ? 'Trở về ánh sáng chiều' : 'Bật đèn và ngắm khu vườn buổi tối' }}</button> }
          <button class="dialog-primary" type="button" (click)="closeHotspot()">Ở lại khu vườn</button>
        </section>
      </div>
    }
  `,
  styleUrl: './garden-controls.component.scss'
})
export class GardenControlsComponent {
  readonly musicActive = input(false);
  readonly musicPending = input(false);
  readonly musicError = input(false);
  readonly musicErrorMessage = input('Nhạc chưa phát được. Em có thể bấm thử lại nhé.');
  readonly nightMode = input(false);
  readonly resetView = output<void>();
  readonly overview = output<void>();
  readonly musicToggle = output<void>();
  readonly lanternToggle = output<void>();
  readonly openLetter = output<void>();
  protected readonly gardenMessages = GARDEN_MESSAGES;
  protected readonly activeHotspot = signal<GardenHotspotId | null>(null);
  protected readonly activeMessage = computed(() => GARDEN_MESSAGES.find((message) => message.id === this.activeHotspot()) ?? null);
  private readonly document = inject(DOCUMENT);
  private focusReturnTarget: HTMLElement | null = null;

  activateHotspot(id: GardenHotspotId, event?: Event): void {
    const target = event?.currentTarget;
    this.focusReturnTarget = target instanceof HTMLElement ? target : this.document.activeElement instanceof HTMLElement ? this.document.activeElement : null;
    if (id === 'letter-box') {
      this.activeHotspot.set(null);
      this.openLetter.emit();
      return;
    }
    this.activeHotspot.set(id);
    this.focusAfterRender('.hotspot-dialog-close');
  }

  protected closeHotspot(): void {
    this.activeHotspot.set(null);
    this.focusAfterRender(null, this.focusReturnTarget);
    this.focusReturnTarget = null;
  }

  protected trapDialogFocus(event: KeyboardEvent): void {
    if (event.key !== 'Tab' || !(event.currentTarget instanceof HTMLElement)) return;
    const focusable = [...event.currentTarget.querySelectorAll<HTMLElement>('button:not([disabled]),a[href]')];
    if (!focusable.length) { event.preventDefault(); return; }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && this.document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && this.document.activeElement === last) { event.preventDefault(); first.focus(); }
  }

  protected hotspotSymbol(id: GardenHotspotId): string {
    const symbols: Record<GardenHotspotId, string> = {
      'rose-red': '❀', 'rose-pink': '✿', bench: '⌂',
      'letter-box': '✉', lantern: '✧', 'bridge-water': '≈', butterfly: '⌁'
    };
    return symbols[id];
  }

  @HostListener('document:keydown', ['$event'])
  protected onDocumentKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && this.activeHotspot()) { event.preventDefault(); this.closeHotspot(); }
  }

  private focusAfterRender(selector: string | null, target?: HTMLElement | null): void {
    this.document.defaultView?.setTimeout(() => {
      const next = target ?? (selector ? this.document.querySelector<HTMLElement>(selector) : null);
      next?.focus();
    }, 0);
  }
}
