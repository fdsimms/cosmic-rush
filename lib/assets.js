const SPRITES = "gamedevtuts_sprites";

const SOURCES = {
  background: `${SPRITES}/Backgrounds/starfield.png`,
  ship: `${SPRITES}/Ship/Spritesheet_64x29_no_flame.png`,
  shipBoost: `${SPRITES}/Ship/Spritesheet_64x29.png`,
  alien0: `${SPRITES}/Enemy/eSpritesheet_40x30.png`,
  alien1: `${SPRITES}/Enemy/hue_shifted/eSpritesheet_40x30_hue1.png`,
  alien2: `${SPRITES}/Enemy/hue_shifted/eSpritesheet_40x30_hue2.png`,
  alien3: `${SPRITES}/Enemy/hue_shifted/eSpritesheet_40x30_hue3.png`,
  alien4: `${SPRITES}/Enemy/hue_shifted/eSpritesheet_40x30_hue4.png`,
  boss: `${SPRITES}/Boss/head_sheet.png`,
  orb: `${SPRITES}/Boss/hatch_sheet.png`,
  ring: `${SPRITES}/Boss/ring.png`,
};

export function loadImages() {
  const images = {};
  const loads = Object.entries(SOURCES).map(([name, src]) => {
    const image = new Image();
    image.src = src;
    images[name] = image;
    return image.decode();
  });
  return Promise.all(loads).then(() => images);
}
