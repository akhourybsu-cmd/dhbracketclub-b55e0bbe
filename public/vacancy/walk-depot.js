// The garage bay and the receiving shed, seen from inside the courtyard.
// Keep the counter fronts behind z = -1.04 and leave the whole aisle open.
(() => {
  'use strict';
  const ink=0x17262c, iron=0x324449, tin=0x81978f, chrome=0xbdc8b2;
  const dark=0x503326, oak=0xa36338, maple=0xd09754, canvas=0xffdb9d;
  const pine=0x134e48, teal=0x307c70, red=0xb33e2a, gold=0xea9b30, light=0xffdd81;
  const sides=[-1,1];

  function build(place,kit,snapshot){
    if(place!=='Garage'&&place!=='Courtyard')return;
    const {box,quad,tube,beam,shade,glow,sign,lamp,leaves,still}=kit;
    const {level=1,van,filter,garden=0,broken,closed}=snapshot;
    const garage=place==='Garage', working=!closed&&(garage||!broken);

    function disk(x,y,z,r,color,lit=false){
      tube([x,y,z],[x,y,z+.034],r,r,color,12,lit?1:0);
    }
    function handle(x,y,z,w){
      box(x,y,z,w,.04,.045,ink);
      box(x,y+.016,z+.023,w*.92,.022,.045,chrome);
    }
    function parcel(x,y,z,tint){
      box(x,y+.136,z,.43,.27,.38,tint);
      box(x,y+.136,z,.065,.277,.389,canvas);
      box(x+.092,y+.163,z+.193,.084,.063,.01,0xffead2);
    }
    function counter(c,edge){
      shade(0,-1.67,1.57,.91,.92);
      box(0,.44,-1.58,1.96,.86,.78,c);
      box(0,.077,-1.58,2.02,.152,.83,ink);
      for(const i of sides)box(i*.931,.45,-1.16,.103,.79,.086,edge);
      box(0,.84,-1.585,2.12,.12,.97,edge);
      box(0,.9,-1.585,2.14,.042,.99,maple);
      // Inlaid brass tabs record the actual building stage.
      for(let i=0;i<5;i++){
        box((i-2)*.137,.247,-1.183,.095,.061,.036,i<level?gold:ink);
      }
    }
    function shelving(x,z){
      for(const i of sides)for(const k of sides)box(x+i*.407,.83,z+k*.896,.057,1.66,.066,iron);
      for(let j=0;j<3;j++){
        const y=.124+j*.546;
        box(x,y,z,.908,.078,1.87,oak);
        for(let k=0;k<3;k++)parcel(x,y+.04,z-.62+k*.62,[maple,dark,teal][(j+k)%3]);
      }
      shade(x,z,.68,1.34);
    }
    function gauge(x,y,z,good,r){
      disk(x,y,z,r,ink);
      disk(x,y,z+.033,r*.83,canvas);
      beam([x,y,z+.083],[x+(good ? .51:-.51)*r,y+r*.47,z+.083],.022,red);
    }
    function tire(x,y,z){
      disk(x,y,z,.388,ink);
      disk(x,y,z+.031,.256,tin);
      disk(x,y,z+.068,.175,iron);
      disk(x,y,z+.104,.087,chrome);
    }
    function motorWorks(){
      // Old pit lane colours and an enamel winged hub. Only the van's
      // actual repair turns the small brake lights to running lights.
      const y=3.259;
      box(0,y,-3.446,8.64,.734,.099,ink);
      for(const side of sides){
        box(0,y+side*.331,-3.379,8.628,.073,.062,gold);
        for(let i=0;i<17;i++){
          const x=-4.122+.485*i+(side>0?.243:0),h=y+(side>0?0:-.256);
          quad([x,h,-3.379],[x+.244,h,-3.379],[x+.244,h+.256,-3.379],[x,h+.256,-3.379],tin);
        }
        for(let j=0;j<3;j++){
          const l=side*.298,r=side*(1.429-.228*j),h=y+.271-.184*j;
          quad([l,h-.149,-3.29],[r-side*.094,h-.075,-3.29],[r,h+.074,-3.29],[l,h,-3.29],j===0?canvas:gold);
        }
        disk(side*1.733,y,-3.248,.171,iron);
        disk(side*1.733,y,-3.209,.118,working?(van?0x95efd5:0xff6634):ink,working);
        if(working)glow(side*1.733,y,-3.143,.479,van?0x49c7bf:0xfb4812);
      }
      disk(0,y,-3.27,.517,ink);
      disk(0,y,-3.225,.433,chrome);
      disk(0,y,-3.18,.345,iron);
      tube([0,y,-3.137],[0,y,-3.052],.203,.203,gold,6);
      disk(0,y,-3.048,.117,ink);
      // Paired worn tracks lead into the bay, short of the bench.
      for(const side of sides)for(let i=0;i<31;i++){
        const x=.843*side,z=i*.209-.913;
        for(const k of sides){
          const end=x+k*.13,c=i%5===1?0x68675b:0x55554c;
          const a=[x,.014,z],b=[end,.014,z-.061],d=[end,.014,z-.131],e=[x,.014,z-.089];
          if(k>0)quad(a,b,d,e,c);
          else quad(e,d,b,a,c);
        }
      }
    }
    function vanBay(){
      // The van itself stays out on the apron. Its profile on the shop
      // board matches the cream cab, green belt and lift-up bonnet outside.
      const x=-2.4;
      box(x,1.71,-3.29,2.38,1.39,.12,iron);
      box(x,1.71,-3.21,2.29,1.3,.054,0x224659);
      for(let i=-4;i<=4;i++)box(x+i*.233,1.71,-3.18,.009,1.28,.009,0x447181);
      for(let i=-2;i<=2;i++)box(x,1.71+i*.235,-3.18,2.24,.009,.009,0x447181);
      box(x-.18,1.84,-3.161,1.33,.51,.025,canvas);
      box(x,1.625,-3.143,1.69,.324,.031,canvas);
      box(x,1.708,-3.108,1.69,.085,.029,teal);
      box(x+.263,1.939,-3.132,.328,.212,.046,ink);
      for(const i of sides){
        disk(x+i*.51,1.446,-3.131,.17,ink);
        disk(x+i*.51,1.446,-3.094,.081,chrome);
      }
      if(!van)beam([x+.466,1.78,-3.093],[x+.83,1.98,-3.093],.043,gold);
      // Rolling red chest, live tester with an analogue needle and leads.
      shade(x,-1.76,1.19,.82);
      for(const i of sides)box(x+i*.674,.096,-1.8,.145,.18,.66,ink);
      box(x,.515,-1.78,1.74,.791,.8,0x68291e);
      box(x,.92,-1.78,1.83,.065,.852,tin);
      for(let i=0;i<4;i++){
        box(x,.249+i*.183,-1.37,1.618,.158,.065,red);
        handle(x,.278+i*.183,-1.32,1.04);
      }
      box(x+.454,1.225,-1.81,.609,.546,.46,gold);
      gauge(x+.454,1.264,-1.572,van,.181);
      box(x+.454,1.083,-1.57,.274,.041,.061,van?0x8af572:0xff613b,1);
      const battery=x-.321;
      box(battery,1.153,-1.832,.71,.4,.438,iron);
      box(battery,1.37,-1.832,.744,.082,.477,ink);
      box(battery,1.156,-1.61,.47,.178,.022,canvas);
      for(const side of sides){
        const c=side>0?red:ink;
        const a=battery+side*.222;
        box(a,1.421,-1.831,.11,.105,.116,c);
        box(battery+.126*side,1.151,-1.589,.112,.024,.012,c);
        if(side>0)box(battery+.126,1.151,-1.588,.024,.112,.012,c);
        beam([a,1.452,-1.789],[a,1.469,-1.46],.019,c);
        beam([a,1.469,-1.46],[x+.448+side*.221,1.494,-1.469],.019,c);
        beam([x+.448+side*.221,1.494,-1.469],[x+.448+side*.221,1.49,-1.665],.019,c);
      }
      sign(x-.186,2.499,-3.09,1.721,.4,van?'VAN READY':'VAN BAY',0x7a2820,canvas);
      for(let j=0;j<2;j++)tire(-3.8,.42+j*.76,-1.86);
    }
    function armory(){
      counter(0x255b56,iron);
      sign(0,.529,-1.096,1.427,.346,working?'ARMORY':'CLOSED',ink,light,working);
      box(0,1.46,-3.192,2.22,2.557,.25,0x46291d);
      // Peg wall with an adjustable spanner, a hammer and field gear.
      for(let j=0;j<9;j++)box(0,.801+j*.184,-3.037,2.094,.16,.068,j%2?oak:0x965331);
      for(let j=-2;j<=2;j++){
        const x=j*.397,y=1.492-.125*(j%2);
        box(x,y+.282,-2.955,.093,.093,.125,gold);
        if(j===0){
          box(x,y,-2.82,.409,.486,.253,pine);
          box(x,y+.118,-2.66,.429,.176,.087,teal);
          box(x,y,-2.611,.073,.263,.023,dark);
          box(x,y,-2.591,.087,.043,.033,gold);
        }else if(j%2){
          box(x,y-.055,-2.877,.049,.625,.045,dark);
          box(x,y+.178,-2.855,.256,.132,.118,tin);
          box(x,y-.209,-2.878,.071,.268,.086,red);
        }else{
          box(x,y,-2.902,.086,.572,.07,chrome);
          for(const side of sides)beam([x,y+.164,-2.902],[x+side*.106,y+.296,-2.902],.048,chrome);
        }
      }
      sign(.167,2.466,-2.906,1.642,.375,'BELLWETHER',pine,canvas);
      // Extraction fan above the shop rack. Its axle stops on a closure.
      const axle=working?[1,-1.16,2.315,-2.761]:still;
      box(-1.16,2.315,-3.113,.815,.815,.516,iron);
      disk(-1.16,2.315,-2.849,.395,ink);
      for(let j=0;j<4;j++){
        const a=j*Math.PI/2;
        tube([-1.16,2.315,-2.755],[-1.16+.27*Math.cos(a),2.315+.27*Math.sin(a),-2.755],.024,.081,tin,5,0,axle);
      }
      disk(-1.16,2.315,-2.671,.086,red);
      for(let j=-1;j<=1;j++)box(-1.16+.151*j,2.315,-2.625,.021,.623,.019,iron);
      // Progressive additions follow the repair bench and fitting workshop.
      box(-.486,1.054,-1.608,.615,.259,.433,pine);
      box(-.486,1.169,-1.608,.63,.139,.461,teal);
      for(const side of sides)box(-.486+.206*side,1.116,-1.364,.056,.089,.026,gold);
      if(level>=2){
        box(.47,.998,-1.595,.393,.131,.298,red);
        for(const i of sides){
          box(.47+i*.102,1.121,-1.595,.087,.174,.279,iron);
          box(.47+i*.102,1.205,-1.595,.101,.042,.296,chrome);
        }
        beam([.47,1.084,-1.28],[.47,1.084,-1.854],.032,tin);
        box(.47,1.081,-1.275,.043,.326,.034,chrome);
      }
      if(level>=3)for(const i of sides)parcel(i*.68,1.889,-2.797,teal);
      box(0,1.843,-2.819,2.082,.086,.441,iron);
      for(let j=3;j<level;j++)parcel(-.36+(j-3)*.724,1.889,-2.824,red);
    }
    function tradingStall(){
      const x=2.429;
      for(const i of sides)box(x+i*1.077,1.14,-2.455,.122,2.28,.115,dark);
      box(x,2.199,-2.452,2.28,.118,.132,oak);
      // Stripe awning, brass pan scale and sorted tools at the trading bench.
      for(let j=0;j<9;j++){
        const l=x-1.179+j*.262,r=l+.262,c=j%2?canvas:red;
        quad([l,2.271,-1.603],[r,2.271,-1.603],[r,2.729,-2.852],[l,2.729,-2.852],c);
        box(l+.131,2.218,-1.594,.262,.136,.063,c);
      }
      sign(x,1.928,-2.354,1.58,.409,'TRADE',dark,light);
      box(x,.402,-1.779,2.08,.805,.83,dark);
      box(x,.821,-1.779,2.14,.077,.87,maple);
      for(let j=0;j<8;j++)box(x-.88+.253*j,.416,-1.353,.235,.733,.055,j%2?oak:0x884324);
      box(x,.45,-1.318,2.069,.088,.039,iron);
      box(x-.341,.931,-1.705,.395,.149,.293,pine);
      box(x-.341,1.237,-1.705,.064,.633,.073,gold);
      box(x-.341,1.478,-1.705,.87,.055,.045,gold);
      for(const i of sides){
        const a=x-.341+i*.339;
        for(const k of sides)beam([a,1.49,-1.704],[a+.172*k,1.113,-1.704],.012,chrome);
        tube([a,1.094,-1.704],[a,1.14,-1.704],.086,.186,maple,9);
      }
      parcel(x+.462,.861,-1.76,teal);
      for(let i=0;i<4;i++)box(x+.31+i*.112,1.209,-1.756,.058,.311,.079,i%2?gold:red);
      shade(x,-1.775,1.44,.89);
    }
    function bob(){
      // His red folding chair and the list stay at the shed after hours.
      for(const i of sides){
        const x=.707+i*.232;
        beam([x,.04,-2.179],[x,.84,-2.848],.026,tin);
        beam([x,.04,-2.868],[x,.516,-2.194],.026,tin);
      }
      box(.707,.473,-2.521,.542,.07,.574,red);
      box(.707,.848,-2.83,.548,.296,.054,red);
      box(-.038,.944,-1.621,.456,.04,.512,dark);
      box(-.038,.973,-1.625,.384,.021,.445,canvas);
      box(-.038,.991,-1.806,.166,.019,.062,tin);
      for(let j=0;j<4;j++)box(-.07,.986,-1.712+.062*j,.241,.008,.018,oak);
      if(!working)return;
      const z=-2.313,skin=0xcf8551,body=[6,0,0,0],head=[7,0,1.264,z];
      tube([0,.409,z],[0,1.06,z],.166,.241,pine,9,0,body);
      box(0,.993,z+.202,.267,.292,.098,oak,0,body);
      for(const i of sides)box(i*.107,1.044,z+.242,.046,.176,.032,maple,0,body);
      box(0,1.246,z,.359,.342,.322,skin,0,head);
      box(0,1.144,z+.018,.368,.143,.329,0xb7b29a,0,head);
      box(0,1.176,z+.197,.128,.039,.026,dark,0,head);
      box(0,1.232,z+.184,.069,.058,.083,skin,0,head);
      for(const i of sides){
        box(i*.075,1.285,z+.17,.04,.047,.015,ink,0,head);
        box(i*.075,1.326,z+.17,.092,.023,.015,canvas,0,head);
      }
      tube([0,1.344,z],[0,1.517,z],.258,.156,red,9,0,head);
      box(0,1.354,z+.229,.389,.054,.213,red,0,head);
      box(0,1.423,z+.23,.123,.072,.016,canvas,0,head);
      beam([-.196,.997,z],[-.342,.998,-1.935],.101,teal,body);
      box(-.344,1,-1.857,.129,.124,.154,skin,0,body);
      beam([-.349,.987,-1.838],[-.289,1.187,-1.758],.02,gold,body);
      beam([.193,.997,z],[.367,1.075,z+.068],.108,teal,body);
      const wave=[11,.367,1.075,z+.068];
      beam([.367,1.075,z+.068],[.449,1.333,z+.068],.092,teal,wave);
      box(.472,1.383,z+.068,.112,.169,.098,skin,0,wave);
    }
    function depot(){
      counter(0x915334,dark);
      for(const i of sides){
        box(i*1.056,1.283,-2.093,.136,2.566,.136,dark);
        box(i*1.056,1.632,-2.093,.145,.103,.146,maple);
      }
      box(0,2.429,-2.093,2.321,.176,.173,oak);
      sign(0,2.325,-1.921,1.89,.465,'BOB’S DEPOT',pine,light,working);
      sign(0,.547,-1.094,1.398,.347,broken?'REPAIRS':closed?'CLOSED':'RECEIVING',dark,canvas);
      bob();
      if(!working){
        for(let i=0;i<9;i++)box(0,1.032+i*.134,-1.992,1.97,.129,.058,i%2?tin:iron);
        if(broken)for(const i of sides)beam([i*.803,1,-1.906],[-i*.803,2.098,-1.906],.071,maple);
      }else{
        for(let i=1;i<level;i++)parcel(-.762,.924+.272*(i-1),-1.672,i%2?maple:teal);
        // Bell and parcel ticket.
        tube([.649,.923,-1.546],[.649,.982,-1.546],.157,.142,iron);
        tube([.649,.982,-1.546],[.649,1.088,-1.546],.128,.042,gold);
        box(.649,1.111,-1.546,.098,.044,.095,light);
      }
    }
    function baskets(){
      // Suspended above the work surface, well clear of the lamps.
      // As the nursery expands, flowers open on the trailing vines.
      for(const x of [-3.152,-1.209,1.209,3.152]){
        const y=Math.abs(x)>2?2.849:3.124,z=-3.022;
        const hook=[3,x,4.273,z];
        beam([x,4.435,-3.27],[x,4.273,z],.024,iron);
        for(const side of sides)beam([x,4.273,z],[x+side*.264,y+.26,z],.021,dark,hook);
        tube([x,y,z],[x,y+.226,z],.175,.282,red,9,0,hook);
        tube([x,y+.226,z],[x,y+.303,z],.309,.309,maple,9,0,hook);
        for(let i=0;i<7;i++){
          const a=i*2*Math.PI/7,h=y+.294;
          const tip=[x+.418*Math.cos(a),h+.058+.184*(i%2),z+.377*Math.sin(a)];
          tube([x,h,z],tip,.135,0,i%2?0x8ca745:0x397951,4,0,hook);
        }
        for(const s of sides){
          const u=x+.292*s;
          const n=x*s>0?6:4;
          beam([u,y+.354,z+.142],[u,y+.349-n*.103,z+.142],.017,pine,hook);
          for(let j=0;j<n;j++){
            const v=y+.342-j*.103,p=u+(j%2?.157:-.157);
            const tip=[p,v-.142,z+.265];
            quad([u,v,z+.142],[p,v-.015,z+.195],tip,[u,v-.098,z+.197],j%2?0x7d9e44:0x529451,0,hook);
          }
          if(garden>=(x*s>0?1:2)){
            tube([u,y+.289,z+.211],[u,y+.289,z+.322],.062,.109,s>0?gold:0xf5784b,6,0,hook);
            tube([u,y+.289,z+.322],[u,y+.289,z+.35],.047,.044,canvas,6,0,hook);
          }
        }
      }
    }
    function nursery(){
      const x=-2.435;
      // Trays mirror the two garden beds planted in the drained pool.
      for(let i=0;i<2;i++){
        const y=.578+i*.437,z=-1.608-i*.911;
        box(x,y/2,z,2.208,y,.859,oak);
        box(x,y,z,2.181,.08,.792,dark);
        for(const side of sides)box(x+side*.907,y/2,z+.457,.092,y+.044,.075,maple);
        for(let j=0;j<4;j++){
          const px=x-.78+.52*j;
          tube([px,y+.043,z],[px,y+.263,z],.108,.174,0xa3422a,7);
          tube([px,y+.253,z],[px,y+.301,z],.193,.189,0xce6742,7);
          tube([px,y+.296,z],[px,y+.31,z],.166,.165,dark,7);
          if(garden>i)leaves(px,y+.306,z,.252);
          else{
            box(px,y+.396,z,.018,.229,.022,maple);
            box(px,y+.497,z,.163,.099,.032,j%2?canvas:gold);
          }
        }
      }
      for(const i of sides)box(x+i*.919,1.227,-2.929,.093,2.454,.091,dark);
      sign(x,2.117,-2.787,1.827,.432,'GARDEN',pine,canvas);
      shade(x,-1.977,1.439,1.347);
    }
    function cistern(){
      const x=2.393;
      for(const side of sides){
        const a=x+.57*side;
        tube([a,.077,-2.445],[a,1.858,-2.445],.5,.498,teal,12);
        tube([a,1.857,-2.445],[a,1.977,-2.445],.499,.28,pine,12);
        for(const y of [.15,.785,1.429,1.828])tube([a,y,-2.445],[a,y+.056,-2.445],.52,.522,iron,12);
        box(a,.976,-1.921,.127,1.233,.068,ink);
        box(a,.836,-1.881,.069,.868,.026,0x76cee2,1);
        beam([a,1.967,-2.445],[a,2.378,-2.445],.071,tin);
        shade(a,-2.398,.688,.723);
      }
      beam([x-.572,2.375,-2.445],[x+.572,2.375,-2.445],.072,tin);
      sign(x,2.37,-2.293,1.805,.411,'CISTERN',0x1b525a,canvas);
      box(x,.517,-1.653,1.171,1.034,.456,iron);
      box(x,.535,-1.397,1.056,.868,.069,teal);
      gauge(x-.238,.751,-1.354,filter,.183);
      box(x+.276,.758,-1.317,.193,.174,.08,filter?0x96e7ad:gold,1);
      for(const side of sides){
        const a=x+side*.268;
        tube([a,.196,-1.281],[a,.472,-1.281],.093,.093,filter?canvas:iron);
        box(a,.461,-1.292,.217,.084,.202,gold);
      }
      if(filter){
        tube([x,1.019,-1.67],[x,1.637,-1.67],.17,.17,canvas,10);
        for(const y of [1.061,1.569])tube([x,y,-1.67],[x,y+.066,-1.67],.176,.176,red,10);
        beam([x,1.637,-1.67],[x,1.637,-2.457],.052,tin);
        beam([x,1.637,-2.457],[x,2.376,-2.457],.052,tin);
      }
    }
    if(garage){
      motorWorks();vanBay();armory();tradingStall();
      shelving(3.907,1.372);
      for(let j=0;j<3;j++){
        const z=-.433+j*.985;
        tube([-3.922,.022,z],[-3.922,.978,z],.366,.372,j===1?iron:red,10);
        for(const y of [.157,.763,.958])tube([-3.922,y,z],[-3.922,y+.046,z],.387,.387,tin,10);
      }
    }else{
      baskets();nursery();depot();cistern();
      shelving(3.888,1.378);
      for(let j=0;j<3;j++){
        const z=-.565+j*1.337;
        tube([-3.877,.024,z],[-3.877,.51,z],.228,.328,0xa74e33,8);
        leaves(-3.877,.522,z,.367);
      }
    }
    for(const side of sides){
      const x=side*2.058;
      beam([x,3.634,-1.471],[x,4.54,-1.471],.019,iron);
      lamp(x,3.04,-1.471,true);
    }
    if(working&&!garage)glow(0,2.348,-1.986,1.443,0xb46322);
  }
  window.VacancyWalkDepot={build};
})();
