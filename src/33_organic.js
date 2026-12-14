// Original organic meshes. Anatomy is described here/in Models by ellipsoids and
// tapered segments; a welded surface net joins them into one skin.
// No imported meshes, scans, texture photographs or external meshing tables.
const Organic = (() => {
  const cache = new Map(), sat = x => Math.max(0, Math.min(1, x));
  function ellipsoid(center, radius, bone = 0, rx = 0, rz = 0) {
    const [cx, cy, cz] = center, [a, b, c] = radius;
    const sx = Math.sin(rx), co = Math.cos(rx), sz = Math.sin(rz), zo = Math.cos(rz);
    const reach = Math.max(a, b, c);
    return { bone, lo: center.map(v => v - reach), hi: center.map(v => v + reach), distance(x, y, z) {
      x -= cx; y -= cy; z -= cz;
      const xx = zo * x + sz * y, yy = -sz * x + zo * y;
      const yy2 = co * yy + sx * z, zz = -sx * yy + co * z;
      const u = xx / a, v = yy2 / b, w = zz / c, k = Math.hypot(u, v, w);
      return k < 1e-8 ? -Math.min(a, b, c) : k * (k - 1) / Math.hypot(u / a, v / b, w / c);
    } };
  }
  function segment(a, b, ra, rb, bone = 0) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], d2 = dx * dx + dy * dy + dz * dz, r = Math.max(ra, rb);
    return { bone, lo: a.map((v, i) => Math.min(v, b[i]) - r), hi: a.map((v, i) => Math.max(v, b[i]) + r), distance(x, y, z) {
      x -= a[0]; y -= a[1]; z -= a[2];
      const t = sat((x * dx + y * dy + z * dz) / d2);
      return Math.hypot(x - dx * t, y - dy * t, z - dz * t) - (ra + (rb - ra) * t);
    } };
  }
  function sculpt(key, shapes, opt = {}) {
    if (cache.has(key)) return cache.get(key);
    const step = opt.step || .035, blend = opt.blend || .065;
    const lo = [0, 1, 2].map(i => Math.min(...shapes.map(s => s.lo[i])) - blend);
    const hi = [0, 1, 2].map(i => Math.max(...shapes.map(s => s.hi[i])) + blend);
    const dim = hi.map((v, i) => Math.ceil((v - lo[i]) / step) + 1), [nx, ny, nz] = dim, plane = nx * ny;
    const field = (x, y, z, weights) => {
      let d = 1e6;
      if (weights) weights.fill(0);
      for (const shape of shapes) {
        const v = shape.distance(x, y, z), h = sat(.5 + .5 * (v - d) / blend);
        d = v + (d - v) * h - blend * h * (1 - h);
        if (weights) {
          for (let i = 0; i < weights.length; i++) weights[i] *= h;
          weights[shape.bone] += 1 - h;
        }
      }
      return d;
    };
    const samples = new Float32Array(nx * ny * nz);
    for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++)
      samples[x + y * nx + z * plane] = field(lo[0] + x * step, lo[1] + y * step, lo[2] + z * step);
    const pos = [], nor = [], uv = [], indices = [], skinIndex = [], skinWeight = [], col = [];
    const weights = new Float64Array(1 + Math.max(...shapes.map(s => s.bone))), eps = step * .15;
    const vertex = (x, y, z) => {
      let gx = field(x + eps, y, z) - field(x - eps, y, z), gy = field(x, y + eps, z) - field(x, y - eps, z), gz = field(x, y, z + eps) - field(x, y, z - eps);
      const len = Math.hypot(gx, gy, gz) || 1; gx /= len; gy /= len; gz /= len;
      const i = pos.length / 3; pos.push(x, y, z); nor.push(gx, gy, gz);
      // Continuous cylindrical UVs: longitudinal fur direction, no per-face projection jumps.
      uv.push(z * .6, Math.atan2(x, y - (opt.uvY || 0)) / (Math.PI * 2));
      field(x, y, z, weights);
      const order = Array.from(weights, (w, id) => ({ w, id })).sort((a, b) => b.w - a.w).slice(0, 4), total = order.reduce((sum, p) => sum + p.w, 0) || 1;
      for (let j = 0; j < 4; j++) { skinIndex.push(order[j]?.id || 0); skinWeight.push((order[j]?.w || 0) / total); }
      const c = opt.colorAt ? opt.colorAt(x, y, z, gx, gy, gz) : new THREE.Color(0xffffff); col.push(c.r, c.g, c.b);
      return i;
    };
    const tri = (a, b, c) => {
      const ax = pos[b * 3] - pos[a * 3], ay = pos[b * 3 + 1] - pos[a * 3 + 1], az = pos[b * 3 + 2] - pos[a * 3 + 2];
      const bx = pos[c * 3] - pos[a * 3], by = pos[c * 3 + 1] - pos[a * 3 + 1], bz = pos[c * 3 + 2] - pos[a * 3 + 2];
      const dot = (ay * bz - az * by) * nor[a * 3] + (az * bx - ax * bz) * nor[a * 3 + 1] + (ax * by - ay * bx) * nor[a * 3 + 2];
      if (Math.abs(dot) > 1e-12) indices.push(a, dot > 0 ? b : c, dot > 0 ? c : b);
    };
    // One vertex per surface cell, averaged from its twelve edge crossings.
    // Quads across sign-changing grid edges share those vertices exactly.
    const offsets = [0, 1, nx, nx + 1, plane, plane + 1, plane + nx, plane + nx + 1];
    const cellVertex = new Int32Array(samples.length).fill(-1);
    const cellEdges = [[0,1],[2,3],[4,5],[6,7],[0,2],[1,3],[4,6],[5,7],[0,4],[1,5],[2,6],[3,7]];
    for (let z=0;z<nz-1;z++) for(let y=0;y<ny-1;y++) for(let x=0;x<nx-1;x++) {
      const base=x+y*nx+z*plane; let mask=0;
      for(let i=0;i<8;i++)if(samples[base+offsets[i]]<0)mask|=1<<i;
      if(!mask||mask===255)continue;
      let px=0,py=0,pz=0,n=0;
      for(const [a,b] of cellEdges) {
        if(!!(mask & 1<<a)===!!(mask & 1<<b))continue;
        const t=samples[base+offsets[a]]/(samples[base+offsets[a]]-samples[base+offsets[b]]);
        px+=(a&1)+((b&1)-(a&1))*t;py+=((a>>1)&1)+(((b>>1)&1)-((a>>1)&1))*t;pz+=(a>>2)+((b>>2)-(a>>2))*t;n++;
      }
      cellVertex[base]=vertex(lo[0]+(x+px/n)*step,lo[1]+(y+py/n)*step,lo[2]+(z+pz/n)*step);
    }
    const quad=(a,b,c,d)=>{a=cellVertex[a];b=cellVertex[b];c=cellVertex[c];d=cellVertex[d];if(Math.min(a,b,c,d)<0)return;tri(a,b,c);tri(a,c,d);};
    for(let z=1;z<nz-1;z++)for(let y=1;y<ny-1;y++)for(let x=1;x<nx-1;x++) {
      const a=x+y*nx+z*plane,inside=samples[a]<0;
      if(inside!==(samples[a+1]<0))quad(a-nx-plane,a-plane,a,a-nx);
      if(inside!==(samples[a+nx]<0))quad(a-1-plane,a-1,a,a-plane);
      if(inside!==(samples[a+plane]<0))quad(a-1-nx,a-nx,a,a-1);
    }
    const geo = new THREE.BufferGeometry();
    for (const [name, data, size] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3], ['skinWeight', skinWeight, 4]]) geo.setAttribute(name, new THREE.Float32BufferAttribute(data, size));
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndex, 4)); geo.setIndex(indices); geo.computeBoundingSphere();
    geo.userData.shared = true; geo.userData.originalSculpt = key; cache.set(key, geo);
    return geo;
  }
  function bind(geo, material, root, bones) {
    root.updateMatrixWorld(true);
    const mesh = new THREE.SkinnedMesh(geo, material); mesh.castShadow = mesh.receiveShadow = true;
    root.add(mesh); mesh.bind(new THREE.Skeleton(bones));
    // Animated limbs can extend beyond the rest-pose sphere at the edge of the screen.
    mesh.frustumCulled = false;
    return mesh;
  }
  // Palette variants share topology, normals and weights. Only the colors differ;
  // a stream of differently dressed visitors must not duplicate entire skins.
  function tint(key, source, colorAt) {
    if(cache.has(key))return cache.get(key);
    const geo=new THREE.BufferGeometry(),p=source.attributes.position,n=source.attributes.normal,col=new Float32Array(p.count*3);
    for(const [name,attribute] of Object.entries(source.attributes))if(name!=='color')geo.setAttribute(name,attribute);
    geo.setIndex(source.index);
    for(let i=0;i<p.count;i++){const c=colorAt(p.getX(i),p.getY(i),p.getZ(i),n.getX(i),n.getY(i),n.getZ(i));col[i*3]=c.r;col[i*3+1]=c.g;col[i*3+2]=c.b;}
    geo.setAttribute('color',new THREE.BufferAttribute(col,3));geo.boundingSphere=source.boundingSphere.clone();
    geo.userData.shared=true;geo.userData.originalSculpt=key;cache.set(key,geo);return geo;
  }
  return { ellipsoid, segment, sculpt, bind, tint };
})();
