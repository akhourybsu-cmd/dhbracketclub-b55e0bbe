// Bellwether's back rooms. All four sets use the street mesh, lamp budget,
// animation clock and sign atlas. Their props never advance the colony.
(() => {
  'use strict';
  const iron=0x25363a, ink=0x14262b, oak=0x9a5535, walnut=0x583426, cedar=0xc47b42;
  const brass=0xd89942, gold=0xffca63, ivory=0xffdfab, enamel=0x468d83, ruby=0xc7432b;
  const tau=Math.PI*2;
  function build(place,kit,snapshot) {
    const {box,quad,tube,beam,glow,sign,leaves,rand,lights,still,night,amber}=kit;
    const {dispatches=0,roster=0,unread=0,occupied=false}=snapshot;
    const bunks=place==='Bunkhouse', counter=place==='Front desk', files=place==='Records room';

    function disc(x,y,z,r,tint,flat=0) {
      tube([x,y,z],[x,y,z+.035],r,r,tint,12,flat);
    }
    function rim(x,y,z,w,h,size,tint) {
      for(const side of [-1,1]){
        box(x+side*w/2,y,z,size,h+size,size,tint);
        box(x,y+side*h/2,z,w,size,size,tint);
      }
    }
    // Inset panes with a distant shore. Different depths give the treeline
    // parallax behind the window frame when the camera turns.
    function windowBay(x){
      const sky=night===1?0x446484:amber?0xef9863:0xf4dcb2;
      box(x,2.24,-1.33,2.54,2.95,.07,sky,1);
      const central=Math.abs(x)<5;
      if(central){
        disc(x-.36,2.84,-1.27,.298,night===1?0xdaedf2:0xfff6ba,1);
        glow(x-.36,2.84,-1.21,1.03,night===1?0x609bce:0xffc675,still,6);
      }
      for(let j=0;j<2;j++){
        const z=-1.21+j*.07;
        const crest=i=>2.14+Math.sin(i*.92+j*2.5+x)*.231-j*.14+(central?0:.34);
        for(let i=-4;i<4;i++){
          const a=x+i*.31;
          quad([a,1,z],[a+.31,1,z],[a+.31,crest(i+1),z],[a,crest(i),z],j?0x426a6d:0x78958a);
        }
      }
      for(let i=0;i<9;i++){
        const a=x-1.06+i*.26, h=.647+rand()*.68+(central?0:.37), z=-1+i*.005;
        for(let j=0;j<3;j++){
          const y=1.17+j*h*.22, apex=[a,y+h*.602,z], w=.208-j*.042;
          quad([a-w,y,z],[a+w,y,z],apex,apex,i%2?0x143e42:0x25504e,0,still,undefined,[0,0,1]);
        }
      }
      box(x,1.05,-.88,2.54,.62,.06,0x307277);
      rim(x,2.25,-.79,2.54,2.95,.17,walnut);
      for(let j=-1;j<2;j++)box(x+j*.65,2.22,-.78,.048,2.84,.063,oak);
      box(x,2.12,-.78,2.5,.074,.09,oak);
      for(let i=0;i<(central?4:8);i++)box(x,3.57-i*.132,-.67,2.58,.083,.16,cedar);
      for(const s of [-1,1]){
        box(x+1.25*s,2.13,-.65,.2,2.82,.2,0x82382c);
        box(x+1.12*s,2.13,-.56,.13,2.8,.13,ruby);
        box(x+s*1.18,1.68,-.51,.36,.109,.11,brass);
      }
      box(x,.78,-.64,2.95,.12,.52,cedar);
      tube([x+.75,.85,-.51],[x+.75,1.16,-.51],.14,.2,0xc14f30);
      leaves(x+.75,1.16,-.51,.29);
    }
    function fan(x,y,z){
      const axle=[1,x,y,z+.08];
      disc(x,y,z,.51,iron);
      disc(x,y,z+.05,.45,ink);
      for(let i=0;i<4;i++){
        const a=i*tau/4;
        tube([x,y,z+.1],[x+.34*Math.cos(a),y+.34*Math.sin(a),z+.1],.048,.107,0x749b86,5,0,axle);
      }
      disc(x,y,z+.18,.11,brass);
      for(const i of [-1,1])box(x,y+i*.19,z+.24,.89,.025,.028,iron);
    }
    function shelf(x,y,z,w){
      box(x,y,z,w,.1,.55,oak);
      box(x,y,z+.27,w,.08,.04,cedar);
      for(const s of [-1,1])box(x+s*(w/2-.13),y-.153,z,.092,.25,.36,walnut);
    }
    function binders(x,y,z,n){
      for(let i=0;i<n;i++){
        const a=x+i*.185,h=.39+rand()*.19;
        box(a,y+h/2,z,.174,h,.34,[ruby,brass,0x40586d,enamel,walnut][i%5]);
        box(a,y+h*.7,z+.177,.12,.069,.015,ivory);
      }
    }
    function parcel(x,y,z,w){
      box(x,y+.213,z,w,.41,.412,0xbf8446);
      box(x,y+.396,z,w+.029,.07,.449,cedar);
      box(x,y+.19,z+.221,w*.37,.11,.028,ivory);
      for(const s of [-1,1])box(x+s*w*.34,y+.213,z+.217,.026,.411,.02,walnut);
    }
    // Charred posts, pine wainscot and broad planks framed above and below.
    box(0,2.68,-1.52,29,5.4,.2,bunks?0x416366:files?0x385253:0x28706a);
    box(0,5.12,4,29,.2,14,walnut);
    box(0,.023,4,29,.046,14,0x3a2520);
    for(let i=0;i<19;i++){
      const z=-1.1+i*.61;
      box(0,.05,z,28,.045,.596,[0x8b4e31,0x85462c,0x8f5135][i%3]);
    }
    for(const side of [-1,1]){
      box(side*12,2.55,4,.21,5.1,12,0x264746);
      for(let n=0;n<5;n++){
        const x=side*(2.37+n*2.96);
        box(x,2.48,-1.19,.22,5,.42,walnut);
        box(x,2.78,-.99,.245,.115,.067,brass);
        box(x,4.85,3.8,.23,.33,10.1,walnut);
      }
      for(const z of [-.51,3.5]){
        const x=side*5.46;
        box(x,2.42,z,.33,4.83,.33,walnut);
        beam([x,3.62,z],[x-side*1.24,4.74,z],.115,oak);
        box(x,1.31,z,.376,.21,.37,iron);
      }
      windowBay(side*7.6);
      box(side*10.25,2.01,-1.21,1.82,4,.32,walnut);
      box(side*10.25,1.91,-.97,1.56,3.83,.15,enamel);
      disc(side*10.76,1.87,-.89,.082,gold);
    }
    for(let j=0;j<8;j++)box(0,.14+j*.136,-1.294,25,.124,.225,j%2?oak:0x8a5032);
    box(0,1.23,-1.19,25,.12,.24,cedar);
    box(0,4.19,-1.19,25,.38,.41,walnut);
    box(0,3.984,-1.15,25,.051,.35,cedar);
    for(let j=0;j<3;j++)box(0,4.61,j*3.9-.48,25,.29,.24,oak);
    for(const side of [-1,1]){
      const x=side*4.64;
      beam([x,4.6,1.3],[x,3.8,1.3],.019,iron);
      tube([x,3.25,1.3],[x,3.5,1.3],.24,.068,iron,9);
      tube([x,3.11,1.3],[x,3.25,1.3],.063,.12,0xffe4ab,9,1);
      glow(x,3.17,1.3,1.15,0xff9138);
    }
    // Bias the four real lights toward what the player can read at night.
    lights.push(bunks?-2.36:-.58,1.92,1.12,bunks?2.44:counter?-.921:1.41,2.59,.02);
    // A suspended enamel fixture. Its stem swings around the same joint as the shade.
    function pendant(x,y,z){
      const joint=[3,x,y+.82,z];
      beam([x,5,z],[x,y+.82,z],.022,ink);
      beam([x,y+.82,z],[x,y,z],.029,brass,joint);
      tube([x,y,z],[x,y+.31,z],.49,.086,enamel,12,0,joint);
      tube([x,y-.055,z],[x,y,z],.492,.49,brass,12,0,joint);
      tube([x,y-.131,z],[x,y-.046,z],.132,.38,0xffec9d,12,1,joint);
      glow(x,y-.11,z,.99,0xffa441,joint);
      lights.push(x,y-.4,z);
    }
    function mug(x,y,z){
      tube([x,y,z],[x,y+.295,z],.113,.141,ivory,10);
      tube([x,y+.274,z],[x,y+.31,z],.148,.148,iron,10);
      for(const s of [0,1])beam([x,y+.06+s*.168,z],[x+.219,y+.06+s*.168,z],.024,ivory);
      beam([x+.219,y+.06,z],[x+.219,y+.228,z],.024,ivory);
      if(occupied)for(let i=0;i<4;i++)glow(x,y+.28,z,.128,[i/4,.61,.56],[5,i/4,i,0],5);
    }
    function desk(x,y,z,width){
      box(x,y/2,z,width-.22,y,1.12,walnut);
      const w=(width-.34)/3;
      for(let i=-1;i<=1;i++){
        const a=x+i*w;
        box(a,y*.51,z+.58,w-.09,y*.76,.07,enamel);
        rim(a,y*.51,z+.65,w-.21,y*.6,.056,0x21403a);
      }
      box(x,y-.124,z,width-.095,.114,1.43,brass);
      box(x,y-.053,z,width,.106,1.55,oak);
      box(x,y-.019,z,width+.06,.04,1.6,cedar);
    }
    // Reading light, weighted foot, bent brass arm and a green glass shade.
    function banker(x,y,z){
      tube([x,y,z],[x,y+.082,z],.294,.249,iron,12);
      tube([x,y+.08,z],[x,y+.165,z],.171,.085,brass,10);
      beam([x,y+.16,z],[x,y+.99,z],.046,brass);
      beam([x,y+.982,z],[x-.31,y+1.092,z+.14],.044,gold);
      tube([x-.79,y+1.088,z+.14],[x+.16,y+1.088,z+.14],.202,.202,0x178973,9);
      box(x-.311,y+.983,z+.141,1.015,.111,.428,enamel);
      box(x-.311,y+.908,z+.142,.98,.042,.407,0xffea9e,1);
      beam([x+.08,y+.94,z+.25],[x+.08,y+.65,z+.25],.012,brass);
      glow(x-.3,y+.825,z+.33,.75,0xfca147);
      lights.push(x-.32,y+.64,z+.15);
    }
    function ledger(x,y,z){
      for(const s of [-1,1]){
        const outer=x+s*.617;
        box(x+s*.329,y+.05,z,.651,.087,.87,0x7c3026);
        box(x+s*.299,y+.126,z,.57,.094,.79,ivory);
        quad([x,y+.223,z+.39],[outer,y+.17,z+.39],[outer,y+.17,z-.39],[x,y+.223,z-.39],ivory,0,still,undefined,[0,1,0]);
        for(let j=0;j<5;j++)beam([x+s*.09,y+.23,z-.25+j*.104],[x+s*(.34+rand()*.215),y+.197,z-.25+j*.104],.012,walnut);
      }
      box(x+.062,y+.22,z+.316,.052,.02,.31,ruby);
    }
    function satchel(x,y,z,color){
      box(x,y+.368,z,.754,.734,.48,color);
      box(x,y+.317,z+.29,.671,.488,.185,oak);
      box(x,y+.47,z+.31,.704,.168,.218,cedar);
      tube([x-.498,y+.74,z],[x+.498,y+.74,z],.163,.163,color,9);
      for(const s of [-1,1]){
        const a=x+s*.223;
        box(a,y+.407,z+.418,.068,.396,.041,walnut);
        box(a,y+.31,z+.445,.095,.085,.027,brass);
        tube([a-.043,y+.74,z],[a+.043,y+.74,z],.177,.177,walnut,9);
      }
    }
    if(bunks){
      windowBay(.26);
      // Twin bunks, impromptu curtains, copper ladder and folded blankets.
      for(const side of [-1,1]){
        const x=side*3.21;
        for(const k of [-1,1])for(const z of [-.62,1.32]){
          const a=x+k*1.72;
          box(a,1.8,z,.126,3.485,.126,iron);
          box(a,3.48,z,.165,.148,.159,brass);
        }
        for(const y of [.56,2.09]){
          box(x,y, .35,3.55,.221,2.05,oak);
          box(x,y+.22,.35,3.31,.246,1.89,ivory);
          box(x+side*1.078,y+.446,.39,.746,.218,1.29,0xffe6ba);
          const blanket=x-side*.495;
          box(blanket,y+.362,.428,2.22,.085,1.986,side===1?0x517485:ruby);
          box(blanket,y+.205,1.408,2.22,.414,.071,side===1?0x517485:ruby);
          for(const k of [0,.18])box(blanket+side*(.96-k),y+.213,1.46,.064,.406,.035,ivory);
          for(const k of [0,.25])beam([x+side*1.66,y+.457+k,1.33],[x-side*.637,y+.457+k,1.33],.054,iron);
        }
        const ladder=x-side*1.175;
        for(const k of [-1,1])beam([ladder+k*.322,.08,1.76],[ladder+k*.322,3,1.43],.049,brass);
        for(let i=0;i<7;i++)beam([ladder-.322,.38+i*.402,1.729-i*.045],[ladder+.322,.38+i*.402,1.729-i*.045],.039,cedar);
        for(let i=0;i<3;i++){
          const a=side*(6.18+.95*i);
          box(a,1.6,2.88,.929,3.08,1.14,0x34504a);
          box(a,1.61,3.484,.83,2.932,.092,enamel);
          for(let j=0;j<3;j++)box(a,2.77-.086*j,3.554,.481,.042,.039,ink);
          box(a-.275,1.51,3.591,.07,.31,.107,iron);
        }
      }
      box(.022,.091,2.13,2.46,.02,4.1,0x963929);
      for(const s of [-1,1])box(s*1.06,.104,2.13,.061,.016,4.1,brass);
      desk(0,.828,.034,1.97);
      mug(-.53,.837,.32);
      banker(.54,.837,.06);
      pendant(-1.08,3.58,1.54);
      for(let i=0;i<Math.min(roster,4);i++)satchel((i%2?1:-1)*(1.881+Math.floor(i/2)*.934),.084,2.88,[0xc28929,enamel,ruby,0x435e72][i]);
      sign(0,.46,.73,1.39,.293,'BUNKHOUSE',iron,ivory);
      return {angle:0,water:0};
    }

    windowBay(counter?-3.91:3.91);
    const sx=counter?3.938:-3.938;
    fan(sx,3.3,-.921);
    for(let i=0;i<3;i++){
      const y=.933+i*.67;
      shelf(sx,y,-.492,2.17);
      if(i%2===1){binders(sx-.9,y+.065,-.493,5);parcel(sx+.512,y+.065,-.48,.718);}
      else for(const s of [-1,1])parcel(sx+s*.484,y+.065,-.48,.91);
    }
    for(const side of [-1,1]){
      const x=side*6.79;
      desk(x,1.014,2.612,2.11);
      parcel(x-.271,1.015,2.47,.945);
      parcel(x-.271,1.46,2.47,.676);
      binders(x+.376,1.02,2.499,3);
    }
    const top=counter?1.24:1.052;
    desk(0,top,1.788,counter?7.271:6.884);
    banker(2.534,top,1.898);
    mug(-2.476,top,2.04);
    pendant(counter?1.717:-1.943,3.455,.83);

    if(counter) {
      // Keys and red numbered tags suspended from individual brass hooks.
      box(-.858,2.404,-.856,2.904,2.542,.307,walnut);
      rim(-.858,2.404,-.63,2.86,2.478,.083,brass);
      sign(-.871,3.426,-.54,2.631,.362,'ROOM KEYS',ink,ivory);
      for(let i=0;i<3;i++){
        shelf(-.851,1.422+i*.58,-.604,2.649);
        for(let j=0;j<6;j++){
          const x=-1.917+j*.418,y=1.935+i*.58;
          disc(x,y,-.552,.058,brass);
          // Show vacant hooks for assigned rooms without displaying personal data.
          if(i*6+j<Math.min(12,roster))continue;
          beam([x,y,-.5],[x-.04,y-.266,-.47],.028,gold);
          box(x+.048,y-.215,-.454,.133,.249,.046,(j+i)%3?ruby:enamel);
          box(x+.048,y-.205,-.417,.084,.057,.049,ivory);
        }
      }
      // Patch panel and draped switchboard cables.
      box(1.482,2.458,-.851,1.646,2.453,.361,iron);
      rim(1.482,2.458,-.573,1.547,2.39,.074,oak);
      for(let i=0;i<6;i++)for(let j=0;j<5;j++){
        const x=.922+.279*j,y=3.377-.286*i;
        disc(x,y,-.572,.092,brass);
        disc(x,y,-.514,.065,(j*5+i)%7?ink:gold,1);
      }
      for(const [x,y,tint] of [[.928,2.52,ruby],[1.48,3.083,gold],[1.751,2.231,enamel]]){
        beam([x,y,-.461],[x,y,-.158],.047,tint);
        beam([x,y,-.158],[x+.124,1.79,-.079],.026,tint);
        beam([x+.124,1.79,-.079],[x+.279,1.66,-.142],.026,tint);
        beam([x+.279,1.66,-.142],[x+.279,y-.285,-.522],.026,tint);
      }
      // Counter bell with stacked brass rings and a spring cap.
      const x=-.613;
      tube([x,top,2.133],[x,top+.115,2.133],.397,.377,iron,16);
      tube([x,top+.115,2.133],[x,top+.154,2.133],.338,.34,brass,16);
      tube([x,top+.154,2.133],[x,top+.347,2.133],.34,.239,gold,16);
      tube([x,top+.347,2.133],[x,top+.419,2.133],.239,.088,brass,16);
      beam([x,top+.413,2.133],[x,top+.531,2.133],.041,iron);
      tube([x,top+.52,2.133],[x,top+.569,2.133],.114,.102,gold,10);
      ledger(.697,top,2.043);
      sign(0,.66,2.493,2.041,.581,'VACANCY',0x822e26,0xffce7c,true);
    }else if(files){
      // Floor-to-ceiling pigeonholes and blotter. Letters protrude in the
      // available slots as reports arrive. The counter itself stays in the UI.
      box(.03,2.334,-.938,4.31,2.854,.911,walnut);
      for(let j=0;j<5;j++)shelf(.03,1.36+j*.57,-.51,4.451);
      for(let i=0;i<6;i++)box(-2.11+i*.854,2.49,-.379,.067,2.34,.379,oak);
      for(let i=0;i<20;i++){
        const x=-1.683+.853*(i%5), y=1.436+Math.floor(i/5)*.57;
        if(i%3===1){parcel(x,y,-.422,.685);continue;}
        for(let j=0;j<(i%3?3:2);j++)box(x,y+.048+j*.117,-.398,.622+rand()*.084,.102,.316,rand()<.5?0xad773e:0xdeb87d);
      }
      sign(.032,3.573,-.088,2.561,.382,'COUNTY RECORDS',0x214544,ivory);
      ledger(-1.54,top,1.744);
      // Portable typewriter and carriage.
      box(0,top+.143,1.927,1.44,.283,.917,iron);
      box(0,top+.321,1.733,1.398,.314,.486,enamel);
      box(0,top+.771,1.57,.992,.918,.053,ivory);
      for(let i=0;i<4;i++)box(-.376+.31,top+1.08-.07*i,1.615,.67-i*.031,.024,.014,walnut);
      tube([-.83,top+.53,1.748],[.83,top+.53,1.748],.105,.105,ink,12);
      beam([-.811,top+.528,1.754],[-.98,top+.84,1.968],.046,brass);
      for(let i=0;i<3;i++)for(let j=0;j<9;j++){
        const x=-.553+j*.134+.021*i;
        box(x,top+.317,2.025+.121*i,.084,.073,.082,ivory);
      }
      for(let i=0;i<Math.min(5,unread);i++){
        box(1.33,top+.045+i*.084,2.071,.843,.076,.563,ivory);
        box(1.33,top+.045+i*.084,2.358,.159,.077,.012,ruby);
      }
    }else{
      // Pinned county chart with folded banks, thread routes and work orders.
      box(0,2.344,-.978,4.55,2.832,.293,walnut);
      box(0,2.344,-.769,4.33,2.639,.156,0xb77743);
      rim(0,2.344,-.663,4.447,2.744,.078,cedar);
      box(.026,2.357,-.637,3.359,2.303,.085,0xe6c48a);
      for(let i=0;i<8;i++)box(-1.377+i*.395,2.348,-.582,.014,2.247,.009,0xb09662);
      for(let i=0;i<5;i++)box(0,1.561+i*.413,-.578,3.274,.018,.015,0xa58d58);
      const route=(points,r,tint,z)=>{
        for(let j=1;j<points.length;j++)beam([...points[j-1],z],[...points[j],z],r,tint);
      };
      const path=[[-1.37,1.98],[-.83,2.741],[.143,2.248],[1.347,2.652],[.942,1.568],[-.754,1.606]];
      route([[.218,3.47],[.609,2.868],[.446,2.469],[.684,1.944],[.281,1.243]],.093,0x427c88,-.538);
      route(path,.044,ruby,-.372);
      path.forEach(([x,y],i)=>{
        disc(x,y,-.334,.102,ink);
        const marked=dispatches>i;
        disc(x,y,-.295,.071,marked?gold:ruby,1);
        if(marked)glow(x,y,-.221,.304,0xffb641);
      });
      for(let j=0;j<3;j++)for(const s of [-1,1]){
        const x=s*1.876,y=1.63+j*.721;
        box(x,y,-.474,.388,.586,.039,ivory);
        box(x,y+.073,-.434,.303,.264,.069,j%2?enamel:walnut);
        disc(x,y+.253,-.404,.049,ruby);
      }
      sign(-.427,3.363,-.268,2.116,.395,'BELLWETHER',iron,ivory);
      // Radio transceiver with brass vernier, backlit scale and switches.
      box(-.766,top+.438,1.769,2.158,.851,.727,0x2a4948);
      box(-.766,top+.433,2.141,2.012,.739,.044,ink);
      box(-1.067,top+.592,2.181,1.223,.239,.038,gold,1);
      for(let i=0;i<12;i++)box(-1.594+i*.095,top+.641,2.206,.017,i%3?.075:.132,.015,walnut);
      for(let i=0;i<4;i++)box(-1.124,top+.175+i*.06,2.182,1.138,.029,.022,enamel);
      disc(-.146,top+.504,2.204,.202,brass);
      disc(-.146,top+.504,2.251,.144,iron);
      beam([-1.601,top+.813,1.581],[-2.149,top+2.1,1.548],.022,ink);
      for(let i=0;i<4;i++)disc(-.377+i*.139,top+.193,2.199,.04,i<dispatches?gold:enamel,1);
      ledger(1.133,top,2.043);
    }
    return {angle:0,water:0};
  }
  window.VacancyIndoorModels={build};
})();
