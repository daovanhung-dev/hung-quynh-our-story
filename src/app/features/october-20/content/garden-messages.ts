import type { GardenHotspotId } from '../scene/garden-interactions';

export interface GardenMessage {
  readonly id: GardenHotspotId;
  readonly buttonLabel: string;
  readonly title: string;
  readonly message: string;
}

export const GARDEN_MESSAGES: readonly GardenMessage[] = [
  {
    id: 'rose-red',
    buttonLabel: 'Khóm hồng đỏ',
    title: 'Một đóa hồng đỏ',
    message: 'Mỗi đóa hồng đỏ là một lời nhắc nhỏ: ở nơi xa, luôn có người nhớ và thương vợ.'
  },
  {
    id: 'rose-pink',
    buttonLabel: 'Khóm hồng phấn',
    title: 'Dịu dàng như em',
    message: 'Sự dịu dàng của vợ làm những ngày xa nhau bớt dài. Chồng luôn tin hai đứa mình sẽ cùng đi qua mọi mùa.'
  },
  {
    id: 'bench',
    buttonLabel: 'Chiếc ghế đôi',
    title: 'Nơi mình ngồi cạnh nhau',
    message: 'Chiếc ghế nhỏ vẫn ở đây, chờ ngày hai đứa mình lại ngồi cạnh nhau ngắm vườn nhà.'
  },
  {
    id: 'letter-box',
    buttonLabel: 'Hộp thư của chồng',
    title: 'Bức thư ngày 20/10',
    message: 'Những dòng thư vẫn ở đây, nguyên vẹn như lúc chồng gửi vợ.'
  },
  {
    id: 'lantern',
    buttonLabel: 'Đèn vườn chiều',
    title: 'Một chút ánh đèn',
    message: 'Bật đèn lên, mình cùng ngắm khu vườn trong buổi tối dịu dàng nhé.'
  },
  {
    id: 'bridge-water',
    buttonLabel: 'Cầu gỗ và ao sen',
    title: 'Qua chiếc cầu nhỏ',
    message: 'Dù cách nhau ngàn dặm, thương nhớ vẫn tìm về nhau.'
  },
  {
    id: 'butterfly',
    buttonLabel: 'Cánh bướm mùa hạ',
    title: 'Có một cánh bướm đậu bên hoa',
    message: 'Một chút bình yên và lời chúc vợ có một ngày 20/10 thật ấm áp.'
  }
] as const;
