export const TIME_POST_OFFICE_LETTER_URL = 'content/time-post-office-letter-001.md';
export const TIME_POST_OFFICE_MUSIC_URL = 'mp3/Hãy-Về-Đây-Bên-Anh.m4a';
export const TIME_POST_OFFICE_VOICE_URL = 'audio/time-post-office/letter-001-look-distance.mp3';
export const TIME_POST_OFFICE_SPOKEN_LINE = 'Look, there’s something in the distance.';
export const TIME_POST_OFFICE_SUBTITLE = 'Nhìn kìa ở phía xa có vật gì đó';
export const TIME_POST_OFFICE_VOICE_DURATION_SECONDS = 3.2942857142857145;
export const TIME_POST_OFFICE_WARP_DURATION_MS = 6000;
export const TIME_POST_OFFICE_OPENING_DURATION_MS = 1900;
export const TIME_POST_OFFICE_HANDOFF_DURATION_MS = 650;
export const TIME_POST_OFFICE_NUMBER_LABEL = 'No. 001';
export const TIME_POST_OFFICE_SENDER = 'Chồng';
export const TIME_POST_OFFICE_RECIPIENT = 'Vợ yêu';
export const TIME_POST_OFFICE_IMAGE_ROOT = 'images/time-post-office/letter-001/';
export const TIME_POST_OFFICE_GALAXY_TEXTURE = 'time-post-office/textures/galaxyTexture.jpg';
export const TIME_POST_OFFICE_MODEL_ROOT = 'time-post-office/models/';
export const TIME_POST_OFFICE_GAME_URL = 'time-post-office/above-the-desk/index.html';

export type TimePostOfficeExperiencePhase = 'idle' | 'loading' | 'warp' | 'void' | 'reveal' | 'zoom' | 'gameLoading' | 'approach' | 'game' | 'gameFallback' | 'opening' | 'handoff' | 'reading';

export type TimePostOfficeSegmentStyle = 'plain' | 'bold' | 'italic';

export interface TimePostOfficeSegment {
  readonly text: string;
  readonly style: TimePostOfficeSegmentStyle;
}

export interface TimePostOfficeImage {
  readonly src: string;
  readonly alt: string;
  readonly caption?: string;
}

export type TimePostOfficeContentBlock =
  | { readonly type: 'paragraph'; readonly segments: readonly TimePostOfficeSegment[] }
  | { readonly type: 'image-gallery'; readonly images: readonly TimePostOfficeImage[] };

export interface TimePostOfficeLetter {
  readonly title: string;
  readonly writtenDateIso: string;
  readonly writtenDateText: string;
  readonly writtenDateLabel: string;
  readonly postmark: {
    readonly day: string;
    readonly month: string;
    readonly year: string;
  };
  readonly blocks: readonly TimePostOfficeContentBlock[];
  readonly plainText: string;
}

const INTRO_LINE = 'Bức thư có nội dung như sau:';
const MONTH_ABBREVIATIONS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'] as const;

