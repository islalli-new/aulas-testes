// Ônibus azul de dois andares, em miniatura, todo feito por código.
// Uso: const { grupo, rodas, luzes } = criarOnibus(THREE)
// Frente para +Z, pneus em y = 0, comprimento 2.6.

export function criarOnibus(THREE) {
  // ---------- medidas ----------
  const MEIO = 1.3;          // metade do comprimento
  const LADO = 0.325;        // metade da largura
  const TETO = 0.915;        // altura da lataria (o ar-condicionado vai até 0.95)
  const SAIA = 0.07;         // borda de baixo da lataria
  const CURVA = 0.055;       // raio dos cantos verticais e das quinas do teto
  const RAIO_TETO = 0.1;     // curva da frente/traseira para o teto
  const RAIO_RODA = 0.115;
  const RAIO_ARCO = 0.134;
  const EIXOS = [0.7, -0.5, -0.785]; // dianteiro e dois traseiros
  const PLANO = LADO - CURVA;
  const BORDA = PLANO + CURVA * Math.PI / 2; // meia largura "desenrolada"

  const AZUL = '#124bd4';
  const AZUL_CLARO = '#3079f5';

  const grupo = new THREE.Group();
  grupo.name = 'onibus';

  // ---------- materiais ----------
  const mat = (cor, roughness = 0.5, metalness = 0, extra = {}) =>
    new THREE.MeshStandardMaterial({ color: cor, roughness, metalness, ...extra });

  const mAzul = mat(AZUL, 0.32, 0.1);
  const mPreto = mat('#0b0d11', 0.75);
  const mFundo = mat('#07080a', 1, 0, { side: THREE.DoubleSide });
  const mPneu = mat('#17181b', 0.9);
  const mAro = mat('#dfe4ea', 0.35, 0.25);
  const mFuro = mat('#23272e', 0.8);
  const mCromo = mat('#aab4c0', 0.3, 0.3);
  const mFarol = mat('#eef5ff', 0.15, 0, { emissive: '#fff1cf' });
  const mLanterna = mat('#c3121c', 0.3, 0, { emissive: '#ff1a1a' });
  const mAmbar = mat('#f08a12', 0.35, 0, { emissive: '#ff8a00' });

  // ---------- ajudantes ----------
  function peca(geo, material, pai = grupo, sombra = false) {
    const m = new THREE.Mesh(geo, material);
    m.castShadow = sombra;
    pai.add(m);
    return m;
  }

  function textura(largura, altura, desenhar) {
    const c = document.createElement('canvas');
    c.width = largura;
    c.height = altura;
    desenhar(c.getContext('2d'), largura, altura);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }

  // Letras largas, inclinadas e espaçadas; não depende de fonte itálica instalada.
  // x = centro, y = linha de base, alt = altura da letra, tudo em pixels.
  function letreiro(g, texto, x, y, alt, largLetra, passo, cor) {
    g.save();
    g.fillStyle = cor;
    g.font = '900 100px "Arial Black", Arial, Helvetica, sans-serif';
    g.textAlign = 'center';
    [...texto].forEach((letra, i) => {
      const larg = g.measureText(letra).width;
      const cx = x + (i - (texto.length - 1) / 2) * passo;
      g.setTransform(largLetra / larg, 0, -0.3 * alt / 72, alt / 72, cx, y);
      g.fillText(letra, 0, 0);
    });
    g.restore();
  }

  function retArredondado(x, y, w, h, r) {
    const s = new THREE.Shape();
    s.moveTo(x + r, y);
    s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
    s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
    return s;
  }

  // Caixa com cantos arredondados, centrada na origem.
  function caixa(w, h, d, r) {
    const b = Math.min(r, d / 3);
    const geo = new THREE.ExtrudeGeometry(retArredondado(-w / 2, -h / 2, w, h, r), {
      depth: d - 2 * b, bevelThickness: b, bevelSize: b, bevelOffset: -b,
      bevelSegments: 2, curveSegments: 4,
    });
    geo.translate(0, 0, -d / 2 + b);
    return geo;
  }

  // Grade de pontos -> geometria com normais suaves.
  function grade(linhas, colunas, ponto) {
    const pos = [], uv = [], idx = [];
    for (let i = 0; i <= linhas; i++) {
      for (let j = 0; j <= colunas; j++) {
        const p = ponto(i, j);
        pos.push(p[0], p[1], p[2]);
        uv.push(j / colunas, i / linhas);
        if (i < linhas && j < colunas) {
          const a = i * (colunas + 1) + j, c = a + colunas + 1;
          idx.push(a, a + 1, c, a + 1, c + 1, c);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  // ---------- forma da lataria ----------
  // Avanço da ponta em cada altura: ponta = 1 (frente, inclinada) ou -1 (traseira).
  function avanco(ponta, y) {
    const inclina = ponta > 0 ? 0.1 : 0.025;
    const reto = (h) => MEIO - inclina * Math.pow(Math.max(0, (h - 0.3) / 0.6), 1.7);
    const y1 = TETO - RAIO_TETO;
    if (y <= y1) return reto(y);
    const k = Math.min(1, (y - y1) / RAIO_TETO);
    return reto(y1) - RAIO_TETO * (1 - Math.sqrt(1 - k * k));
  }

  // Corte transversal: s = posição desenrolada, devolve x, recuo e direção da normal.
  function corte(s) {
    const a = Math.max(0, Math.min(Math.PI / 2, (Math.abs(s) - PLANO) / CURVA));
    const x = Math.min(Math.abs(s), PLANO) + CURVA * Math.sin(a);
    return { x: Math.sign(s) * x, recuo: CURVA * (1 - Math.cos(a)), nx: Math.sign(s) * Math.sin(a), nz: Math.cos(a) };
  }

  // Contorno lateral (z, y): sobe pela traseira, passa no teto e desce pela frente.
  const contorno = [];
  const y1 = TETO - RAIO_TETO;
  const alturas = [SAIA, 0.3, 0.42, 0.54, 0.64, 0.73, y1];
  for (let i = 1; i <= 7; i++) alturas.push(y1 + RAIO_TETO * Math.sin((i / 7) * Math.PI / 2));
  for (const y of alturas) contorno.push([-avanco(-1, y), y]);
  for (const y of [...alturas].reverse()) contorno.push([avanco(1, y), y]);
  const normais = contorno.map((_, i) => {
    const a = contorno[Math.max(0, i - 1)], b = contorno[Math.min(contorno.length - 1, i + 1)];
    const dz = b[0] - a[0], dy = b[1] - a[1], t = Math.hypot(dz, dy);
    return [-dy / t, dz / t];
  });

  // Casca: traseira + teto + frente numa peça só, com as quinas arredondadas.
  const cortes = [];
  for (let i = 0; i <= 6; i++) cortes.push(BORDA - (i / 6) * (BORDA - PLANO));
  for (let i = 6; i >= 0; i--) cortes.push(-cortes[i]);
  peca(grade(contorno.length - 1, cortes.length - 1, (i, j) => {
    const c = corte(cortes[j]);
    return [c.x, contorno[i][1] - normais[i][1] * c.recuo, contorno[i][0] - normais[i][0] * c.recuo];
  }), mAzul, grupo, true);

  // "Adesivo" que acompanha a curva da frente ou da traseira.
  // cs/meia = centro e meia largura; r = raio dos cantos.
  function adesivo(ponta, cs, meia, yBaixo, yAlto, r, material, solto = 0.004) {
    // poucos pontos onde é reto, mais pontos onde há canto ou curva
    const n = r ? 8 : yAlto - yBaixo > 0.05 ? 6 : 1, h = yAlto - yBaixo;
    const col = cs === 0 && meia > PLANO ? 20 : Math.abs(cs) + meia > PLANO ? 6 : 2;
    return peca(grade(n, col, (i, j) => {
      const y = yBaixo + h * (1 - Math.cos((i / n) * Math.PI)) / 2;
      const d = Math.min(y - yBaixo, yAlto - y);
      const come = d < r ? r - Math.sqrt(Math.max(0, r * r - (r - d) * (r - d))) : 0;
      const c = corte(cs + (2 * j / col - 1) * (meia - come));
      const ny = (avanco(ponta, y - 0.004) - avanco(ponta, y + 0.004)) / 0.008;
      const t = Math.hypot(1, ny);
      const fora = solto * c.nz - c.recuo;
      return [ponta * (c.x + solto * c.nx), y + (ny / t) * fora, ponta * (avanco(ponta, y) + fora / t)];
    }), material);
  }

  // ---------- pintura das laterais ----------
  // lado = 1 é o +X, -1 é o -X. No +X a frente aparece à esquerda de quem olha.
  function pintura(lado) {
    return textura(2048, 720, (g, L, A) => {
      const X = (z) => (0.5 - lado * z / (2 * MEIO)) * L;
      const Y = (y) => (1 - y / TETO) * A;
      const linha = (z1, ya, z2, yb) => {
        g.beginPath(); g.moveTo(X(z1), Y(ya)); g.lineTo(X(z2), Y(yb)); g.stroke();
      };
      const bloco = (z1, z2, ya, yb, cor) => {
        g.fillStyle = cor;
        g.fillRect(Math.min(X(z1), X(z2)), Y(yb), Math.abs(X(z2) - X(z1)), Y(ya) - Y(yb));
      };
      g.fillStyle = AZUL;
      g.fillRect(0, 0, L, A);

      // letras gigantes em azul mais claro, como grafismo
      letreiro(g, 'NOVA', X(-0.1), Y(0.12), Y(0.12) - Y(0.6), 470, 510, AZUL_CLARO);

      // filete claro perto do teto
      bloco(-1.3, 1.3, 0.844, 0.858, '#f3ecc4');

      // recortes das portas dos bagageiros
      g.strokeStyle = 'rgba(4,14,60,.75)';
      g.lineWidth = 3;
      linha(-1.24, 0.49, 0.9, 0.49);
      linha(-1.24, 0.285, 0.9, 0.285);
      for (const z of [-0.98, -0.3, 0.02, 0.34]) linha(z, 0.285, z, SAIA);
      linha(-0.98, 0.49, -0.98, 0.285);

      // porta de embarque (lado direito) ou porta do motorista (esquerdo)
      g.lineWidth = 5;
      g.strokeRect(Math.min(X(0.9), X(1.15)), Y(0.49), Math.abs(X(1.15) - X(0.9)), Y(0.1) - Y(0.49));

      // refletores e luzes de posição
      for (const z of [-1.12, -0.14, 0.18, 0.44]) {
        bloco(z - 0.03, z, 0.118, 0.132, '#d3202a');
        bloco(z, z + 0.03, 0.118, 0.132, '#f4f4f4');
      }

      // nome grande e branco
      letreiro(g, 'NOVA', X(-0.42), Y(0.522), Y(0.522) - Y(0.624), 128, 205, '#ffffff');
    });
  }

  // ---------- vidros ----------
  // Imagem do vidro apagado: escuro, com reflexos e colunas discretas.
  const texVidro = textura(1024, 128, (g, L, A) => {
    const f = g.createLinearGradient(0, 0, 0, A);
    f.addColorStop(0, '#2a3a50'); f.addColorStop(0.45, '#121a26'); f.addColorStop(1, '#0a0e15');
    g.fillStyle = f; g.fillRect(0, 0, L, A);
    g.fillStyle = 'rgba(150,185,225,.13)';
    for (let x = 40; x < L; x += 256) {
      g.beginPath(); g.moveTo(x + 60, 0); g.lineTo(x + 130, 0); g.lineTo(x + 70, A); g.lineTo(x, A); g.fill();
    }
    g.fillStyle = '#05070b';
    for (let x = 128; x < L; x += 128) g.fillRect(x - 2, 0, 4, A);
  });
  // Imagem do vidro aceso: luz quente, linha de lâmpadas e encostos dos bancos.
  const texLuz = textura(1024, 128, (g, L, A) => {
    const f = g.createLinearGradient(0, 0, 0, A);
    f.addColorStop(0, '#e9a95c'); f.addColorStop(0.5, '#b9722c'); f.addColorStop(1, '#5a2f10');
    g.fillStyle = f; g.fillRect(0, 0, L, A);
    g.fillStyle = '#fff3d6';
    for (let x = 14; x < L; x += 128) g.fillRect(x, 14, 100, 7);
    g.fillStyle = '#4a2810';
    for (let x = 8; x < L; x += 43) {
      g.beginPath(); g.arc(x + 14, 88, 9, Math.PI, 0); g.lineTo(x + 26, A); g.lineTo(x + 2, A); g.fill();
    }
    g.fillStyle = '#000';
    for (let x = 128; x < L; x += 128) g.fillRect(x - 3, 0, 6, A);
  });
  const mVidro = mat('#ffffff', 0.15, 0.1, { map: texVidro, emissive: '#ffffff', emissiveMap: texLuz });
  // Para-brisas: mesma cor, mas sem bancos nem colunas.
  const texFrente = textura(128, 64, (g, L, A) => {
    const f = g.createLinearGradient(0, 0, 0, A);
    f.addColorStop(0, '#2a3a50'); f.addColorStop(0.45, '#121a26'); f.addColorStop(1, '#0a0e15');
    g.fillStyle = f; g.fillRect(0, 0, L, A);
    g.fillStyle = 'rgba(150,185,225,.16)';
    g.beginPath(); g.moveTo(34, 0); g.lineTo(58, 0); g.lineTo(40, A); g.lineTo(16, A); g.fill();
    g.fillStyle = '#05070b'; g.fillRect(L / 2 - 0.5, 0, 1, A);
  });
  const texLuzFrente = textura(64, 64, (g, L, A) => {
    const f = g.createLinearGradient(0, 0, 0, A);
    f.addColorStop(0, '#e9a95c'); f.addColorStop(0.5, '#a9662a'); f.addColorStop(1, '#3a1e0c');
    g.fillStyle = f; g.fillRect(0, 0, L, A);
    g.fillStyle = '#000'; g.fillRect(L / 2 - 0.5, 0, 1, A);
  });
  const mParabrisa = mat('#ffffff', 0.12, 0.1, { map: texFrente, emissive: '#ffffff', emissiveMap: texLuzFrente });

  const VIDRO_CIMA = [0.655, 0.836];
  const VIDRO_BAIXO = [0.3, 0.482];

  // ---------- laterais ----------
  // Os desenhos usam (z, y); "lado" vira o desenho para ele não sair espelhado.
  function placaLateral(lado, pontos, material, solto) {
    const forma = new THREE.Shape(pontos.map(([z, y]) => new THREE.Vector2(-lado * z, y)));
    const geo = new THREE.ShapeGeometry(forma);
    const m = peca(geo, material);
    m.rotation.y = lado * Math.PI / 2;
    m.position.x = lado * (LADO + solto);
    return m;
  }
  function ajustarUV(geo, xMin, xMax, yMin, yMax) {
    const p = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      uv.setXY(i, (p.getX(i) - xMin) / (xMax - xMin), (p.getY(i) - yMin) / (yMax - yMin));
    }
  }

  // Chapa lateral com os arcos das rodas recortados.
  const chapa = contorno.map(([z, y], i) => [z - normais[i][0] * CURVA, y - normais[i][1] * CURVA]);
  chapa[0][1] = chapa[chapa.length - 1][1] = SAIA;
  const abre = Math.asin((RAIO_RODA - SAIA) / RAIO_ARCO); // ângulo onde o arco encontra a saia
  for (const z of EIXOS) {
    for (let i = 0; i <= 18; i++) {
      const a = -abre + (i / 18) * (Math.PI + 2 * abre);
      chapa.push([z + RAIO_ARCO * Math.cos(a), RAIO_RODA + RAIO_ARCO * Math.sin(a)]);
    }
  }

  // Borda da frente dos vidros: encosta na curva do para-brisa.
  const bordaFrente = ([a, b]) => [0, 1, 2, 3, 4].map((i) => {
    const y = a + (b - a) * i / 4;
    return [avanco(1, y) - CURVA, y];
  });

  const geoArco = new THREE.TorusGeometry(RAIO_ARCO, 0.008, 6, 20, Math.PI + 2 * abre);
  geoArco.rotateZ(-abre);
  const geoPoco = new THREE.CylinderGeometry(RAIO_ARCO, RAIO_ARCO, 0.13, 18, 1, true, -abre, Math.PI + 2 * abre);
  geoPoco.rotateZ(Math.PI / 2);
  const geoAmbar = caixa(0.03, 0.012, 0.01, 0.004);

  for (const lado of [1, -1]) {
    const mPintura = mat('#ffffff', 0.32, 0.1, { map: pintura(lado) });
    const lateral = placaLateral(lado, chapa, mPintura, 0);
    lateral.castShadow = true;
    ajustarUV(lateral.geometry, -MEIO, MEIO, 0, TETO);

    // andar de cima: faixa contínua
    const [c0, c1] = VIDRO_CIMA;
    const cima = placaLateral(lado, [
      [-1.12, c0], ...bordaFrente(VIDRO_CIMA), [-1.17, c1], [-1.19, c1 - 0.02],
    ], mVidro, 0.004);
    ajustarUV(cima.geometry, -MEIO, MEIO, c0, c1);

    // andar de baixo: menor, com a ponta de trás em diagonal
    const [b0, b1] = VIDRO_BAIXO;
    const baixo = placaLateral(lado, [
      [-0.46, b0], ...bordaFrente(VIDRO_BAIXO), [-0.62, b1], [-0.635, b1 - 0.02], [-0.53, b0 + 0.03],
    ], mVidro, 0.004);
    ajustarUV(baixo.geometry, -MEIO, MEIO, b0 - 0.03, b1);

    for (const z of EIXOS) {
      const arco = peca(geoArco, mAzul);
      arco.position.set(lado * LADO, RAIO_RODA, z);
      arco.rotation.y = Math.PI / 2;
      const poco = peca(geoPoco, mFundo);
      poco.position.set(lado * (LADO - 0.067), RAIO_RODA, z);
    }
    for (const z of [-1.0, -0.2, 0.5]) {
      const luz = peca(geoAmbar, mAmbar);
      luz.position.set(lado * (LADO + 0.002), 0.155, z);
      luz.rotation.y = Math.PI / 2;
    }

    // retrovisor: braço que sai do canto e espelho pendurado
    const espelho = new THREE.Group();
    const braco = peca(caixa(0.075, 0.022, 0.03, 0.009), mAzul, espelho);
    braco.position.set(-0.012, 0.062, -0.012);
    braco.rotation.z = -0.25;
    peca(caixa(0.045, 0.125, 0.035, 0.014), mPreto, espelho, true);
    const vidro = peca(caixa(0.034, 0.1, 0.004, 0.001), mCromo, espelho);
    vidro.position.z = -0.018;
    espelho.position.set(lado * (LADO + 0.037), 0.475, 1.262);
    if (lado < 0) espelho.children.forEach((m) => { m.position.x *= -1; m.rotation.z *= -1; });
    grupo.add(espelho);
  }

  // ---------- frente ----------
  adesivo(1, 0, BORDA, VIDRO_CIMA[0], VIDRO_CIMA[1], 0, mParabrisa);
  adesivo(1, 0, BORDA, VIDRO_BAIXO[0], VIDRO_BAIXO[1], 0, mParabrisa);

  const texNome = textura(512, 128, (g, L, A) => {
    g.fillStyle = AZUL; g.fillRect(0, 0, L, A);
    letreiro(g, 'NOVA', L / 2, 98, 66, 84, 116, '#ffffff');
  });
  const mNome = mat('#ffffff', 0.32, 0.1, { map: texNome });
  adesivo(1, 0, 0.2, 0.52, 0.62, 0, mNome, 0.002);

  adesivo(1, 0, 0.15, 0.115, 0.215, 0.02, mPreto);            // grade
  for (const y of [0.14, 0.165, 0.19]) adesivo(1, 0, 0.135, y - 0.004, y + 0.004, 0, mCromo, 0.006);
  adesivo(1, 0, BORDA - 0.01, 0.262, 0.274, 0.005, mCromo);   // friso
  for (const l of [1, -1]) {
    adesivo(1, l * 0.245, 0.085, 0.165, 0.245, 0.03, mPreto);
    adesivo(1, l * 0.225, 0.048, 0.178, 0.234, 0.026, mFarol, 0.008);
    adesivo(1, l * 0.303, 0.018, 0.185, 0.23, 0.012, mAmbar, 0.008);
    adesivo(1, l * 0.24, 0.04, 0.105, 0.13, 0.012, mFarol);   // farol de neblina
    adesivo(1, l * 0.2, 0.03, 0.856, 0.868, 0.005, mAmbar);   // luzinhas do teto
  }

  // ---------- traseira ----------
  adesivo(-1, 0, 0.24, 0.67, 0.825, 0.035, mParabrisa);
  adesivo(-1, 0, 0.2, 0.52, 0.62, 0, mNome, 0.002);
  adesivo(-1, 0, 0.19, 0.27, 0.46, 0.025, mPreto);            // grade do motor
  for (let i = 0; i < 5; i++) {
    const y = 0.3 + i * 0.033;
    adesivo(-1, 0, 0.17, y - 0.005, y + 0.005, 0, mFuro, 0.007);
  }
  for (const l of [1, -1]) {
    adesivo(-1, l * 0.29, 0.036, 0.27, 0.47, 0.025, mLanterna, 0.006);
    adesivo(-1, l * 0.29, 0.036, 0.215, 0.258, 0.015, mAmbar, 0.006);
    adesivo(-1, l * 0.29, 0.025, 0.79, 0.815, 0.01, mLanterna, 0.006);
  }
  adesivo(-1, 0, BORDA - 0.02, 0.1, 0.17, 0.02, mPreto);      // para-choque
  adesivo(-1, 0, 0.06, 0.19, 0.235, 0.006, mCromo);           // placa lisa

  // ---------- fundo e teto ----------
  const fundo = peca(new THREE.BoxGeometry(0.36, 0.2, 2.44), mPreto, grupo, true);
  fundo.position.y = 0.18;
  // assoalho entre os eixos: fecha a lataria por baixo
  for (const [z, d] of [[-1.08, 0.3], [0.1, 0.9], [1.04, 0.38]]) {
    const chao = peca(new THREE.BoxGeometry(0.62, 0.02, d), mPreto, grupo, true);
    chao.position.set(0, SAIA + 0.012, z);
  }
  // piso interno, escondido: impede que a sombra no chão saia com furos
  const piso = peca(new THREE.BoxGeometry(0.62, 0.02, 2.48), mPreto, grupo, true);
  piso.position.y = 0.27;
  const ar = peca(caixa(0.4, 0.05, 0.62, 0.02), mAzul, grupo, true);
  ar.position.set(0, 0.925, -0.35);
  const escotilha = peca(caixa(0.24, 0.03, 0.24, 0.01), mAzul);
  escotilha.position.set(0, 0.92, 0.6);

  // ---------- juntar peças paradas ----------
  // Uma malha por material: bem menos chamadas de desenho no celular.
  function juntarParadas() {
    grupo.updateMatrixWorld(true);
    const lotes = new Map();
    grupo.traverse((m) => {
      if (!m.isMesh) return;
      const chave = m.material.uuid + m.castShadow;
      if (!lotes.has(chave)) lotes.set(chave, []);
      lotes.get(chave).push(m);
    });
    grupo.clear();
    for (const malhas of lotes.values()) {
      const pos = [], nor = [], uv = [], idx = [];
      for (const m of malhas) {
        const g = m.geometry.clone().applyMatrix4(m.matrixWorld);
        const base = pos.length / 3, a = g.attributes;
        for (const n of a.position.array) pos.push(n);
        for (const n of a.normal.array) nor.push(n);
        for (const n of a.uv.array) uv.push(n);
        const total = g.index ? g.index.count : a.position.count;
        for (let i = 0; i < total; i++) idx.push(base + (g.index ? g.index.getX(i) : i));
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setIndex(idx);
      peca(geo, malhas[0].material, grupo, malhas[0].castShadow);
    }
  }
  juntarParadas();

  // ---------- rodas ----------
  const v = (r, x) => new THREE.Vector2(r, x);
  const noEixoX = (geo) => geo.rotateZ(-Math.PI / 2); // eixo do torno: Y -> X
  const R = RAIO_RODA;
  const geoPneu = noEixoX(new THREE.LatheGeometry([
    v(0.03, -0.045), v(R - 0.012, -0.045), v(R, -0.033), v(R, 0.033),
    v(R - 0.004, 0.041), v(R - 0.014, 0.045), v(0.074, 0.042), v(0.07, 0.03),
  ], 28));
  const geoAro = noEixoX(new THREE.LatheGeometry([
    v(0.0001, 0.046), v(0.018, 0.045), v(0.023, 0.03), v(0.036, 0.026),
    v(0.056, 0.016), v(0.066, 0.03), v(0.071, 0.045), v(0.077, 0.044),
  ].reverse(), 28));
  const circulos = (n, dist, r, lados) => Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    const s = new THREE.Shape();
    for (let k = 0; k < lados; k++) {
      const b = (k / lados) * Math.PI * 2;
      s[k ? 'lineTo' : 'moveTo'](dist * Math.cos(a) + r * Math.cos(b), dist * Math.sin(a) + r * Math.sin(b));
    }
    return s;
  });
  const geoFuros = new THREE.ShapeGeometry(circulos(8, 0.049, 0.0085, 10));
  geoFuros.rotateY(Math.PI / 2).translate(0.0265, 0, 0);
  const geoPorcas = new THREE.ExtrudeGeometry(circulos(8, 0.03, 0.0035, 6), { depth: 0.008, bevelEnabled: false });
  geoPorcas.rotateY(Math.PI / 2).translate(0.026, 0, 0);

  const rodas = [];
  for (const z of EIXOS) {
    for (const lado of [1, -1]) {
      const roda = new THREE.Group();      // a cena gira este
      const face = new THREE.Group();      // este só vira o aro para fora
      face.rotation.y = lado > 0 ? 0 : Math.PI;
      peca(geoPneu, mPneu, face, true);
      peca(geoAro, mAro, face);
      peca(geoFuros, mFuro, face);
      peca(geoPorcas, mFuro, face);
      roda.add(face);
      roda.position.set(lado * (LADO - 0.052), R, z);
      grupo.add(roda);
      rodas.push(roda);
    }
  }

  // ---------- luzes ----------
  function luzes(ligar) {
    mFarol.emissiveIntensity = ligar ? 1.6 : 0;
    mLanterna.emissiveIntensity = ligar ? 1.3 : 0;
    mAmbar.emissiveIntensity = ligar ? 1 : 0;
    mVidro.emissiveIntensity = ligar ? 0.9 : 0;
    mParabrisa.emissiveIntensity = ligar ? 0.8 : 0;
  }
  luzes(false);

  return { grupo, rodas, luzes };
}
