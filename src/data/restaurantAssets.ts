import oCapoteCoverBanner from '../assets/images/o_capote_cover_banner_1795696542930.jpg';
import { O_CAPOTE_COVER_SENTINEL } from './oCapoteMenu';

export function resolveRestaurantCoverSrc(rawCover?: string): {
  src: string;
  isIllustrative: boolean;
} {
  if (!rawCover || rawCover === O_CAPOTE_COVER_SENTINEL) {
    return {
      src: oCapoteCoverBanner,
      isIllustrative: true,
    };
  }
  return {
    src: rawCover,
    isIllustrative: false,
  };
}
