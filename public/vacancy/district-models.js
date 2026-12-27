// Bellwether from above. The building centres are also the stops on the map.
// These miniatures share the street camera's material atlas and animation rig.
(() => {
  'use strict';
  function build(place,kit,snapshot){
    const {box,quad,beam,tube,shade,sign,glow,rand,lights,still}=kit;
    const {van,garden,filter,signStage,restored,displaced,broken,occupied,closedSites=[]}=snapshot;
    const county=place==='Bellwether county';
    const walk=snapshot.walk&&!county&&window.VacancyMotelPaths?.layout;
    const iron=0x20383e,steel=0x517179,green=0x25716c,red=0xb64c31,ochre=0xe39738;
    const timber=0x5b3724,oak=0xb87847,cream=0xf3d498,glass=0xffb44c,black=0x152726;
    const open=name=>!displaced&&!closedSites.includes(name);
    const sides=[-1,1];
    // Use single faces for tiny painted markings instead of submerged boxes.
    function paint(x,y,z,w,d,c,mat=0,joint=still){
      const a=x-w*.5,b=x+w*.5;
      quad([a,y,z+d*.5],[b,y,z+d*.5],[b,y,z-d*.5],[a,y,z-d*.5],c,mat,joint);
    }
    function front(x,y,z,w,h,c,lit=false){
      const a=x-w*.5,b=x+w*.5;
      quad([a,y-h*.5,z],[b,y-h*.5,z],[b,y+h*.5,z],[a,y+h*.5,z],c,lit?1:0);
    }
    function lantern(x,y,z,lit=true){
      box(x,y+.11,z,.26,.11,.25,iron);
      box(x,y,z,.16,.17,.17,lit?0xffdf82:steel,lit?1:0);
      if(!lit)return;
      if(lights.length<12)lights.push(x,y-.2,z);
      glow(x,y,z+.11,1.37,0xff8522);
      glow(x,y,z+.11,.42,0xffbd43);
    }
    function smoke(x,y,z){
      for(let i=0;i<7;i++)glow(x,y,z,.33+i*.025,[i/7,.7,.5],[5,i/7,i,0],5);
    }
    // Leave a notch in the pass behind the motel sign. From the courtyard
    // this frames the rising moon between two taller stands of pine.
    const slope=x=>Math.min(1,Math.max(0,(Math.abs(x)-3)/7));
    const needles=[
      [0x123933,0x20493c,0x345943],[0x193d3d,0x27534b,0x386858],
      [0x1c4043,0x2a5857,0x45766b],[0x233e32,0x355342,0x527150],
      [0x173439,0x254648,0x36574c],
    ];
    function fir(x,z,h){
      if(!county&&z<-7)h*=.58+.42*slope(x);
      const color=needles[Math.floor(rand()*5)];
      shade(x,z,h*.46,h*.41,.84);
      box(x,h*.16,z,h*.065,h*.32,h*.065,timber);
      for(let i=0;i<3;i++){
        const y=h*(.12+i*.209),r=h*(.28-i*.072);
        const top=[x+.019*i*r,y+h*.46,z];
        const tip=(j,fold)=>{
          const a=Math.PI*j/3+i*.62+x;
          const w=r*(fold?.59:1+.12*Math.cos(a*3.));
          return [x+w*Math.sin(a),y+h*(fold?.086:(j%2)*.039),z+w*Math.cos(a)];
        };
        // Fold each skirt between two tips using both triangles of the face.
        for(let j=0;j<6;j++)quad(top,tip(j),tip(j+.5,true),tip(j+1),color[i]);
      }
    }
    function ridge(x,z,w,d,h,col){
      if(!county&&z<-13)h*=.44+.56*slope(x*.8);
      const top=[x+w*.13,h,z-d*.08];
      const tip=i=>[x+Math.sin(i*Math.PI/4)*w,0,z+Math.cos(i*Math.PI/4)*d];
      for(let i=0;i<8;i++)quad(tip(i),tip(i+1),top,top,col);
    }
    // Preserve open sight lines across the lot. At the bottom of the frame
    // use knee-high brush instead of tall trees directly in front of a stop.
    for(let i=-9;i<=9;i++){
      ridge(i*4.1,-24,7,8,4+rand()*8,i%2?0x35505b:0x2a4948);
      ridge(i*3.3,-17,5,6,3+rand()*5,i%3?0x335247:0x465e4a);
    }
    for(const side of sides){
      for(let i=0;i<14;i++){
        ridge(side*(16+rand()*1.9),i*2.5-17,5+rand()*2,4,2+rand()*4,0x39523b);
        fir(side*(12.3+rand()*2.7),i*1.63-13,3+rand()*3);
      }
      for(let i=0;i<9;i++)fir(side*(10.5+rand()*1.7),i*1.94-10,1.4+rand()*2);
    }
    for(let i=0;i<35;i++)fir((i%20)*1.57-15+rand(),-14+rand()*4,3+rand()*4.8);
    for(let i=0;i<15;i++)fir(i*1.45-10.4,-9-rand(),1.2+rand()*2.8);
    // Wild grass fringing the water and breaking through the asphalt.
    function brush(x,z,r){
      shade(x,z,r*1.5,r,.71);
      for(let i=0;i<6;i++){
        const a=i*1.0472,top=[x+r*Math.cos(a),r*(.48+rand()),z+r*Math.sin(a)];
        const p=[x+.43*r*Math.sin(a),.04,z-.43*r*Math.cos(a)];
        quad([2*x-p[0],.04,2*z-p[2]],p,top,top,[0x768646,0x426240,0x8f893d][i%3],0,[4,x,0,z]);
      }
    }
    for(const side of sides){
      for(let i=0;i<22;i++)brush(side*(10+rand()*2.4),i*.83-10,.38+rand()*.46);
    }
    // Continuous strips keep winding road shoulders and the shoreline joined.
    function ribbon(points,width,y,color,offset=0){
      const edge=(i,k)=>{
        const [x,z]=points[i],a=points[Math.max(0,i-1)],b=points[Math.min(points.length-1,i+1)];
        const dx=b[0]-a[0],dz=b[1]-a[1],s=(offset+k*width*.5)/Math.hypot(dx,dz);
        return [x-dz*s,y,z+dx*s];
      };
      for(let i=1;i<points.length;i++)
        quad(edge(i-1,1),edge(i,1),edge(i,-1),edge(i-1,-1),color);
    }
    function road(points,width,marked=true){
      // At intersections, unmarked side streets pass under the main road.
      ribbon(points,width+.46,marked?.024:.01,0xb28c5e);
      ribbon(points,width,marked?.041:.019,0x435055);
      if(!marked)return;
      for(const side of sides)ribbon(points,.064,.05,0xbfb799,side*(width*.5-.14));
      for(let i=1;i<points.length;i++){
        const [x,z]=points[i-1],dx=points[i][0]-x,dz=points[i][1]-z;
        const count=Math.max(1,Math.round(Math.hypot(dx,dz)/1.16));
        for(let j=0;j<count;j++){
          const dash=t=>[x+dx*t/count,z+dz*t/count];
          ribbon([dash(j+.1),dash(j+.64)],.085,.056,0xf6b34a);
        }
      }
    }
    function roof(x,y,z,w,d,rise,c){
      const sideFace=(k,span)=>[x+w*k,y,z+d*span];
      for(const k of sides){
        const a=sideFace(-1,k),b=sideFace(1,k);
        const top=u=>[u,y+rise,z];
        const normal=[0,1,k*rise/d];
        quad(a,b,top(b[0]),top(a[0]),c,0,still,undefined,normal);
        const cap=top(x+k*w);
        quad(sideFace(k,-1),sideFace(k,1),cap,cap,oak);
        box(x,y-.056,z+k*d,w*2+.07,.104,.098,cream);
        // Alternating strips on the standing seam metal.
        for(let i=-6;i<=6;i++){
          const px=x+w*i/6.3,thin=.026;
          const edge=(u,t)=>[px+u,y+.025+(t?rise:0),z+(t?0:k*d)];
          quad(edge(-thin,0),edge(thin,0),edge(thin,1),edge(-thin,1),c===red?0xd87848:0x75988a,0,still,undefined,normal);
        }
      }
      box(x,y+rise,z,2*w+.1,.104,.136,c===red?0x863827:iron);
    }
    function pane(x,y,z,w,h,lit){
      front(x,y,z,w+.12,h+.12,iron);
      front(x,y,z+.013,w,h,lit?glass:0x48656c,lit);
      front(x,y-.28*h,z+.025,w,.43*h,lit?0xbe6b36:iron);
      front(x,y,z+.035,.06,h,iron);
      box(x,y-h*.5-.05,z,w+.21,.092,.21,cream);
      if(lit)glow(x,y,z+.1,w*.85,0xfa792c);
    }
    // Shallow window boxes stay behind the edge of the stone step. Small
    // patches of marigolds come back as the pool garden takes hold.
    function flowerBox(x,y,z,w,flowers){
      box(x,y-.09,z+.085,w,.16,.16,0x86432b);
      front(x,y-.047,z+.17,w+.025,.054,0xdd8851);
      for(let j=-2;j<=2;j++){
        const u=x+j*w*.18,v=y+(j%2?.12:.076),s=j*.042;
        const turn=[4,u,y,z+.1];
        quad([u-.076,y-.015,z+.11],[u+.076,y-.015,z+.11],[u+s+.04,v,z+.07],[u+s-.05,v+.03,z+.13],j%2?0x5f8f52:0x89a74b,0,turn);
        if(flowers&&j%2){
          quad([u,v-.04,z+.15],[u+.068,v+.027,z+.15],[u+s,v+.103,z+.14],[u-.072,v+.033,z+.14],flowers,0,turn);
        }
      }
    }
    function lodge(x,z,name,showSign=true){
      const diner=name==='Diner',clinic=name==='Clinic',garage=name==='Garage';
      const lit=open(name),tint=diner?red:garage?steel:green;
      const frontZ=z+1.33;
      shade(x,z+.36,5.12,3.65,.96);
      box(x,.94,z,5.58,1.86,2.64,garage?0x97492d:clinic?0xe0cd9b:0xbb8859);
      box(x,.18,z,5.74,.36,2.74,timber);
      box(x,.1,frontZ+.34,5.98,.2,.95,oak);
      for(const k of sides){
        box(x+2.76*k,.9,frontZ,.13,1.8,.15,timber);
        // Project the sill and glazing beyond the overlapping clapboards.
        box(x+2.846*k,1,z,.076,.83,1.07,iron);
        box(x+2.89*k,1,z,.026,.67,.91,lit?glass:steel,lit?1:0);
        if(walk){
          const u=x+k*2.916;
          const sash=(y,v,h,d,c)=>quad([u,y,v+k*d],[u,y,v-k*d],[u,y+h,v-k*d],[u,y+h,v+k*d],c);
          sash(.655,z,.69,.027,timber);
          sash(1.052,z,.052,.46,timber);
          sash(.66,z-.39,.67,.069,tint);
          sash(.66,z+.39,.67,.069,tint);
          if(lit)glow(u+k*.03,1.02,z,1.28,0xff972d);
        }
      }
      if(garage){
        const bay=x+(walk?1.04:-.84);
        front(bay,.99,frontZ,3.17,1.66,black);
        if(walk&&lit){
          // The shutter sits above a pegboard, workbench and tool chest.
          front(bay,1,frontZ+.008,2.79,.58,0x624329);
          front(bay,.72,frontZ+.018,2.91,.11,oak);
          front(bay-.85,.45,frontZ+.02,.88,.45,red);
          for(let i=0;i<3;i++)front(bay-.85,.355+i*.12,frontZ+.03,.76,.033,iron);
          for(let i=0;i<6;i++){
            const u=bay+.08+i*.2;
            front(u,1.058,frontZ+.016,.059,.29-i*.025,steel);
            front(u,1.193,frontZ+.021,.12,.082,cream);
          }
          front(bay-.85,1.277,frontZ+.022,.81,.043,0xffe6a6,true);
          glow(bay-.85,1.19,frontZ+.08,.95,0xff963b);
        }
        for(let j=0;j<4;j++)front(bay,1.69-j*.108,frontZ+.03,3.05,.082,steel);
        pane(x+(walk?-1.61:1.65),1.06,frontZ,.95,.7,lit);
      }else{
        for(const side of sides)pane(x+side*1.71,1.07,frontZ,1.42,.83,lit);
        box(x,.87,frontZ,.88,1.4,.13,iron);
        front(x,.89,frontZ+.08,.73,1.26,tint);
        front(x,1.17,frontZ+.089,.47,.49,lit?glass:steel,lit);
      }
      if(walk){
        // A porch that reads from eye level. Let the van sit under the
        // right-hand bay and leave the counter and step open to its left.
        for(let j=0;j<17;j++)paint(x-2.56+j*.32,.204,frontZ+.34,.301,.89,j%3?0xbc8b55:0xcb9e61);
        for(const i of sides){
          box(x+2.65*i,.36,frontZ+.47,.26,.64,.33,timber);
          box(x+2.65*i,.72,frontZ+.47,.32,.12,.37,green);
          for(let j=0;j<4;j++)box(x+i*2.83,.6+j*.235,z,.05,.043,2.61,timber);
        }
        if(!garage){
          box(x+.27,.72,frontZ+.124,.084,.077,.069,ochre);
          for(const i of sides){
            const u=x+i*1.71;
            for(let j=0;j<3;j++)front(u,1.23+j*.09,frontZ+.051,1.4,.033,timber);
            for(const k of sides)front(u+k*.55,1.07,frontZ+.044,.22,.79,red);
            if(clinic)flowerBox(u,.609,frontZ,1.34,lit&&garden?0xff9d69:0);
          }
        }
        if(!lit){
          for(const i of sides)beam([x-.54,.9+i*.48,frontZ+.15],[x+.54,.9-i*.48,frontZ+.15],.054,oak);
        }
      }
      roof(x,1.97,z,3.02,1.61,.68,tint);
      // Front awnings, diner candy stripes and painted porch posts.
      for(let i=0;i<18;i++){
        const a=x-2.79+i*.31;
        quad([a,1.81,frontZ],[a,1.59,frontZ+.85],[a+.31,1.59,frontZ+.85],[a+.31,1.81,frontZ],diner&&i%2?cream:tint);
        if(walk&&diner){
          const p=frontZ+.905;
          quad([a+.049,1.42,p],[a+.261,1.42,p],[a+.31,1.55,p],[a,1.55,p],i%2?cream:red);
        }
      }
      for(const side of sides)box(x+side*2.68,.82,frontZ+.72,.096,1.61,.096,tint);
      box(x,1.58,frontZ+.84,5.64,.09,.12,cream);
      if(walk)for(const side of sides){
        const u=x+side*2.68,v=frontZ+.77;
        const end=u-side*.39,normal=[0,0,1];
        quad([u,1.09,v],[end,1.51,v],[end,1.635,v],[u,1.215,v],tint,0,still,undefined,normal);
        front(u,1.083,v+.01,.147,.074,cream);
      }
      if(clinic){
        box(x,2.59,z+1.35,1.5,1.34,.16,cream);
        for(const turn of [0,1])box(x,2.59,z+1.45+turn*.016,turn?.36:1.09,turn?1.08:.36,.05,red);
        if(lit)glow(x,2.59,z+1.6,1.5,0xfd5326);
      }else if(showSign)sign(x,2.16,frontZ+.48,3.47,.85,diner?'ICE MACHINE':garage?'GARAGE':'OFFICE',diner?0x722c25:iron,lit?0xffda87:0xb68e66,lit);
      lantern(x+1.04,1.31,frontZ+.73,lit);
      if(diner||garage){
        const u=x+(garage?1.98:-1.98);
        tube([u,2,z],[u,3.02,z],.17,.14,iron);
        tube([u,2.91,z],[u,3.14,z],.27,.076,iron);
        if(diner&&lit)smoke(u,3,z);
      }
    }
    function roadside(x,z){
      shade(x,z,.88,.63);
      box(x,1.12,z,.107,2.24,.1,timber);
      box(x,2.17,z,.19,.21,.21,steel);
      beam([x,1.92,z],[x+.48,2.36,z],.04,iron);
      box(x+.51,2.34,z,1.12,.08,.1,iron);
      lantern(x+.97,2.18,z,true);
    }
    // A figure beside the pool when a resident is free. The same
    // shoulder and head pivots as street level keep these feet on the ground.
    function resident(x,z,coat){
      shade(x,z,.44,.33);
      const body=[6,0,0,0],head=[7,x,.81,z];
      for(const side of sides){
        const a=x+side*.092;
        box(a,.21,z,.135,.42,.16,iron);
        box(a,.089,z+.05,.156,.134,.25,black);
        const b=x+.18*side;
        tube([b,.65,z],[b+side*.068,.35,z+.09],.071,.062,coat,5,0,[9,b,.65,z]);
      }
      tube([x,.31,z],[x,.72,z],.21,.156,coat,8,0,body);
      tube([x,.68,z],[x,.91,z],.116,.15,timber,7,0,head);
      tube([x,.85,z],[x,.97,z],.213,.104,coat,8,0,head);
      box(x,.59,z-.169,.23,.29,.13,oak,0,body);
    }
    function neon(x,z){
      const on=restored&&!displaced;
      for(const k of sides)box(x+.94*k,.98,z,.13,1.95,.16,timber);
      sign(x,2,z+.07,3.08,1.16,'MOTEL',on?0x471d1b:signStage>=2?0xf1ce8d:0xb99468,on?0xff7541:0x802824,on);
      // On the way home the camera sees the inside face of the marquee.
      // The same winged V as the guest wing lights up after the repair.
      if(snapshot.convoy)for(const k of sides){
        const p=(u,v)=>[x+k*u,2+v,z-.092];
        const stripe=(a,b,c,d,color)=>k>0?quad(b,a,d,c,color,on?1:0):quad(a,b,c,d,color,on?1:0);
        stripe(p(-.062,-.4),p(.089,-.4),p(.412,.4),p(.244,.4),0xff9041);
        for(let i=0;i<3;i++){
          const y=.155-i*.172,u=.433-i*.066,v=1.408-i*.208;
          stripe(p(u,y),p(v,y+.114),p(v,y+.21),p(u,y+.105),i===1?ochre:cream);
        }
      }
      if(signStage)for(const y of [1.4,2.6])box(x,y,z,3.2,.09,.21,cream);
      if(on){
        glow(x,2,z+.23,2.4,0xff391d);
        for(let i=-5;i<=5;i++)box(x+i*.25,1.22,z,.09,.085,.088,0xffc866,1);
      }
    }
    function mast(x,z,lit){
      for(const side of sides)beam([x+.5*side,.08,z],[x,5.14,z],.064,iron);
      for(let i=0;i<7;i++){
        const offset=(7-i)*.05*(i%2?1:-1);
        beam([x+offset,1.31+i*.51,z],[x-offset,1.82+i*.51,z],.042,cream);
      }
      for(const y of [4.64,4.94])box(x,y,z,1.12,.06,.06,iron);
      box(x,5.21,z,.16,.19,.15,lit?0xff6631:iron,lit?1:0);
      if(lit)glow(x,5.22,z,.8,0xff3821);
    }
    function truck(x,z,running){
      shade(x,z,1.61,1.95,.98);
      const body=running?0xf5cf8b:0xaa8b6c;
      box(x,.6,z,1.45,.66,2.08,body);
      box(x,1.13,z-.19,1.37,.57,1.63,body);
      box(x,1.16,z+.638,1.23,.39,.044,iron);
      box(x,1.43,z-.18,1.48,.094,1.72,cream);
      box(x,.56,z+1.054,.82,.25,.05,iron);
      box(x,.29,z+1.08,1.58,.11,.1,steel);
      for(const side of sides){
        for(const wheel of [-1,1])tube([x+side*.6,.31,z+wheel*.69],[x+side*.81,.31,z+wheel*.69],.26,.26,black,8);
        box(x+side*.74,.73,z,.04,.128,1.98,green);
        box(x+side*.71,1.14,z+.24,.047,.4,.53,iron);
        if(running){
          box(x+side*.56,.62,z+1.066,.23,.18,.05,0xffda83,1);
          glow(x+side*.56,.62,z+1.11,.87,0xff9424);
        }
      }
      if(!running)quad([x-.72,.91,z+.64],[x+.72,.91,z+.64],[x+.72,1.32,z+1.06],[x-.72,1.32,z+1.06],oak);
    }
    function bundle(x,z,y=.06){
      box(x,y+.29,z,.65,.58,.62,oak);
      for(const i of sides)front(x+i*.23,y+.29,z+.32,.07,.58,timber);
      beam([x-.25,y+.06,z+.34],[x+.25,y+.54,z+.34],.04,cream);
      shade(x,z,.72,.54,.76);
    }
    function bulbs(x0,x1,z,y,count,lit){
      const at=i=>[x0+(x1-x0)*i/count,y-.54*Math.sin(Math.PI*i/count),z];
      for(const x of [x0,x1])box(x,y*.5,z,.093,y,.092,iron);
      for(let i=0;i<count;i++){
        const a=at(i);
        beam(a,at(i+1),.025,iron);
        box(a[0],a[1]-.08,z,.105,.14,.11,lit?0xffde95:steel,lit?1:0);
        if(lit)glow(a[0],a[1]-.09,z+.09,.52,0xff9e37);
      }
    }
    function paths(){
      // Short retaining walls carry the parking stops and mark where the
      // player can turn onto the narrow paths on each side of the garden.
      for(const side of sides){
        const x=side*(walk.wing+3);
        box(x,.125,walk.planter+.97,6,.29,1.94,timber);
        box(x,.23,walk.planter+.07,6,.46,.14,oak);
        box(x,.463,walk.planter+.07,6,.055,.177,cream);
        box(side*(walk.wing+.08),.224,walk.planter+1.12,.16,.448,2.24,green);
        for(let j=0;j<8;j++)brush(side*(walk.wing+.36+j*.69),walk.planter+.61,.38+rand()*.29);
        // A low rail against the pines and the jump from gravel to road.
        const a=side*walk.lot;
        for(let j=0;j<=6;j++)box(a,.3,j*.56-2.5,.116,.6,.116,timber);
        for(const y of [.22,.49])box(a,y,-.86,.103,.105,3.68,oak);
        for(let j=0;j<12;j++){
          const u=(j+.5)*.817*side;
          box(u,.078,walk.highway,.81,.156,.147,j%2?0xb08a5f:0xd3b283);
        }
        // Leave a visible gap between the planters and the pool wall.
        paint(side*3.43,.025,-.1,.093,3.57,0xd3ab75);
        for(let i=0;i<3;i++)brush(side*2.9,-1.26+i*.87,.23);
        for(let i=0;i<5;i++)box(side*2.79,.523,-1.56+i*.78,.135,.219,.14,cream);
      }
      // The filter stand, rain barrels and depot stack keep a stable
      // footprint even when volunteers complete work while walking.
      box(-2.56,.39,-2.45,.55,.78,.64,oak);
      box(-2.56,.82,-2.45,.61,.09,.74,cream);
      box(1.54,.12,2.74,1.82,.24,.105,timber);
      for(const x of [.65,2.38])box(x,.26,2.74,.097,.55,.11,oak);
    }
    // The old roadside key fob survives as a winged enamel crest. Its
    // inlay lights with the restored neon. Keep the ridge free for birds.
    function crest(){
      const lit=restored&&!displaced;
      for(const k of sides){
        box(k*.244,1.835,-4.81,.074,.63,.127,iron);
        for(let i=0;i<3;i++){
          const u=k*.3,v=k*(1.42-i*.236),y=2.31-i*.162,z=-4.754;
          const left=[u,y,z],right=[v,y+.105,z],a=k===1?left:right,b=k===1?right:left;
          quad(a,b,[b[0],b[1]+.111,z],[a[0],a[1]+.111,z],i===1?0xe17838:cream,lit?1:0);
        }
      }
      const tag=(w,z,c,glowing=false)=>{
        const y=2.164;
        for(const k of sides){
          const edge=y+k*.52*w,tip=[0,y+k*1.28*w,z];
          quad([-k*w,edge,z],[k*w,edge,z],tip,tip,c,glowing?1:0);
        }
        front(0,y,z,2*w,1.04*w,c,glowing);
      };
      tag(.561,-4.74,iron);
      tag(.509,-4.72,0xf4b94f,lit);
      const z=-4.7;
      front(0,2.529,z,.098,.098,iron);
      quad([-.071,1.827,z],[.065,1.827,z],[-.172,2.31,z],[-.328,2.31,z],iron);
      quad([-.065,1.827,z],[.071,1.827,z],[.328,2.31,z],[.172,2.31,z],iron);
      if(lit)glow(0,2.22,-4.685,1.9,0xf59029);
    }
    function guestWing(){
      const lit=occupied&&!displaced;
      box(0,.79,-6.12,8.8,1.57,2.2,0xc99a6a);
      roof(0,1.58,-6.12,4.46,1.29,.58,0x396d69);
      // Mismatched sheets of tin with their seams intact.
      for(const i of [-5,-4,-2,1,4]){
        const a=i*4.46/6.3,b=a+4.46/6.3;
        quad([a,1.594,-4.83],[b,1.594,-4.83],[b,2.174,-6.12],[a,2.174,-6.12],i%2?0x52817c:0x715c4d);
      }
      front(0,.17,-5.013,8.78,.34,0x884729);
      front(0,.355,-5.011,8.78,.055,cream);
      front(0,1.444,-5.009,8.78,.16,timber);
      if(walk)for(let j=0;j<5;j++)front(0,.488+j*.185,-5.012,8.78,.021,0xb27c51);
      for(let i=0;i<=4;i++)box(-4.33+i*2.165,.758,-4.981,.114,1.516,.124,timber);
      for(let i=0;i<4;i++){
        const x=-3.74+i*2.19,u=x+.98;
        front(x,.69,-5.003,.791,1.38,iron);
        front(x,.67,-4.993,.65,1.3,i%2?green:red);
        pane(u,.85,-5,.71,.61,lit);
        front(x,1,-4.97,.44,.29,cream);
        if(!walk)continue;
        front(x,.438,-4.98,.477,.35,i%2?0x195650:0x933922);
        box(x+.205,.622,-4.935,.072,.083,.095,ochre);
        for(let n=0;n<=i;n++)front(x+(n-i*.5)*.072,1,-4.96,.035,.144,iron);
        box(x,.086,-4.916,.76,.177,.204,timber);
        const lamp=x+.462;
        box(lamp,1.285,-4.937,.153,.207,.182,iron);
        front(lamp,1.283,-4.84,.109,.132,lit?0xffeb96:steel,lit);
        if(lit)glow(lamp,1.282,-4.823,.81,0xff9826);
        for(const k of sides){
          const e=u+.35*k;
          quad([e-.044,.56,-4.954],[e+.044,.56,-4.954],[e-.102*k+.103,1.156,-4.954],[e-.102*k-.103,1.156,-4.954],i%2?0x984b39:green);
        }
        flowerBox(u,.479,-5,.866,lit&&garden?(i%2?0xff9171:0xffba3a):0);
      }
      crest();
    }
    function motel(){
      road([[-24,11.7],[-11,10.3],[-4,10.1],[3,10.38],[11,10],[23,11.2]],2.75);
      guestWing();
      for(const k of sides){
        for(let i=0;i<4;i++)paint((5.1+i*1.57)*k,.068,.02,.079,2.48,0xb69f72);
        if(!walk)for(let i=0;i<5;i++)brush(k*(3.34+rand()*.41),i*.86-1.3,.32+rand()*.38);
        for(let i=0;i<7;i++)brush(k*(3.5+i*1.24),8.69,.27+rand()*.38);
        for(let i=0;i<7;i++)paint(k*2.16,.049,4+i*.73,.1,.34,cream);
      }
      lodge(-7,-5,'Motel office');
      lodge(7,-5,'Clinic');
      lodge(-7,4.5,'Diner');
      lodge(7,4.5,'Garage');
      mast(-3.89,-5.83,open('Motel office'));
      if(walk)paths();
      neon(walk||(snapshot.convoy&&snapshot.cistern)?-11.2:-3.32,8.13);
      if(occupied&&!displaced&&!snapshot.people)resident(walk?-4.77:-1.47,walk?2.11:3.46,ochre);
      for(const x of [-10.13,8.85])roadside(x,8.53);
      // Van at the loading bay, old picnic tables outside the diner.
      truck(walk?walk.vanX:5.93,walk?walk.vanZ:6.45,van&&!displaced);
      const picnic=walk?8.99:7.49;
      for(const x of [-8.45,-5.44]){
        shade(x,picnic,1.38,.82);
        box(x,.39,picnic,1.16,.12,.53,oak);
        for(const i of sides){
          box(x+i*.39,.19,picnic,.11,.38,.79,timber);
          box(x,.23,picnic+i*.42,1.23,.1,.19,red);
        }
      }
      const pump=walk?walk.pumpX:4.37,az=walk?walk.pumpZ:7.14;
      for(const x of [pump-.72,pump]){
        box(x,.48,az,.42,.96,.44,red);
        box(x,.79,az,.44,.24,.46,cream);
        box(x,.54,az,.44,.12,.46,iron);
      }
      // A dry turquoise basin gains one distinct planter per garden upgrade.
      shade(0,0,4.61,3.4);
      box(0,.127,0,5.51,.25,3.31,0x559d94);
      for(const k of sides){
        box(k*2.74,.21,0,.19,.42,3.52,cream);
        box(0,.2,1.67*k,5.57,.4,.17,0x347574);
        box(0,.44,1.67*k,5.67,.09,.23,cream);
      }
      for(let i=0;i<2;i++){
        const x=i?1.32:-1.32;
        if(garden>i){
          box(x,.53,0,2.31,.62,2.43,oak);
          box(x,.83,0,2.13,.12,2.21,timber);
          for(let j=-1;j<=1;j++)for(const k of sides){
            const a=x+j*.63,b=k*.56;
            tube([a,.87,b],[a,1.19,b],.31,.24,j?0x62933e:0x96ac40,6);
            tube([a,1.19,b],[a+.12,1.44,b],.28,0,0x9eae46,5);
            box(a-.15,1.22,b+.12,.16,.18,.18,k>0?0xef7624:0xffbb39);
          }
        }else for(let n=0;n<5;n++)paint(x-1+n*.5,.26,0,.028,3.03,0x447778);
      }
      for(const x of [-1.5,-.95]){
        box(x,.49,1.88,.057,1,.057,iron);
        box(x,1,1.72,.057,.057,.44,iron);
      }
      if(snapshot.convoy&&snapshot.cistern){
        // Set out the rain drum and straining cloth by the ladder for a
        // water detail. It is usable before the colony installs a filter.
        const x=-.41,z=2.16;
        box(x,.14,z,.7,.28,.63,timber);
        tube([x,.28,z],[x,1.34,z],.34,.361,green,12);
        for(const y of [.33,.655,1.29])tube([x,y,z],[x,y+.048,z],.373,.373,steel,12);
        tube([x,1.337,z],[x,1.348,z],.341,.34,0x49a2b5,12);
        const tip=[x,1.191,z+.365],base=[x,.75,z+.365];
        for(const k of sides){
          const a=[x+k*.134,.944,z+.365],b=[x+k*.105,.804,z+.365];
          if(k>0)quad(base,b,a,tip,cream);
          else quad(base,tip,a,b,cream);
        }
        tube([x,.53,z+.298],[x,.53,z+.52],.043,.043,ochre,6);
        box(x,.478,z+.52,.084,.126,.084,ochre);
        box(x,.603,z+.48,.195,.047,.083,red);
        tube([x,.018,z+.56],[x,.314,z+.56],.125,.168,steel,8);
        box(x,.319,z+.56,.344,.027,.31,cream);
        box(x,.234,z+.715,.347,.18,.027,cream);
        front(x,.189,z+.733,.346,.024,red);
      }
      bundle(1.87,2.35);bundle(1.19,2.23);bundle(1.57,2.33,.65);
      if(broken)for(const i of sides)beam([.57,.76+i*.55,2.76],[2.48,.76-i*.55,2.76],.11,red);
      for(const x of [-2.22,-1.47,-.72]){
        tube([x,0,-2.46],[x,1,-2.46],.32,.34,green,8);
        tube([x,.79,-2.46],[x,.87,-2.46],.36,.36,cream,8);
      }
      if(filter){
        const oz=walk?-2.45:-2.79;
        tube([-2.56,.1,oz],[-2.56,walk?1.31:2.24,oz],.24,.25,cream,8);
        beam([-2.56,walk?1.23:1.98,oz],[-2.26,.97,-2.52],.075,iron);
      }
      if(walk)bulbs(-2.7,2.7,-1.7,4.33,11,open('Courtyard'));
      else bulbs(-3.1,3.1,-1.98,2.48,11,open('Courtyard'));
      // Drying linens catch the wind, clear of the clinic door and lamp.
      const line=walk?-2.88:-2.03;
      beam([walk?8.18:6.8,1.6,walk?line:-2.77],[10.33,1.6,line],.021,iron);
      box(10.33,.79,line,.08,1.6,.08,timber);
      for(let i=0;i<4;i++){
        const x=walk?8.26+i*.511:7+i*.75,z=walk?line:-2.73+i*.16;
        const end=walk?z:z+.114,b=x+(walk?.402:.54),hem=i%2?1.032:.83;
        const wind=[2,x,1.6,z];
        quad([x,hem,z],[b,hem,end],[b,1.6,end],[x,1.6,z],i===2?0x92b59e:0xebe7ce,0,wind);
        if(walk)quad([x,hem+.067,z+.008],[b,hem+.067,end+.008],[b,hem+.108,end+.008],[x,hem+.108,z+.008],green,0,wind);
      }
    }
    // Only the reverse tracking shot looks across Route 54. End the gravel
    // in a guardrail and two tiers of pines before the far ridge.
    function southPass(){
      for(let i=-6;i<=6;i++){
        ridge(i*5,24,7,8,5+rand()*6,i%2?0x41565b:0x37504f);
        ridge(i*3.4,18,5,5,1.6+rand()*3.1,i%2?0x526a43:0x455b46);
      }
      for(let i=-13;i<=13;i++)fir(i*1.43,16+rand()*3,3+rand()*4);
      for(let i=-9;i<=9;i++){
        fir(i*1.82+.53,13.59+rand()*1.16,1.19+rand()*2.57);
        brush(i*1.78,12.89,.36+rand()*.48);
        box(i*1.78,.295,12.57,.124,.59,.11,timber);
        front(i*1.78,.55,12.5,-.09,.084,ochre);
      }
      box(0,.372,12.48,32.12,.171,.08,steel);
      box(0,.453,12.48,32.12,.034,.11,0xc5b893);
    }
    function ferry(){
      // Fixed, timber wharf with a separate hull sharing one rolling joint.
      for(let i=0;i<14;i++)box(4.27+i*.24,.5,3,.229,.13,1.3,i%3?oak:timber);
      for(const x of [4.37,7.29])for(const z of [2.42,3.58]){
        tube([x,0,z],[x,.86,z],.095,.09,timber,6);
        tube([x,.77,z],[x,.88,z],.11,.11,cream,6);
      }
      bundle(4.85,2.83,.58);
      lantern(7.29,1.05,2.42);
      const hull=[8,0,.22,4.82];
      const deck=(x,y,z,w,h,d,c,lit=0)=>box(x,y,z,w,h,d,c,lit,hull);
      deck(8.12,.48,4.82,4.09,.59,1.61,iron);
      deck(8.12,.59,4.82,4.12,.16,1.68,red);
      deck(8.12,.83,4.82,4.18,.124,1.71,cream);
      for(const side of sides){
        const z=4.82+side*.796;
        quad([6.07,.23,z],[6.07,.89,z],[5.43,1,4.82],[5.66,.23,4.82],iron,0,hull);
        beam([6.07,.89,z],[5.43,1,4.82],.066,cream,hull);
        deck(9.44,1.23,z,.94,.074,.082,ochre);
        for(const k of sides)deck(9.44+k*.4,1.03,z,.069,.36,.069,ochre);
      }
      deck(7.49,1.32,4.81,1.86,.94,1.11,green);
      deck(7.49,1.84,4.81,2.11,.14,1.28,red);
      for(let i=0;i<3;i++)deck(6.91+i*.58,1.49,5.38,.47,.36,.035,glass,1);
      deck(8.01,2.12,4.71,.26,.5,.34,iron);
      deck(8.01,2.22,4.71,.28,.1,.36,cream);
      deck(7.21,2.37,4.75,.061,.98,.065,iron);
      deck(7.21,2.88,4.75,.16,.12,.16,0xff541f,1);
      glow(7.21,2.88,4.75,.72,0xfa6c26,hull);
    }
    function depot(){
      shade(-1,-1.8,4.47,3.43);
      box(-1,1.05,-2.54,5.4,2.1,2.52,red);
      roof(-1,2.14,-2.54,2.94,1.47,.84,iron);
      front(-.48,.91,-1.26,2.82,1.82,black);
      pane(-2.88,1.11,-1.24,.95,.77,true);
      sign(-1,2.93,-1.16,2.96,.77,'DEPOT',iron,cream);
      // Gantry, swinging hook and stacks of weathered wooden crates.
      for(const x of [-3.5,1.53]){
        box(x,1.19,-.14,.17,2.36,.17,ochre);
        for(const side of sides)beam([x,1.19,-.14],[x,0,-.14+side*.59],.094,steel);
        for(let j=0;j<4;j++)front(x,.4+j*.25,-.04,.17,.12,iron);
      }
      box(-1,2.42,-.14,5.49,.26,.31,ochre);
      box(.29,2.23,-.09,.57,.35,.36,red);
      const joint=[3,.29,2.14,-.09];
      box(.29,1.60,-.09,.05,1.11,.05,iron,0,joint);
      box(.29,1.05,-.09,.68,.23,.37,ochre,0,joint);
      for(let i=0;i<5;i++)bundle(-2.9+(i%3)*.71,.46,.06+Math.floor(i/3)*.58);
      lantern(-3.5,2.68,-.14);
    }
    function pumps(){
      shade(5.38,-6.72,4.12,3);
      box(5.08,1.17,-7.77,3.59,2.33,2.21,steel);
      roof(5.08,2.35,-7.77,1.96,1.24,.51,red);
      pane(4.22,1.16,-6.64,1.28,1.06,true);
      sign(4.11,2.76,-6.18,2.04,.69,'INTAKE',iron,cream);
      for(const x of [6.18,8.05]){
        tube([x,0,-6.47],[x,3.21,-6.47],.79,.79,green,12);
        for(const y of [.42,1.89,3.14])tube([x,y,-6.47],[x,y+.13,-6.47],.84,.84,cream,12);
        tube([x,3.27,-6.47],[x,3.78,-6.47],.81,.13,iron,12);
        beam([x,.94,-6],[x,.94,-3.93],.216,ochre);
        beam([x,.94,-3.93],[x,.04,-3.93],.216,steel);
      }
      for(const i of sides){
        const x=5.01+i*.23;
        beam([x,.09,-6.22],[x,3.19,-6.22],.044,iron);
      }
      for(let i=0;i<10;i++)box(5.01,.28+i*.31,-6.22,.48,.06,.06,ochre);
      lantern(3.52,1.81,-6.3);
    }
    function outpost(){
      shade(-8,-6,3.82,3.54);
      for(const side of sides){
        const x=-8+side*1.24;
        box(x,.61,-6.28,1.95,1.16,2.9,timber);
        roof(x,1.14,-6.28,1.15,1.62,1.33,side>0?red:0x907649);
        front(x,.58,-4.82,.83,1.14,black);
      }
      mast(-10,-6.13,true);
      for(let i=0;i<11;i++){
        if(i===5||i===6)continue;
        const x=-10.45+i*.46;
        box(x,.62,-4.06,.414,1.14+rand()*.5,.12,i%3?timber:steel);
        if(i%2)front(x,.99,-3.98,.35,.21,red);
      }
      for(let j=0;j<6;j++){
        const a=j*Math.PI/3;
        tube([-7.82+.35*Math.cos(a),.05,-4.29+.35*Math.sin(a)],[-7.84,.67,-4.32],.119,.01,0xff661e,5,1);
      }
      glow(-7.81,.54,-4.08,1.44,0xff6b17);
      smoke(-7.82,.46,-4.3);
    }
    function region(){
      const banks=[[16,-18],[12,-10],[10,-7],[7,-2],[9,2],[8.6,5],[5.2,9.5],[4.1,15],[6,22]];
      ribbon(banks,6.33,.073,0xc4986b);
      ribbon(banks,5.91,.092,0x488b89);
      ribbon(banks,5.26,.113,0x236379);
      ribbon(banks,2.6,.133,0x275166);
      for(let j=0;j<80;j++){
        const i=1+Math.floor(rand()*6),t=rand(),a=banks[i],b=banks[i+1];
        const x=a[0]+(b[0]-a[0])*t+(rand()-.5)*3.67,z=a[1]+(b[1]-a[1])*t;
        paint(x,.169,z,.14+rand()*.63,.046,j%4?0x7cbab7:cream,0,[6,x,.169,z]);
      }
      road([[-21,-2],[-13,-.7],[-7,0],[-4,1.45],[-.31,3.6],[1,6],[.14,9],[-4,14],[-4,22]],2.46);
      road([[-.31,3.6],[1.58,1.88],[3.02,-1.41],[2.54,-4.86],[.76,-8.59],[.7,-14]],1.6,false);
      road([[-13,9],[-10,7.25],[-6,6.82],[-2,7.6],[.6,7.46]],1.39,false);
      for(let i=0;i<9;i++)fir(-11+rand()*6,-2.31+rand()*.63,.92+rand()*1.66);
      for(let i=0;i<8;i++)fir(-3.54+rand()*4,-8+rand()*2.12,1.52+rand()*2.24);
      for(let i=0;i<8;i++)fir(-3.32+rand()*2,4.99+rand()*.63,.92+rand()*1.8);
      for(let i=0;i<10;i++)brush(3.5+rand()*.81,1.34+i*.55,.4+rand()*.43);
      for(let i=0;i<7;i++)brush(-9.89+i*1.2,1.1+rand()*.68,.5+rand()*.45);
      lodge(-7,4,'Motel office',false);
      neon(-7,5.95);
      outpost();
      depot();
      pumps();
      ferry();
      truck(.61,6.74,van&&!displaced);
      for(let i=0;i<8;i++)brush(-9.4+i*.84,8.57+rand()*.55,.33+rand()*.53);
      for(let i=0;i<8;i++)brush(3.55+rand()*.28,7.17+i*.44,.39+rand()*.28);
      roadside(-3.47,6.38);
      for(const z of [8.97,9.86,10.67]){
        box(-6,.44,z,2.51,.79,.13,timber);
        box(-6,.84,z,2.67,.09,.25,oak);
      }
      bulbs(3.94,7.34,2.4,1.91,7,true);
      for(const x of [-1.26,-.65])box(x,.49,6.89,.096,.98,.1,iron);
      sign(-.95,1.04,6.99,1.51,.67,'54',green,cream);
    }
    if(county)region();
    else {
      motel();
      if(snapshot.convoy&&!snapshot.cistern)southPass();
    }
  }
  window.VacancyDistrictModels={build};
})();
