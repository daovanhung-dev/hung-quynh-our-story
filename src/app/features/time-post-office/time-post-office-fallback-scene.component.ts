import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import type { TimePostOfficeExperiencePhase } from './time-post-office.content';

@Component({
  selector: 'app-time-post-office-fallback-scene',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="scene-fallback" [attr.data-phase]="phase()" aria-hidden="true"
      (wheel)="onWheel($event)" (pointerdown)="onPointerDown($event)"
      (pointermove)="onPointerMove($event)" (pointerup)="onPointerUp($event)" (pointercancel)="onPointerCancel()">
      <div class="scene-fallback__stars"></div>
      <div class="scene-fallback__desk" [style.transform]="deskTransform()">
        <div class="scene-fallback__book"></div>
        <div class="scene-fallback__envelope"><span class="scene-fallback__seal">H · Q</span></div>
        <div class="scene-fallback__mailbox" aria-hidden="true"><span>H · Q</span></div>
        <span class="scene-fallback__courier" aria-hidden="true" [style.left.%]="courierLeft()" [style.top.%]="courierTop()"></span>
      </div>
    </div>
  `,
  styleUrl: './time-post-office-fallback-scene.component.scss'
})
export class TimePostOfficeFallbackSceneComponent {
  readonly phase = input.required<TimePostOfficeExperiencePhase>();
  readonly approach = input.required<number>();
  readonly zoomProgress = input.required<number>();
  readonly approachChange = output<number>();
  readonly zoomProgressChange = output<number>();
  readonly zoomComplete = output<void>();
  readonly mailboxActivate = output<void>();

  private readonly document = inject(DOCUMENT);
  private pointer?: { id: number; y: number; dragged: boolean; hitMailbox: boolean; mode: 'zoom' | 'approach' };

  protected deskTransform(): string {
    return `translate(-50%, -42%) rotateX(42deg) scale(${.95 + this.zoomProgress() * .22})`;
  }

  protected courierLeft(): number {
    return 45 + this.approach() * 5;
  }

  protected courierTop(): number {
    return 82 - this.approach() * 56;
  }

  protected onWheel(event: WheelEvent): void {
    const phase = this.phase();
    if (phase !== 'zoom' && phase !== 'approach') return;
    event.preventDefault();
    const view = this.document.defaultView;
    const multiplier = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? view?.innerHeight ?? 800 : 1;
    const delta = Math.max(-200, Math.min(200, event.deltaY * multiplier));
    if (phase === 'zoom') this.updateZoom(this.zoomProgress() + delta / 900);
    else this.approachChange.emit(this.approach() + delta / 1100);
  }

  protected onPointerDown(event: PointerEvent): void {
    const phase = this.phase();
    if (phase !== 'zoom' && (phase !== 'approach' || event.pointerType === 'mouse')) return;
    const target = event.target;
    const hitMailbox = phase === 'approach' && target instanceof Element && !!target.closest('.scene-fallback__mailbox');
    this.pointer = { id: event.pointerId, y: event.clientY, dragged: false, hitMailbox, mode: phase };
    try { (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId); } catch { /* The pointer may already have been released. */ }
  }

  protected onPointerMove(event: PointerEvent): void {
    const pointer = this.pointer;
    if (!pointer || pointer.id !== event.pointerId || this.phase() !== pointer.mode) return;
    const delta = pointer.y - event.clientY;
    if (Math.abs(delta) > 3) pointer.dragged = true;
    if (pointer.dragged) {
      if (pointer.mode === 'zoom') this.updateZoom(this.zoomProgress() + delta / 520);
      else this.approachChange.emit(this.approach() + delta / 850);
    }
    pointer.y = event.clientY;
  }

  protected onPointerUp(event: PointerEvent): void {
    const pointer = this.pointer;
    this.pointer = undefined;
    if (pointer?.id === event.pointerId && pointer.mode === 'approach' && !pointer.dragged && pointer.hitMailbox && this.approach() >= .92) {
      this.mailboxActivate.emit();
    }
  }

  protected onPointerCancel(): void {
    this.pointer = undefined;
  }

  private updateZoom(value: number): void {
    const progress = Math.max(0, Math.min(1, value));
    this.zoomProgressChange.emit(progress);
    if (progress >= .995) this.zoomComplete.emit();
  }
}
