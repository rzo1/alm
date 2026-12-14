// Original character surfaces, grooming and cloth construction. All dimensions,
// textures and detail geometry are authored here; no scans or imported models.
const Characters = (() => {
  const cached = new Map(), gauss = (x,y,cx,cy,wx,wy) => Math.exp(-(((x-cx)/wx)**2+((y-cy)/wy)**2));
  let mats;
  const mesh = (g,m) => {const o=new THREE.Mesh(g,m);o.castShadow=o.receiveShadow=true;return o;};
  function mergeStatic(group) {
    group.updateMatrixWorld(true);const batches=new Map(),old=[];
    group.traverse(o=>{
      if(!o.isMesh)return;const g=o.geometry.clone().applyMatrix4(o.matrixWorld),a=g.attributes;
      let b=batches.get(o.material);if(!b){b={p:[],n:[],uv:[],c:[],idx:[]};batches.set(o.material,b);}
      const base=b.p.length/3;
      for(let i=0;i<a.position.count;i++){b.p.push(a.position.getX(i),a.position.getY(i),a.position.getZ(i));b.n.push(a.normal.getX(i),a.normal.getY(i),a.normal.getZ(i));b.uv.push(a.uv?.getX(i)||0,a.uv?.getY(i)||0);b.c.push(a.color?.getX(i)??1,a.color?.getY(i)??1,a.color?.getZ(i)??1);}
      if(g.index)for(const i of g.index.array)b.idx.push(base+i);else for(let i=0;i<a.position.count;i++)b.idx.push(base+i);
      g.dispose();old.push(o.geometry);
    });group.clear();for(const g of old)if(!g.userData.shared)g.dispose();
    for(const [material,b] of batches){const g=new THREE.BufferGeometry();for(const [name,data,size] of [['position',b.p,3],['normal',b.n,3],['uv',b.uv,2],['color',b.c,3]])g.setAttribute(name,new THREE.Float32BufferAttribute(data,size));g.setIndex(b.idx);group.add(mesh(g,material));}
    return group;
  }
  function materials() {
    if(mats)return mats;
    const texture=(size,paint,color=false)=>{const c=document.createElement('canvas');c.width=c.height=size;paint(c.getContext('2d'),size);const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=4;if(color)t.colorSpace=THREE.SRGBColorSpace;return t;};
    const pores=texture(256,(ctx,n)=>{const r=mulberry32(71639),im=ctx.createImageData(n,n);for(let i=0;i<n*n;i++){const v=120+r()*24;im.data.set([v,v,v,255],i*4);}ctx.putImageData(im,0,0);for(let i=0;i<3200;i++){ctx.fillStyle='rgba(25,25,25,0.12)';ctx.beginPath();ctx.ellipse(r()*n,r()*n,.35+r()*.45,.45+r()*.55,0,0,TAU);ctx.fill();}});
    pores.repeat.set(3,3);
    const strands=texture(256,(ctx,n)=>{const r=mulberry32(87342);ctx.fillStyle='#dedede';ctx.fillRect(0,0,n,n);for(let i=0;i<480;i++){const x=r()*n;ctx.strokeStyle=`rgba(50,50,50,${.04+r()*.12})`;ctx.lineWidth=.25+r()*.6;ctx.beginPath();ctx.moveTo(x,0);ctx.bezierCurveTo(x+2,80,x-3,170,x+1,n);ctx.stroke();}},true);
    const grain=pores.clone();grain.repeat.set(5,5);grain.needsUpdate=true;
    mats={
      skin:Tex.weather(new THREE.MeshStandardMaterial({vertexColors:true,roughness:.65,bumpMap:pores,bumpScale:.00045}),false),
      hair:Tex.weather(new THREE.MeshStandardMaterial({vertexColors:true,map:strands,bumpMap:strands,bumpScale:.0007,roughness:.83,side:THREE.DoubleSide}),false),
      leather:Tex.weather(new THREE.MeshStandardMaterial({vertexColors:true,roughness:.66,bumpMap:grain,bumpScale:.0011}),false),
      felt:Tex.weather(new THREE.MeshStandardMaterial({vertexColors:true,roughness:.94,bumpMap:grain,bumpScale:.0009}),false),
    };
    return mats;
  }
  // Cubic interpolation with derivatives in height units avoids ridges between
  // unequally spaced anatomical sections (jaw, cheekbone, brow and cranium).
  function profile(rows,y,q) {
    let k=0;while(k<rows.length-2&&y>rows[k+1][0])k++;
    const a=rows[Math.max(0,k-1)],b=rows[k],c=rows[k+1],d=rows[Math.min(rows.length-1,k+2)],span=c[0]-b[0],t=clamp((y-b[0])/span,0,1);
    const m0=(c[q]-a[q])/(c[0]-a[0]),m1=(d[q]-b[q])/(d[0]-b[0]);
    return (2*t*t*t-3*t*t+1)*b[q]+(t*t*t-2*t*t+t)*span*m0+(-2*t*t*t+3*t*t)*c[q]+(t*t*t-t*t)*span*m1;
  }
  function faceDefinition(female,seed,old) {
    const rows=[[0,.048,.052,-.014],[.052,.052,.054,-.012],[.082,.054,.047,.013],[.111,.083,.073,.004],[.151,.098,.089,-.007],[.196,.112,.105,-.014],[.241,.110,.110,-.021],[.277,.112,.107,-.020],[.313,.106,.102,-.021],[.350,.082,.080,-.024],[.373,.043,.045,-.024],[.384,.001,.001,-.024]];
    const width=female?.94:1+(seed%3-1)*.025, nose=female?.78:1+(seed%4-1.5)*.045;
    const point=(angle,y)=>{
      const jaw=female?1-.055*gauss(0,y,0,.117,1,.038):1;
      const rx=Math.max(.001,profile(rows,y,1))*width*jaw,rz=Math.max(.001,profile(rows,y,2)),zc=profile(rows,y,3),x=Math.sin(angle)*rx,f=Math.max(0,Math.cos(angle));
      let z=(Math.cos(angle)>=0?Math.pow(f,.68):-Math.pow(-Math.cos(angle),.9))*rz+zc;
      let d=nose*(.033*gauss(x,y,0,.215,.014,.042)+.033*gauss(x,y,0,.179,.020,.016));
      d+=.008*gauss(x,y,0,.107,.041,.016)+.006*gauss(x,y,0,.151,.031,.006)+.006*gauss(x,y,0,.138,.030,.007)-.004*gauss(x,y,0,.159,.006,.010);
      for(const s of [-1,1]){
        d+=.009*gauss(x,y,s*.017,.173,.012,.010)+.007*gauss(x,y,s*.064,.197,.028,.027);
        d+=(female?.005:.010)*gauss(x,y,s*.05,.261,.030,.014)-.010*gauss(x,y,s*.05,.241,.023,.011);
        d+=(old?.003:.001)*gauss(x,y,s*.05,.223,.022,.006);
        const crease=.023+(.18-y)*.44;d-=(old?.002:.0006)*gauss(x,y,s*crease,.157,.0035,.025);
      }
      if(old)for(const line of [.280,.291,.302])d-=.0005*gauss(x,y,0,line+.0015*Math.cos(x*28),.070,.0022);
      return new THREE.Vector3(x,y,z+d*f*f);
    };
    return {point,front(x,y){const rx=Math.max(.001,profile(rows,y,1))*width;return point(Math.asin(clamp(x/rx,-.99,.99)),y);},width};
  }
  function surface(rows,sides,point,color) {
    const p=[],uv=[],col=[],idx=[];
    for(let j=0;j<=rows;j++)for(let i=0;i<=sides;i++){
      const v=point(i/sides,j/rows),c=color?color(v,i/sides,j/rows):new THREE.Color(0xffffff);
      p.push(v.x,v.y,v.z);uv.push(i/sides,j/rows);col.push(c.r,c.g,c.b);
      if(j&&i<sides){const a=j*(sides+1)+i;idx.push(a,a-sides-1,a+1,a+1,a-sides-1,a-sides);}
    }
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geo.setAttribute('color',new THREE.Float32BufferAttribute(col,3));geo.setIndex(idx);geo.computeVertexNormals();
    const n=geo.attributes.normal,a=geo.attributes.position;
    for(let j=0;j<=rows;j++){const left=j*(sides+1),right=left+sides,p=new THREE.Vector3().fromBufferAttribute(a,left),q=new THREE.Vector3().fromBufferAttribute(a,right);if(p.distanceToSquared(q)<1e-12){p.fromBufferAttribute(n,left).add(q.fromBufferAttribute(n,right)).normalize();n.setXYZ(left,p.x,p.y,p.z);n.setXYZ(right,p.x,p.y,p.z);}}
    return geo;
  }
  function eyeMaterial(color) {
    const key='eye-'+color;if(cached.has(key))return cached.get(key);
    const c=document.createElement('canvas');c.width=256;c.height=96;const ctx=c.getContext('2d'),im=ctx.createImageData(c.width,c.height),base=new THREE.Color(color),white=new THREE.Color(0xd8d0bb),r=mulberry32(color);
    for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++){
      const dx=((x+.5)/c.width-.5)*.032,h=Math.pow(Math.max(0,1-(dx/.016)**2),.65),dy=lerp(-.0038,.0052,1-(y+.5)/c.height)*h-.0003,d=Math.hypot(dx,dy)/.0072,a=Math.atan2(dy,dx);
      let cc=white.clone();
      if(d<1){const fiber=.62+.17*Math.sin(a*83+d*16)+r()*.12,k=d<.31?.035:d>.88?.24:fiber;cc=base.clone().multiplyScalar(k);}
      cc.convertLinearToSRGB();im.data.set([cc.r*255,cc.g*255,cc.b*255,255],(y*c.width+x)*4);
    }
    ctx.putImageData(im,0,0);const map=new THREE.CanvasTexture(c);map.colorSpace=THREE.SRGBColorSpace;
    const m=new THREE.MeshStandardMaterial({map,roughness:.17});cached.set(key,m);return m;
  }
  function eyes(head,def,skin,L,female,seed) {
    const C=Models.C,eyeY=.242,eyeZ=.065,rad=.020;
    for(const s of [-1,1]){
      const cx=s*.050*def.width;
      const lens=surface(6,24,(u,v)=>{const x=(u-.5)*.032,h=Math.pow(Math.max(0,1-(x/.016)**2),.65),y=lerp(-.0038,.0052,v)*h;return new THREE.Vector3(cx+x,eyeY+y,eyeZ+Math.sqrt(Math.max(.00001,rad*rad-x*x-y*y)));});
      head.add(mesh(lens,eyeMaterial(female?0x718475:seed%2?0x8c704a:0x7d8b8b)));
      const lids=surface(3,40,(u,v)=>{const a=u*TAU,x=.016*Math.cos(a),y=(Math.sin(a)>0?.0052:.0038)*Math.sin(a),inner=new THREE.Vector3(cx+x,eyeY+y,eyeZ+Math.sqrt(Math.max(.00001,rad*rad-x*x-y*y))+.0005),outer=def.front(cx+x*1.24,eyeY+y*2.25);outer.z+=.0015;return inner.lerp(outer,v);},(p,u,v)=>C(skin).clone().lerp(C(0x9b6558),(1-v)*.18));
      for(let i=0;i<lids.index.count;i+=3){const a=lids.index.array[i+1];lids.index.array[i+1]=lids.index.array[i+2];lids.index.array[i+2]=a;}lids.computeVertexNormals();
      head.add(mesh(lids,materials().skin));
      head.add(Models.partMesh(b=>{
        const brow=[];for(let i=0;i<6;i++){const x=cx+lerp(-.022,.023,i/5),y=.263+.004*Math.sin(i/5*Math.PI),p=def.front(x,y);brow.push([x,y,p.z+.002]);}
        b.curve('hair',brow,[.001,.0035,.002,.0008],{c:L.hair});
        if(female){const points=[];for(let i=0;i<=8;i++){const x=lerp(-.0155,.0155,i/8),y=.0052*Math.pow(Math.max(0,1-(x/.016)**2),.65);points.push([cx+x,eyeY+y,eyeZ+Math.sqrt(Math.max(.00001,rad*rad-x*x-y*y))+.001]);}b.curve('hair',points,[.0007,.0011,.0005],{c:0x53463a});}
      }));
    }
  }
  function hair(head,def,L,female,seed,old) {
    const C=Models.C,ry=.132;
    const edge=a=>{const f=Math.cos(a);return f>0?lerp(1.82,old?1.06:1.28,Math.pow(f,3))-(old?.16:.06)*Math.exp(-(((Math.abs(Math.sin(a))-.55)/.18)**2)):lerp(1.82,female?2.45:2.22,-f);};
    const capPoint=(a,t)=>{const theta=t*edge(a),y=.255+ry*Math.cos(theta),flow=a+.42*Math.sin(theta)*(1-t),p=def.point(flow,Math.min(.3835,y)),wave=(.0007*Math.sin(a*61+t*8)+.0008*Math.sin(a*19-t*6))*Math.sin(theta);p.x*=1.065+wave/.12;p.z=-.024+(p.z+.024)*(1.07+wave/.12);p.y=y+.002;return p;};
    const cap=surface(18,60,(u,v)=>capPoint(u*TAU,v),(p,u,v)=>C(L.hair).clone().multiplyScalar(.88+.12*Math.sin(u*TAU*13+v*5)**2));
    // Surface rows run from crown downwards, so reverse their winding.
    for(let i=0;i<cap.index.count;i+=3){const a=cap.index.array[i+1];cap.index.array[i+1]=cap.index.array[i+2];cap.index.array[i+2]=a;}cap.computeVertexNormals();head.add(mesh(cap,materials().hair));
    head.add(Models.partMesh(b=>{
      for(let k=0;k<14;k++){const a=k/14*TAU+.04,points=[];for(let j=0;j<5;j++){const v=capPoint(a+.08*Math.sin(j/4*Math.PI),.26+j/4*.75);v.multiply(new THREE.Vector3(1.012,1,1.012));points.push(v.toArray());}b.curve('hair',points,[.0018,.003,.0015,.0002],{c:C(L.hair).clone().multiplyScalar(.82+(k%4)*.06).getHex()});}
      if(female)for(const s of [-1,1]){
        const path=[[s*.09,.24,-.075],[s*.128,.15,-.06],[s*.125,.06,-.015],[s*.115,-.012,.03]];
        b.curve('hair',path,[.025,.022,.016,.009],{c:L.hair});
        for(let braid=0;braid<3;braid++){const pts=[];for(let j=0;j<=18;j++){const t=j/18,base=new THREE.Vector3(...path[0]).lerp(new THREE.Vector3(...path[3]),t),a=t*TAU*3+braid*TAU/3;base.x+=Math.cos(a)*.010;base.z+=Math.sin(a)*.010;pts.push(base.toArray());}b.curve('hair',pts,[.004,.003],{c:C(L.hair).clone().multiplyScalar(.78+braid*.1).getHex()});}
        b.cyl('cloth',.012,.012,.016,s*.115,-.015,.03,{c:L.vest,seg:10});
      }
    }));
    if(L.beard){
      const beard=surface(14,48,(u,v)=>{const a=lerp(-1.5,1.5,u),top=.131+.080*Math.pow(Math.abs(Math.sin(a)),2),bottom=.083-.014*Math.cos(a),p=def.point(a,lerp(bottom,top,v));p.z+=Math.max(0,Math.cos(a))*(.004+.005*(1-v));p.x*=1.025;return p;},(p,u,v)=>C(L.beard).clone().multiplyScalar(.81+.18*Math.sin(u*91+v*9)**2));
      head.add(mesh(beard,materials().hair));
      for(const s of [-1,1]){
        const moustache=surface(5,16,(u,v)=>{const x=s*(.002+u*.036),y=.165-u*.004-.013*v*Math.pow(Math.sin(u*Math.PI),.6),p=def.front(x,y);p.z+=.004+.002*Math.sin(v*Math.PI);return p;},()=>C(L.beard));
        head.add(mesh(moustache,materials().hair));
      }

    }
  }
  function head(skin,L,female,seed,look) {
    const group=new THREE.Group(),old=look==='sepp'||look==='senner',def=faceDefinition(female,seed,old),C=Models.C;
    const angle=u=>u<.16?-Math.PI+u/.16*Math.PI/2:u>.84?Math.PI/2+(u-.84)/.16*Math.PI/2:(u-.5)/.68*Math.PI;
    const face=surface(76,80,(u,v)=>def.point(angle(u),v*.384),(p,u,v)=>{
      const front=Math.max(0,Math.cos(angle(u))),c=C(skin).clone();
      c.lerp(C(0xb87565),(.11*gauss(Math.abs(p.x),p.y,.064,.193,.032,.025)+.07*gauss(p.x,p.y,0,.18,.025,.02))*front);
      const lip=gauss(p.x,p.y,0,.145,.031,.010)*front;c.lerp(C(female?0xa26861:0x9a6f60),lip*.36);
      c.multiplyScalar(1-.12*gauss(Math.abs(p.x),p.y,.05,.235,.026,.014)*front);
      if(old)for(const line of [.280,.291,.302])c.multiplyScalar(1-.032*gauss(p.x,p.y,0,line+.0015*Math.cos(p.x*28),.070,.0022)*front);
      return c;
    });group.add(mesh(face,materials().skin));
    group.add(Models.partMesh(b=>{
      for(const s of [-1,1]){
        b.soft('skin',.034,.073,.029,s*.119*def.width,.179,-.004,{c:skin,rz:-s*.13});
        b.soft('skin',.013,.033,.011,s*.131*def.width,.197,.010,{c:C(skin).clone().multiplyScalar(.72).getHex()});
        b.curve('skin',[[s*.122*def.width,.246,.001],[s*.139*def.width,.237,.003],[s*.139*def.width,.213,.008],[s*.131*def.width,.188,.009],[s*.121*def.width,.188,.010]],[.0035,.004,.002],{c:skin});
        const p=def.front(s*.014,.167);b.soft('skin',.009,.003,.007,s*.014,.166,p.z+.0005,{c:0x6a483d,rz:s*.25});
      }
      const mouth=[];for(let i=0;i<=12;i++){const x=(i/12-.5)*.065,y=.144-.0025*Math.cos(x/.033*Math.PI/2),p=def.front(x,y);mouth.push([x,y,p.z+.0008]);}b.curve('skin',mouth,[.0005,.0011,.0005],{c:0x785349});
      if(old){
        const tint=C(skin).clone().multiplyScalar(.82).getHex();
        for(const s of [-1,1])for(let i=0;i<3;i++){const a=def.front(s*.073,.240),c=def.front(s*.087,.237-i*.004);a.z+=.0005;c.z+=.0005;b.curve('skin',[a.toArray(),c.toArray()],[.00045,.0001],{c:tint});}
      }
    }));
    eyes(group,def,skin,L,female,seed);hair(group,def,L,female,seed,old);
    if(L.hat)group.add(Models.partMesh(b=>{
      const wide=look==='hirte'?.26:.219;
      b.add('felt',new THREE.SphereGeometry(wide,32,8,0,TAU,0,Math.PI),{y:.345,sy:.057,sz:.88,c:L.hat});
      b.loft('felt',[[.348,.137,.121],[.371,.136,.119],[.458,.113,.100],[.48,.080,.067],[.481,.001,.001]],0,0,0,{c:L.hat,seg:28});
      b.loft('leather',[[.361,.138,.123],[.386,.133,.119]],0,0,0,{c:0x4e3e2e,seg:28});
      if(look==='sepp'){b.curve('plain',[[.117,.391,-.02],[.147,.478,-.026],[.163,.550,-.036]],[.0018,.001],{c:0x898873});b.soft('plain',.024,.15,.008,.148,.414,-.027,{c:0xb8b8a0,rz:-.28});}
    }));
    group.userData.eyeAnchors=[[-.05*def.width,.242,.085],[.05*def.width,.242,.085]];
    return mergeStatic(group);
  }
  function arm(parent,side,L,skin,female) {
    const upper=new THREE.Bone(),lower=new THREE.Bone(),hand=new THREE.Bone();
    upper.position.set(side*(female?.20:.225),1.37,0);upper.rotation.z=side*.30;
    lower.position.y=-.28;hand.position.set(0,-.235,.028);parent.add(upper);upper.add(lower);lower.add(hand);
    upper.userData.elbow=lower;upper.userData.hand=hand;
    const E=Organic.ellipsoid,S=Organic.segment,w=female?.92:1;
    const shapes=[E([0,-.046,0],[.033*w,.039,.022]),E([side*.031*w,-.042,.002],[.016,.025,.017]),S([side*.034*w,-.047,.003],[side*.044*w,-.076,.013],.010,.007)];
    for(let i=0;i<4;i++){const x=(-.025+i*.017)*w,tip=-.106-[.005,.014,.010,0][i];shapes.push(S([x,-.068,0],[x,tip+.018,.009],.0085,.007),S([x,tip+.018,.009],[x,tip,.017],.007,.0055));}
    const form=Organic.sculpt('hand-'+side+'-'+female,shapes,{step:.0055,blend:.006});
    if(!form.morphAttributes.position){
      const closed=form.clone(),p=form.attributes.position,cp=closed.attributes.position,deltas=new Float32Array(p.count*3);
      for(let i=0;i<p.count;i++){
        let x=p.getX(i),y=p.getY(i),z=p.getZ(i);
        if(y<-.065){const a=-1.9*clamp((-y-.065)/.06,0,1),dy=y+.065;y=-.065+Math.cos(a)*dy-Math.sin(a)*z;z=Math.sin(a)*dy+Math.cos(a)*z;}
        else if(Math.abs(x)>.031){x*=.78;y+=.008;z+=.010;}
        cp.setXYZ(i,x,y,z);deltas[i*3]=x-p.getX(i);deltas[i*3+1]=y-p.getY(i);deltas[i*3+2]=z-p.getZ(i);
      }
      closed.computeVertexNormals();const normals=new Float32Array(p.count*3);
      for(let i=0;i<normals.length;i++)normals[i]=closed.attributes.normal.array[i]-form.attributes.normal.array[i];
      form.morphAttributes.position=[new THREE.BufferAttribute(deltas,3)];form.morphAttributes.normal=[new THREE.BufferAttribute(normals,3)];form.morphTargetsRelative=true;closed.dispose();
    }
    const geo=Organic.tint('hand-color-'+side+'-'+female+'-'+skin,form,(x,y,z)=>Models.C(skin).clone().multiplyScalar(.96+.04*smooth(-.11,-.04,y)));
    geo.morphAttributes=form.morphAttributes;geo.morphTargetsRelative=true;
    const handMesh=mesh(geo,materials().skin);handMesh.rotation.y=-side*Math.PI/2;hand.add(handMesh);hand.userData.skin=handMesh;
    hand.add(Models.partMesh(b=>{
      b.loft('cloth',[[-.006,.047,.048],[.020,.050,.051]],0,0,-.028,{c:L.shirt,seg:18});
      b.ball('plain',.004,side*.048,.008,-.028,{c:0xc2b8a4,smooth:true});
    }));return upper;
  }
  // Existing modules position held items in shoulder coordinates. Convert once
  // to the wrist socket so they follow the new elbow without changing their pose.
  function hold(h,side,item) {item.position.y+=.515;item.position.z-=.028;item.userData.held=true;h['arm'+side].userData.hand.add(item);return item;}
  function solveArm(h,side,target,k) {
    const upper=h['arm'+side],lower=upper.userData.elbow,start=upper.position,delta=target.clone().sub(start),length=Math.hypot(.235,.028),distance=clamp(delta.length(),.07,.28+length-.003),direction=delta.normalize();
    const pole=new THREE.Vector3(side==='L'?-1:1,-.28,-.45),bend=pole.addScaledVector(direction,-pole.dot(direction)).normalize();
    const reach=(.28*.28-length*length+distance*distance)/(2*distance),height=Math.sqrt(Math.max(0,.28*.28-reach*reach));
    const axisY=direction.clone().multiplyScalar(reach).addScaledVector(bend,height).normalize().negate(),axisX=new THREE.Vector3().crossVectors(direction,bend).normalize(),axisZ=new THREE.Vector3().crossVectors(axisX,axisY).normalize();
    const q=new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(axisX,axisY,axisZ));upper.quaternion.slerp(q,k);
    const flex=-Math.acos(clamp((distance*distance-.28*.28-length*length)/(2*.28*length),-1,1))+Math.atan2(.028,.235);
    lower.rotation.x=lerp(lower.rotation.x,flex,k);
  }
  function animateArms(h,anim,carry,dt) {
    const k=Math.min(1,dt*14),t=h.t;
    for(const [side,sign] of [['L',1],['R',-1]]){
      const e=h['arm'+side].userData.elbow;
      let bend=-.12;
      if(anim==='walk')bend=-.12-Math.max(0,Math.sin(t*9.5)*sign)*.15;
      if(anim==='milk')bend=-.65+Math.sin(t*9)*sign*.15;
      if(anim==='work')bend=-.52;if(anim==='gather'||anim==='cheer')bend=-.28;
      e.rotation.x=lerp(e.rotation.x,bend,k);
      const hand=h['hand'+side],holding=hand.children.some(o=>o.userData.held&&o.visible),grip=holding||anim==='chop'?.95:carry?.32:.08;
      hand.userData.skin.morphTargetInfluences[0]=lerp(hand.userData.skin.morphTargetInfluences[0],grip,k);
    }
    if(anim==='chop'){
      const phase=t*1.05%1,lift=phase<.62?smooth(0,.62,phase):1-smooth(.62,.78,phase);
      solveArm(h,'R',new THREE.Vector3(.045,lerp(1.075,1.81,lift),lerp(.30,.035,lift)),k);
      h.root.updateMatrixWorld(true);
      const left=h.handR.localToWorld(new THREE.Vector3(0,-.045,.15));h.body.worldToLocal(left);solveArm(h,'L',left,k);
    }else if(carry&&['walk','carry','idle'].includes(anim)){
      if(carry==='stamm')solveArm(h,'R',new THREE.Vector3(.25,1.39,.30),k);
      else for(const [side,s] of [['L',-1],['R',1]])solveArm(h,side,new THREE.Vector3(s*.14,carry==='milch'?.99:1.08,.32),k);
    }
    if(h.props.staff.visible)h.props.staff.quaternion.copy(h.armR.quaternion).multiply(h.armR.userData.elbow.quaternion).invert();
  }
  function boot(b,L) {
    b.loft('leather',[[0,.029,.032],[.04,.061,.059],[.13,.068,.054],[.23,.064,.037],[.27,.042,.019],[.29,.001,.004]],0,-.38,-.095,{rx:Math.PI/2,c:0x493a2b,seg:20});
    b.loft('leather',[[-.42,.057,.073,.008],[-.35,.057,.065,0],[-.275,.048,.052,-.007],[-.255,.047,.051,-.007]],0,0,0,{c:0x493a2b,seg:20});
    b.loft('leather',[[-.446,.068,.138,.047],[-.426,.071,.141,.047]],0,0,0,{c:0x28251f,seg:24});
    b.box('leather',.113,.022,.073,0,-.45,-.044,{c:0x302a21});
    for(let k=0;k<5;k++){
      const y=-.279-k*.013,z=.046+k*.014;
      b.beam('plain',[-.023,y,z],[.023,y-.010,z+.012],.0035,{c:0x9b8a70});
      b.beam('plain',[.023,y,z],[-.023,y-.010,z+.012],.0035,{c:0x9b8a70});
      for(const s of [-1,1])b.ball('metal',.0038,s*.029,y,z,{c:0x7e7460,smooth:true});
    }
    const toe=[];for(let i=0;i<9;i++){const a=lerp(-1.25,1.25,i/8);toe.push([Math.sin(a)*.058,-.36+Math.abs(Math.sin(a))*.006,.105+Math.cos(a)*.050]);}b.curve('leather',toe,[.0015,.0015],{c:0x897358});
    b.cyl('cloth',.057,.057,.025,0,-.24,-.008,{c:L.sock,seg:18});
  }
  function torso(female) {
    const E=Organic.ellipsoid;
    return [E([0,.825,0],[.170,.12,.108]),E([0,1.02,0],[female?.135:.158,.205,.107]),E([0,1.23,-.008],[female?.158:.181,.165,female?.127:.116]),E([0,1.335,-.013],[female?.148:.167,.078,.092]),E([0,1.39,-.006],[.057,.078,.058])];
  }
  function torsoPoint(a,y,female,margin=.009) {
    const shapes=torso(female),dx=Math.sin(a),dz=Math.cos(a);let lo=0,hi=.32;
    for(let i=0;i<20;i++){
      const t=(lo+hi)*.5;let d=1e5;
      for(const s of shapes){const v=s.distance(dx*t,y,dz*t),h=clamp(.5+.5*(v-d)/.028,0,1);d=lerp(v,d,h)-.028*h*(1-h);}
      if(d<0)lo=t;else hi=t;
    }
    const r=(lo+hi)*.5+margin;return new THREE.Vector3(dx*r,y,dz*r);
  }
  function skin(root,body,armL,armR,legL,legR,L,female,look) {
    const E=Organic.ellipsoid,S=Organic.segment,shapes=torso(female),bones=[body,armL,armL.userData.elbow,armR,armR.userData.elbow,legL,legL.userData.knee,legR,legR.userData.knee],key='character-clothes-'+female;
    let form=cached.get(key);
    if(!form){
      for(const [i,s] of [-1,1].entries()){
        const armId=i?3:1,legId=i?7:5,ax=female?.20:.225,w=female?.90:1;
        const at=(d,z=0)=>[s*(ax+Math.sin(.30)*d),1.37-Math.cos(.30)*d,z];
        shapes.push(S([s*.048,1.362,-.008],[s*(ax-.032),1.315,0],.042,.061*w),E([s*(ax-.020),1.315,0],[.070*w,.070,.075],armId,0,s*.30));
        shapes.push(E(at(.165,.006),[.060*w,.145,.065*w],armId,0,s*.30),E(at(.278,.012),[.055*w,.065,.060*w],armId,0,s*.30),E(at(.403,.025),[.056*w,.115,.060*w],armId+1,0,s*.30));
        const x=s*.105;shapes.push(E([x,.754,0],[.087,.17,.092],legId),S([x,.70,0],[x,.45,.009],.077,.059,legId),E([x,.29,-.009],[.057,.177,.059],legId+1),S([x,.45,.009],[x,.10,0],.050,.042,legId+1));
      }
      form=Organic.sculpt(key+'-base',shapes,{step:.020,blend:.028,uvY:.9}).clone();
      const p=form.attributes.position,n=form.attributes.normal,uv=form.attributes.uv,sw=form.attributes.skinWeight,si=form.attributes.skinIndex;
      for(let i=0;i<p.count;i++){
        const x=p.getX(i),y=p.getY(i),z=p.getZ(i),nx=n.getX(i),ny=n.getY(i),nz=n.getZ(i),arm=Math.abs(x)>.205&&y>.85;
        let crease=0;
        if(arm){const angle=Math.atan2(z-.015,Math.abs(x)-(.225+(1.37-y)*.31));crease=.0016*Math.sin(y*105+angle*1.6)+.0012*Math.sin(y*63-angle*2.7);crease*=.15+.85*Math.exp(-(((y-1.10)/.09)**2));}
        else if(y>.86&&y<1.17)crease=.0017*Math.sin(y*70+x*14+z*13)*Math.exp(-(((y-.94)/.10)**2))+.0009*Math.sin(Math.atan2(x,z)*11+y*9);
        else if(y<.48)crease=.0011*Math.cos(Math.atan2(x-(x<0?-.105:.105),z)*22);
        else if(y<.84)crease=.0008*Math.sin(y*62+z*18+x*5);
        p.setXYZ(i,x+nx*crease,y+ny*crease,z+nz*crease);
        uv.setXY(i,arm?Math.atan2(z-.015,Math.abs(x)-(.225+(1.37-y)*.31))/TAU:Math.atan2(x,z)/TAU,y*1.15);
        // Smooth elbow influences across the sleeve, independently of the SDF
        // blending radius, so bending does not pinch a narrow ring of vertices.
        if(arm){const upper=x<0?1:3,lower=upper+1,wrist=1-smooth(1.035,1.12,y);si.setXYZW(i,upper,lower,0,0);sw.setXYZW(i,1-wrist,wrist,0,0);}
      }
      form.computeVertexNormals();form.computeBoundingSphere();
      const cloth=[],pants=[],idx=form.index.array;
      for(let i=0;i<idx.length;i+=3){const ids=[idx[i],idx[i+1],idx[i+2]],y=ids.reduce((v,j)=>v+p.getY(j),0)/3,x=ids.reduce((v,j)=>v+Math.abs(p.getX(j)),0)/3;(y>.485&&y<.85&&x<.20?pants:cloth).push(...ids);}
      form.setIndex(cloth.concat(pants));form.clearGroups();form.addGroup(0,cloth.length,0);form.addGroup(cloth.length,pants.length,1);form.userData.shared=true;cached.set(key,form);
    }
    const geo=Organic.tint(key+'-'+L.shirt+'-'+L.pants+'-'+L.sock,form,(x,y,z)=>{
      const c=Models.C(y>.85||Math.abs(x)>.21?L.shirt:y>.485?L.pants:L.sock).clone();
      return c.multiplyScalar(.96+.035*Math.sin(y*47+z*23)*Math.sin(x*29+y*7));
    });
    if(!geo.groups.length)for(const g of form.groups)geo.addGroup(g.start,g.count,g.materialIndex);
    const leather=['sepp','knecht','hirte','sauhirt','fuehrer','jaeger','festgast','musikant'].includes(look);
    const skinMesh=Organic.bind(geo,[Models.M.cloth,leather?materials().leather:Models.M.cloth],root,bones);
    if(female)skirt(root,bones,L);return skinMesh;
  }
  function ribbon(b,mat,points,width,color) {
    const path=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p))),g=surface(24,1,(u,v)=>{const p=path.getPoint(v);p.x+=(u-.5)*width;return p;});b.add(mat,g,{c:color,keepUV:true});
  }
  function dress(b,L,female,look) {
    const C=Models.C;
    b.loft('cloth',[[1.355,.075,.068],[1.405,.060,.057]],0,0,-.006,{c:L.shirt,seg:28});
    for(const s of [-1,1]){
      const p=[s*.005,1.394,.072,s*.067,1.357,.104,s*.036,1.285,.137,s*.012,1.326,.130],idx=s>0?[0,2,1,0,3,2]:[0,1,2,0,2,3],g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('uv',new THREE.Float32BufferAttribute([0,0,1,0,1,1,0,1],2));g.setIndex(idx);g.computeVertexNormals();b.add('cloth',g,{c:L.shirt});
    }
    if(L.vest){
      const top=a=>female?1.29-.105*Math.pow(Math.max(0,Math.cos(a)),4):1.345-.19*Math.pow(Math.max(0,Math.cos(a)),4);
      const vest=surface(18,56,(u,v)=>{const a=.028+u*(TAU-.056),y=lerp(.846,top(a),v);return torsoPoint(a,y,female,.010+.017*(1-smooth(.85,.96,y)));});b.add('felt',vest,{c:L.vest,keepUV:true});
      for(const s of [-1,1]){
        const edge=[];for(let k=0;k<=18;k++){const a=s*lerp(.028,1.5,k/18);edge.push(torsoPoint(a,top(a)+.002,female,.013).toArray());}b.curve('cloth',edge,[.0024,.0024],{c:C(L.vest).clone().multiplyScalar(.76).getHex()});
        const seam=[];for(let k=0;k<8;k++){const p=torsoPoint(s*.028,lerp(.85,top(s*.028),k/7),female,.014);seam.push(p.toArray());}b.curve('cloth',seam,[.0018,.0018],{c:C(L.vest).clone().multiplyScalar(.75).getHex()});
        if(female)ribbon(b,'cloth',[[s*.10,1.22,.13],[s*.14,1.32,.08],[s*.155,1.345,-.01],[s*.13,1.29,-.105]],.035,L.vest);
        else{
          const pocket=[];for(let k=0;k<8;k++){const p=torsoPoint(s*(.48+k/7*.43),.948,female,.016);pocket.push(p.toArray());}b.curve('cloth',pocket,[.004,.004],{c:C(L.vest).clone().multiplyScalar(.84).getHex()});
        }
      }
      for(let k=0;k<5;k++){const y=.89+k*.048,p=torsoPoint(.08,y,female,.017);b.ball('metal',female?.0055:.0065,p.x,y,p.z,{c:0x9c8965,smooth:true,sz:.45});}
      if(female)for(let k=0;k<5;k++){const y=.92+k*.045,p=torsoPoint(0,y,female,.019);b.curve('plain',[[-.027,y,p.z],[.027,y+.035,p.z-.003]],[.0016,.0016],{c:0xbba47a});b.curve('plain',[[.027,y,p.z],[-.027,y+.035,p.z-.003]],[.0016,.0016],{c:0xbba47a});}
    }else{
      for(const s of [-1,1]){
        ribbon(b,'leather',[[s*.115,.84,.105],[s*.13,1.07,.116],[s*.153,1.28,.097],[s*.153,1.345,-.008],[s*.15,1.25,-.11],[s*.11,.85,-.11]],.027,0x59432f);
        b.box('metal',.033,.040,.009,s*.13,1.105,.12,{c:0xa19374});b.box('leather',.019,.025,.011,s*.13,1.113,.123,{c:0x59432f});
      }
      ribbon(b,'cloth',[[0,.875,.111],[0,1.10,.119],[0,1.25,.134],[0,1.36,.068]],.021,L.shirt);
      for(let k=0;k<5;k++){const y=.92+k*.073,p=torsoPoint(0,y,female,.009);b.ball('plain',.0042,0,y,p.z,{c:0xb6ab92,smooth:true,sz:.5});}
    }
    const belt=surface(2,56,(u,v)=>torsoPoint(u*TAU,lerp(.807,.839,v),female,.014));b.add('leather',belt,{c:0x493626});
    const buckle=torsoPoint(0,.813,female,.022);b.box('metal',.046,.029,.010,0,.81,buckle.z,{c:0xaa9261});b.box('leather',.030,.017,.012,0,.816,buckle.z+.002,{c:0x493626});
    if(L.cape){
      const cape=surface(22,32,(u,v)=>{const a=lerp(Math.PI*.55,Math.PI*1.45,u),y=lerp(.48,1.345,v),r=lerp(.32,.18,v)+.009*Math.sin(u*TAU*8)*(1-v);return new THREE.Vector3(Math.sin(a)*r,y,Math.cos(a)*r-.025);});b.add('cloth',cape,{c:L.cape,keepUV:true});
      b.curve('cloth',[[-.17,1.325,-.02],[0,1.36,-.16],[.17,1.325,-.02]],[.022,.022],{c:L.cape});
    }
    if(look==='haendler'){b.box('wood',.40,.61,.25,0,.89,-.27,{c:0x806847});b.soft('cloth',.43,.20,.27,0,1.50,-.27,{c:0x8e5145});b.soft('cloth',.33,.18,.24,0,1.69,-.27,{c:0xc2b395});}
  }
  function skirt(root,bones,L) {
    const b=new Models.MB(),point=(a,y)=>{const t=clamp((y-.235)/.61,0,1),rx=lerp(.33,.17,t),rz=lerp(.25,.113,t),fold=.010*Math.cos(a*18+Math.sin(y*3))*(1-t);return new THREE.Vector3(Math.sin(a)*(rx+fold),y,Math.cos(a)*(rz+fold));};
    b.add('cloth',surface(30,72,(u,v)=>point(u*TAU,lerp(.235,.844,v))),{c:L.pants,keepUV:true});
    const apron=surface(26,24,(u,v)=>{const y=lerp(.27,.832,v),a=lerp(-.72,.72,u),p=point(a,y);p.z+=.012;p.y+=.002*Math.sin(u*TAU*4)*(1-v);return p;});b.add('cloth',apron,{c:0xd9d0b9,keepUV:true});
    for(const y of [.249,.265]){const edge=[];for(let i=0;i<=36;i++)edge.push(point(i/36*TAU,y).multiply(new THREE.Vector3(1.007,1,1.007)).toArray());b.curve('cloth',edge,[.0018,.0018],{c:0x8d9488});}
    for(const s of [-1,1]){const edge=[];for(let i=0;i<18;i++){const p=point(s*.72,lerp(.27,.83,i/17));p.z+=.014;edge.push(p.toArray());}b.curve('cloth',edge,[.0014,.0014],{c:0xb6ad97});}
    const geo=b.build().children[0].geometry,p=geo.attributes.position,ids=[],weights=[];
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i),w=(1-smooth(.64,.84,y))*(z>0?.78:.43),left=1-smooth(-.10,.10,x);
      ids.push(0,5,7,0);weights.push(1-w,w*left,w*(1-left),0);
    }
    geo.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(ids,4));geo.setAttribute('skinWeight',new THREE.Float32BufferAttribute(weights,4));Organic.bind(geo,Models.M.cloth,root,bones);
  }
  return {materials,head,arm,hold,boot,skin,dress,animateArms};
})();
