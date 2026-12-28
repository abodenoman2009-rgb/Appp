import * as THREE from 'three';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function configureTex(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  isColor = true,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export interface TextureLibrary {
  asphalt: THREE.CanvasTexture;
  damagedAsphalt: THREE.CanvasTexture;
  gravel: THREE.CanvasTexture;
  mud: THREE.CanvasTexture;
  roadBump: THREE.CanvasTexture;
  yemeniTowerDark: THREE.CanvasTexture;
  yemeniTowerWarm: THREE.CanvasTexture;
  yemeniModern: THREE.CanvasTexture;
  yemeniOldWhite: THREE.CanvasTexture;
  commercialGlass: THREE.CanvasTexture;
  hospitalFacade: THREE.CanvasTexture;
  stoneFoundation: THREE.CanvasTexture;
  shopSigns: THREE.CanvasTexture[];
  contactShadow: THREE.CanvasTexture;
  dashboard: THREE.CanvasTexture;
  taxiSign: THREE.CanvasTexture;
  licensePlate: THREE.CanvasTexture;
  createRoadSignTexture: (arabic: string, english: string, bg?: string) => THREE.CanvasTexture;
  createShopSignTexture: (arabic: string, bg?: string, fg?: string) => THREE.CanvasTexture;
  dispose: () => void;
}

export function createTextureLibrary(maxAnisotropy: number): TextureLibrary {
  const aniso = Math.min(8, Math.max(1, maxAnisotropy));
  const disposable: THREE.CanvasTexture[] = [];
  const track = (t: THREE.CanvasTexture) => {
    disposable.push(t);
    return t;
  };

  // 1. Crisp Asphalt Road Texture (u = width across road, v = length along road)
  const [ac, actx] = makeCanvas(512, 512);
  actx.fillStyle = '#33363a';
  actx.fillRect(0, 0, 512, 512);
  // Subtle tire wear bands
  actx.fillStyle = 'rgba(20, 22, 24, 0.25)';
  actx.fillRect(92, 0, 68, 512);
  actx.fillRect(352, 0, 68, 512);
  // Aggregate noise
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 38 + Math.floor(Math.random() * 44);
    actx.fillStyle = `rgb(${v},${v + 1},${v + 2})`;
    actx.fillRect(x, y, 2, 2);
  }
  // Dusty edge shoulders
  const leftDust = actx.createLinearGradient(0, 0, 48, 0);
  leftDust.addColorStop(0, 'rgba(130, 118, 96, 0.55)');
  leftDust.addColorStop(1, 'rgba(130, 118, 96, 0)');
  actx.fillStyle = leftDust;
  actx.fillRect(0, 0, 48, 512);
  const rightDust = actx.createLinearGradient(512, 0, 464, 0);
  rightDust.addColorStop(0, 'rgba(130, 118, 96, 0.55)');
  rightDust.addColorStop(1, 'rgba(130, 118, 96, 0)');
  actx.fillStyle = rightDust;
  actx.fillRect(464, 0, 48, 512);
  // Solid white outer lane lines
  actx.fillStyle = '#dcdad2';
  actx.fillRect(28, 0, 8, 512);
  actx.fillRect(476, 0, 8, 512);
  // Dashed yellow/amber Yemeni center line
  actx.fillStyle = '#d9b24c';
  for (let y = 0; y < 512; y += 128) {
    actx.fillRect(250, y + 18, 12, 74);
  }
  const asphalt = track(configureTex(ac, aniso, true, 1, 1));

  // 2. Damaged Yemeni Asphalt (tar patches, cracks, faded paint)
  const [dc, dctx] = makeCanvas(512, 512);
  dctx.drawImage(ac, 0, 0);
  // Dark asphalt repair patches
  dctx.fillStyle = 'rgba(28, 29, 32, 0.58)';
  dctx.fillRect(60, 80, 145, 78);
  dctx.fillRect(300, 290, 130, 110);
  // Cracks
  dctx.strokeStyle = 'rgba(12, 12, 14, 0.75)';
  dctx.lineWidth = 2;
  for (let k = 0; k < 12; k++) {
    dctx.beginPath();
    let cx = Math.random() * 512;
    let cy = Math.random() * 512;
    dctx.moveTo(cx, cy);
    for (let s = 0; s < 5; s++) {
      cx += (Math.random() - 0.5) * 44;
      cy += (Math.random() - 0.5) * 44;
      dctx.lineTo(cx, cy);
    }
    dctx.stroke();
  }
  // Dust overlay
  dctx.fillStyle = 'rgba(146, 132, 102, 0.16)';
  dctx.fillRect(0, 0, 512, 512);
  const damagedAsphalt = track(configureTex(dc, aniso, true, 1, 1));

  // 3. Gravel Mountain Track
  const [gc, gctx] = makeCanvas(512, 512);
  gctx.fillStyle = '#8b7b63';
  gctx.fillRect(0, 0, 512, 512);
  // Tire ruts
  gctx.fillStyle = 'rgba(92, 78, 60, 0.35)';
  gctx.fillRect(96, 0, 74, 512);
  gctx.fillRect(342, 0, 74, 512);
  for (let i = 0; i < 8000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const tone = 95 + Math.floor(Math.random() * 75);
    gctx.fillStyle = `rgb(${tone + 12},${tone},${tone - 18})`;
    const sz = 2 + Math.floor(Math.random() * 4);
    gctx.fillRect(x, y, sz, sz);
  }
  const gravel = track(configureTex(gc, aniso, true, 1, 1));

  // 4. Mud / Farm Track
  const [mc, mctx] = makeCanvas(512, 512);
  mctx.fillStyle = '#5a4937';
  mctx.fillRect(0, 0, 512, 512);
  mctx.fillStyle = 'rgba(42, 32, 22, 0.45)';
  mctx.fillRect(88, 0, 84, 512);
  mctx.fillRect(340, 0, 84, 512);
  for (let i = 0; i < 5000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 52 + Math.floor(Math.random() * 42);
    mctx.fillStyle = `rgb(${v + 18},${v + 6},${v - 8})`;
    mctx.fillRect(x, y, 4, 3);
  }
  const mud = track(configureTex(mc, aniso, true, 1, 1));

  // 5. Road bump map (grayscale)
  const [bc, bctx] = makeCanvas(256, 256);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 6000; i++) {
    const v = 90 + Math.floor(Math.random() * 76);
    bctx.fillStyle = `rgb(${v},${v},${v})`;
    bctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const roadBump = track(configureTex(bc, aniso, false, 2, 2));

  // Helper: Yemeni multi-story stone building facade with iconic Qamariya stained glass arches!
  function buildYemeniFacade(
    baseColor: string,
    stoneTint: string,
    trimColor: string,
    floors: number,
    cols: number,
    withCommercialGround: boolean,
  ): THREE.CanvasTexture {
    const [c, ctx] = makeCanvas(512, 512);
    ctx.fillStyle = baseColor;
    ctx.fillRect(0, 0, 512, 512);

    // Dressed stone masonry courses
    const courseH = 16;
    for (let y = 0; y < 512; y += courseH) {
      const offset = (Math.floor(y / courseH) % 2) * 18;
      ctx.strokeStyle = 'rgba(0,0,0,0.16)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
      for (let x = -offset; x < 512; x += 36) {
        const shade = (Math.random() - 0.5) * 18;
        ctx.fillStyle = shade > 0 ? `rgba(255,255,255,${shade / 250})` : `rgba(0,0,0,${-shade / 200})`;
        ctx.fillRect(x, y, 36, courseH);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + courseH);
        ctx.stroke();
      }
    }
    // Slight warm/dark weathering band
    ctx.fillStyle = stoneTint;
    ctx.fillRect(0, 0, 512, 512);

    // White gypsum horizontal string courses (Yemeni guss belt!)
    const usableTop = 28;
    const groundH = withCommercialGround ? 105 : 0;
    const bodyH = 512 - usableTop - groundH;
    const floorH = bodyH / floors;

    for (let f = 0; f < floors; f++) {
      const fy = usableTop + f * floorH;
      // Decorative white frieze band between floors
      ctx.fillStyle = trimColor;
      ctx.fillRect(0, fy - 7, 512, 7);
      // Small sawtooth gypsum geometric trim
      for (let tx = 0; tx < 512; tx += 16) {
        ctx.fillRect(tx, fy, 8, 4);
      }

      // Windows with white arched frames and glowing Qamariya semicircular fanlights
      const colW = 512 / cols;
      for (let col = 0; col < cols; col++) {
        const cx = col * colW + colW * 0.5;
        const winW = Math.min(44, colW * 0.44);
        const winH = Math.min(54, floorH * 0.58);
        const wy = fy + floorH * 0.28;

        // White gypsum outer surround
        ctx.fillStyle = trimColor;
        ctx.fillRect(cx - winW * 0.5 - 7, wy - 4, winW + 14, winH + 10);
        ctx.beginPath();
        ctx.arc(cx, wy, winW * 0.5 + 7, Math.PI, 0);
        ctx.fill();

        // Dark recessed window glass
        ctx.fillStyle = '#1b2630';
        ctx.fillRect(cx - winW * 0.5, wy, winW, winH);

        // Wooden mullion crossbars
        ctx.fillStyle = '#5c422c';
        ctx.fillRect(cx - 2, wy, 4, winH);
        ctx.fillRect(cx - winW * 0.5, wy + winH * 0.48, winW, 3);

        // Iconic stained-glass Qamariya semicircular arch!
        const qR = winW * 0.5;
        ctx.beginPath();
        ctx.arc(cx, wy - 2, qR, Math.PI, 0);
        const qGrad = ctx.createRadialGradient(cx, wy - 2, 2, cx, wy - 2, qR);
        qGrad.addColorStop(0, '#f3d16b');
        qGrad.addColorStop(0.55, '#c8603a');
        qGrad.addColorStop(1, '#265c4b');
        ctx.fillStyle = qGrad;
        ctx.fill();
        // White plaster tracery rim
        ctx.strokeStyle = trimColor;
        ctx.lineWidth = 3;
        ctx.stroke();
      }
    }

    // Commercial ground-floor rolling shutters & shop awnings
    if (withCommercialGround) {
      const gy = 512 - groundH;
      ctx.fillStyle = trimColor;
      ctx.fillRect(0, gy - 8, 512, 8);
      ctx.fillStyle = '#47423a';
      ctx.fillRect(0, gy, 512, groundH);
      const bays = 3;
      const bayW = 512 / bays;
      const awningColors = ['#205e47', '#8b302a', '#284c70'];
      for (let b = 0; b < bays; b++) {
        const bx = b * bayW + 12;
        const bw = bayW - 24;
        // Metal shutter door
        ctx.fillStyle = '#2d3339';
        ctx.fillRect(bx, gy + 26, bw, groundH - 26);
        ctx.strokeStyle = 'rgba(255,255,255,0.08)';
        ctx.lineWidth = 2;
        for (let sy = gy + 32; sy < 512; sy += 7) {
          ctx.beginPath();
          ctx.moveTo(bx, sy);
          ctx.lineTo(bx + bw, sy);
          ctx.stroke();
        }
        // Colorful shop fascia
        ctx.fillStyle = awningColors[b % awningColors.length];
        ctx.fillRect(bx - 4, gy + 2, bw + 8, 22);
      }
    }

    // Top parapet gypsum crenelation
    ctx.fillStyle = trimColor;
    ctx.fillRect(0, 0, 512, 16);
    for (let x = 0; x < 512; x += 28) {
      ctx.fillRect(x, 16, 14, 10);
    }

    return track(configureTex(c, aniso, true, 1, 1));
  }

  const yemeniTowerDark = buildYemeniFacade('#5e564d', 'rgba(30,24,18,0.12)', '#f2ede1', 4, 4, true);
  const yemeniTowerWarm = buildYemeniFacade('#b89a74', 'rgba(92,58,32,0.08)', '#f8f5ec', 4, 4, true);
  const yemeniOldWhite = buildYemeniFacade('#d7cfc1', 'rgba(110,94,70,0.08)', '#faf7f0', 5, 3, false);
  const yemeniModern = buildYemeniFacade('#c9c5bc', 'rgba(60,65,70,0.06)', '#e8e5dd', 4, 5, true);

  // 5b. Commercial glass curtain-wall facade (for banks, malls, hotels along Taiz St)
  const [cgc, cgctx] = makeCanvas(512, 512);
  cgctx.fillStyle = '#c4c0b7';
  cgctx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 96) {
    cgctx.fillStyle = '#1b3545';
    cgctx.fillRect(10, y + 12, 492, 68);
    const glGrad = cgctx.createLinearGradient(0, y + 12, 512, y + 80);
    glGrad.addColorStop(0, 'rgba(130, 195, 224, 0.22)');
    glGrad.addColorStop(0.45, 'rgba(20, 45, 62, 0.1)');
    glGrad.addColorStop(1, 'rgba(165, 210, 232, 0.28)');
    cgctx.fillStyle = glGrad;
    cgctx.fillRect(10, y + 12, 492, 68);
    cgctx.fillStyle = '#9aa3aa';
    for (let x = 10; x <= 502; x += 62) {
      cgctx.fillRect(x, y + 12, 5, 68);
    }
    cgctx.fillStyle = '#dedad1';
    cgctx.fillRect(0, y, 512, 12);
  }
  // Commercial ground floor arcade
  cgctx.fillStyle = '#2c3338';
  cgctx.fillRect(0, 404, 512, 108);
  for (let x = 18; x < 500; x += 120) {
    cgctx.fillStyle = '#1e3c4c';
    cgctx.fillRect(x, 424, 96, 82);
    cgctx.fillStyle = '#d9aa4e';
    cgctx.fillRect(x - 4, 412, 104, 12);
  }
  const commercialGlass = track(configureTex(cgc, aniso, true, 1, 1));

  // 5c. Hospital / public institutional concrete facade
  const [hc, hctx] = makeCanvas(512, 512);
  hctx.fillStyle = '#ece9e1';
  hctx.fillRect(0, 0, 512, 512);
  hctx.fillStyle = '#1f6b64';
  hctx.fillRect(0, 408, 512, 16);
  for (let f = 0; f < 4; f++) {
    const fy = 26 + f * 96;
    hctx.fillStyle = '#d9d4c7';
    hctx.fillRect(0, fy - 6, 512, 6);
    for (let c = 0; c < 6; c++) {
      const cx = 18 + c * 82;
      hctx.fillStyle = '#273a44';
      hctx.fillRect(cx, fy + 14, 58, 52);
      hctx.fillStyle = '#c8c3b8';
      hctx.fillRect(cx + 27, fy + 14, 4, 52);
    }
  }
  hctx.fillStyle = '#d5d0c4';
  hctx.fillRect(0, 424, 512, 88);
  hctx.fillStyle = '#253238';
  for (let c = 0; c < 4; c++) {
    hctx.fillRect(28 + c * 124, 444, 72, 68);
  }
  const hospitalFacade = track(configureTex(hc, aniso, true, 1, 1));

  // 5d. Rough dark Yemeni basalt stone foundation & retaining wall masonry
  const [sfc, sfctx] = makeCanvas(512, 512);
  sfctx.fillStyle = '#47433e';
  sfctx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 32) {
    const off = (Math.floor(y / 32) % 2) * 28;
    for (let x = -off; x < 512; x += 56) {
      const shade = 58 + Math.floor(Math.random() * 34);
      sfctx.fillStyle = `rgb(${shade + 6},${shade + 2},${shade - 2})`;
      sfctx.fillRect(x + 2, y + 2, 52, 28);
    }
  }
  const stoneFoundation = track(configureTex(sfc, aniso, true, 2, 1));

  // 6. Arabic Shop Signs
  const signTexts: Array<{ ar: string; bg: string; fg: string }> = [
    { ar: 'مطعم إب السياحي', bg: '#184d3a', fg: '#f6d575' },
    { ar: 'سوبرماركت تعز', bg: '#8c2824', fg: '#ffffff' },
    { ar: 'مقهى الجبل الأخضر', bg: '#1f362d', fg: '#e9dec3' },
    { ar: 'صيدلية الشفاء', bg: '#1c5c75', fg: '#ffffff' },
    { ar: 'قطع غيار تويوتا', bg: '#22262b', fg: '#f0b83a' },
    { ar: 'بقالة الأمانة', bg: '#915b20', fg: '#ffffff' },
  ];
  const shopSigns = signTexts.map((s) => {
    const [sc, sctx] = makeCanvas(512, 128);
    sctx.fillStyle = s.bg;
    sctx.fillRect(0, 0, 512, 128);
    sctx.strokeStyle = s.fg;
    sctx.lineWidth = 6;
    sctx.strokeRect(8, 8, 496, 112);
    sctx.fillStyle = s.fg;
    sctx.font = 'bold 54px Cairo, Arial, sans-serif';
    sctx.textAlign = 'center';
    sctx.textBaseline = 'middle';
    sctx.fillText(s.ar, 256, 66);
    return track(configureTex(sc, aniso, true, 1, 1));
  });

  // 7. Soft Radial Contact Shadow Disc
  const [csc, csctx] = makeCanvas(128, 128);
  const grad = csctx.createRadialGradient(64, 64, 8, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0,0,0,0.68)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.34)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  csctx.fillStyle = grad;
  csctx.fillRect(0, 0, 128, 128);
  const contactShadow = track(configureTex(csc, 1, true, 1, 1));
  contactShadow.wrapS = THREE.ClampToEdgeWrapping;
  contactShadow.wrapT = THREE.ClampToEdgeWrapping;

  // 8. Interior Dashboard Gauge Cluster
  const [dbc, dbctx] = makeCanvas(512, 192);
  dbctx.fillStyle = '#101417';
  dbctx.fillRect(0, 0, 512, 192);
  dbctx.strokeStyle = '#2d3740';
  dbctx.lineWidth = 4;
  dbctx.strokeRect(6, 6, 500, 180);
  // Left RPM dial
  dbctx.beginPath();
  dbctx.arc(140, 102, 68, Math.PI * 0.75, Math.PI * 2.25);
  dbctx.strokeStyle = '#7e909f';
  dbctx.lineWidth = 5;
  dbctx.stroke();
  dbctx.beginPath();
  dbctx.arc(140, 102, 68, Math.PI * 1.9, Math.PI * 2.25);
  dbctx.strokeStyle = '#d9483b';
  dbctx.lineWidth = 7;
  dbctx.stroke();
  dbctx.fillStyle = '#d8dee4';
  dbctx.font = 'bold 18px sans-serif';
  dbctx.textAlign = 'center';
  dbctx.fillText('RPM', 140, 148);
  // Right Speed dial
  dbctx.beginPath();
  dbctx.arc(372, 102, 68, Math.PI * 0.75, Math.PI * 2.25);
  dbctx.strokeStyle = '#d8dee4';
  dbctx.lineWidth = 5;
  dbctx.stroke();
  dbctx.fillText('KM/H', 372, 148);
  // Center digital panel
  dbctx.fillStyle = '#1c2a24';
  dbctx.fillRect(226, 48, 60, 96);
  dbctx.fillStyle = '#e6b85c';
  dbctx.font = 'bold 28px monospace';
  dbctx.fillText('IBB', 256, 98);
  const dashboard = track(configureTex(dbc, aniso, true, 1, 1));

  // 9. Taxi Roof Sign
  const [tc, tctx] = makeCanvas(256, 96);
  tctx.fillStyle = '#f2be26';
  tctx.fillRect(0, 0, 256, 96);
  tctx.strokeStyle = '#111111';
  tctx.lineWidth = 8;
  tctx.strokeRect(4, 4, 248, 88);
  tctx.fillStyle = '#111111';
  tctx.font = 'bold 52px Cairo, Arial, sans-serif';
  tctx.textAlign = 'center';
  tctx.textBaseline = 'middle';
  tctx.fillText('تاكسي', 128, 50);
  const taxiSign = track(configureTex(tc, aniso, true, 1, 1));

  // 10. Yemen License Plate
  const [lpc, lpctx] = makeCanvas(256, 96);
  lpctx.fillStyle = '#f2f2ee';
  lpctx.fillRect(0, 0, 256, 96);
  lpctx.fillStyle = '#b72828';
  lpctx.fillRect(0, 0, 256, 20);
  lpctx.fillStyle = '#121212';
  lpctx.fillRect(0, 76, 256, 20);
  lpctx.fillStyle = '#151515';
  lpctx.font = 'bold 34px monospace';
  lpctx.textAlign = 'center';
  lpctx.fillText('11 · 44821', 128, 60);
  lpctx.fillStyle = '#ffffff';
  lpctx.font = 'bold 14px sans-serif';
  lpctx.fillText('YEMEN · إب', 128, 15);
  const licensePlate = track(configureTex(lpc, aniso, true, 1, 1));

  function createRoadSignTexture(arabic: string, english: string, bg = '#13593a'): THREE.CanvasTexture {
    const [sc, sctx] = makeCanvas(512, 224);
    sctx.fillStyle = bg;
    sctx.fillRect(0, 0, 512, 224);
    sctx.strokeStyle = '#f3f1ea';
    sctx.lineWidth = 10;
    sctx.strokeRect(12, 12, 488, 200);
    sctx.fillStyle = '#ffffff';
    sctx.font = 'bold 64px Cairo, Arial, sans-serif';
    sctx.textAlign = 'center';
    sctx.textBaseline = 'middle';
    sctx.fillText(arabic, 256, 86);
    sctx.font = '600 34px "Plus Jakarta Sans", Arial, sans-serif';
    sctx.fillStyle = '#e7e2d5';
    sctx.fillText(english, 256, 158);
    return track(configureTex(sc, aniso, true, 1, 1));
  }

  const shopSignCache = new Map<string, THREE.CanvasTexture>();
  function createShopSignTexture(arabic: string, bg = '#184d3a', fg = '#f6d575'): THREE.CanvasTexture {
    const key = `${arabic}|${bg}|${fg}`;
    const existing = shopSignCache.get(key);
    if (existing) return existing;
    const [sc, sctx] = makeCanvas(512, 128);
    sctx.fillStyle = bg;
    sctx.fillRect(0, 0, 512, 128);
    sctx.strokeStyle = fg;
    sctx.lineWidth = 6;
    sctx.strokeRect(8, 8, 496, 112);
    sctx.fillStyle = fg;
    sctx.font = 'bold 48px Cairo, Arial, sans-serif';
    sctx.textAlign = 'center';
    sctx.textBaseline = 'middle';
    sctx.fillText(arabic, 256, 66);
    const tex = track(configureTex(sc, aniso, true, 1, 1));
    shopSignCache.set(key, tex);
    return tex;
  }

  return {
    asphalt,
    damagedAsphalt,
    gravel,
    mud,
    roadBump,
    yemeniTowerDark,
    yemeniTowerWarm,
    yemeniModern,
    yemeniOldWhite,
    commercialGlass,
    hospitalFacade,
    stoneFoundation,
    shopSigns,
    contactShadow,
    dashboard,
    taxiSign,
    licensePlate,
    createRoadSignTexture,
    createShopSignTexture,
    dispose: () => {
      shopSignCache.clear();
      disposable.forEach((t) => t.dispose());
    },
  };
}
