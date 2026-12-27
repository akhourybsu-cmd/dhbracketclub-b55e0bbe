// Ground coordinates match district-models.js. Positive Z faces the highway.
// Keep this geometry independent of the renderer, screen size and colony age.
(() => {
  'use strict';
  const start=Object.freeze({x:0,z:7.25});
  const stops=Object.freeze([
    {place:'Motel office',x:-7,z:-2.25},
    {place:'Clinic',x:7,z:-2.25},
    {place:'Courtyard',x:0,z:2.55},
    {place:'Diner',x:-7,z:7},
    {place:'Garage',x:7,z:7},
  ].map(Object.freeze));

  // Walking uses the same buildings as the aerial view. Tables, fuel pumps
  // and the parked van are tucked to the sides to leave both porches clear.
  const layout=Object.freeze({
    wing:4, lot:9.72, highway:8.7, rooms:-4.96, planter:1,
    pool:2.86, vanX:8.73, vanZ:5.97, pumpX:4.82, pumpZ:6.37,
  });
  const radius=.25;
  const bounds=[-layout.lot+radius,layout.rooms+radius,layout.lot-radius,layout.highway-radius];
  const solids=[];
  // Expand each footprint once for shoulder clearance. Contact at the exact
  // edge is legal, allowing motion parallel to the wall without jitter.
  function solid(west,north,east,south){
    solids.push([west-radius,north-radius,east+radius,south+radius]);
  }
  for(const side of [-1,1]){
    const left=side<0?-10:layout.wing,right=side<0?-layout.wing:10;
    solid(left,-7,right,-2.83); // Office and clinic porches
    solid(left,layout.planter,right,6.665); // Flower beds, diner and garage
  }
  solid(-layout.pool,-1.8,layout.pool,1.8); // Drainage pool and gardens
  solid(-1.55,1.8,-.9,1.99); // Ladder
  solid(-2.87,-2.94,-.29,-1.8); // Rain barrels and filter stand
  solid(.56,1.8,2.48,2.8); // Depot stack, including the repair barricade
  solid(layout.vanX-.84,layout.vanZ-1.1,layout.vanX+.84,layout.vanZ+1.16);
  solid(layout.pumpX-.95,layout.pumpZ-.24,layout.pumpX+.24,layout.pumpZ+.24);

  function valid(p){
    return !!p&&Number.isFinite(p.x)&&Number.isFinite(p.z)&&
      p.x>=bounds[0]&&p.z>=bounds[1]&&p.x<=bounds[2]&&p.z<=bounds[3]&&
      !solids.some(([l,n,r,s])=>p.x>l&&p.z>n&&p.x<r&&p.z<s);
  }

  // Sweep to the nearest face, then consume the remaining motion along it.
  // A second collision stops the other axis. Even a long frame cannot skip
  // through a thin prop, and checks stay bounded regardless of input length.
  function move(position,dx,dz){
    if(!valid(position))return {...start};
    let {x,z}=position;
    if(!Number.isFinite(dx)||!Number.isFinite(dz))return {x,z};
    for(let pass=0;pass<2&&(dx||dz);pass++){
      let distance=1,hitX,hitZ;
      function contact(time,edgeX,edgeZ){
        if(time<0||time>=1||time>distance)return;
        if(time<distance){hitX=hitZ=undefined;distance=time;}
        if(edgeX!==undefined)hitX=edgeX;
        if(edgeZ!==undefined)hitZ=edgeZ;
      }
      if(dx){
        const edge=bounds[dx>0?2:0];
        contact((edge-x)/dx,edge);
      }
      if(dz){
        const edge=bounds[dz>0?3:1];
        contact((edge-z)/dz,undefined,edge);
      }
      for(const [l,n,r,s] of solids){
        if((!dx&&(x<=l||x>=r))||(!dz&&(z<=n||z>=s)))continue;
        const edgeX=dx>0?l:r,edgeZ=dz>0?n:s;
        const enterX=dx?(edgeX-x)/dx:-Infinity,enterZ=dz?(edgeZ-z)/dz:-Infinity;
        const exitX=dx?((dx>0?r:l)-x)/dx:Infinity,exitZ=dz?((dz>0?s:n)-z)/dz:Infinity;
        const enter=Math.max(enterX,enterZ);
        if(enter>=Math.min(exitX,exitZ))continue;
        contact(enter,enterX===enter?edgeX:undefined,enterZ===enter?edgeZ:undefined);
      }
      x=hitX??x+dx*distance;
      z=hitZ??z+dz*distance;
      dx=hitX===undefined?dx*(1-distance):0;
      dz=hitZ===undefined?dz*(1-distance):0;
    }
    return {x,z};
  }
  // A segment to a visible destination must finish without losing motion
  // along either axis. Route turns have a little extra shoulder clearance.
  function clear(a,b){
    if(!valid(a)||!valid(b))return false;
    const end=move(a,b.x-a.x,b.z-a.z);
    return Math.abs(end.x-b.x)<1e-8&&Math.abs(end.z-b.z)<1e-8;
  }
  const corners=[];
  for(const [l,n,r,s] of solids){
    for(const x of [l-.02,r+.02])for(const z of [n-.02,s+.02]){
      if(valid({x,z}))corners.push(Object.freeze({x,z}));
    }
  }
  Object.freeze(corners);
  // Project taps onto the nearest visible storefront, including its porch.
  // Use the low rim of the pool rather than the tall lodge hit volume there.
  function pick(eye,ray){
    let closest=Infinity,hit=null;
    for(const stop of stops){
      const pool=stop.place==='Courtyard';
      const centerZ=pool?0:stop.z<0?-5:4.5;
      const north=centerZ-(pool?1.8:1.55);
      const south=centerZ+(pool?1.8:2.17);
      const height=pool ? .7 : 2.42;
      const width=pool?layout.pool:3;
      let from=0,to=closest;
      for(const [axis,min,max] of [[0,stop.x-width,stop.x+width],[1,0,height],[2,north,south]]){
        if(!ray[axis]){
          if(eye[axis]<min||eye[axis]>max){to=-1;break;}
          continue;
        }
        const a=(min-eye[axis])/ray[axis],b=(max-eye[axis])/ray[axis];
        from=Math.max(from,Math.min(a,b));
        to=Math.min(to,Math.max(a,b));
      }
      if(from<to){hit=stop;closest=from;}
    }
    return hit;
  }
  window.VacancyMotelPaths={start,stops,valid,move,layout,corners,clear,pick};
})();
