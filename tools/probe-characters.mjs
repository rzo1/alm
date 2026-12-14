// Full figures, portraits and working poses under reproducible studio lighting.
// node tools/probe-characters.mjs <output-directory>
import { chromium } from 'playwright-core';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const out=process.argv[2]||'/tmp/alm-characters';mkdirSync(out,{recursive:true});
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8').replace('window.ALM = { Game,','window.ALM = { Models, GfxCore, Game,');
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist']});
let errors=0;
try{
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  page.on('pageerror',e=>{errors++;console.error(e.message);});page.on('console',m=>{if(m.type()==='error'){errors++;console.error(m.text().slice(0,1200));}});
  await page.route('http://alm.test/index.html*',r=>r.fulfill({contentType:'text/html',body:html}));
  await page.goto('http://alm.test/index.html?q=high');await page.waitForFunction(()=>window.ALM?.Game.state==='menu',null,{timeout:60000});
  const result=await page.evaluate(()=>{
    const {Models,GfxCore,Gfx}=ALM,R=GfxCore.renderer,scene=new THREE.Scene(),cam=new THREE.PerspectiveCamera(32,1,.01,100),refs=[],poses=[],metrics=[];
    scene.background=new THREE.Color(0x202827);scene.add(new THREE.HemisphereLight(0xe4edf4,0x676056,1.35));
    const key=new THREE.DirectionalLight(0xffe6cc,2.7);key.position.set(-3,4,5);key.castShadow=true;key.shadow.mapSize.set(2048,2048);key.shadow.camera.left=key.shadow.camera.bottom=-3;key.shadow.camera.right=key.shadow.camera.top=3;key.shadow.camera.near=.1;key.shadow.camera.far=20;key.shadow.bias=-.0002;key.shadow.normalBias=.007;scene.add(key);
    const fill=new THREE.DirectionalLight(0xc3dce6,1.05);fill.position.set(3,2,3);scene.add(fill);
    const rim=new THREE.DirectionalLight(0xc0dbde,1.5);rim.position.set(2,3,-3);scene.add(rim);
    const floor=new THREE.Mesh(new THREE.CylinderGeometry(.76,.78,.045,64),new THREE.MeshStandardMaterial({color:0x45473c,roughness:1}));floor.position.y=-.026;floor.receiveShadow=true;scene.add(floor);
    R.setPixelRatio(1);R.setSize(640,640,false);R.toneMapping=THREE.ACESFilmicToneMapping;R.toneMappingExposure=1.05;
    const capture=()=>{R.render(scene,cam);return R.domElement.toDataURL('image/png');};
    for(const [look,seed,label] of [['sepp',4,'Sepp · senior herdsman'],['vroni',2,'Vroni · dairy worker'],['knecht',3,'Farmhand'],['soeldner',1,'Guard'],['hirte',7,'Shepherd'],['haendler',1,'Trader'],['wanderer',8,'Hiker'],['sauhirt',5,'Swineherd']]){
      const h=Models.human(look,seed);scene.add(h.root);
      for(const side of ['L','R']){
        const arm=h['arm'+side],hand=h['hand'+side],item=new THREE.Group();item.position.set(.03,-.56,.04);
        Models.hold(h,side,item);
        if(hand.parent!==arm.userData.elbow||item.parent!==hand||Math.abs(item.position.y+.045)>1e-8||Math.abs(item.position.z-.012)>1e-8)throw Error(look+': invalid wrist attachment');
        hand.remove(item);
      }
      for(let i=0;i<80;i++)Models.animateHuman(h,'idle',.1,null,1);
      h.head.rotation.set(.015,-.08,0);h.root.rotation.y=-.14;h.root.updateMatrixWorld(true);
      let triangles=0;h.root.traverse(o=>{if(o.isMesh){triangles+=(o.geometry.index?.count||o.geometry.attributes.position.count)/3;for(const a of Object.values(o.geometry.attributes))if(!a.array.every(Number.isFinite))throw Error(look+': non-finite geometry');}});
      cam.position.set(.56,1.52,4.35);cam.lookAt(0,1.08,0);const full=capture();
      const target=h.head.localToWorld(new THREE.Vector3(0,.235,.025));cam.position.copy(target).add(new THREE.Vector3(.13,.035,.96));cam.lookAt(target);const portrait=capture();
      refs.push({look,label,full,portrait});metrics.push({look,triangles});
      if(look==='sepp'||look==='vroni')for(const [action,carry] of [['walk',null],['carry','kaese'],['chop',null],['milk',null]]){
        for(let i=0;i<24;i++)Models.animateHuman(h,action,.05,carry,1);
        h.root.updateMatrixWorld(true);h.root.traverse(o=>{if(o.isSkinnedMesh||o.morphTargetInfluences){o.skeleton?.update();if(o.morphTargetInfluences?.some(w=>!Number.isFinite(w)||w<0||w>1))throw Error(look+'/'+action+': invalid grip weight');const p=new THREE.Vector3();for(let i=0;i<o.geometry.attributes.position.count;i++){o.getVertexPosition(i,p);if(!p.toArray().every(Number.isFinite)||p.length()>5)throw Error(look+'/'+action+': invalid deformed vertex');}}});
        cam.position.set(.62,1.53,4.45);cam.lookAt(0,1.1,0);poses.push({name:look+' · '+action,png:capture()});
      }
      Gfx.drop(h.root);
    }
    floor.geometry.dispose();floor.material.dispose();return {refs,poses,metrics};
  });
  for(const r of result.refs)for(const kind of ['full','portrait'])writeFileSync(`${out}/${r.look}-${kind}.png`,Buffer.from(r[kind].split(',')[1],'base64'));
  for(const [i,r] of result.poses.entries())writeFileSync(`${out}/pose-${i}.png`,Buffer.from(r.png.split(',')[1],'base64'));
  writeFileSync(out+'/geometry.json',JSON.stringify(result.metrics,null,2));await page.close();
  const gallery=await browser.newPage({viewport:{width:1440,height:900}});
  const sheet=(title,items)=>`<html lang="en"><meta charset="utf-8"><style>body{margin:0;padding:24px;background:#111b17;color:#dec99c;font:14px system-ui}h1{font:30px Georgia}main{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}article{border:1px solid #625c42;background:#202827}img{display:block;width:100%}p{padding:0 12px}</style><h1>${title}</h1><main>${items.map(r=>`<article><img src="${r.png}"><p>${r.name}</p></article>`).join('')}</main></html>`;
  for(const kind of ['full','portrait']){await gallery.setContent(sheet('Almsimulator · '+(kind==='full'?'Characters':'Portraits'),result.refs.map(r=>({name:r.label,png:r[kind]}))));await gallery.screenshot({path:out+'/'+kind+'-sheet.png',fullPage:true});}
  await gallery.setContent(sheet('Almsimulator · Working poses',result.poses));await gallery.screenshot({path:out+'/poses-sheet.png',fullPage:true});
  console.log(`${result.refs.length} characters, ${result.poses.length} poses, ${errors} browser errors`);
}finally{await browser.close();}
if(errors)process.exitCode=1;
