export type Picture = { svg: string; width: number; height: number; background: string };

const svgNamespace = 'http://www.w3.org/2000/svg';

export function fileNameOf(title: string, extension: 'svg' | 'png') {
  const base = title.normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-').toLowerCase().slice(0, 60);
  return (base || 'picture') + '.' + extension;
}

export function sizeOfSvg(svg: string): { width: number; height: number } {
  const box = /viewBox="\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)\s*"/.exec(svg);
  if (box) return { width: Math.ceil(Number(box[1])), height: Math.ceil(Number(box[2])) };
  const width = /\swidth="([\d.]+)(?:px)?"/.exec(svg);
  const height = /\sheight="([\d.]+)(?:px)?"/.exec(svg);
  return { width: Math.ceil(Number(width?.[1] ?? 800)), height: Math.ceil(Number(height?.[1] ?? 600)) };
}

export function standalone({ svg, width, height }: Picture) {
  let text = svg.replace(/^\s*<\?xml[^>]*>\s*/, '');
  if (!/^<svg[^>]*\sxmlns="/.test(text)) text = text.replace(/^<svg/, '<svg xmlns="' + svgNamespace + '"');
  text = text.replace(/^<svg([^>]*?)\s(width|height)="[^"]*"/, '<svg$1').replace(/^<svg([^>]*?)\s(width|height)="[^"]*"/, '<svg$1');
  text = text.replace(/^<svg/, '<svg width="' + width + '" height="' + height + '"');
  return '<?xml version="1.0" encoding="UTF-8"?>\n' + text;
}

function save(blob: Blob, name: string) {
  const href = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = href;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}

export function downloadSvg(picture: Picture, title: string) {
  save(new Blob([standalone(picture)], { type: 'image/svg+xml' }), fileNameOf(title, 'svg'));
}

export async function pngOf(picture: Picture, scale = 2): Promise<Blob> {
  const source = URL.createObjectURL(new Blob([standalone(picture)], { type: 'image/svg+xml' }));
  try {
    const image = new Image();
    image.width = picture.width;
    image.height = picture.height;
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('The picture could not be read.'));
      image.src = source;
    });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(picture.width * scale);
    canvas.height = Math.round(picture.height * scale);
    const context = canvas.getContext('2d');
    if (!context) throw new Error('This browser cannot make a PNG.');
    context.fillStyle = picture.background;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.scale(scale, scale);
    context.drawImage(image, 0, 0, picture.width, picture.height);
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('This browser cannot make a PNG.')), 'image/png'));
  } finally {
    URL.revokeObjectURL(source);
  }
}

export async function downloadPng(picture: Picture, title: string) {
  save(await pngOf(picture), fileNameOf(title, 'png'));
}
