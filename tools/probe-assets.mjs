// Asset-Prüfung und Referenztafel: node tools/probe-assets.mjs /tmp/alm-assets
// Prüft alle Gebäudestufen auf gültige Geometrie, animiert Figuren und rendert die Tierarten im selben Studiolicht.
// Die privaten Modellfabriken werden nur in der Testantwort exportiert; die eigenständige index.html bleibt unverändert.
import { chromium } from 'playwright-core';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
const out = process.argv[2] || '/tmp/alm-assets';
mkdirSync(out, { recursive: true });
let html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
for (const [needle, replacement] of [
  ['<head>', '<head><script>window.__assetFactories={};</script>'],
  ['window.ALM = { Game,', 'window.ALM = { Models, GfxCore, Organic, Game,'],
  ['  function makePigs(cap) {', '  window.__assetFactories.pig = pigGeometry;\n  function makePigs(cap) {'],
  ['  function makeFlock(n) {', '  window.__assetFactories.sheep = sheepGeo;\n  function makeFlock(n) {'],
  ['  function makeHens(cap) {', '  window.__assetFactories.hen = henGeometry;\n  function makeHens(cap) {'],
  ['  function animateDeer(q, anim, dt) {', '  window.__assetFactories.deer = deer;\n  function animateDeer(q, anim, dt) {'],
]) {
  if (!html.includes(needle)) throw new Error('Test-Export fehlt: ' + needle);
  html = html.replace(needle, replacement);
}
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
let errors = 0;
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.on('pageerror', e => { errors++; console.error(e.message); });
  page.on('console', m => { if (m.type() === 'error') { errors++; console.error(m.text().slice(0, 1200)); } });
  await page.route('http://alm.test/index.html*', r => r.fulfill({ contentType: 'text/html', body: html }));
  await page.goto('http://alm.test/index.html?q=high');
  await page.waitForFunction(() => window.ALM?.Game.state === 'menu', null, { timeout: 60000 });
  const result = await page.evaluate(() => {
    const { Models, BUILDINGS, GfxCore, Organic } = ALM, F = window.__assetFactories, failures = [], meshes = [], refs = [], poses = [];
    const audit = (name, root, rest = false) => {
      let tris = 0;
      root.updateMatrixWorld(true);
      root.traverse(o => {
        if (!o.matrixWorld.elements.every(Number.isFinite)) failures.push(name + ': ungültige Transformation');
        if (!o.isMesh) return;
        if (!o.material) failures.push(name + ': Material fehlt');
        for (const [key, a] of Object.entries(o.geometry.attributes)) if (!a.array.every(Number.isFinite)) failures.push(name + ': ungültiges ' + key);
        if(o.isSkinnedMesh) {
          o.skeleton.update();
          const a=o.geometry.attributes,p=new THREE.Vector3();
          for(let i=0;i<a.position.count;i++) {
            let total=0;
            for(let j=0;j<4;j++){const w=a.skinWeight.array[i*4+j],b=a.skinIndex.array[i*4+j];total+=w;if(w<0||b>=o.skeleton.bones.length)throw new Error(name+': ungültiger Knocheneinfluss');}
            if(Math.abs(total-1)>1e-5)throw new Error(name+': Gewichte nicht normalisiert');
            o.getVertexPosition(i,p);
            if(!p.toArray().every(Number.isFinite)||p.length()>8)throw new Error(name+': ungültige verformte Haut');
            if(rest&&p.distanceTo(new THREE.Vector3().fromBufferAttribute(a.position,i))>1e-4)throw new Error(name+': Bindepose verschiebt die Haut');
          }
        }
        tris += (o.geometry.index?.count || o.geometry.attributes.position.count) / 3;
      });
      meshes.push({ name, triangles: tris });
    };
    const dispose = root => ALM.Gfx.drop(root);
    for (const [type, def] of Object.entries(BUILDINGS)) {
      if (!def.size || def.future || def.annexOnly) continue;
      for (let lvl = 0; lvl <= (def.levels?.length || 0); lvl++) {
        const g = Models.building(type, (x, z) => -Math.abs(x * .07 + z * .05), { lvl });
        audit(type + ':' + lvl, g); dispose(g);
      }
    }
    // Profession variants share the rig, but supply their own palette/cape/hat.
    for(const look of ['hirte','haendler',...Object.keys(Models.LOOKS)]){
      const actor=Models.human(look,1,look==='schlurfer'?0x9fb08f:undefined);
      audit('look:'+look,actor.root,true);Models.animateHuman(actor,'carry',.1,'stamm',1);audit('look:'+look+'/carry',actor.root);dispose(actor.root);
    }
    const a=Models.human('knecht',3),b=Models.human('knecht',3);
    let skinA,skinB;a.root.traverse(o=>{if(o.isSkinnedMesh)skinA=o;});b.root.traverse(o=>{if(o.isSkinnedMesh)skinB=o;});
    if(skinA.geometry!==skinB.geometry)throw new Error('Figuren teilen ihre Hautgeometrie nicht');
    let textureReleased=false,geometryReleased=false;
    skinA.skeleton.computeBoneTexture();skinA.skeleton.boneTexture.addEventListener('dispose',()=>{textureReleased=true;});
    const released=()=>{geometryReleased=true;};skinA.geometry.addEventListener('dispose',released);
    dispose(a.root);if(!textureReleased||geometryReleased)throw new Error('Entfernen einer Figur gibt falsche Ressourcen frei');
    skinB.geometry.removeEventListener('dispose',released);audit('shared-skin/survivor',b.root,true);dispose(b.root);
    // Schwein, Schaf und Henne: Geometrie der Herde (fein) mit gebackenen Haarschalen
    const herdentier = (f, wolle) => { const m = new THREE.Mesh(f.geos[0], Organic.material({ wolle })); m.castShadow = m.receiveShadow = true; if (f.shell) m.add(new THREE.Mesh(f.shell, Organic.material({ wolle, schale: true }))); return m; };
    const cases = [
      ['Sepp · Altknecht', () => Models.human('sepp', 4)], ['Vroni · Sennerin', () => Models.human('vroni', 2)],
      ['Knecht', () => Models.human('knecht', 3)], ['Wache', () => Models.human('soeldner', 1)],
      ['Braunfleckvieh', () => Models.quadruped('cow', 0)], ['Saumesel', () => Models.quadruped('donkey', 1)],
      ['Bergschaf', () => ({ root: herdentier(F.sheep(false), true) })], ['Schaf · geschoren', () => ({ root: herdentier(F.sheep(true)) })],
      ['Hausschwein', () => ({ root: herdentier(F.pig()) })], ['Hirtenhund', () => Models.canine('dog', 2)],
      ['Wolf', () => Models.canine('wolf', 2)], ['Rehbock', () => F.deer('reh', 2)],
      ['Gams', () => F.deer('gams', 1)], ['Henne', () => ({ root: herdentier(F.hen()) })],
    ];
    const R = GfxCore.renderer, scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(32, 1, .01, 100);
    scene.background = new THREE.Color(0x1c2623);
    scene.add(new THREE.HemisphereLight(0xe4ecf1, 0x7d7254, 1.1));
    const key = new THREE.DirectionalLight(0xffe6bc, 3.2); key.position.set(-3, 5, 5); key.castShadow = true; key.shadow.mapSize.set(2048,2048); key.shadow.camera.left = key.shadow.camera.bottom = -4; key.shadow.camera.right = key.shadow.camera.top = 4; key.shadow.camera.near = .1; key.shadow.camera.far = 20; key.shadow.bias = -.0003; key.shadow.normalBias = .015; scene.add(key);
    const rim = new THREE.DirectionalLight(0x8db4c4, 1.8); rim.position.set(3, 3, -3); scene.add(rim);
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.73, .06, 64), new THREE.MeshStandardMaterial({ color: 0x30372f, roughness: 1 }));
    floor.position.y = -.045; floor.receiveShadow = true; scene.add(floor);
    const old = { tone: R.toneMapping, exposure: R.toneMappingExposure, width: R.domElement.width, height: R.domElement.height, ratio: R.getPixelRatio() };
    R.setPixelRatio(1); R.setSize(512, 512, false); R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.1;
    for (const [name, make] of cases) {
      const actor = make(), g = actor.root;
      audit(name, g, true);
      if (actor.legL) for (const anim of ['walk', 'carry', 'milk', 'chop']) { Models.animateHuman(actor, anim, .1, 'stamm', 1); audit(name + '/' + anim, g); }
      if (actor.legs) for (const anim of ['walk', 'run', 'graze']) { Models.animateQuad(actor, anim, .1, 1); audit(name + '/' + anim, g); }
      if (actor.legL) for (let i = 0; i < 80; i++) Models.animateHuman(actor, 'idle', .1, null, 1);
      if (actor.legs) for (let i = 0; i < 50; i++) Models.animateQuad(actor, 'idle', .1, 1);
      g.rotation.y = actor.legL ? -.30 : -.8; scene.add(g);
      const bounds = new THREE.Box3().setFromObject(g), size = bounds.getSize(new THREE.Vector3()), center = bounds.getCenter(new THREE.Vector3());
      const radius = Math.max(size.y, size.x, size.z) * 1.05;
      floor.scale.setScalar(Math.max(size.x, size.z) * .55); floor.position.y = bounds.min.y - .04;
      camera.position.set(center.x + radius * .55, center.y + radius * .32, center.z + radius * 2.2); camera.lookAt(center); camera.updateProjectionMatrix();
      R.render(scene, camera); refs.push({ name, png: R.domElement.toDataURL('image/png') });
      const actions=actor.legL&&name.startsWith('Sepp')?['walk','chop','milk']:name==='Braunfleckvieh'?['walk','graze']:name==='Wolf'?['run']:[];
      for(const action of actions){
        for(let i=0;i<15;i++)actor.legL?Models.animateHuman(actor,action,.05,null,1):Models.animateQuad(actor,action,.05,1);
        audit(name+'/'+action+'/render',g);R.render(scene,camera);poses.push({name:name+' · '+action,png:R.domElement.toDataURL('image/png')});
      }
      scene.remove(g); dispose(g);
    }
    floor.geometry.dispose(); floor.material.dispose();
    R.toneMapping = old.tone; R.toneMappingExposure = old.exposure; R.setPixelRatio(old.ratio); R.setSize(old.width / old.ratio, old.height / old.ratio, false);
    return { failures, meshes, refs, poses };
  });
  for (const f of result.failures) { errors++; console.error(f); }
  writeFileSync(out + '/geometry.json', JSON.stringify(result.meshes, null, 2));
  for (const [i, ref] of result.refs.entries()) writeFileSync(`${out}/actor-${String(i).padStart(2, '0')}.png`, Buffer.from(ref.png.split(',')[1], 'base64'));
  for (const [i, ref] of result.poses.entries()) writeFileSync(`${out}/pose-${String(i).padStart(2, '0')}.png`, Buffer.from(ref.png.split(',')[1], 'base64'));
  await page.close();
  const gallery = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await gallery.setContent(`<body style="margin:0;background:#111b17;color:#dec99c;font:14px system-ui;padding:28px"><h1 style="font:32px Georgia;margin:0 0 8px">Almsimulator · Figuren und Tiere</h1><p style="color:#a7b2a5;margin:0 0 24px">Prozedurale Spielmodelle · einheitliches Studiolicht</p><main style="display:grid;grid-template-columns:repeat(4,1fr);gap:14px">${result.refs.map(r => `<article style="border:1px solid #625c42;background:#1c2623"><img style="display:block;width:100%" src="${r.png}"><p style="margin:10px 14px 14px">${r.name}</p></article>`).join('')}</main></body>`);
  await gallery.screenshot({ path: out + '/reference-sheet.png', fullPage: true });
  await gallery.setContent(`<body style="margin:0;background:#111b17;color:#dec99c;font:14px system-ui;padding:28px"><h1 style="font:32px Georgia">Almsimulator · Bewegungsprüfung</h1><main style="display:grid;grid-template-columns:repeat(3,1fr);gap:14px">${result.poses.map(r=>`<article style="border:1px solid #625c42;background:#1c2623"><img style="display:block;width:100%" src="${r.png}"><p style="margin:10px 14px 14px">${r.name}</p></article>`).join('')}</main></body>`);
  await gallery.screenshot({path:out+'/poses-sheet.png',fullPage:true});
  console.log(`${result.meshes.length} Modell-/Animationsprüfungen, ${result.refs.length} Referenzen, ${errors} Fehler`);
} finally { await browser.close(); }
if (errors) process.exitCode = 1;
