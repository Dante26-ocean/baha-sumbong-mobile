import { Image } from 'expo-image';
const art = {
  bell: require('../../../assets/images/resident/bell.svg'),
  search: require('../../../assets/images/resident/search.svg'),
  camera: require('../../../assets/images/resident/camera.svg'),
  list: require('../../../assets/images/resident/list.svg'),
  recent: require('../../../assets/images/resident/recent.svg'),
  arrow: require('../../../assets/images/resident/arrow.svg'),
  home: require('../../../assets/images/resident/home.svg'),
  profile: require('../../../assets/images/resident/profile.svg'),
  reports: require('../../../assets/images/resident/reports.svg'),
  create: require('../../../assets/images/resident/create.svg'),
  back: require('../../../assets/images/resident/back.svg'),
  find: require('../../../assets/images/resident/find.svg'),
  flood: require('../../../assets/images/resident/flood.svg'),
  waves: require('../../../assets/images/resident/waves.svg'),
  blocked: require('../../../assets/images/resident/blocked.svg'),
  damage: require('../../../assets/images/resident/damage.svg'),
  overflow: require('../../../assets/images/resident/overflow.svg'),
  other: require('../../../assets/images/resident/other.svg'),
  take: require('../../../assets/images/resident/take.svg'),
  gallery: require('../../../assets/images/resident/gallery.svg'),
  upload: require('../../../assets/images/resident/upload.svg'),
  success: require('../../../assets/images/resident/success.png'),
};
export type ArtName = keyof typeof art;
export function Art({
  name,
  size = 24,
  height = size,
}: {
  name: ArtName;
  size?: number;
  height?: number;
}) {
  return <Image contentFit="contain" source={art[name]} style={{ width: size, height }} />;
}
