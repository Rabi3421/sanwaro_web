// Rebuild deployment-sized assets from the imagegen originals. Run from web/.
const sharp = require('sharp');
const fs = require('node:fs/promises');
const path = require('node:path');

const output = path.resolve(__dirname, '../public/assets/brand');
const terracotta = '#B56F4A';
const cream = '#FAF9F7';
const svg = (body, width, height) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${body}</svg>`
  );

async function silhouette(source, color) {
  // Preserve the generated alpha and silhouette; standardise the ink for brand consistency.
  const { data, info } = await sharp(source)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const rgb = color.match(/[a-f\d]{2}/gi).map((v) => parseInt(v, 16));
  for (let p = 0; p < data.length; p += 4) {
    data[p] = rgb[0];
    data[p + 1] = rgb[1];
    data[p + 2] = rgb[2];
  }
  return sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } })
    .trim()
    .png()
    .toBuffer();
}

async function tile(mark, size, fraction = 0.72) {
  const symbol = await sharp(mark)
    .resize(Math.round(size * fraction), Math.round(size * fraction), { fit: 'inside' })
    .toBuffer();
  return sharp({ create: { width: size, height: size, channels: 4, background: terracotta } })
    .composite([{ input: symbol, gravity: 'centre' }])
    .png()
    .toBuffer();
}

async function main() {
  const mark = await silhouette(path.join(output, 'source/mark-generated.png'), terracotta);
  const lightMark = await silhouette(path.join(output, 'source/mark-generated.png'), cream);
  const lockup = await silhouette(path.join(output, 'source/lockup-generated.png'), terracotta);
  const lightLockup = await silhouette(path.join(output, 'source/lockup-generated.png'), cream);
  for (const [name, image] of [
    ['mark-terracotta', mark],
    ['mark-cream', lightMark],
  ]) {
    await sharp(image)
      .resize(512, 512, { fit: 'contain', background: '#00000000' })
      .toFile(path.join(output, `${name}.png`));
  }
  for (const [name, image] of [
    ['logo-terracotta', lockup],
    ['logo-cream', lightLockup],
  ]) {
    await sharp(image)
      .resize({ width: 1600 })
      .toFile(path.join(output, `${name}.png`));
  }
  const icon = await tile(lightMark, 1024);
  await fs.writeFile(path.join(output, 'app-icon-1024.png'), icon);
  for (const [name, size] of [
    ['favicon-16', 16],
    ['favicon-32', 32],
    ['favicon-48', 48],
    ['apple-touch-icon', 180],
    ['icon-192', 192],
    ['icon-512', 512],
  ]) {
    await sharp(icon)
      .resize(size, size)
      .toFile(path.join(output, `${name}.png`));
  }
  await fs.writeFile(path.join(output, 'icon-maskable-512.png'), await tile(lightMark, 512, 0.6));

  // ICO directory with PNG payloads for each supported browser-tab size.
  const sizes = [16, 32, 48];
  const payloads = await Promise.all(
    sizes.map((size) => sharp(icon).resize(size, size).png().toBuffer())
  );
  const directory = Buffer.alloc(6 + sizes.length * 16);
  directory.writeUInt16LE(1, 2);
  directory.writeUInt16LE(sizes.length, 4);
  let offset = directory.length;
  sizes.forEach((size, i) => {
    const entry = 6 + i * 16;
    directory[entry] = size;
    directory[entry + 1] = size;
    directory.writeUInt16LE(1, entry + 4);
    directory.writeUInt16LE(32, entry + 6);
    directory.writeUInt32LE(payloads[i].length, entry + 8);
    directory.writeUInt32LE(offset, entry + 12);
    offset += payloads[i].length;
  });
  await fs.writeFile(
    path.resolve(output, '../../favicon.ico'),
    Buffer.concat([directory, ...payloads])
  );

  const socialLogo = await sharp(lockup).resize({ width: 670 }).toBuffer();
  const socialType = svg(
    `<text x="600" y="413" text-anchor="middle" font-family="sans-serif" font-size="29" fill="#5C5751" letter-spacing="3">Discover. Choose. Book.</text><text x="600" y="535" text-anchor="middle" font-family="sans-serif" font-size="18" fill="#7A4429">SALONS · BEAUTY · GROOMING</text><path d="M540 470h120" stroke="#B56F4A" stroke-width="2"/>`,
    1200,
    630
  );
  await sharp({ create: { width: 1200, height: 630, channels: 3, background: cream } })
    .composite([{ input: socialLogo, left: 265, top: 140 }, { input: socialType }])
    .png()
    .toFile(path.join(output, 'social-card.png'));

  const darkLogo = await sharp(lightLockup).resize({ width: 480 }).toBuffer();
  const primaryLogo = await sharp(lockup).resize({ width: 480 }).toBuffer();
  const iconPreview = await sharp(icon).resize(180, 180).toBuffer();
  const darkPanel = svg(
    '<rect x="620" y="0" width="620" height="390" fill="#241D19"/><text x="60" y="65" fill="#7A4429" font-family="sans-serif" font-size="15" letter-spacing="3">SANWARO / BRAND ASSETS</text><text x="60" y="435" fill="#7A4429" font-family="sans-serif" font-size="16">App icon</text><text x="360" y="435" fill="#7A4429" font-family="sans-serif" font-size="16">Browser icons · 16 / 32 / 48 px</text><text x="730" y="435" fill="#7A4429" font-family="sans-serif" font-size="16">Terracotta / Cream / Ink</text><rect x="730" y="475" width="120" height="120" rx="12" fill="#B56F4A"/><rect x="870" y="475" width="120" height="120" rx="12" fill="#F3E4D8"/><rect x="1010" y="475" width="120" height="120" rx="12" fill="#241D19"/>',
    1240,
    720
  );
  const tiny = await Promise.all(sizes.map((size) => sharp(icon).resize(size, size).toBuffer()));
  await sharp({ create: { width: 1240, height: 720, channels: 3, background: cream } })
    .composite([
      { input: darkPanel },
      { input: primaryLogo, left: 65, top: 155 },
      { input: darkLogo, left: 690, top: 155 },
      { input: iconPreview, left: 60, top: 475 },
      ...tiny.map((input, i) => ({ input, left: 360 + i * 90, top: 515 })),
    ])
    .png()
    .toFile(path.join(output, 'brand-preview.png'));
  console.log('Brand assets rebuilt in public/assets/brand; favicon.ico updated.');
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
