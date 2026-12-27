// A travelling shot along Route 54. West is always home. Everything is
// built once in world metres, including the near verge for camera parallax.
(() => {
  'use strict';
  // County leads and Night Line episodes use the same approaches to a given
  // site. Letter the sign with the destination, never a quest or crew name.
  const roads=new Map([
    ['Vale’s department store','market','VALE’S'],['East Terminal','depot','TERMINAL'],
    ['Little Diamond ballpark','diamond','BALLPARK'],['Brickworks and cooling sheds','works','BRICKWORKS'],
    ['Houses moored in the flooded cut','ferry','THE CUT'],['Drive-in projection booths','cinema','DRIVE-IN'],
    ['High gravel shelf above the ferry','ferry','FERRY'],['Courthouse roofs','county','COURT'],
    ['Old mill culverts','pumps','MILL'],['Old bottleworks','works','BOTTLEWORKS'],
    ['Flooded dye works','pumps','DYE WORKS'],['Cider orchard behind the ballpark','diamond','ORCHARD'],
    ['Beached survey vessel','ferry','VESSEL'],['East rail sheds','depot','RAIL SHEDS'],
    ['Island customs house','ferry','CUSTOMS'],['County toll plaza','county','TOLL PLAZA'],
    ['County grain exchange','silo','GRAIN'],['Municipal lighting depot','depot','LIGHTING'],
    ['Ferry landing and high-bank houses','ferry','FERRY'],['Covered produce market','market','MARKET'],
    ['School gym and hillside clinic','clinic','CLINIC'],['County records annex','county','RECORDS'],
    ['Grand Pavilion cinema','cinema','PAVILION'],['Canal tow yard','pumps','TOW YARD'],
    ['Exchange building','county','EXCHANGE'],['Municipal cold store','depot','COLD STORE'],
    ['Old lakeside hotel','hotel','HOTEL'],
    ['County depot','depot','DEPOT'],['Pumping station','pumps','PUMPS'],
    ['Ferry landing','ferry','FERRY']
  ].map(([site,field,label])=>[site,{field,label}]));

  function build(place, kit, snapshot){
    const {box,beam,tube,quad,glow,sign,shade,rand,lights}=kit;
    const {missionId='',site}=snapshot.journey;
    const cream=0xffdf9e, gold=0xf6b244, rust=0xb9462f, teal=0x24736e, glass=0xffbe58;
    const iron=0x203c43, slate=0x54747a, dark=0x182c30, oak=0x9d643d, wood=0x573524;
    const sides=[-1,1];
    const {field,label}=roads.get(site)||(missionId.startsWith('line-')?
      {field:'radio',label:'NIGHT LINE'}:{field:'county',label:'COUNTY'});
    const wet=field==='ferry'||field==='pumps';
    function front(x,y,z,w,h,c,lit=false,joint){
      const a=x-w/2,b=x+w/2;
      quad([a,y-h/2,z],[b,y-h/2,z],[b,y+h/2,z],[a,y+h/2,z],c,lit?1:0,joint);
    }
    function ground(x,y,z,w,d,c,joint){
      const a=x-w/2,b=x+w/2;
      quad([a,y,z+d/2],[b,y,z+d/2],[b,y,z-d/2],[a,y,z-d/2],c,0,joint);
    }
    function smoke(x,y,z){
      for(let i=0;i<7;i++)glow(x,y,z,.35+i*.04,[i/7,.7,.5],[5,i/7,i,0],5);
    }
    function bulb(x,y,z,r,joint){
      box(x,y,z,.11,.149,.11,0xffdf91,1,joint);
      glow(x,y,z+.095,r,0xff8528,joint);
      glow(x,y,z+.096,r*.33,0xffc155,joint);
    }
    function windowBox(x,y,z,w,h,on=true){
      front(x,y,z,w+.096,h+.08,iron);
      front(x,y,z+.01,w,h,on?glass:slate,on);
      front(x,y+.095,z+.017,w,.045,wood);
      front(x,y,z+.021,.044,h,wood);
      if(on)glow(x,y,z+.046,w,0xf76716,undefined,6);
    }
    // Broad silhouettes give way to brighter, individual boughs at the
    // edge of the trees. The notch above the water keeps a piece of sky.
    function pine(x,z,h){
      const hue=rand()<.5?[0x143636,0x265049,0x346050]:[0x18393e,0x275155,0x426960];
      box(x,h*.18,z,h*.049,h*.36,h*.049,wood);
      for(let j=0;j<3;j++){
        const a=h*(.116+.222*j),w=h*(.284-.063*j),peak=[x,a+h*.469,z];
        const tip=i=>[x+w*Math.sin(x+i*1.0472+j),a+i%2*h*.084,z+w*Math.cos(x+i*1.0472+j)];
        for(let i=0;i<6;i++)quad(tip(i),tip(i+1),peak,peak,hue[j]);
      }
    }
    for(let i=-10;i<=10;i++){
      const x=i*3.75,z=-19-rand()*5,h=3+rand()*4.7+Math.min(5,Math.abs(x)*.42);
      const peak=[x-1,h,z],c=i%2?0x355963:0x425854;
      const base=t=>[x+8*Math.sin(t),-.1,z+6*Math.cos(t)];
      for(let k=0;k<7;k++)quad(base(k*.898),base((k+1)*.898),peak,peak,c);
    }
    for(let i=-19;i<=19;i++)pine(i*1.26+rand()*.65,-16+rand()*3.2,3.4+rand()*4.2);
    for(const k of sides)for(let i=0;i<8;i++)pine(k*(10.8+i*.96),-7+rand()*4,2+rand()*4.1);

    function lodge(x,z,width,h,c,roof){
      box(x,h/2,z-1.24,width,h,2.48,c);
      shade(x,z,width*.79,2.5,.91);
      for(const side of sides){
        const l=x-width*.5-.246,r=x+width*.5+.246;
        const edge=z-1.24+side*1.57;
        quad([l,h,edge],[r,h,edge],[r,h+.752,z-1.24],[l,h+.752,z-1.24],roof,0,undefined,undefined,[0,1,.48*side]);
        quad([x+side*width*.5,h,z],[x+side*width*.5,h,z-2.48],[x+side*width*.5,h+.7,z-1.24],
          [x+side*width*.5,h+.7,z-1.24],wood);
      }
      box(x,h,z+.309,width+.51,.164,.144,wood);
      front(x,h+.072,z+.39,width+.51,.077,cream);
      for(let j=-5;j<=5;j++){
        const u=x+j*(width+.28)/10;
        beam([u,h+.025,z+.33],[u,h+.781,z-1.24],.024,slate);
      }
    }
    function guestWing(){
      lodge(-6.53,-5.303,7.21,2.196,0xb4794d,teal);
      for(let j=0;j<3;j++){
        const x=-9.84+2.341*j;
        front(x+.482,.964,-5.273,.82,1.877,j===1?rust:teal);
        windowBox(x+.482,1.396,-5.247,.36,.47,!snapshot.displaced);
        windowBox(x+1.588,1.212,-5.264,1.029,.818,!snapshot.displaced);
        box(x,1.072,-4.98,.087,2.146,.087,wood);
        if(!snapshot.displaced)bulb(x+.366,1.983,-4.927,.813);
      }
      box(-6.55,.099,-4.973,7.65,.198,.94,oak);
      box(-4.175,2.976,-6.968,.42,1.196,.397,iron);
      if(!snapshot.displaced)smoke(-4.175,3.59,-6.968);
      const lit=snapshot.restored&&!snapshot.displaced;
      for(const k of sides){
        box(-6.26+k*1.11,2.714,-5.167,.092,1.33,.103,iron);
        for(let i=0;i<2;i++){
          const x=-6.26+k*1.651;
          quad([x,3.195+i*.189,-4.928],[x+k*(.45+i*.28),3.301+i*.189,-4.928],
            [x+k*(.45+i*.28),3.462+i*.189,-4.928],[x,3.351+i*.189,-4.928],gold);
        }
      }
      sign(-6.26,3.365,-4.943,3.28,1.061,'MOTEL',lit?0x641f16:0xd0a360,lit?0xff9451:0x67291d,lit);
    }
    guestWing();

    if(wet){
      ground(9.2,.042,-8.16,21,11.49,0x246579);
      for(let i=0;i<99;i++){
        const x=-1+rand()*17,z=-2.75-rand()*8.65;
        ground(x,.083,z,.127+rand()*.815,.031,i%3?0x62a5ab:0xc0cbad,[6,x,0,z]);
      }
    }else{
      ground(8,.036,-8.3,22,10.6,0x574f39);
      for(let i=0;i<4;i++)pine(-2.424+i*.779,-4.96-rand()*1.71,1.4+rand()*2.8);
    }
    function landing(){
      lodge(8.558,-8.33,3.64,2.735,teal,rust);
      windowBox(8.58,1.752,-8.293,1.922,.868);
      box(6.42,1.059,-7.277,8.969,.183,1.244,oak);
      for(let j=0;j<6;j++){
        const x=2.268+j*1.588;
        box(x,.853,-6.717,.168,1.706,.167,wood);
        front(x,1.548,-6.627,.161,.152,cream);
      }
      for(const x of [2.268,10.208])box(x,2.293,-6.717,.084,2.583,.084,wood);
      const wire=i=>[2.269+i*.794,2.896+(i-5)**2*.0265,-6.718];
      for(let i=0;i<10;i++){
        beam(wire(i),wire(i+1),.019,iron);
        bulb(...wire(i),.612);
      }
      const hull=[8,0,.264,-4.971];
      const deck=(x,y,w,h,c,lit=false)=>box(x,y,-4.971,w,h,1.262,c,lit?1:0,hull);
      deck(5.93,.482,4.615,.707,iron);
      deck(5.93,.638,4.643,.133,rust);
      deck(5.93,.878,4.718,.11,cream);
      quad([3.618,.878,-4.34],[2.778,1.022,-4.926],[3.207,.136,-4.95],[3.618,.136,-4.34],iron,0,hull);
      beam([2.78,1.042,-4.926],[3.625,.872,-4.339],.066,cream,hull);
      deck(4.995,1.454,1.967,1.054,teal);
      deck(4.995,2.004,2.229,.156,rust);
      for(let i=0;i<3;i++)front(4.367+i*.637,1.593,-4.313,.491,.447,glass,true,hull);
      for(let i=0;i<3;i++)box(6.469+i*.625,1.226,-4.945,.591,.598,.838,i%2?oak:gold,0,hull);
      box(5.471,2.612,-4.986,.068,1.292,.068,wood,0,hull);
      bulb(5.471,3.278,-4.986,.858,hull);
      box(4.58,2.245,-4.842,.239,.366,.258,iron,0,hull);
    }
    function intake(){
      box(6,1.676,-7.241,8.44,3.352,2.659,slate);
      for(let i=-5;i<=5;i++)box(6+i*.282,1.565,-5.86,.113,3.12,.294,dark);
      box(6,3.456,-6.963,8.672,.286,2.918,iron);
      sign(6,3.419,-5.379,3.752,.771,label==='PUMPS'?'INTAKE':label,gold,iron);
      for(const k of sides){
        const x=6+k*2.977;
        tube([x,3.5,-6.333],[x,5.302,-6.333],.658,.567,teal,10);
        for(const y of [3.932,5.127])tube([x,y,-6.333],[x,y+.083,-6.333],.704,.704,gold,10);
        box(x,5.405,-6.333,.206,.206,.206,0xff5141,1);
        glow(x,5.492,-6.271,.951,0xff3821);
        box(x,1.647,-5.986,2.34,3.29,1.178,0x89877c);
        tube([x,1.042,-5.47],[x,1.042,-3.629],.806,.829,slate,12);
        tube([x,1.042,-3.715],[x,1.042,-3.561],.944,.944,gold,12);
        tube([x,1.042,-3.577],[x,1.042,-3.521],.749,.733,dark,12);
        for(let i=-2;i<=2;i++)box(x+i*.273,1.029,-3.487,.077,1.297,.08,iron);
        bulb(6+k*1.564,2.714,-5.54,1.35);
      }
      box(6,.862,-4.799,3.781,.195,.992,oak);
      box(6,1.447,-4.281,3.781,.075,.075,gold);
      for(let i=-2;i<=2;i++)box(6+i*.883,1.205,-4.281,.084,.593,.084,gold);
      tube([6,1.734,-4.715],[6,1.734,-4.14],.546,.546,rust,12);
      tube([6,1.734,-4.143],[6,1.734,-4.122],.413,.413,iron,12);
      for(const k of sides)beam([6-.466,1.734+k*.258,-4.089],[6+.466,1.734-k*.258,-4.089],.047,rust);
    }
    function silo(){
      lodge(6.033,-7.41,8.27,2.504,oak,teal);
      windowBox(8.168,1.393,-7.38,1.293,.851);
      tube([4.744,0,-5.717],[4.744,3.182,-5.717],1.356,1.356,slate,18);
      for(let i=0;i<4;i++)tube([4.744,.481+i*.834,-5.717],[4.744,.548+i*.834,-5.717],1.421,1.421,iron,18);
      tube([4.744,3.182,-5.717],[4.744,3.851,-5.717],1.472,.127,iron,18);
      sign(4.744,1.774,-4.26,1.931,.731,label,cream,teal);
      bulb(4.744,2.426,-4.238,1.286);
      const axle=[1,8,4.087,-4.891];
      for(const k of sides)beam([8+k*.67,0,-5.167],[8,4.191,-5.167],.101,wood);
      for(let i=0;i<12;i++){
        const a=i*Math.PI/6;
        const tip=(r,t)=>[8+r*Math.sin(t),4.087+r*Math.cos(t),-4.891];
        quad(tip(.325,a),tip(1.312,a),tip(1.269,a+.276),tip(.325,a+.202),i%3?cream:rust,0,axle,undefined,[0,0,1]);
        beam(tip(0,a),tip(.421,a),.036,iron,axle);
      }
      tube([8,4.087,-5.253],[8,4.087,-4.769],.216,.167,rust,10);
    }
    function depot(){
      lodge(6.058,-7.178,8.227,3.456,rust,iron);
      windowBox(3.676,1.699,-7.142,1.887,1.153);
      front(7.317,1.441,-7.131,4.739,2.867,dark);
      for(let j=0;j<6;j++)front(7.317,2.734-j*.149,-7.1,4.731,.113,slate);
      sign(6.039,3.49,-6.715,3.741,.963,label,iron,cream);
      for(const x of [2.901,9.51]){
        box(x,2.041,-4.929,.231,4.082,.224,gold);
        for(let i=0;i<5;i++)front(x,.404+i*.261,-4.812,.228,.114,iron);
      }
      box(6.201,4.032,-4.929,7.208,.233,.32,gold);
      box(7.809,3.842,-4.929,.781,.609,.407,rust);
      const hoist=[3,7.809,3.788,-4.929];
      for(const k of sides)beam([7.809+k*.11,3.756,-4.929],[7.809+k*.11,1.897,-4.929],.03,iron,hoist);
      box(7.809,1.958,-4.929,.621,.214,.387,gold,0,hoist);
      box(7.809,1.796,-4.929,.718,.156,.448,iron,0,hoist);
      for(let i=0;i<5;i++)kit.crate(3.912+i%3*.826,-4.636,Math.floor(i/3)*.65);
      bulb(8.833,2.907,-6.982,1.26);
    }
    function crossroads(){
      const radio=field==='radio',clinic=field==='clinic',works=field==='works';
      const color=field==='market'||field==='cinema'?rust:works?slate:teal;
      lodge(6.126,-6.194,6.21,2.659,clinic?cream:oak,color);
      for(const k of sides)windowBox(6.126+k*1.851,1.534,-6.127,1.587,1.071);
      front(6.126,1.067,-6.105,1.19,2.134,rust);
      windowBox(6.126,1.534,-6.08,.739,.682);
      if(works){
        for(const x of [4.375,5.358]){
          tube([x,2.86,-7.132],[x,5.124,-7.132],.322,.207,rust,8);
          for(const y of [4.216,4.792])tube([x,y,-7.132],[x,y+.156,-7.132],.27,.259,cream,8);
        }
        front(5.624,1.027,-6.021,3.825,2.054,iron);
        for(let i=0;i<8;i++)front(5.624,1.965-.233*i,-5.976,3.815,.181,slate);
      }
      if(clinic){
        front(6.126,3.056,-5.682,1.626,1.626,cream);
        front(6.126,3.056,-5.653,1.269,.467,rust);
        front(6.126,3.056,-5.631,.467,1.269,rust);
      }else if(radio||field==='county'){
        for(const k of sides)beam([4.718+k*.589,2.66,-6.58],[4.718,5.983,-6.58],.055,iron);
        for(let j=0;j<6;j++)beam([4.718-(.528-.079*j),3.17+j*.41,-6.58],[4.718+(.464-.079*j),3.551+j*.41,-6.58],.033,cream);
        box(4.718,6.12,-6.58,.125,.665,.125,iron);
        box(4.718,6.48,-6.58,.138,.174,.138,0xff5544,1);
        glow(4.718,6.48,-6.45,.945,0xff3b12);
        if(radio){
          for(const k of sides)beam([7.357,3.098,-6.866],[7.357+k*.566,3.847,-6.866],.062,iron);
          tube([7.357,3.646,-6.723],[7.739,4.251,-6.235],.137,.78,cream,12);
        }
      }else sign(6.1,2.823,-5.723,3.639,.887,label,color,cream);
      if(field==='market'){
        for(let j=0;j<13;j++)box(3.339+j*.464,2.222,-5.72,.466,.17,.975,j%2?rust:cream);
        for(const k of sides){
          const x=6.126+k*1.797;
          box(x,1.133,-5.284,.105,2.266,.101,wood);
          box(x,.359,-4.826,2.297,.716,.889,oak);
          for(let i=0;i<3;i++)box(x-.716+i*.716,.818,-4.826,.662,.211,.799,i===0?rust:i===1?gold:0x658550);
        }
      }else if(field==='diamond'){
        for(const k of sides){
          const x=6.126+k*3.795;
          box(x,1.982,-4.663,.121,3.964,.119,iron);
          box(x,3.831,-4.667,1.247,.649,.227,slate);
          for(let i=0;i<6;i++)bulb(x+(i%3-1)*.401,3.676+Math.floor(i/3)*.32,-4.495,.59);
        }
        for(let i=0;i<4;i++)box(6.126,.158+i*.256,-3.467-i*.496,6.303,.144,.446,i%2?iron:oak);
      }else if(field==='cinema'){
        box(6.1,2.153,-5.529,5.372,.234,1.529,rust);
        for(let j=-7;j<=7;j++)bulb(6.1+j*.356,2.131,-4.698,.477);
        for(const k of sides)for(let j=0;j<4;j++)box(6.1+k*(1.911+j*.274),2.769,-5.854,.209,.54,1.043,gold);
      }
      bulb(6.841,2.094,-6.059,1.224);
    }
    ({ferry:landing,pumps:intake,silo,depot}[field]||crossroads)();

    // Guide signs point the same way on departure and return. Neither the
    // projection nor the random stream depends on which way the crew walks.
    for(const k of sides){
      box(k*.349,1.391,-2.577,.093,2.782,.093,wood);
      const y=k===1?2.374:1.735;
      sign(k*.149,y,-2.414,1.938,.544,k===1?label:'MOTEL',k===1?teal:rust,cream);
      const x=k*1.143;
      quad([x,y-.298,-2.41],[x+k*.341,y,-2.41],[x,y+.298,-2.41],[x,y+.298,-2.41],cream);
    }
    box(0,2.791,-2.532,1.329,.081,.248,wood);
    bulb(0,2.773,-2.352,.973);
    lights.push(0,1.83,-1.347);
    // Swaying power lines and pendant work lights above the shoulders.
    for(const x of [-10.33,-3.535,3.535,10.33]){
      box(x,2.017,-2.11,.146,4.034,.146,wood);
      box(x,3.667,-2.11,.183,.108,1.321,oak);
      for(const k of sides)box(x,3.784,-2.11+k*.538,.116,.203,.118,cream);
      for(let j=0;j<4;j++)front(x,.517+j*.262,-2.031,.14,.147,gold);
      if(Math.abs(x)>4)continue;
      beam([x,2.262,-2.11],[x,3.256,-1.219],.042,wood);
      box(x,3.286,-1.516,.116,.105,1.382,oak);
      kit.lamp(x,2.706,-.928,true);
      shade(x,-2.11,.655,.431);
    }
    for(const k of sides)for(let i=0;i<36;i++){
      const point=t=>[-10.33+t*20.66/36,3.875-.554*Math.sin(t*Math.PI/12)**2,-2.11+k*.538];
      const a=point(i),b=point(i+1);
      quad(a,b,[b[0],b[1]+.029,b[2]],[a[0],a[1]+.029,a[2]],dark);
    }
    // Breaks in the white lines lead to both drives. The asphalt itself
    // stays uncovered so the moving cast and sky reflect in the rain.
    for(const k of sides){
      const z=k*1.618;
      for(let i=-26;i<=26;i++){
        const x=i*.594;
        if(k>0||Math.abs(Math.abs(x)-6)>1.231)ground(x,.013,z,.584,.061,0xbcb094);
        for(let j=0;j<3;j++)ground(x+rand()*.49,.017,k*(1.684+rand()*.149),.086+rand()*.166,.046,j?0x635d4f:0x8d846c);
      }
      for(let j=-12;j<=12;j++){
        const x=j*1.38;
        ground(x,.012,k*.052,.721,.054,0xcf9541);
      }
      for(let j=-19;j<=19;j++){
        const x=j*.718+rand()*.26,v=k*(1.983+rand()*.274);
        if(k<0&&Math.abs(Math.abs(x)-6)<1.311)continue;
        const h=k>0?.11+.12*rand():.3+.464*rand();
        shade(x,v,.731,.39,.746);
        for(let i=0;i<9;i++){
          const u=x+(rand()-.5)*.31,s=v+(rand()-.5)*.12;
          const top=[u+(rand()-.5)*h*1.6,h*(.346+rand()*.684),s+(rand()-.5)*h];
          quad([u-.068,0,s],[u+.068,0,s],top,top,[0x455634,0x788649,0xb89c58][i%3],0,[4,u,0,s]);
        }
      }
    }
    for(let j=0;j<6;j++){
      const x=-1.937+.754*j;
      box(x,.409,-2.859,.136,.818,.14,wood);
      front(x,.687,-2.784,.112,.068,cream);
    }
    box(-.048,.462,-2.876,4.211,.148,.11,oak);
    return {angle:0,water:0};
  }
  window.VacancyJourneyRoad={build};
})();
