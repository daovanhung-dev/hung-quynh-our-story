import type { HubItem } from '../models/hub.model';

export const EVENT_ITEMS: readonly HubItem[] = [
  {
    id: 'october-20-2026',
    category: 'event',
    title: 'Gửi vợ yêu · 20 tháng 10',
    description: 'Một lá thư thật dài, một khu vườn mùa hạ và một trời thương nhớ dành cho Quỳnh.',
    dateLabel: '20 · 10 · 2026',
    route: '/october-20',
    status: 'available'
  },
  {
    id: 'birthday-2026',
    category: 'event',
    title: 'Sinh nhật vợ yêu',
    description: 'Một món quà nhỏ dành riêng cho tuổi 22 của Quỳnh.',
    dateLabel: '05 · 09 · 2026',
    route: '/birthday',
    status: 'available'
  },
  {
    id: 'love-fight-2026',
    category: 'event',
    title: 'Dỗ Vợ — LOVE FIGHT',
    description: 'Vợ đang dỗi? Vào đây xử chồng một trận rồi mình làm lành ❤️',
    dateLabel: 'MỘT TRẬN LÀM LÀNH',
    route: '/love-fight',
    status: 'available'
  }
];

export const UTILITY_ITEMS: readonly HubItem[] = [
  {
    id: 'memory-museum',
    category: 'utility',
    title: 'Bảo tàng ký ức 3D',
    description: 'Đi bộ qua những căn phòng được dựng từ tất cả ngày chúng mình đã có nhau.',
    route: '/museum',
    status: 'available'
  },
  {
    id: 'time-post-office',
    category: 'utility',
    title: 'Bưu điện xuyên thời gian',
    description: 'Những tâm tư chồng gửi lại cho vợ qua từng năm tháng.',
    dateLabel: 'MỘT LÁ THƯ DÀNH CHO VỢ',
    route: '/time-post-office',
    status: 'available'
  }
];
