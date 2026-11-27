import heroEditorial from '../assets/images/hero_menswear_editorial_1795131078483.jpg';
import cinematicHeroDesktop from '../assets/images/cinematic_hero_desktop_1795449952148.jpg';
import cinematicHeroMobile from '../assets/images/cinematic_hero_mobile_1795449952235.jpg';
import fabricMerinoTwill from '../assets/images/fabric_merino_twill_1795316628288.jpg';
import fabricSupimaCotton from '../assets/images/fabric_supima_cotton_1795316629151.jpg';
import fabricCashmereKnit from '../assets/images/fabric_cashmere_knit_1795316627818.jpg';
import fabricSilkLinen from '../assets/images/fabric_silk_linen_1795316628388.jpg';
import tshirtsPolos from '../assets/images/cat_tshirts_polos_1795131077865.jpg';
import shirtsTailoring from '../assets/images/cat_shirts_tailoring_1795131078589.jpg';
import outerwearKnitwear from '../assets/images/cat_outerwear_knitwear_1795131078324.jpg';
import traditionalMenswear from '../assets/images/cat_traditional_menswear_1795131078903.jpg';
import footwearAccessories from '../assets/images/cat_footwear_accessories_1795131078319.jpg';

export const HERO_FABRIC_VIDEO_SRC = '/assets/videos/hero-fabrics.mp4';

export const MEDIA_MAP: Record<string, string> = {
  hero_editorial: heroEditorial,
  cinematic_hero_desktop: cinematicHeroDesktop,
  cinematic_hero_mobile: cinematicHeroMobile,
  fabric_merino_twill: fabricMerinoTwill,
  fabric_supima_cotton: fabricSupimaCotton,
  fabric_cashmere_knit: fabricCashmereKnit,
  fabric_silk_linen: fabricSilkLinen,
  tshirts_polos: tshirtsPolos,
  shirts_tailoring: shirtsTailoring,
  outerwear_knitwear: outerwearKnitwear,
  traditional_menswear: traditionalMenswear,
  footwear_accessories: footwearAccessories,
};

export function resolveProductMedia(mediaKey?: string | null): string {
  if (!mediaKey) return heroEditorial;
  const trimmed = mediaKey.trim();
  if (trimmed.startsWith('media:')) {
    const key = trimmed.slice('media:'.length);
    if (MEDIA_MAP[key]) return MEDIA_MAP[key];
  }
  if (MEDIA_MAP[trimmed]) {
    return MEDIA_MAP[trimmed];
  }
  if (
    trimmed.startsWith('/') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('data:')
  ) {
    return trimmed;
  }
  return heroEditorial;
}
