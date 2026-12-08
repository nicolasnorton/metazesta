import * as THREE from 'three';

/**
 * Renders the timed typography, hairline rule, azimuth readout, and symmetrical
 * bottom signal ticks for the Optical Scan HUD onto a transparent 2x CanvasTexture.
 */
export function createScanInk() {
  const width = 976;
  const height = 492;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = false;

  let lastKey = '';

  const wordReveal = (detail, start, span = 0.16) =>
    Math.min(1, Math.max(0, (detail - start) / span));

  function update(detail, azimuthDeg) {
    const roundedDeg = Math.round(azimuthDeg);
    const quantDetail = Math.round(detail * 120);
    const key = `${quantDetail}:${roundedDeg}`;
    if (key === lastKey) return;
    lastKey = key;

    ctx.clearRect(0, 0, width, height);
    if (detail <= 0.005) {
      texture.needsUpdate = true;
      return;
    }

    const padX = 54;
    const wDot = wordReveal(detail, 0.04, 0.12);
    const wOptical = wordReveal(detail, 0.08, 0.14);
    const wScan = wordReveal(detail, 0.15, 0.14);
    const ruleGrow = wordReveal(detail, 0.22, 0.24);
    const wRyu = wordReveal(detail, 0.28, 0.16);
    const wJin = wordReveal(detail, 0.36, 0.16);
    const wDrag = wordReveal(detail, 0.44, 0.18);
    const wAzimuth = wordReveal(detail, 0.50, 0.18);
    const tickSpread = wordReveal(detail, 0.42, 0.45);

    ctx.textBaseline = 'alphabetic';

    // Top row: Crimson dot + OPTICAL SCAN
    if (wDot > 0.01) {
      ctx.save();
      ctx.globalAlpha = wDot;
      ctx.fillStyle = '#fa4f43';
      ctx.shadowColor = 'rgba(250, 79, 67, 0.85)';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(padX + 6, 86, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.font = '500 22px "Geist Mono", ui-monospace, SFMono-Regular, monospace';
    if (wOptical > 0.01) {
      ctx.save();
      ctx.globalAlpha = wOptical * 0.9;
      ctx.fillStyle = '#e8f1f5';
      ctx.fillText('OPTICAL', padX + 26, 94);
      ctx.restore();
    }
    if (wScan > 0.01) {
      ctx.save();
      ctx.globalAlpha = wScan * 0.9;
      ctx.fillStyle = '#e8f1f5';
      ctx.fillText('SCAN', padX + 144, 94);
      ctx.restore();
    }

    // Growing hairline rule beneath OPTICAL SCAN
    if (ruleGrow > 0.01) {
      ctx.save();
      ctx.globalAlpha = 0.28 * ruleGrow;
      ctx.strokeStyle = '#d4e5ee';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(padX, 118);
      ctx.lineTo(padX + 380 * ruleGrow, 118);
      ctx.stroke();
      ctx.restore();
    }

    // Display title: RYUJIN
    ctx.font = '200 66px "Encode Sans Expanded", Geist, Arial, sans-serif';
    const ryuW = ctx.measureText('RYU').width;
    if (wRyu > 0.01) {
      ctx.save();
      ctx.globalAlpha = wRyu * 0.96;
      ctx.fillStyle = '#fff8ed';
      ctx.fillText('RYU', padX, 206);
      ctx.restore();
    }
    if (wJin > 0.01) {
      ctx.save();
      ctx.globalAlpha = wJin * 0.96;
      ctx.fillStyle = '#fff8ed';
      ctx.fillText('JIN', padX + ryuW + 4, 206);
      ctx.restore();
    }

    // Drag instruction
    if (wDrag > 0.01) {
      ctx.save();
      ctx.globalAlpha = wDrag * 0.72;
      ctx.font = '400 22px Geist, Arial, sans-serif';
      ctx.fillStyle = '#d4dfe6';
      ctx.fillText('Drag to rotate', padX, 250);
      ctx.restore();
    }

    // Azimuth label + live angle readout
    if (wAzimuth > 0.01) {
      ctx.save();
      ctx.globalAlpha = wAzimuth * 0.68;
      ctx.font = '400 21px Geist, Arial, sans-serif';
      ctx.fillStyle = '#c9d7e0';
      ctx.fillText('Azimuth', padX, 344);

      ctx.globalAlpha = wAzimuth * 0.96;
      ctx.font = '300 42px "Geist Mono", ui-monospace, monospace';
      ctx.fillStyle = '#fff8ed';
      ctx.fillText(`${roundedDeg}°`, padX, 398);
      ctx.restore();
    }

    // Symmetrical bottom waveform tick marks drawn from the middle outward
    if (tickSpread > 0.01) {
      const totalTicks = 21;
      const midIdx = (totalTicks - 1) / 2;
      const baseX = 338;
      const spacing = 11;
      const baseY = 402;
      for (let i = 0; i < totalTicks; i++) {
        const distFromCenter = Math.abs(i - midIdx) / midIdx;
        const tickVis = Math.min(1, Math.max(0, (tickSpread - distFromCenter * 0.65) / 0.35));
        if (tickVis <= 0.01) continue;
        const envelope = Math.exp(-distFromCenter * distFromCenter * 2.4);
        const mod = 0.45 + 0.55 * Math.abs(Math.sin(i * 1.15 + azimuthDeg * 0.08));
        const h = (8 + 26 * envelope * mod) * tickVis;
        ctx.save();
        ctx.globalAlpha = (0.35 + 0.55 * envelope) * tickVis;
        ctx.fillStyle = i === midIdx ? '#fa4f43' : '#c6dce6';
        ctx.fillRect(baseX + (i - midIdx) * spacing, baseY - h, 2, h);
        ctx.restore();
      }
    }

    texture.needsUpdate = true;
  }

  return {
    texture,
    update,
    dispose() {
      texture.dispose();
    },
  };
}