export function parseTimePostOfficeLetter(source: string): TimePostOfficeLetter {
  const lines = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
  let cursor = 0;

  while (cursor < lines.length && !lines[cursor].trim()) cursor += 1;
  if (lines[cursor]?.trim() === INTRO_LINE) cursor += 1;
  while (cursor < lines.length && !lines[cursor].trim()) cursor += 1;

  const titleMatch = lines[cursor]?.match(/^\s*Tiêu đề\s*:\s*(.+?)\s*$/i);
  if (!titleMatch) throw new Error('Thiếu metadata tiêu đề thư.');
  const title = titleMatch[1].trim();
  cursor += 1;

  while (cursor < lines.length && !lines[cursor].trim()) cursor += 1;
  const dateMatch = lines[cursor]?.match(/^\s*Ngày viết(?: thư)?\s*:\s*(.+?)\s*$/i);
  if (!dateMatch) throw new Error('Thiếu metadata ngày viết thư.');
  const writtenDateText = dateMatch[1].trim();
  const calendarDate = writtenDateText.match(/^(\d{1,2})\s+tháng\s+(\d{1,2})\s+năm\s+(\d{4})$/i);
  if (!calendarDate) throw new Error('Ngày viết thư không đúng định dạng lịch tiếng Việt.');

  const day = Number(calendarDate[1]);
  const month = Number(calendarDate[2]);
  const year = Number(calendarDate[3]);
  if (month < 1 || month > 12 || day < 1 || day > new Date(Date.UTC(year, month, 0)).getUTCDate()) {
    throw new Error('Ngày viết thư không hợp lệ.');
  }

  const dayLabel = String(day).padStart(2, '0');
  const monthLabel = String(month).padStart(2, '0');
  const yearLabel = String(year).padStart(4, '0');
  const writtenDateIso = `${yearLabel}-${monthLabel}-${dayLabel}`;
  const writtenDateLabel = `${dayLabel}.${monthLabel}.${yearLabel}`;
  const postmark = {
    day: dayLabel,
    month: MONTH_ABBREVIATIONS[month - 1],
    year: yearLabel
  };

  cursor += 1;
  while (cursor < lines.length && !lines[cursor].trim()) cursor += 1;
  const body = lines.slice(cursor).join('\n').replace(/\\\n/g, '\n').replace(/\n+$/, '');
  if (!body.trim()) throw new Error('Thư chưa có nội dung.');

  const blocks: TimePostOfficeContentBlock[] = [];
  for (const chunk of body.split(/\n[\t ]*\n+/)) {
    const image = parseImageBlock(chunk);
    if (image) {
      const previousBlock = blocks.at(-1);
      if (previousBlock?.type === 'image-gallery') {
        blocks[blocks.length - 1] = { type: 'image-gallery', images: [...previousBlock.images, image] };
      } else {
        blocks.push({ type: 'image-gallery', images: [image] });
      }
    } else {
      blocks.push({ type: 'paragraph', segments: parseInlineSegments(chunk) });
    }
  }
  const plainText = blocks
    .filter((block): block is Extract<TimePostOfficeContentBlock, { type: 'paragraph' }> => block.type === 'paragraph')
    .map((block) => block.segments.map((segment) => segment.text).join(''))
    .join('\n\n');

  return {
    title,
    writtenDateIso,
    writtenDateText,
    writtenDateLabel,
    postmark,
    blocks,
    plainText
  };
}

function parseImageBlock(source: string): TimePostOfficeImage | undefined {
  const match = source.match(/^!\[([^\]\n]+)\]\(<([^>\n]+)>\)$/);
  if (!match) return undefined;

  const alt = match[1].trim();
  const src = match[2].trim();
  const pathParts = src.split('/');
  const safeRelativePath = src.startsWith(TIME_POST_OFFICE_IMAGE_ROOT)
    && !src.startsWith('/')
    && !src.includes('\\')
    && !/[?#]/.test(src)
    && pathParts.every((part) => part !== '' && part !== '.' && part !== '..')
    && src.toLowerCase().endsWith('.webp');
  if (!alt || !safeRelativePath) throw new Error('Đường dẫn hoặc mô tả ảnh trong thư không hợp lệ.');

  const timestamp = alt.match(/\b(\d{2}:\d{2}:\d{2})\s+ngày\s+(\d{2}\.\d{2}\.\d{4})/i);
  const caption = timestamp ? `${timestamp[1]} · ${timestamp[2]}` : undefined;
  return caption ? { src, alt, caption } : { src, alt };
}

function parseInlineSegments(source: string): readonly TimePostOfficeSegment[] {
  const segments: TimePostOfficeSegment[] = [];
  const emphasisPattern = /\*\*([\s\S]+?)\*\*|\*([^*\n]+)\*/g;
  let cursor = 0;

  for (const match of source.matchAll(emphasisPattern)) {
    const index = match.index ?? 0;
    if (index > cursor) segments.push({ text: source.slice(cursor, index), style: 'plain' });
    if (match[1] !== undefined) segments.push({ text: match[1], style: 'bold' });
    else segments.push({ text: match[2], style: 'italic' });
    cursor = index + match[0].length;
  }

  if (cursor < source.length) segments.push({ text: source.slice(cursor), style: 'plain' });
  return segments;
}
