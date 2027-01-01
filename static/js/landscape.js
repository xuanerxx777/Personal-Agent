// Ink ridges in the masthead. The fixed seed keeps the grain still on resize.
export function landscape(canvas) {
  const width = 1320;
  const height = 320;
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  let seed = 83;
  function random() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, "#e3ede8");
  sky.addColorStop(0.68, "#f9edd3");
  sky.addColorStop(1, "#efdbc0");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = "#f7894f";
  ctx.beginPath();
  ctx.arc(956, 136, 73, 0, Math.PI * 2);
  ctx.fill();

  const layers = [
    ["#c9d6c3", [220,193,209,170,196,147,182,162,190,137,167,104,134,88]],
    ["#a9c2b4", [257,186,210,185,167,194,202,181,212,174,191,162,125,145]],
    ["#759f92", [300,226,242,175,204,167,194,212,196,227,200,191,170,121]],
    ["#44766d", [315,310,270,229,225,244,264,237,263,239,211,229,187,169]],
    ["#205148", [345,341,315,278,245,269,250,282,303,273,291,238,216,202]],
  ];
  for (const [color, points] of layers) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, height);
    let roughness = 0;
    for (let x = 0; x < width; x++) {
      const offset = x / width * (points.length - 1);
      const i = Math.floor(offset);
      const t = offset - i;
      roughness = roughness * 0.95 + (random() - 0.5) * 3;
      const y = points[i] * (1 - t) + points[i + 1] * t + roughness;
      ctx.lineTo(x, y + Math.sin(x / 11) * 2);
    }
    ctx.lineTo(width, height);
    ctx.fill();
  }
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = "#22493e";
  for (const [x, y, size] of [[719, 86, 14], [761, 66, 10], [797, 95, 8], [685, 63, 7]]) {
    ctx.beginPath();
    ctx.moveTo(x - size, y - 3);
    ctx.quadraticCurveTo(x - 4, y - 3, x, y + 4);
    ctx.quadraticCurveTo(x + 4, y - 4, x + size, y - 6);
    ctx.stroke();
  }
  const pixels = ctx.getImageData(0, 0, width, height);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const grain = (random() - 0.5) * 19;
    for (let c = 0; c < 3; c++) pixels.data[i + c] += grain;
  }
  ctx.putImageData(pixels, 0, 0);
}
