/** Reduz uma imagem para caber em `max` px e devolve data URL (fica pequena para guardar no aparelho). */
export async function reduzirImagem(arquivo: Blob, max = 160, tipo = 'image/png', qualidade = 0.85): Promise<string> {
  const bmp = await createImageBitmap(arquivo);
  const esc = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * esc);
  c.height = Math.round(bmp.height * esc);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  return c.toDataURL(tipo, qualidade);
}
