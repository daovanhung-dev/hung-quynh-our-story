import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import type { TimePostOfficeImage } from './time-post-office.content';

@Component({
  selector: 'app-time-post-office-photo-gallery',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="letter-photo-gallery" role="group" aria-label="Ảnh kỷ niệm cuộc gọi video">
      @for (image of images(); track image.src) {
        <figure class="letter-photo">
          <img [src]="imageUrl(image.src)" [alt]="image.alt" loading="lazy" decoding="async" />
          @if (image.caption) {
            <figcaption>{{ image.caption }}</figcaption>
          }
        </figure>
      }
    </div>
  `,
  styleUrl: './time-post-office-photo-gallery.component.scss'
})
export class TimePostOfficePhotoGalleryComponent {
  readonly images = input.required<readonly TimePostOfficeImage[]>();
  private readonly document = inject(DOCUMENT);

  protected imageUrl(relativePath: string): string {
    return new URL(relativePath, this.document.baseURI).href;
  }
}
