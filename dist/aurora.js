(() => {
  const layers = [...document.querySelectorAll("#aurora img")];
  // First a solitary arc, then a second, rayed curtain as the nights lengthen.
  const nights = [
    [0, 0], [0.14, 0], [0.24, 0.02], [0.36, 0.07],
    [0.49, 0.17], [0.63, 0.33], [0.78, 0.52], [0.94, 0.75],
  ];
  let level = 0;
  window.beaconAurora = {
    setLevel(count) {
      level = Math.max(0, Math.min(7, count));
      layers.forEach((layer, i) => {
        layer.style.opacity = nights[level][i];
      });
    },
    async drawCard(ctx, width, height) {
      const opacity = nights[level];
      if (!opacity[0]) return;
      await Promise.all(layers.map((layer) => layer.decode()));
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      for (const [i, layer] of layers.entries()) {
        ctx.globalAlpha = opacity[i];
        ctx.drawImage(layer, -0.38 * width, 0, 1.56 * width, 0.46 * height);
      }
      ctx.restore();
    },
  };
})();
