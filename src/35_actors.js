// Original animal anatomy, sculpted from explicit dimensions. All coordinates,
// coat markings, rigs and detail meshes are authored in this repository.
const Actors = (() => {
  const E = Organic.ellipsoid, S = Organic.segment;
  const bone = (parent, x, y, z) => { const b = new THREE.Bone(); b.position.set(x, y, z); parent.add(b); return b; };
  function animal(kind, seed = 0) {
    const cow = kind === 'cow', donkey = kind === 'donkey' || kind === 'mule', dog = kind === 'dog', canine = dog || kind === 'wolf', gams = kind === 'gams', wild = !cow && !donkey && !canine;
    const C = Models.C, P = Models.partMesh;
    const coat = cow ? [0x775039, 0x916044, 0x65503c][seed % 3] : donkey ? 0x777367 : dog ? 0x353931 : canine ? [0x74776d, 0x6d7169, 0x868474][seed % 3] : gams ? 0x62503b : [0x98603c, 0xa36943, 0x8e5c3a][seed % 3];
    const pale = cow ? 0xd8d1b9 : donkey ? 0xc3bba4 : canine ? 0xb9b7a3 : gams ? 0xc2b498 : 0xd1bb93, dark = 0x303029;
    const hipY = cow ? 1.03 : donkey ? .99 : canine ? .65 : .69;
    const by = cow ? 1.21 : donkey ? 1.22 : canine ? .84 : .91;
    const front = cow ? .57 : donkey ? .50 : canine ? .35 : .37, rear = cow ? -.64 : donkey ? -.57 : canine ? -.43 : -.39;
    const width = cow ? .25 : donkey ? .21 : canine ? .155 : .135;
    const headAt = cow ? [0, 1.23, .66] : donkey ? [0, 1.28, .53] : canine ? [0, .98, .46] : [0, 1.03, .35];
    const skull = cow ? [0, 1.48, 1.02] : donkey ? [0, 1.65, .85] : canine ? [0, 1.19, .72] : [0, 1.44, .73];
    const nose = cow ? [0, 1.25, 1.48] : donkey ? [0, 1.39, 1.14] : canine ? [0, 1.12, 1.10] : [0, 1.36, 1.01];
    const root = new THREE.Group(), body = bone(root, 0, 0, 0), head = bone(body, ...headAt), bones = [body, head], shapes = [], legs = [];
    root.rotation.order = 'YXZ';
    if (cow || donkey) {
      const w = cow ? 1 : .86;
      shapes.push(E([0, by, -.08], [.34 * w, .36, .70]), E([0, by + .02, rear + .05], [.31 * w, .34, .35]), E([0, by + .015, front - .06], [.285 * w, .39, .36]));
      // Withers, brisket, abdomen and the sloping neck carry different masses.
      shapes.push(E([0, by + .20, front - .04], [.17, .24, .28]), E([0, by - .23, front + .02], [.19, .25, .26]));
      shapes.push(E([0, by + .08, front + .18], [.18, .31, .29], 0, .32));
      shapes.push(E([0, (by + skull[1]) / 2, (front + skull[2]) / 2], [.145, .29, .24], 1, .34));
      shapes.push(E(skull, cow ? [.135, .175, .18] : [.115, .19, .16], 1));
      shapes.push(E([0, (skull[1] + nose[1]) / 2, (skull[2] + nose[2]) / 2], cow ? [.105, .105, .28] : [.09, .11, .23], 1, .49));
      shapes.push(E(nose, cow ? [.135, .085, .115] : [.11, .09, .105], 1));
    } else if (canine) {
      shapes.push(E([0, by + .01, -.08], [.175, .205, .42]), E([0, by - .02, .25], [.195, .285, .29]), E([0, by + .01, rear], [.18, .225, .24]));
      shapes.push(E([0, by + .09, .43], [.165, .265, .23], 0, .38), E([0, 1.08, .58], [.145, .22, .19], 1, .35));
      shapes.push(E(skull, [.125, .135, .165], 1), E([0, 1.125, .87], [.085, .075, .205], 1, .12));
      // Jaw tapers under the muzzle; cheeks flow into the throat.
      shapes.push(E([0, 1.075, .81], [.10, .075, .16], 1));
    } else {
      shapes.push(E([0, by, -.06], [gams ? .22 : .18, .225, .41]), E([0, by + .01, rear + .04], [.18, .24, .25]), E([0, by - .01, front - .02], [.16, .26, .23]));
      shapes.push(E([0, 1.08, .43], [.125, .27, .19], 0, .35), E([0, 1.28, .57], [.092, .27, .14], 1, .4));
      shapes.push(E(skull, [.095, .12, .15], 1), E([0, 1.38, .87], [.064, .07, .19], 1, .25));
    }
    for (const [i, [side, z, isFront]] of [[-1, front, true], [1, front, true], [-1, rear, false], [1, rear, false]].entries()) {
      const x = side * width, kneeY = hipY * .53, kneeZ = z + (isFront ? .012 : .12), ankleZ = z + (isFront ? .015 : -.035), endY = .08;
      const upperId = 2 + i * 2, lowerId = upperId + 1, upper = bone(body, x, hipY, z), lower = bone(upper, 0, kneeY - hipY, kneeZ - z);
      upper.userData.knee = lower; upper.userData.front = isFront; legs.push(upper); bones.push(upper, lower);
      const muscle = cow ? .105 : donkey ? .095 : canine ? .067 : .057;
      shapes.push(E([x, hipY + .07, z - (isFront ? .01 : .025)], [muscle, cow || donkey ? .28 : .20, muscle * (isFront ? 1.35 : 1.8)], upperId, isFront ? -.08 : -.25));
      shapes.push(S([x, hipY + .04, z], [x, kneeY, kneeZ], muscle * .76, muscle * .48, upperId));
      shapes.push(S([x, kneeY, kneeZ], [x, hipY * .22, ankleZ], muscle * .44, muscle * .28, lowerId));
      shapes.push(S([x, hipY * .22, ankleZ], [x, endY, z + .025], muscle * .28, muscle * .34, lowerId));
      if (canine) shapes.push(E([x, .055, z + .055], [.053, .045, .087], lowerId));
      const hoof = P(b => {
        if (canine) {
          for (let toe = -1; toe <= 1; toe++) b.soft('plain', .018, .022, .035, toe * .029, .008 - kneeY, z + .124 - kneeZ, { c: dark });
        } else b.hoof(0, -kneeY, z + .045 - kneeZ, cow ? .13 : donkey ? .115 : .072, cow || donkey ? .095 : .067, cow || donkey ? .17 : .10, dark);
      }); lower.add(hoof);
    }
    const colorAt = (x, y, z) => {
      const c = C(coat).clone();
      if (cow) {
        const n = Math.sin(z * 4.7 + x * 7.3) + .36 * Math.sin(z * 13 + y * 9 + x * 7) + .15 * Math.cos(x * 29 - y * 17);
        const patch = smooth(-.15, .12, n + (y - by) * .8);
        c.lerp(C(pale), (1 - patch) * smooth(.48, .82, y));
        if (y < .42) c.lerp(C(pale), .75);
      } else {
        const belly = 1 - smooth(by - .22, by - .04, y);
        c.lerp(C(pale), belly * (canine ? .65 : .45));
        if (canine) {
          c.lerp(C(dog ? 0x242a24 : 0x424a44), smooth(by + .02, by + .20, y) * (1 - smooth(.35, .63, z)) * .7);
          const bib = smooth(.31, .52, z) * (1 - smooth(1.02, 1.18, y)); c.lerp(C(pale), dog ? bib * .95 : bib * .35);
          if (dog) c.lerp(C(pale), (1 - smooth(.045, .07, Math.abs(x))) * smooth(.75, .85, z) * .85);
        }
        if (wild && z < -.43) c.lerp(C(pale), .65);
      }
      // Restrained variation belongs to the skin, not the world position.
      const grain = .98 + .02 * Math.sin(x * 71 + y * 35) * Math.sin(z * 83 - y * 27);
      return c.multiplyScalar(grain);
    };
    const form = Organic.sculpt('animal-shape-' + kind, shapes, { step: cow || donkey ? .039 : .029, blend: cow || donkey ? .09 : .065, uvY: by });
    const geo = Organic.tint('animal-' + kind + '-' + (seed % 3), form, colorAt);
    Organic.bind(geo, Models.M.fur, root, bones);
    const local = a => a.map((v, i) => v - headAt[i]), hs = local(skull), ns = local(nose);
    head.add(P(b => {
      if(cow){b.curve('plain',[[-.18,.23,.05],[-.21,-.11,.18],[0,-.25,.25],[.21,-.11,.18],[.18,.23,.05]],[.023,.023],{c:0x594333});b.cyl('metal',.055,.09,.13,0,-.40,.25,{c:0x9b7d43,seg:12});}
      if (cow || donkey) {
        b.soft('plain', cow ? .255 : .205, .12, .16, 0, ns[1] - .07, ns[2] + .025, { c: cow ? 0xa38c79 : 0xb7af99 });
        b.curve('plain', [[-.09, ns[1] - .045, ns[2] + .09], [0, ns[1] - .065, ns[2] + .12], [.09, ns[1] - .045, ns[2] + .09]], [.004, .004], { c: 0x655b4b });
        for (const s of [-1, 1]) {
          b.soft('plain', .034, .022, .028, s * .077, ns[1] + .013, ns[2] + .102, { c: 0x3e3a32, rz: s * .3 });
          b.eye(s * (cow ? .126 : .104), hs[1] + .025, hs[2] + .075, s, cow ? .82 : .75, 0x3e3a29);
          if (cow) {
            b.loft('fur', [[0, .04, .025], [.08, .068, .034], [.20, .04, .02], [.25, .001, .001]], s * .13, hs[1] + .10, hs[2] - .04, { c: coat, rz: -s * 1.15, rx: -.12 });
            b.curve('plain', [[s * .095, hs[1] + .12, hs[2] - .05], [s * .17, hs[1] + .23, hs[2] - .075], [s * .24, hs[1] + .27, hs[2] - .04], [s * .255, hs[1] + .30, hs[2] + .015]], [.036, .029, .016, .001], { c: 0xc9bd9c });
          } else {
            b.loft('fur', [[0, .047, .035], [.15, .06, .028], [.32, .04, .016], [.40, .001, .001]], s * .09, hs[1] + .13, hs[2] - .035, { c: coat, rz: -s * .18, rx: -.12 });
            b.loft('plain', [[0, .025, .007], [.15, .032, .008], [.28, .001, .001]], s * .105, hs[1] + .19, hs[2] - .006, { c: 0xaa9587, rz: -s * .18, rx: -.12 });
          }
        }
      } else {
        b.soft('plain', canine ? .092 : .065, canine ? .052 : .04, .055, 0, ns[1] - .024, ns[2], { c: 0x282e29 });
        b.curve('plain', [[-.061, ns[1] - .04, ns[2] - .08], [0, ns[1] - .045, ns[2] + .015], [.061, ns[1] - .04, ns[2] - .08]], [.003, .003], { c: 0x3b342b });
        for (const s of [-1, 1]) {
          b.eye(s * (canine ? .111 : .088), hs[1] + .025, hs[2] + .076, s, canine ? .64 : .55, canine && !dog ? 0x987c41 : 0x4a3f2a);
          b.loft('fur', [[0, .065, .035], [.055, .060, .027], [canine ? .15 : .21, .004, .003]], s * (canine ? .085 : .105), hs[1] + .085, hs[2] - .055, { c: coat, rz: -s * (canine ? .16 : .85), rx: -.12 });
          b.loft('plain', [[0, .039, .006], [.045, .032, .005], [canine ? .09 : .13, .001, .001]], s * (canine ? .09 : .124), hs[1] + .115, hs[2] - .028, { c: canine ? 0x908478 : pale, rz: -s * (canine ? .16 : .85), rx: -.12 });
          if (wild) {
            if (gams) {
              b.curve('plain', [[s * .05, hs[1] + .10, hs[2] - .03], [s * .065, hs[1] + .30, hs[2] - .04], [s * .07, hs[1] + .37, hs[2] - .09], [s * .07, hs[1] + .31, hs[2] - .14]], [.022, .016, .01, .001], { c: 0x37362c });
              b.curve('fur', [[s * .095, hs[1] + .04, hs[2] + .06], [s * .075, hs[1] - .02, hs[2] + .14], [s * .05, ns[1], ns[2] - .04]], [.013, .018, .008], { c: 0x342c23 });
            } else if (seed % 3 !== 0) {
              b.curve('plain', [[s * .05, hs[1] + .1, hs[2] - .05], [s * .08, hs[1] + .24, hs[2] - .08], [s * .13, hs[1] + .39, hs[2] - .16]], [.022, .016, .001], { c: 0x9a896c });
              b.curve('plain', [[s * .075, hs[1] + .22, hs[2] - .07], [s * .11, hs[1] + .31, hs[2] + .025]], [.013, .001], { c: 0xb4a386 });
            }
          }
        }
      }
    }));
    body.add(P(b => {
      if (cow) {
        b.soft('plain', .28, .18, .33, 0, .69, -.43, { c: 0xbda28b });
        for (const x of [-.065, .065]) for (const z of [-.50, -.34]) b.cyl('plain', .023, .017, .085, x, .64, z, { c: 0xaa8e78 });
      } else if (donkey) {
        b.soft('cloth', .57, .10, .93, 0, 1.53, -.06, { c: 0x704b3b });
        for (const s of [-1, 1]) {
          b.box('timber', .27, .42, .62, s * .37, 1.17, -.08, { c: 0x877051 });
          for (const z of [-.28, .13]) b.box('plain', .28, .44, .04, s * .37, 1.16, z, { c: 0x493a2b });
          b.soft('cloth', .27, .21, .56, s * .37, 1.57, -.08, { c: 0xb1a78b });
        }
        b.curve('plain', [[-.26, 1.59, .30], [-.32, 1.25, .30], [0, .84, .30], [.32, 1.25, .30], [.26, 1.59, .30]], [.025, .025], { c: 0x4c3b2b });
      }
    }));
    const tail = P(b => {
      if (canine) b.curve('fur', [[0, 0, 0], [.025, -.10, -.16], [.03, -.29, -.32], [0, -.43, -.40]], [.06, .085, .065, .003], { c: coat });
      else if (cow || donkey) { b.curve('fur', [[0, 0, 0], [.03, -.25, -.06], [.015, -.56, -.07], [0, -.73, -.05]], [.029, .022, .013, .008], { c: coat }); b.soft('fur', .07, .20, .08, 0, -.84, -.05, { c: dark }); }
      else b.soft('fur', .07, .13, .08, 0, -.09, -.015, { c: gams ? dark : pale, rx: -.3 });
    }); tail.position.set(0, by + (cow || donkey ? .24 : .13), rear - (cow || donkey ? .25 : .20)); body.add(tail);
    root.scale.setScalar(cow ? 1.12 : donkey ? 1.1 : dog ? .92 : canine ? 1.06 : gams ? .95 : 1.02);
    return { root, body, legs, head, tail, t: seed * .73, quad: true, skinned: true, flick: 0, dead: 0 };
  }
  function farm(kind, shorn = false) {
    const pig = kind === 'pig', b = new Models.MB(), C = Models.C, shapes = [];
    const colorAt = (x, y, z) => {
      const c = C(pig ? 0xc3a397 : 0xe0d9c5).clone();
      if(pig)c.lerp(C(0xa97f72), smooth(.57,.93,z)*.20 + (1-smooth(.10,.26,y))*.25);
      else c.lerp(C(0x736350), Math.max(smooth(.45,.59,z),1-smooth(.27,.40,y)));
      return c.multiplyScalar(.98+.02*Math.sin(x*51+y*37)*Math.sin(z*47+y*21));
    };
    if(pig) {
      shapes.push(E([0,.50,-.09],[.30,.285,.65]),E([0,.50,-.46],[.28,.285,.31]),E([0,.49,.39],[.25,.25,.31]));
      shapes.push(E([0,.43,.62],[.195,.19,.25]),E([0,.42,.78],[.16,.155,.21]),E([0,.365,.98],[.105,.085,.13]));
    } else {
      const w=shorn?.215:.285,h=shorn?.24:.30;
      shapes.push(E([0,.58,-.10],[w,h,.43]),E([0,.57,-.36],[w*.92,h*.94,.25]),E([0,.61,.23],[w*.89,h*.94,.25]));
      shapes.push(E([0,.71,.40],[.13,.185,.16]),E([0,.76,.55],[.093,.12,.135]),E([0,.665,.672],[.071,.13,.095],0,.42),E([0,.607,.73],[.067,.056,.065]));
    }
    for(const side of [-1,1]) for(const front of [true,false]) {
      const x=side*(pig?.20:.155),z=pig?(front?.38:-.46):(front?.29:-.35),hip=pig?.37:.43;
      shapes.push(E([x,hip,z],[pig?.087:.055,pig?.18:.16,pig?.12:.09],0,front?0:-.2));
      shapes.push(S([x,hip-.06,z],[x,.20,z+(front?0:.05)],pig?.061:.039,pig?.042:.028));
      shapes.push(S([x,.20,z+(front?0:.05)],[x,.06,z+.02],pig?.039:.027,pig?.034:.023));
      b.hoof(x,0,z+.045,pig?.11:.072,pig?.08:.065,pig?.14:.10,0x443c32);
    }
    const geo=Organic.sculpt('farm-'+kind+'-'+shorn,shapes,{step:pig?.034:.029,blend:pig?.072:.055,uvY:.55,colorAt});
    b.add('plain',geo,{colorAt});
    if(pig) {
      b.soft('plain',.202,.14,.045,0,.298,1.081,{c:0xb68b7e});
      for(const s of [-1,1]) {
        b.soft('plain',.028,.026,.012,s*.049,.366,1.107,{c:0x705248});
        b.eye(s*.146,.472,.80,s,.59,0x44372c);
        b.loft('plain',[[0,.054,.018],[.07,.085,.024],[.16,.075,.015],[.225,.001,.001]],s*.135,.56,.67,{c:0xb88f80,rz:-s*.65,rx:1.04});
        b.curve('plain',[[s*.10,.33,.93],[s*.14,.345,.82],[s*.157,.36,.74]],[.003,.003],{c:0x856353});
      }
      b.curve('plain',[[0,.60,-.72],[.045,.65,-.79],[.05,.72,-.82],[0,.75,-.81],[-.035,.71,-.79],[.005,.685,-.785]],[.014,.012,.007],{c:0xb68f80});
    } else {
      for(const s of [-1,1]) {
        b.eye(s*.084,.773,.60,s,.49,0x685136);
        b.loft('plain',[[0,.033,.019],[.06,.044,.023],[.14,.032,.014],[.18,.001,.001]],s*.081,.79,.49,{c:0x796954,rz:-s*1.72,rx:.12});
        b.soft('plain',.018,.016,.018,s*.035,.622,.779,{c:0x3e382e});
      }
      b.curve('plain',[[-.044,.582,.749],[0,.57,.772],[.044,.582,.749]],[.003,.003],{c:0x514638});
      b.soft('plain',.09,.21,.10,0,.35,-.53,{c:0xd9d0b9,rx:-.2});
    }
    const result=b.build().children[0].geometry;result.userData.shared=true;return result;
  }
  return { animal, farm };
})();
