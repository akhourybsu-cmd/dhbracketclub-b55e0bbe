// County field sites. Use the motel renderer, including its common units,
// sunset palette, procedural materials and mirrored water pass.
(() => {
  'use strict';
  const sites=['County depot','Ferry landing','Pumping station','Cistern'];
  function build(place,kit) {
    const {box,beam,tube,quad,crate,drum,glow,lamp,sign,shade,fan,rand,leaves}=kit;
    const iron=0x243c42, timber=0x674333, oak=0xa57648, gold=0xf6b444, brass=0xc28143,
      enamel=0xe7d6ad, brick=0xbc4c2e, green=0x387f75, slate=0x49737b, black=0x172628;
    // Raised painted details need only the outward face. A joint keeps the
    // livery on a moving hull or hanging load, including its reflection.
    function stripe(x,y,z,w,h,color,joint,lit=false){
      const a=x-w/2,b=x+w/2;
      quad([a,y-h/2,z],[b,y-h/2,z],[b,y+h/2,z],[a,y+h/2,z],color,lit?1:0,joint);
    }
    function chevrons(x,y,z,w,h,count,joint){
      const d=w/(count+.5),l=x-w/2;
      for(let i=0;i<count;i++){
        const a=l+d*i,b=y-h/2;
        quad([a,b,z],[a+d*.5,b,z],[a+d,b+h,z],[a+d*.5,b+h,z],iron,0,joint);
      }
    }
    // A caged service light is clipped to the bench by a departed crew.
    function taskLight(x,y,z){
      if(!kit.working)return;
      const hinge=[3,x,y+.48,z];
      box(x,y+.22,z,.026,.47,.026,black,0,hinge);
      box(x,y,z,.43,.26,.2,iron,0,hinge);
      stripe(x,y,z+.104,.35,.17,0xffe8a2,hinge,true);
      for(const k of [-1,0,1])stripe(x+k*.095,y,z+.112,.014,.18,timber,hinge);
      glow(x,y,z+.14,.94,0xffad32,hinge);
    }
    function ring(x,y,z,r,width,color,joint){
      const edge=a=>[x+Math.sin(a)*r,y+Math.cos(a)*r,z];
      for(let i=0;i<20;i++)beam(edge(i*Math.PI/10),edge((i+1)*Math.PI/10),width,color,joint);
    }
    function cap(x,y,z,w,d,roof) {
      for(const side of [-1,1]){
        const top=[x,y+.48,z],e=[x,y,z+d*side];
        quad([x-w,y,e[2]],[x-w,top[1],z],[x+w,top[1],z],[x+w,y,e[2]],roof,0,undefined,undefined,[0,1,side*.48/d]);
        box(x,y-.056,e[2],w*2,.17,.12,timber);
        box(x,y+.035,e[2],w*2,.064,.15,enamel);
        for(let i=-8;i<=8;i++)beam([x+i*w/8,y,e[2]],[x+i*w/8,top[1],z],.028,slate);
        const a=x+side*w;
        quad([a,y-.1,z-d],[a,y-.1,z+d],[a,top[1],z],[a,top[1],z],timber);
      }
    }
    function rail(x,y,z,w){
      for(const h of [.41,.9])beam([x-w,y+h,z],[x+w,y+h,z],.038,gold);
      for(let n=-2;n<=2;n++)beam([x+n*w/2,y,z],[x+n*w/2,y+.91,z],.04,brass);
    }
    function windowBox(x,y,z,width,height){
      box(x,y,z,width+.17,height+.15,.13,iron);
      box(x,y,z+.07,width,height,.03,0xffc068,1);
      for(let i=-1;i<=1;i++)box(x+width*.25*i,y,z+.1,.06,height,.07,timber);
      box(x,y+.12,z+.1,width,.06,.07,timber);
      box(x,y-height/2-.1,z+.1,width+.29,.11,.33,oak);
      glow(x,y,z+.15,width*.7,0xef7520,undefined,6);
    }
    function wharf(x,z,width,depth,y){
      const n=Math.ceil(depth/.28);
      for(let i=0;i<n;i++)box(x,y,z-depth/2+(i+.5)*depth/n,width,.15,depth/n-.009,i%3?oak:timber);
      for(const side of [-1,1]){
        const a=x+side*(width/2-.19);
        box(a,y-.21,z,.22,.28,depth,timber);
        for(const end of [-1,1]){
          const b=z+end*(depth/2-.2);
          tube([a,0,b],[a,y+.43,b],.115,.124,timber,9);
          for(let k=0;k<3;k++)tube([a,y+.21+k*.055,b],[a,y+.26+k*.055,b],.137,.137,enamel,9);
        }
      }
    }
    function beacon(x,y,z){
      tube([x,y,z],[x,y+.3,z],.16,.12,0xff5324,10,1);
      tube([x,y+.29,z],[x,y+.35,z],.17,.15,iron,10);
      glow(x,y+.16,z+.09,.85,0xff3811);
    }
    function depot(){
      box(0,1.73,-2.5,10.1,3.46,4.4,brick);
      for(let i=0;i<40;i++)box(i*.25-4.88,1.7,-.29,.043,3.43,.054,0x773529);
      cap(0,3.51,-2.5,5.41,2.66,iron);
      box(1.18,1.51,-.17,4.45,3.04,.28,black);
      // Oily shadows in the open bay, spare cells and a row of fuel cans.
      for(const y of [.68,1.43]){
        box(1.18,y,.063,4.06,.066,.25,oak);
        for(let i=0;i<7;i++){
          const x=-.48+i*.54;
          if(i===1||i===5)continue;
          const can=y<1;
          const h=can?.49:.33;
          box(x,y+h/2+.033,.047,.399,h,.164,can?brick:slate);
          stripe(x,y+h/2+.033,.133,.23,.091,can?gold:enamel);
          if(can)box(x+.114,y+h+.064,.047,.091,.063,.076,iron);
          else for(const k of [-1,1])box(x+k*.123,y+h+.074,.047,.065,.098,.074,k<0?iron:brick);
        }
      }
      box(1.18,.97,.075,.074,1.99,.18,iron);
      stripe(1.18,2.171,.068,4.15,.06,0xffc570,undefined,true);
      glow(1.18,2.1,.081,1.7,0xffa135,undefined,6);
      for(let i=0;i<7;i++)box(1.18,2.31+i*.119,.015,4.45,.112,.08,slate);
      for(const x of [-1.12,3.47])box(x,1.5,.04,.13,3.09,.2,gold);
      windowBox(-3.14,2,-.09,2.17,1.32);
      sign(-.34,3.64,.28,4.89,1.09,'DEPOT',iron,enamel);
      shade(0,.4,8,3,.95);
      lamp(1.15,2.77,.5);
      // A salvage yard gantry with a suspended magnet and dangling hook.
      for(const x of [-3.92,3.92]){
        box(x,2.43,1.78,.24,4.86,.27,brass);
        for(const k of [-1,1])beam([x,1.28,1.78],[x,.13,1.78+k*.88],.105,brass);
        box(x,.11,1.78,.48,.2,2.23,iron);
        for(let n=0;n<4;n++)box(x,.42+n*.28,1.93,.23,.14,.04,iron);
      }
      box(0,4.94,1.78,8.54,.33,.29,gold);
      box(0,4.74,1.78,8.64,.09,.42,iron);
      box(2.17,4.71,1.79,.74,.78,.6,brick);
      stripe(2.17,4.71,2.099,.61,.36,gold);
      chevrons(2.17,4.71,2.107,.61,.36,3);
      const chain=[3,2.17,4.38,1.82];
      for(const x of [2.08,2.26])beam([x,4.38,1.82],[x,2.54,1.82],.03,iron,chain);
      box(2.17,2.44,1.82,.62,.28,.5,gold,0,chain);
      chevrons(2.17,2.44,2.075,.62,.28,3,chain);
      box(2.17,2.29,1.82,.72,.14,.58,iron,0,chain);
      ring(2.17,2.12,1.82,.14,.035,iron,chain);
      beacon(-3.92,5.12,1.78);
      for(let i=0;i<3;i++){
        drum(-4.64,1.56+i*.91,1.22,i===0?slate:brick);
        crate(3.02-i*.89,.52);
        crate(3.68+i*.8,3.68);
      }
      crate(3.94,3.68,.64);
      // Keep the meter and test leads here when the battery goes home.
      for(const x of [-2.47,-.24])for(const z of [2.42,3.36])box(x,.55,z,.14,1.1,.15,timber);
      box(-1.35,1.14,2.88,2.81,.16,1.26,oak);
      const loaded=!kit.battery&&!kit.van;
      if(loaded){
        box(-1.35,1.81,2.61,1.66,1.2,.89,iron);
        box(-1.35,2.45,2.61,1.78,.16,.98,black);
        for(const k of [-1,1]){
          const x=-1.35+k*.56,c=k===1?brick:slate;
          tube([x,2.48,2.61],[x,2.76,2.61],.133,.114,c,8);
          beam([x,2.66,2.61],[x+k*.61,2.11,2.56],.05,c);
          beam([x+k*.61,2.11,2.56],[x+k*.84,1.28,2.81],.05,c);
          stripe(x,2.25,3.068,.18,.047,k===1?0xe76036:enamel);
          if(k===1)stripe(x,2.25,3.068,.047,.18,0xe76036);
        }
        sign(-1.35,1.81,3.15,1.12,.62,'12 V',gold,iron);
      }else{
        for(const k of [-1,1]){
          beam([-1.3,1.261,2.8],[-1.24+k*.72,1.261,2.35],.03,k===1?brick:iron);
          box(-1.24+k*.72,1.27,2.35,.09,.069,.19,brass);
        }
      }
      box(-.291,1.469,3.168,.431,.492,.22,brick);
      stripe(-.291,1.555,3.285,.353,.222,enamel);
      beam([-.291,1.464,3.291],[-.219,1.64,3.291],.014,black);
      for(const k of [-1,1])box(-.291+k*.11,1.341,3.296,.088,.066,.048,black);
      box(-.54,2.24,.107,.072,.071,.305,iron);
      taskLight(-.54,1.78,.228);
      lamp(-2.78,3.32,1.93);
      shade(-1.35,2.88,2.61,1.7);
      return {angle:.32,water:0};
    }
    function ferry(){
      // Landing office on pilings. The hull and all deck fittings share
      // a rigid transform, independent of the fixed gangway.
      wharf(0,-1.81,12,3.5,1);
      wharf(4.46,2.47,2.61,5.08,.97);
      box(-2.91,2.41,-2,4.21,2.8,3.4,green);
      cap(-2.91,3.91,-2,2.36,2.16,brick);
      windowBox(-3.18,2.33,-.21,2.02,1.28);
      sign(-2.88,3.79,.28,3.2,.89,'FERRY',enamel,iron);
      lamp(-1.39,3.06,.06);
      for(let i=0;i<3;i++)crate(4.1+(i%2)*.82,1.53+Math.floor(i/2),1.045);
      rail(1.18,1.09,-.39,1.65);
      for(const x of [-5.26,5.26]){
        tube([x,.42,-.28],[x,4.63,-.28],.114,.099,timber,8);
        lamp(x,4.36,.07);
      }
      for(let i=-10;i<10;i++){
        const wire=n=>[n*.526,3.74+.009*n*n,-.28];
        beam(wire(i),wire(i+1),.018,black);
        const [x,y,z]=wire(i);
        tube([x,y-.11,z],[x,y,z],.05,.035,0xffefae,6,1);
        glow(x,y-.12,z,.44,0xffce48);
      }
      const boat=[8,0,.6,2.36];
      const deck=(x,y,z,w,h,d,color,emission=0)=>box(x,y,z,w,h,d,color,emission,boat);
      deck(-.41,.69,2.36,6.03,.9,2.36,0x214659);
      deck(-.41,.85,2.36,6.09,.19,2.43,brick);
      deck(-.41,1.18,2.36,6.21,.12,2.52,enamel);
      // Twin waterlines and recessed bronze-rimmed scuppers.
      stripe(-.41,.731,3.586,6.072,.052,enamel,boat);
      for(const x of [-2.39,-1.91,-1.43,-.95,.39,.87,1.35]){
        tube([x,.937,3.54],[x,.937,3.6],.091,.096,brass,8,0,boat);
        tube([x,.937,3.592],[x,.937,3.611],.068,.068,black,8,0,boat);
      }
      for(const k of [-1,1]){
        const h=2.36+k*1.19;
        quad([-3.4,.26,h],[-3.4,1.21,h],[-4.35,1.42,2.36],[-3.91,.26,2.36],0x294a59,0,boat);
        beam([-3.42,1.24,h],[-4.35,1.42,2.36],.078,enamel,boat);
        deck(-1.1,1.83,2.36+k*.82,2.39,1.16,.09,green);
      }
      deck(-1.13,1.98,2.36,2.38,1.48,1.71,green);
      deck(-1.13,2.73,2.36,2.76,.15,2,brick);
      for(let i=0;i<3;i++)deck(-1.85+i*.73,2.16,3.24,.59,.66,.08,0xffc35d,1);
      deck(-2.36,2.16,2.36,.12,.73,1.45,0xffdc83,1);
      for(const x of [-2.228,-1.49,-.76,-.025])stripe(x,2.144,3.302,.061,.764,enamel,boat);
      deck(-1.13,1.81,3.27,2.42,.074,.157,timber);
      deck(-1.13,2.591,3.319,2.72,.076,.094,enamel);
      for(const z of [1.65,2.356,3.07])deck(-2.433,2.16,z,.048,.81,.084,green);
      glow(-1.1,2.16,3.3,1.65,0xff9b33,boat);
      // Set the mast astern, clear of both the cabin and the landing sign.
      deck(.197,2.78,1.589,.08,3.137,.08,timber);
      deck(.197,4.32,1.589,.14,.15,.14,0xfff1ba,1);
      glow(.197,4.32,1.589,.49,0xffcc65,boat);
      beam([.197,3.704,1.589],[2.573,1.239,1.401],.023,iron,boat);
      // The enamel pilot stack and pennant rock with the hull.
      tube([-.42,2.76,2.21],[-.42,3.48,2.21],.171,.143,iron,9,0,boat);
      tube([-.42,3.247,2.21],[-.42,3.39,2.21],.174,.172,brick,9,0,boat);
      tube([-.42,3.48,2.21],[-.42,3.538,2.21],.224,.22,enamel,9,0,boat);
      quad([.197,4.195,1.593],[.197,3.785,1.593],[1.13,3.921,1.593],[.577,4.129,1.654],brick,0,boat);
      stripe(.354,3.998,1.634,.074,.317,enamel,boat);
      for(let i=0;i<3;i++){
        const x=.49+i*.71;
        deck(x,1.62,2.37,.67,.77,1.21,i%2?brass:oak);
        for(const k of [-1,1]){
          deck(x+k*.214,2.015,2.37,.069,.027,1.229,timber);
          stripe(x+k*.214,1.623,2.993,.069,.782,timber,boat);
        }
        stripe(x,1.763,2.994,.257,.178,enamel,boat);
        stripe(x,1.763,3.001,.149,.046,green,boat);
      }
      // Fixed dockside task light, clear of the loading positions.
      taskLight(2.104,3.39,-.28);
      for(const x of [-2.85,-.16,1.95]){
        ring(x,.98,3.62,.31,.086,black,boat);
        beam([x,1.21,3.61],[x,1.52,3.26],.024,oak,boat);
      }
      ring(-1.39,1.63,3.33,.29,.08,brick,boat);
      for(const side of [-1,1])deck(-1.39+side*.29,1.63,3.37,.13,.15,.09,enamel);
      for(const side of [-1,1])deck(-1.39,1.63+side*.29,3.37,.15,.13,.09,enamel);
      return {angle:-.25,water:.56};
    }
    function marshWake(){
      // A pair of eyes and a scaly ridge ride the water beyond the catwalk.
      // This is local scenery, independent of the expedition's return roll.
      const beast=[8,0,.84,4.73];
      for(let i=0;i<5;i++){
        const x=.48+i*.391,z=4.88-i*.074,h=.32-.035*i;
        tube([x,.615,z],[x,.865+h*.34,z],.315,.27-i*.026,0x254738,7,0,beast);
        quad([x-.158,.914,z],[x+.173,.914,z],[x+.11,.96+h,z],[x+.11,.96+h,z],0x476249,0,beast);
        for(const k of [-1,1]){
          const a=z+k*(.36+i*.067);
          quad([x,.874,a],[x+.31,.874,a-.08],[x+.42,.874,a-.055],[x,.874,a+.039],0x92ccbb,1,beast);
        }
      }
      tube([.412,.907,4.916],[.21,.885,5.41],.357,.207,0x234438,9,0,beast);
      for(const k of [-1,1]){
        const x=.377+k*.198;
        box(x,1.137,5.151,.172,.201,.224,0x244336,0,beast);
        stripe(x,1.176,5.268,.104,.042,0xffbc45,beast,true);
        glow(x,1.176,5.269,.226,0xff8a12,beast);
      }
    }
    function intake(){
      const concrete=0x858376;
      for(const side of [-1,1]){
        const x=side*4.16;
        box(x,2.01,-1.62,3,4.03,3.12,concrete);
        for(let j=0;j<7;j++)box(x,.34+j*.57,-.02,2.93,.043,.056,iron);
        // Alternating flood gauge bands on the masonry and a riveted
        // number plate above each culvert.
        const u=x-side*1.131;
        stripe(u,1.912,.048,.192,3.811,enamel);
        for(let j=0;j<12;j++)stripe(u,3.68-j*.234,.058,.19,.117,brick);
        sign(x,3.281,.146,1.312,.608,side<0?'01':'02',iron,enamel);
        box(x,4.12,-1.65,3.44,.28,3.54,iron);
        rail(x,4.27,-.24,1.48);
        tube([x,4.19,-1.21],[x,5.95,-1.21],.58,.54,slate,12);
        for(let j=0;j<3;j++)tube([x,4.51+j*.71,-1.21],[x,4.6+j*.71,-1.21],.62,.61,brass,12);
        box(x,1.21,2.44,1.3,1.5,4.81,iron);
        tube([x,1.88,-.62],[x,1.88,4.82],.79,.79,slate,16);
        for(let j=0;j<4;j++)tube([x,1.88,.93+j*1.22],[x,1.88,1.11+j*1.22],.89,.89,brass,16);
        tube([x,1.88,4.83],[x,1.88,4.86],.68,.68,black,16);
        for(let i=-2;i<=2;i++)box(x+.24*i,1.88,4.9,.06,1.29,.06,iron);
        beacon(x,5.99,-1.21);
      }
      box(0,2.26,-1.79,5.37,4.32,3.06,0x325561);
      if(kit.filter){
        // The grille is pulled up after recovering the station filter.
        box(0,2.264,-.173,4.82,2.57,.116,black);
        for(let i=0;i<17;i++)box(-2.44+i*.305,3.312,-.107,.082,.456,.21,iron);
        box(0,3.107,.004,4.969,.15,.136,gold);
        chevrons(0,3.107,.082,4.935,.15,16);
        for(const k of [-1,1]){
          stripe(k*1.815,2.131,-.093,.173,1.664,slate);
          stripe(k*1.815,2.674,-.084,.228,.114,0xf9bf62,undefined,true);
          glow(k*1.815,2.674,-.076,.867,0xff8831,undefined,6);
        }
      }else for(let i=0;i<17;i++)box(-2.44+i*.305,1.81,-.19,.082,3.46,.21,black);
      box(0,3.84,.01,5.76,.71,.49,timber);
      sign(0,3.82,.33,4.02,.74,'INTAKE',gold,black);
      for(const x of [-2.36,2.36]){
        lamp(x,3.24,.37);
        box(x,1.92,.22,.22,3.72,.4,brass);
        for(let i=0;i<6;i++)box(x,1.06+i*.34,.44,.23,.17,.05,iron);
      }
      fan(0,4.82,-.14);
      wharf(0,.81,6.4,1.72,1.21);
      rail(0,1.31,1.48,2.86);
      wharf(-1.88,4.69,1.51,6.02,1.17);
      for(let i=0;i<6;i++)box(-2.47,1.65,1.8+i*1.05,.085,.93,.072,brass);
      beam([-2.47,2.12,1.78],[-2.47,2.12,7.09],.052,gold);
      box(.46,2.04,1.72,.26,1.8,.39,iron);
      ring(.46,2.41,1.99,.62,.088,brick);
      for(let i=0;i<3;i++){
        const dx=.62*Math.sin(i*Math.PI/3),dy=.62*Math.cos(i*Math.PI/3);
        beam([.46-dx,2.41-dy,1.99],[.46+dx,2.41+dy,1.99],.052,brick);
      }
      beacon(.46,3.06,1.71);
      taskLight(-1.594,3.013,.258);
      marshWake();
      return {angle:-.15,water:.84};
    }
    function cistern(){
      box(0,1.22,-1.88,11.3,2.44,2.63,0x9d694c);
      cap(0,2.46,-1.88,6,1.6,green);
      windowBox(3.28,1.53,-.44,2.09,1.16);
      box(-1.15,.32,.42,4.3,.64,2.84,timber);
      tube([-1.15,.61,.42],[-1.15,3.61,.42],1.69,1.69,kit.filter?0x38847e:0x4d777c,26);
      for(let i=0;i<4;i++)tube([-1.15,.72+i*.94,.42],[-1.15,.8+i*.94,.42],1.74,1.74,iron,26);
      tube([-1.15,3.62,.42],[-1.15,4.36,.42],1.88,.14,iron,24);
      sign(-1.15,2.18,2.18,2.22,.84,'WATER',enamel,green);
      // Riveted steel seams and a brass pressure dial on the feed pipe.
      for(let i=-5;i<=5;i++){
        const a=i*.259,x=-1.15+Math.sin(a)*1.718,z=.42+Math.cos(a)*1.718;
        for(const y of [.796,1.728,2.671,3.601])box(x,y,z,.064,.065,.063,brass);
      }
      tube([.839,1.429,1.69],[.839,1.98,1.69],.072,.071,brass,8);
      tube([.839,1.934,1.639],[.839,1.934,1.829],.284,.284,iron,12);
      tube([.839,1.934,1.827],[.839,1.934,1.853],.224,.224,enamel,12);
      beam([.839,1.906,1.869],[.919,2.099,1.869],.024,brick);
      for(let i=0;i<8;i++){
        const a=(i-3.5)*.5236;
        stripe(.839+Math.sin(a)*.185,1.934+Math.cos(a)*.185,1.871,.024,.032,iron);
      }
      // The reclaimed filter is a physical change to the water station.
      if(kit.filter){
        box(-1.119,1.146,2.123,1.796,1.038,.183,iron);
        tube([-.648,1.456,2.271],[-.095,1.336,1.69],.087,.084,brass,7);
        for(let j=0;j<3;j++){
          const x=-1.64+j*.536;
          tube([x,.782,2.326],[x,1.546,2.326],.179,.178,j===1?green:slate,9);
          for(const y of [.782,1.421])tube([x,y,2.326],[x,y+.089,2.326],.198,.198,enamel,9);
          stripe(x,1.135,2.51,.077,.332,0x9fedcc,undefined,true);
        }
        glow(-1.11,1.135,2.523,.69,0x76eece);
      }
      for(let i=0;i<2;i++)box(-3.17+i*.49,1.92,.94,.065,3.84,.067,iron);
      for(let i=0;i<11;i++)box(-2.92,.26+i*.33,1.02,.54,.052,.097,oak);
      for(let i=0;i<3;i++)drum(-4.57+i*.73,2.11+i*.63,1.21,green);
      for(const side of [-1,1])beam([2.64+side*.73,.03,1],[2.64,4.39,1],.1,timber);
      for(let i=0;i<4;i++)box(2.64,.86+.67*i,1,.96-i*.18,.087,.21,timber);
      // The blades turn together about a fixed axle.
      const axle=[1,2.64,4.34,1.25];
      for(let i=0;i<12;i++){
        const a=Math.PI*i/6;
        const pt=(r,t)=>[2.64+Math.sin(t)*r,4.34+Math.cos(t)*r,1.25];
        const c=i%3===0?brick:enamel;
        quad(pt(.47,a),pt(1.56,a),pt(1.46,a+.28),pt(.47,a+.19),c,0,axle,[0,0,0,0],[0,0,1]);
        beam(pt(0,a),pt(.65,a),.041,iron,axle);
      }
      tube([2.64,4.34,1],[2.64,4.34,1.42],.26,.16,brick,12);
      tube([-.12,1.32,1.69],[1.45,1.32,1.69],.16,.16,brass,9);
      tube([1.45,1.01,1.69],[1.45,1.41,1.69],.16,.16,brass,9);
      tube([1.45,0,1.69],[1.45,.65,1.69],.27,.38,slate,10);
      lamp(-1.14,2.94,2.16);
      // Rig the wash line between brackets on the shed and the tower.
      for(const x of [-5.29,-3.657]){
        box(x,2.428,.054,.071,1.403,.089,timber);
        beam([x,1.832,-.548],[x,2.729,.054],.043,oak);
      }
      beam([-5.29,2.981,.054],[-3.657,2.981,.054],.021,iron);
      for(let i=0;i<3;i++){
        const x=-4.995+i*.514,y=i===1?2.196:2.331,joint=[2,x,2.978,.067];
        stripe(x,(y+2.978)/2,.067,.434,2.978-y,i===1?green:enamel,joint);
        stripe(x,y+.074,.077,.434,.058,i===1?enamel:brick,joint);
        for(const k of [-1,1])box(x+k*.15,2.968,.091,.047,.138,.055,oak);
      }
      taskLight(2.633,2.433,1.095);
      shade(-1,.6,4.02,2.96);
      shade(2.64,1,1.82,1.29);
      return {angle:-.18,water:0};
    }
    const model=[depot,ferry,intake,cistern][sites.indexOf(place)]();
    if(!model.water){
      for(const side of [-1,1])for(let i=0;i<6;i++)leaves((4.82+rand())*side,.01,3+i*.49,.45+rand()*.3);
    }
    return model;
  }
  window.VacancyFieldModels={sites,build};
})();
