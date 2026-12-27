// Cutaway rooms on the motel walk. Measurements are in the same units as
// the walker. The aisle stays clear to z -1.04 and x +/-3.32 in every set.
(() => {
  'use strict';
  const ink=0x1e2b2b, iron=0x344447, walnut=0x573024, cedar=0xa65e36, honey=0xd98d4f;
  const brass=0xd9a042, gold=0xffce6b, cream=0xffe6ad, ivory=0xf4dbac;
  const ruby=0xbc4130, wine=0x7d3026, teal=0x327672, pine=0x175152;
  const sides=[-1,1];

  function build(place,kit,snapshot){
    const {box,quad,tube,beam,glow,sign,lights,still,night,amber,rand}=kit;
    const office=place==='Motel office', yard=place==='Courtyard', garage=place==='Garage';
    const diner=place==='Diner', clinic=place==='Clinic';
    const trim=garage?iron:clinic?pine:yard?0x264c3c:walnut;
    const wall=office?teal:clinic?0x96beb0:diner?0xe8b885:garage?0x4e6466:0x4c715a;
    const rail=office?honey:clinic?0xd7e7d3:diner?ruby:garage?0xb77839:0x8f9a66;
    const sky=night===1?0x23385b:amber?0xe89557:0x8ec2c4;
    const distant=night===1?0x20344b:amber?0xb87b51:0x73999b;
    // Inlays are single upward-facing quads. Raised a few millimetres so
    // they render cleanly over the ground while remaining below boot level.
    function mat(x,z,w,d,y,color){
      const l=x-w/2,r=x+w/2,b=z-d/2,f=z+d/2;
      quad([l,y,f],[r,y,f],[r,y,b],[l,y,b],color);
    }
    function diamond(x,z,w,d,y,color){
      quad([x-w,y,z],[x,y,z+d],[x+w,y,z],[x,y,z-d],color);
    }
    function face(x,y,z,w,h,color,material=0,joint=still){
      const l=x-w/2,r=x+w/2,b=y-h/2,t=y+h/2;
      quad([l,b,z],[r,b,z],[r,t,z],[l,t,z],color,material,joint);
    }
    function disc(x,y,z,r,color,n=8,material=0,joint=still){
      tube([x,y,z-.033],[x,y,z],r,r,color,n,material,joint);
    }
    function border(x,y,z,w,h,size,color){
      for(const side of sides){
        box(x,y+h*.5*side,z,w+size,size,.07,color);
        box(x+w*.5*side,y,z,size,h,.07,color);
      }
    }
    function floor(){
      mat(0,3.75,24,14.62,.004,0x352b27);
      if(office||yard){
        const boards=yard?[0x997144,0x92714b,0x917c58]:[0xc87a44,0xb56d40,0xb8794e,0xbf7341];
        for(let j=-13;j<28;j++){
          const z=j*.284;
          for(let i=-2;i<=2;i++){
            const x=i*2.18+(j%3)*.68;
            if(Math.abs(x)>5.55)continue;
            mat(x,z,2.159,.272,.008,boards[Math.floor(rand()*boards.length)]);
          }
        }
      }else{
        const d=garage?1.48:.535;
        const tiles=garage?[0x7e7d74,0x827d72]:diner?[0x434446,0xecd7b0]:[0xaacac0,0xa0bdb4];
        for(let i=-Math.ceil(4.5/d);i<=Math.ceil(4.5/d);i++){
          for(let j=-Math.ceil(3.5/d);j<=Math.ceil(8/d);j++){
            mat(i*d,j*d,d-.013,d-.013,.008,tiles[(i+j)&1]);
          }
        }
      }
      // Baseboard shadows, counter shadow and room-specific aisle markings.
      for(const side of sides){
        mat(side*4.13,3,.68,12.9,.011,trim);
        mat(side*3.64,3,.32,12.9,.011,ink);
        if(garage||clinic){
          const paint=garage?0xe4a640:0x397979;
          mat(side*2.66,2.7,.085,7.5,.012,paint);
          mat(side*2.84,2.7,.037,7.5,.012,paint);
        }
        if(garage)for(let j=-1;j<8;j++){
          const x=side*3.05;
          quad([x,.013,j],[x+.26,.013,j-.22],[x+.26,.013,j-.39],[x,.013,j-.17],0xb79b5b);
        }
      }
      mat(0,-2.31,8.82,2.53,.013,garage?0x4f5050:0x523327);
      if(!office)return;
      // A worn wool hall runner with a stepped, woven diamond border.
      mat(0,2.15,3.16,6.56,.014,walnut);
      mat(0,2.15,3.06,6.47,.016,brass);
      mat(0,2.15,2.96,6.39,.018,wine);
      mat(0,2.15,2.27,6.18,.02,brass);
      mat(0,2.15,2.19,6.12,.022,0xb45337);
      for(const side of sides){
        for(let j=0;j<22;j++){
          const x=side*1.301,z=-.825+j*.286;
          diamond(x,z,.134,.131,.021,j%2?brass:teal);
          diamond(x,z,.063,.063,.023,j%2?wine:cream);
        }
      }
      for(let i=-1;i<4;i++){
        const z=.794+1.321*i;
        diamond(0,z,.83,.568,.024,0x9d4933);
        diamond(0,z,.59,.368,.026,0xb45337);
      }
    }
    function sideWindow(side,z){
      const x=side*4.37;
      // The pines sit in front of the sky, behind the sash.
      box(x,2.11,z,.05,2.77,2.54,sky,1);
      box(x-side*.038,1.35,z,.048,1.26,2.54,distant,1);
      for(let j=0;j<8;j++){
        const a=z-.98+j*.28,h=.48+rand()*.98;
        const r=x-side*(.075+j*.003);
        quad([r,1.13,a-.29],[r,1.13,a+.29],[r,1.13+h,a],[r,1.13+h,a],j%2?0x2f524a:0x3a6461);
      }
      for(const end of sides){
        box(x-side*.14,2.11,z+end*1.26,.155,2.91,.098,trim);
        box(x-side*.14,2.11+end*1.37,z,.155,.125,2.54,trim);
      }
      for(let j=-1;j<=1;j++)box(x-side*.13,2.11,z+j*.622,.062,2.76,.051,trim);
      box(x-side*.13,2.26,z,.066,.056,2.49,trim);
      box(x-side*.16,.79,z,.23,.086,2.66,rail);
      if(office||diner)for(let i=0;i<5;i++)box(x-side*.19,3.43-i*.113,z,.079,.067,2.49,cedar);
    }
    function conservatory(){
      face(0,2.35,-5.1,14,5.2,sky,1);
      face(0,1.17,-4.83,13,2.34,distant,1);
      face(0,.982,-4.75,13,1.966,0x274d44);
      for(let j=0;j<20;j++){
        const x=-5.32+j*.56,z=-4.61+j*.021,y=1.52+rand()*2.42;
        for(let k=0;k<3;k++){
          const w=.73-k*.145,a=y-1.72+k*.48;
          quad([x-w,a,z],[x+w,a,z],[x,a+1.18,z],[x,a+1.18,z],j%2?0x315954:0x37675d);
        }
      }
      for(let i=-4;i<=4;i++)box(i*1.06,2.23,-3.53,.077,4.46,.082,trim);
      for(const h of [.94,2.43,3.83])box(0,h,-3.53,9.12,.075,.084,trim);
      box(0,.51,-3.51,9.32,1.02,.14,trim);
      for(let i=-4;i<=4;i++)box(i*1.06,4.56,3.2,.07,.1,13.58,trim);
    }
    function shell(){
      floor();
      // Extended backing closes the edges at the widest landscape lens.
      box(0,2.31,-5.32,25,5.1,.1,ink);
      box(0,4.85,2.95,25,.31,16.4,yard?sky:trim,yard?1:0);
      if(yard)conservatory();
      else box(0,2.33,-3.57,12,4.78,.14,wall);
      for(const side of sides){
        box(side*4.53,2.36,2.67,.16,4.79,15.4,wall);
        box(side*4.397,.53,2.69,.11,1.06,14.16,trim);
        for(const h of [.19,1.07,4.22])box(side*4.35,h,2.64,.119,.115,13.6,rail);
        for(const z of [-1.28,2.26,5.8])sideWindow(side,z);
        for(const z of [-3.27,.5,4.09,7.64]){
          box(side*4.28,2.33,z,.245,4.66,.207,trim);
          box(side*4.28,2.86,z,.28,.133,.242,rail);
          beam([side*4.23,3.37,z],[side*3.16,4.47,z],.111,trim);
        }
        if(!yard)box(side*2.74,4.57,3.3,.2,.26,13.56,trim);
      }
      for(const z of [-3.27,.5,4.09,7.64]){
        box(0,4.44,z,9.12,.28,.24,trim);
        box(0,4.29,z,8.95,.053,.21,rail);
      }
      if(!yard){
        box(0,3.96,-3.41,9.02,.11,.135,trim);
        box(0,3.86,-3.41,9.02,.056,.139,rail);
      }
      // Two low glows leak onto the floor from the windows. Keep two
      // real light slots available for each room's individual fixtures.
      for(const side of sides){
        lights.push(side*2.76,1.49,1.03);
        glow(side*3.96,2.08,2.4,1.48,night===1?0x477db6:0xfdd779);
      }
    }
    function counter(){
      box(0,.35,-1.57,6.45,.7,.78,walnut);
      box(0,.072,-1.156,6.49,.116,.044,ink);
      box(0,.176,-1.135,6.49,.051,.052,honey);
      box(0,.692,-1.57,6.58,.117,.92,cedar);
      box(0,.758,-1.565,6.63,.035,.947,honey);
      box(0,.687,-1.102,6.59,.026,.03,brass);
      for(let j=-10;j<=10;j++){
        const x=j*.301;
        face(x,.415,-1.167,.29,.426,j%2?cedar:0xb36839);
      }
      for(let j=-2;j<=2;j++){
        const x=j*1.19;
        box(x,.418,-1.14,1.104,.366,.075,pine);
        border(x,.418,-1.095,1.065,.334,.026,brass);
        for(let i=-1;i<=1;i++){
          const px=x+i*.27;
          const p=[px,.549,-1.086];
          quad([px-.126,.412,-1.086],[px,.282,-1.086],[px+.126,.412,-1.086],p,i?teal:gold);
        }
      }
      // Brass bell on a leather base, ledger and a rack of return slips.
      const x=.746,z=-1.359;
      tube([x,.78,z],[x,.827,z],.167,.143,ink,10);
      tube([x,.826,z],[x,.921,z],.148,.088,brass,10);
      tube([x,.92,z],[x,.957,z],.086,.036,gold,10);
      tube([x,.94,z],[x,1,z],.018,.026,ink);
      tube([x,.989,z],[x,1.019,z],.045,.046,brass);
      box(.11,.796,-1.627,.621,.04,.436,ink);
      for(const s of sides){
        const a=.11+s*.151;
        box(a,.832,-1.62,.29,.047,.409,ivory);
        for(let i=0;i<5;i++)box(a,.857,-1.735+i*.052,.219,.004,.011,0x925847);
      }
      box(1.116,.842,-1.569,.29,.134,.341,walnut);
      for(let i=-1;i<=1;i++)box(1.116+i*.031,.937,-1.569+i*.066,.166,.135,.035,i?ivory:honey);
    }
    function switchboard(){
      const x=-.682;
      box(x,.998,-1.592,.78,.44,.376,walnut);
      face(x,1.013,-1.393,.73,.352,ink);
      border(x,1.013,-1.379,.73,.352,.022,brass);
      for(let i=0;i<8;i++)face(x-.179,.893+i*.034,-1.38,.284,.013,cedar);
      face(x+.148,1.095,-1.38,.298,.103,0xe29942,1);
      for(let i=-3;i<=3;i++)face(x+.148+i*.035,1.103,-1.371,.01,.061,ink);
      for(const s of sides){
        const a=x+.154+s*.079;
        disc(a,.938,-1.326,.056,iron);
        disc(a,.938,-1.304,.038,brass);
      }
      beam([x-.169,1.208,-1.667],[x-.343,1.716,-1.667],.011,iron);
      disc(x+.246,1.104,-1.341,.017,0xffc560,6,1);
      glow(x+.195,1.106,-1.308,.306,0xfa6f2e);
      // A cloth-bound cord drops from the microphone to the base.
      box(x-.525,.917,-1.56,.143,.274,.138,iron);
      for(let j=0;j<4;j++)face(x-.525,.909+j*.033,-1.488,.109,.014,ink);
      for(let j=0;j<6;j++){
        const at=t=>[x-.525+t*.193,.859-.066*Math.sin(t*Math.PI),-1.434];
        beam(at(j/6),at((j+1)/6),.013,ink);
      }
    }
    function guest(){
      // A check-in in progress. The ledger is left open on quiet shifts.
      if(!snapshot.occupied)return;
      const body=[6,0,0,0],head=[7,.12,1.278,-2.165];
      tube([.12,.643,-2.165],[.12,1.116,-2.165],.252,.216,0x336362,9,0,body);
      box(.12,1.081,-2.111,.41,.079,.301,0xffbf72,0,body);
      box(.237,.974,-1.968,.087,.225,.062,ruby,0,body);
      const skin=0xc97a4d;
      box(.12,1.286,-2.16,.342,.326,.321,skin,0,head);
      box(.12,1.44,-2.167,.406,.142,.371,0x336c63,0,head);
      box(.12,1.534,-2.167,.326,.062,.302,teal,0,head);
      box(.12,1.365,-1.97,.447,.074,.405,teal,0,head);
      box(.12,1.389,-1.897,.354,.02,.271,brass,0,head);
      box(.12,1.458,-1.973,.07,.062,.022,brass,0,head);
      for(const side of sides){
        const x=.12+side*.082;
        box(x,1.287,-1.987,.129,.088,.05,ink,0,head);
        box(x,1.288,-1.957,.077,.047,.017,0xb9b47c,0,head);
        const arm=side>0?[9,.337,1.032,-2.18]:body;
        beam([.12+side*.166,1.04,-2.16],[.12+side*.31,.892,-1.991],.099,teal,arm);
        beam([.12+side*.31,.892,-1.991],[.12+side*.245,.937,-1.835],.084,teal,arm);
        box(.12+side*.245,.924,-1.802,.119,.113,.152,skin,0,arm);
        if(side>0)beam([.428,1.059,-1.804],[.301,.866,-1.699],.022,gold,arm);
      }
      box(.12,1.241,-1.974,.056,.064,.068,skin,0,head);
      box(.12,1.178,-1.984,.076,.018,.041,walnut,0,head);
    }
    function keys(){
      const z=-3.117;
      box(0,1.776,z-.18,2.017,1.495,.306,walnut);
      face(0,1.776,z-.019,1.954,1.416,0x394a42);
      border(0,1.776,z,1.97,1.461,.073,honey);
      for(let j=0;j<4;j++){
        const y=2.319-j*.334;
        for(let i=-3;i<=3;i++){
          const x=i*.261;
          disc(x,y,z+.046,.029,brass,5);
          if((i+4+3*j)%5===0)continue;
          const color=[ruby,teal,brass,0x498283][(i+3+j)%4];
          box(x,y-.052,z+.056,.019,.086,.018,brass);
          quad([x-.072,y-.143,z+.067],[x,y-.235,z+.067],[x+.072,y-.143,z+.067],[x,y-.052,z+.067],color);
          face(x,y-.14,z+.078,.061,.027,cream);
          face(x+.062,y-.182,z+.083,.025,.161,gold);
          face(x+.084,y-.243,z+.084,.038,.026,gold);
        }
      }
      sign(0,2.916,-3.162,2.08,.512,'FRONT DESK',pine,cream,!!snapshot.restored);
      for(const s of sides){
        for(let j=0;j<3;j++)box(0,2.917+j*.182*s,-3.382,2.594-Math.abs(j)*.254,.076,.055,brass);
        box(s*1.067,1.387,-3.13,.093,2.57,.194,cedar);
      }
    }
    function board(){
      const x=-2.284;
      box(x,1.772,-3.294,2.091,1.647,.225,walnut);
      face(x,1.772,-3.174,1.941,1.538,0xb88650);
      border(x,1.772,-3.16,2.01,1.568,.082,honey);
      for(let j=0;j<2;j++)for(let i=-1;i<=1;i++){
        const a=x+i*.592,y=2.122-j*.694+rand()*.086;
        if(i===1&&j&&!snapshot.dispatches)continue;
        face(a,y,-3.136,.493,.576,j&&i?0xecba7a:cream);
        face(a,y+.154,-3.126,.326,.077,i?teal:wine);
        for(let k=0;k<4;k++)face(a,y+.016-k*.053,-3.122,k===3?.168:.321,.017,cedar);
        disc(a,y+.263,-3.081,.036,ruby,6);
      }
      sign(x,2.845,-3.173,1.615,.373,'SHIFTS',wine,cream);
      // County road chart beneath a pair of clips.
      box(x,.803,-1.631,1.41,.056,.722,ink);
      mat(x,-1.625,1.32,.647,.837,ivory);
      for(let j=0;j<7;j++){
        const at=i=>[x-.565+i*.149,.849,-1.638+.157*Math.cos(i*1.27)];
        beam(at(j),at(j+1),.021,teal);
      }
      for(const s of sides){
        box(x+s*.547,.855,-1.887,.135,.058,.101,iron);
        box(x+s*.342,.849,-1.645,.094,.047,.094,ruby);
      }
    }
    function post(){
      const x=2.273;
      box(x,1.772,-3.296,2.067,1.654,.266,walnut);
      face(x,1.772,-3.141,1.95,1.546,0x34211b);
      border(x,1.772,-3.103,2.025,1.576,.079,honey);
      for(let j=-1;j<=1;j++){
        const y=1.762+j*.491;
        box(x,y-.217,-3.032,1.935,.044,.314,cedar);
        for(let i=-1;i<=1;i++){
          const a=x+i*.626;
          if(i<1)box(a+.313,y,-3.047,.043,.454,.353,cedar);
          if(i===j&&j!==0)continue;
          for(let k=0;k<(j+i+2)%3+1;k++){
            const w=.413+rand()*.109;
            box(a,y-.166+k*.05,-3.011,w,.043,.358,k%2?honey:ivory);
          }
          face(a,y-.207,-2.864,.173,.052,brass);
        }
      }
      sign(x,2.842,-3.174,1.73,.369,'REPORTS',pine,ivory);
      box(x+.097,.853,-1.589,1.282,.15,.628,cedar);
      box(x+.097,.94,-1.578,1.146,.064,.524,ink);
      for(const s of sides)box(x+.096+s*.585,1,-1.612,.093,.218,.636,walnut);
      const count=Math.min(4,snapshot.unread||0);
      for(let k=0;k<count;k++)box(x+.062+rand()*.071,.986+k*.051,-1.552,.841,.046,.439,k%2?honey:cream);
      if(count){
        box(x+.697,1.137,-1.575,.029,.512,.031,brass);
        face(x+.799,1.311,-1.571,.21,.15,ruby,1);
        glow(x+.8,1.302,-1.536,.315,0xff8f2e);
      }
    }
    function keepsakes(){
      // A wire across the back wall holds hand-coloured county postcards.
      // Pin the card and all layers of its miniature landscape at one clip.
      const wire=x=>3.65+.042*x*x,z=-2.993;
      for(const s of sides)beam([s*3.654,4.46,-3.27],[s*3.654,wire(3.654),z],.028,brass);
      for(let i=-6;i<6;i++){
        const a=i*.609,b=a+.609;
        beam([a,wire(a),z],[b,wire(b),z],.016,ink);
      }
      for(let i=-6;i<=6;i++){
        const x=i*.609-(Math.abs(i)<3?Math.sign(i)*.178:0),y=wire(x),clip=[3,x,y,z];
        if(!i||Math.abs(i)>=3){
          box(x,y-.044,z,.066,.105,.061,iron,0,clip);
          disc(x,y-.14,z+.052,.076,gold,7,1,clip);
          glow(x,y-.14,z+.091,.384,0xff9b3c,clip);
          continue;
        }
        const coast=i%2===0;
        face(x,y-.194,z+.019,.477,.334,ivory,0,clip);
        face(x,y-.175,z+.024,.422,.246,coast?0xf2934a:0x66aba8,0,clip);
        disc(x+Math.sign(i)*.094,y-.133,z+.036,.055,cream,9,1,clip);
        for(const side of sides){
          const l=x+.048*side,t=z+.045+.004*side,peak=[l+.037*side,y-(side===1?.111:.146),t];
          quad([l-.163,y-.269,t],[l+.163,y-.269,t],peak,peak,side<0?teal:pine,0,clip);
        }
        face(x,y-.268,z+.053,.424,.069,coast?teal:cedar,0,clip);
        box(x,y-.032,z+.048,.054,.122,.045,brass,0,clip);
      }
      // The seal above the mail slots turns red with the counter flag.
      const x=2.273,y=3.403,w=.338,h=.174;
      for(const s of sides)for(let i=0;i<3;i++)face(x+s*(.489-.024*i),y+.074-.079*i,-3.207,.253-i*.07,.043,brass);
      box(x,y,-3.356,.777,.424,.288,wine);
      face(x,y,-3.203,2*w,2*h,ivory);
      quad([x-w,y+h,-3.193],[x,y-.06,-3.193],[x+w,y+h,-3.193],[x+w,y+h,-3.193],honey);
      disc(x,y-.039,-3.155,.068,snapshot.unread?ruby:brass);
    }
    function fittings(){
      // Keep the hanging shades above the signs even at the side kiosks.
      for(const side of sides){
        const x=side*1.278,z=-1.962,y=3.455;
        const joint=[3,x,3.91,z];
        beam([x,4.68,z],[x,3.91,z],.019,iron);
        beam([x,3.91,z],[x,y,z],.021,brass,joint);
        tube([x,y,z],[x,y+.253,z],.349,.059,teal,10,0,joint);
        tube([x,y-.03,z],[x,y+.015,z],.358,.355,brass,10,0,joint);
        tube([x,y-.082,z],[x,y-.033,z],.113,.312,0xffebaa,10,1,joint);
        glow(x,y-.123,z,.842,0xff9b38,joint);
        lights.push(x*1.12,2.37,z+.093);
        // Peg rails and tall pots at the ends of the desk.
        const a=side*3.785;
        tube([a,.022,-1.706],[a,.597,-1.706],.251,.334,ruby,8);
        tube([a,.591,-1.706],[a,.688,-1.706],.386,.363,honey,8);
        kit.leaves(a,.671,-1.706,.413);
        box(a,1.96,-3.327,.78,2.12,.139,cedar);
        for(let i=-1;i<=1;i++)box(a+i*.206,1.97,-3.248,.168,2.11,.06,walnut);
      }
      // Brass wall fan. Only the blades rotate inside the fixed cage.
      const x=-2.29,y=3.489,z=-3.208;
      disc(x,y,z,.343,trim,16);
      disc(x,y,z+.063,.29,ink,16);
      for(let i=0;i<4;i++){
        const a=i*Math.PI/2;
        const tip=t=>[x+.232*Math.cos(a+t),y+.232*Math.sin(a+t),z+.084];
        quad([x,y,z+.084],tip(0),tip(.44),tip(.712),rail,0,[1,x,y,z]);
      }
      disc(x,y,z+.153,.062,brass,8);
      for(let i=-2;i<=2;i++)face(x+i*.108,y,z+.17,.012,.573-.071*Math.abs(i),iron);
    }

    shell();
    if(office){
      keys();
      board();
      post();
      counter();
      switchboard();
      guest();
      fittings();
      keepsakes();
    }
  }
  window.VacancyWalkLobby={build};
})();
