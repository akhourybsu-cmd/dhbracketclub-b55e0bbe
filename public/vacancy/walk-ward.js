// Three work bays face the common aisle. The two outer stations stand in
// the same places as their walk targets, with a clear approach to each.
(() => {
  'use strict';
  const iron=0x293b41, ink=0x15282c, teal=0x27736e, mint=0x8ebfaf;
  const chrome=0x9dadab, white=0xffedc6, cream=0xeac491, ochre=0xe59435;
  const ruby=0xad3629, tomato=0xdf5330, oak=0xa55d37, walnut=0x633524;
  const sides=[-1,1];
  function build(place,kit,snapshot){
    const {box,quad,tube,beam,glow,sign,shade,leaves,lights}=kit;
    const {occupied,closed,level=1}=snapshot;
    const diner=place==='Diner', accent=diner?ruby:teal;
    const left=-2.25,right=2.25;
    const open=!closed&&!snapshot.displaced;
    // A warm pool above the workbench and another behind the register.
    function pendant(x,y,z){
      const hook=[3,x,3.38,z];
      beam([x,3.38,z],[x,4.69,z],.019,iron);
      beam([x,3.38,z],[x,y+.18,z],.019,iron,hook);
      tube([x,y,z],[x,y+.22,z],.32,.095,accent,10,0,hook);
      tube([x,y-.038,z],[x,y,z],.308,.321,cream,10,0,hook);
      tube([x,y-.11,z],[x,y-.036,z],.061,.092,open?0xffefad:chrome,8,open?1:0,hook);
      if(open){
        glow(x,y-.09,z,.8,0xffae48,hook);
        lights.push(x,y-.29,z);
      }
    }
    function pot(x,y,z,r){
      tube([x,y,z],[x,y+r*1.3,z],r*.64,r,oak);
      tube([x,y+r,z],[x,y+r*1.3,z],r*1.09,r*1.09,ochre);
      leaves(x,y+r*1.3,z,r*1.7);
    }
    function drawers(x,z,w,paint){
      shade(x,z,w*.83,.89);
      box(x,.34,z,w,.66,.72,iron);
      const width=(w-.1)/3;
      for(let i=-1;i<=1;i++){
        box(x+i*width,.37,z+.37,width-.028,.51,.04,paint);
        box(x+i*width,.53,z+.41,width*.41,.032,.054,cream);
      }
      box(x,.651,z,w+.07,.068,.812,chrome);
      box(x,.709,z,w+.1,.052,.84,white);
    }
    function supply(x,y,z,c,wide){
      const w=wide ? .205 : .132,h=wide ? .19 : .267;
      box(x,y+h*.5,z,w,h,.155,c);
      box(x,y+h*.43,z+.081,w*.79,.074,.014,white);
      box(x,y+h+.016,z,w*.93,.035,.15,wide?walnut:chrome);
    }
    function coffee(x,y,z){
      tube([x,y,z],[x,y+.126,z],.063,.071,white,8);
      tube([x,y+.126,z],[x,y+.129,z],.06,.06,walnut,8);
      box(x+.086,y+.066,z,.047,.076,.039,white);
    }
    // A local tending the counter watches the door and works a polishing
    // cloth or a pen. Never put an attendant in a shut or empty building.
    function attendant(){
      if(!open||!occupied)return;
      const x=.1,z=-2.38,body=[6,0,0,0],head=[7,x,1,z];
      const skin=diner?0xe9a16c:0xc67952,shirt=diner?0xc8562b:0x438b89;
      tube([x,.27,z],[x,.903,z],.162,.191,shirt,8,0,body);
      box(x,.763,z+.164,.241,.252,.065,white,0,body);
      for(const k of sides){
        const shoulder=x+.156*k;
        const hand=x+(diner ? .12 : .17)*k;
        const writing=[9,shoulder,.857,z];
        beam([shoulder,.857,z],[x+.21*k,.747,z+.13],.072,shirt,writing);
        beam([x+.21*k,.747,z+.13],[hand,.8,z+.33],.052,skin,writing);
        box(hand,.801,z+.34,.088,.068,.106,skin,0,writing);
        if(k===1&&!diner)beam([hand,.905,z+.291],[hand-.035,.753,z+.382],.013,ink,writing);
        box(x+k*.063,.76,z+.202,.025,.129,.023,cream,0,body);
      }
      tube([x,.87,z],[x,.989,z],.058,.068,skin,7,0,head);
      tube([x,.936,z],[x,1.103,z],.105,.135,skin,9,0,head);
      for(const k of sides){
        box(x+k*.049,1.036,z+.12,.021,.028,.012,ink,0,head);
        box(x+k*.124,1.019,z,.042,.05,.043,skin,0,head);
      }
      tube([x,1.085,z],[x,1.187,z],.146,.101,ink,10,0,head);
      if(diner){
        box(x,1.19,z,.262,.122,.191,white,0,head);
        box(x,1.193,z+.096,.262,.025,.02,ruby,0,head);
      }else{
        tube([x,1.155,z-.066],[x,1.246,z-.066],.072,.052,ink,8,0,head);
        box(x,1.056,z+.137,.214,.014,.016,iron,0,head);
      }
    }
    function counter(){
      drawers(0,-1.637,2.08,accent);
      if(diner)for(let i=-7;i<=7;i++)box(i*.132,.366,-1.204,.031,.47,.021,tomato);
      if(!open)sign(0,.377,-1.149,1.52,.317,'CLOSED',ink,white);
      else{
        // Embossed enamel medallions mark the two counters in low light.
        tube([0,.36,-1.208],[0,.36,-1.149],.237,.237,cream,16);
        tube([0,.36,-1.15],[0,.36,-1.137],.207,.207,accent,16);
        if(diner){
          box(-.02,.354,-1.126,.175,.119,.023,white);
          box(.084,.366,-1.126,.068,.071,.021,white);
          box(0,.269,-1.126,.244,.023,.023,white);
          for(let j=-1;j<=1;j++)box(-.016+j*.052,.458,-1.126,.019,.049,.018,white);
        }else{
          tube([-.08,.36,-1.132],[-.08,.36,-1.106],.071,.071,cream,8);
          tube([-.08,.36,-1.107],[-.08,.36,-1.101],.031,.031,teal,8);
          box(.056,.36,-1.118,.174,.037,.026,cream);
          for(const x of [.051,.117])box(x,.333,-1.118,.027,.061,.025,cream);
        }
      }
      attendant();
      // Cast-iron till and little brass customer bell.
      box(-.73,.811,-1.691,.439,.148,.356,iron);
      box(-.73,.95,-1.759,.391,.243,.197,accent);
      box(-.73,1.03,-1.65,.263,.045,.024,open?0xffdb89:iron,open?1:0);
      for(let i=-2;i<=2;i++)box(-.73+i*.072,.896,-1.576,.041,.027,.05,cream);
      tube([.78,.739,-1.453],[.78,.787,-1.453],.11,.1,iron);
      tube([.78,.787,-1.453],[.78,.847,-1.453],.092,.044,ochre);
      box(.78,.862,-1.453,.041,.033,.04,cream);
      if(!open){
        for(let j=0;j<4;j++)box(0,1.052+j*.258,-2.02,2.14,.235,.064,walnut);
      }
    }
    function cabinet(){
      const paint=diner?oak:mint;
      box(left,1.27,-3.187,1.988,2.125,.46,diner?walnut:iron);
      for(const k of sides)box(left+k*.97,1.277,-2.912,.093,2.142,.371,paint);
      for(let j=0;j<3;j++){
        const y=.917+j*.396;
        box(left,y,-2.856,1.976,.078,.327,paint);
        for(let i=0;i<7;i++){
          if(i===3||(!open&&i>1))continue;
          const tint=diner?[ochre,teal,ruby]:[white,teal,oak];
          supply(left+(i-3)*.249,y+.043,-2.828,tint[(j+i)%3],(j+i)%3===0);
        }
      }
      sign(left,2.21,-2.791,1.497,.325,diner?'PANTRY':'CLINIC',accent,white);
    }
    function pantry(){
      // Slat crates with a knotted sack and the day's garden produce.
      for(const k of sides){
        const x=left+k*.439;
        shade(x,-1.772,.832,.51);
        box(x,.326,-1.777,.842,.63,.754,walnut);
        for(let i=0;i<4;i++)box(x,.113+.157*i,-1.386,.854,.12,.051,i%2?oak:0xbd7c43);
        for(const d of sides)box(x+d*.351,.349,-1.341,.082,.688,.056,cream);
        if(k===1){
          tube([x,.615,-1.732],[x,.949,-1.732],.302,.249,cream,9);
          tube([x,.949,-1.732],[x,1.061,-1.732],.249,.046,cream,9);
          tube([x,1.047,-1.732],[x,1.143,-1.732],.057,.11,oak);
          box(x,.804,-1.459,.281,.085,.044,ruby);
        }else if(open)for(let i=0;i<6;i++){
          const a=x+(i%3-1)*.213,b=-1.919+Math.floor(i/3)*.29;
          tube([a,.601,b],[a,.759,b],.079,.101,i%2?tomato:ochre,6);
          box(a,.779,b,.129,.034,.052,0x66974d);
        }
      }
    }
    function coffeeSign(){
      // Salvaged diner neon. The same cup is pressed into the counter.
      // The tubing survives a shutdown but the kitchen loses its glow.
      const z=-3.148,lit=open?1:0;
      box(0,3.204,-3.445,8.59,.654,.092,ruby);
      for(const s of sides){
        box(0,3.204+s*.314,-3.382,8.59,.043,.044,white);
        for(let j=0;j<3;j++){
          const w=3.08-.394*j;
          box(s*(.49+w/2),3.348-j*.149,-3.36,w,.066,.032,j===1?cream:tomato,lit);
        }
      }
      tube([0,3.185,-3.401],[0,3.185,-3.288],.596,.596,chrome,20);
      tube([0,3.185,-3.283],[0,3.185,-3.24],.557,.557,teal,20);
      tube([0,3.185,-3.234],[0,3.185,-3.21],.507,.507,ink,20);
      function neon(path,tint){
        for(let i=1;i<path.length;i++){
          tube([...path[i-1],z],[...path[i],z],.027,.027,open?tint:chrome,6,lit);
        }
      }
      neon([[-.36,2.981],[.358,2.981]],0xff7b44);
      neon([[.19,3.222],[.304,3.222],[.339,3.171],[.298,3.106],[.166,3.106]],white);
      neon([[-.292,3.249],[-.239,3.08],[-.137,3.026],[.083,3.026],[.158,3.08],[.203,3.249],[-.292,3.249]],white);
      for(let j=-1;j<=1;j++){
        const x=-.046+j*.131;
        neon([[x,3.315],[x-.051,3.401],[x+.011,3.488]],0xff9c51);
      }
      if(open)glow(0,3.19,z+.042,.866,0xf87d31);
    }
    function bar(){
      box(0,1.134,-3.092,2.119,2.142,.667,chrome);
      box(0,1.278,-2.72,1.91,1.636,.094,0x71332a);
      box(0,1.26,-2.642,1.66,.717,.079,ink);
      sign(0,1.965,-2.63,1.822,.42,'THE ICE MACHINE',ruby,open?0xffdfa4:cream,open);
      for(const k of sides){
        box(.69*k,1.264,-2.574,.083,.792,.074,open?0x9be1e2:chrome,open?1:0);
        if(open)glow(.69*k,1.29,-2.522,.459,0x69bdd8);
      }
      for(let i=-1;i<=1;i++){
        tube([i*.303,1.342,-2.57],[i*.303,1.656,-2.57],.038,.039,iron);
        box(i*.303,1.468,-2.536,.139,.167,.105,[ochre,tomato,teal][i+1]);
      }
      if(level>=2)for(let i=0;i<3;i++)supply(-.466+i*.127,.738,-1.859,teal,false);
      coffee(.479,.738,-1.498);
      if(open)box(.195,.754,-1.904,.348,.037,.244,white);
    }
    function range(){
      // Folded steel hood over the burner with a black stove pipe.
      const x=right;
      box(x,1.603,-3.333,2.139,1.829,.123,iron);
      box(x,2.419,-2.427,.527,.607,.471,iron);
      tube([x,2.012,-2.427],[x,2.312,-2.427],1.033,.376,chrome,6);
      box(x,1.991,-2.427,1.879,.117,1.127,iron);
      sign(x,2.136,-1.326,1.458,.272,'KITCHEN',walnut,white);
      box(x,.394,-1.789,1.711,.789,1.158,iron);
      box(x,.423,-1.188,1.638,.672,.066,ruby);
      box(x,.342,-1.144,1.317,.408,.047,ink);
      if(open){
        box(x,.344,-1.112,1.143,.23,.024,0xe75c1a,1);
        glow(x,.337,-1.065,.686,0xf55a1b);
      }
      for(let j=-2;j<=2;j++)tube([x+j*.286,.657,-1.15],[x+j*.286,.657,-1.078],.057,.057,cream,8);
      box(x,.784,-1.786,1.79,.083,1.176,chrome);
      for(const k of sides){
        const u=x+k*.403;
        tube([u,.824,-1.796],[u,.87,-1.796],.292,.29,ink,10);
        if(k===1&&level<3)continue;
        tube([u,.874,-1.796],[u,1.21,-1.796],.238,.263,k<0?teal:tomato,10);
        box(u,1.139,-1.796,.664,.061,.111,iron);
        tube([u,1.206,-1.796],[u,1.263,-1.796],.279,.139,cream,10);
        tube([u,1.255,-1.796],[u,1.316,-1.796],.068,.047,ink);
        if(open)for(let i=0;i<5;i++)glow(u-.103,1.261,-1.806,.199,[i/5,.7,.5],[5,i/5,i,0],5);
      }
    }
    function booth(side){
      const x=side*3.908;
      for(const z of [-.65,1.131]){
        const back=z+(z<0?-.246:.246);
        box(x,.19,z,.993,.379,.568,walnut);
        box(x,.431,z,1.012,.137,.595,tomato);
        box(x,.651,back,.991,.924,.17,ruby);
        box(x,1.11,back,.997,.069,.19,cream);
      }
      tube([x,0,.237],[x,.739,.237],.082,.069,iron);
      box(x,.739,.237,1.017,.09,.877,chrome);
      box(x,.792,.237,1.005,.03,.864,cream);
      coffee(x-.252*side,.814,.202);
      supply(x+.244*side,.814,.254,ruby,false);
    }
    function mural(){
      // Long painted transom over the bunks. The hills repeat the silhouette
      // of the pines outside, with individual copper strips between panels.
      const base=2.721;
      box(0,3.217,-3.451,8.39,1.104,.082,teal);
      box(0,3.216,-3.402,8.28,.985,.024,0x5c9f9c);
      box(0,2.967,-3.38,8.28,.485,.022,0xe8a465);
      tube([0,3.182,-3.37],[0,3.182,-3.34],.383,.383,0xffdf91,20);
      for(const side of sides){
        for(let j=0;j<6;j++){
          const x=side*(.697*j+.147),h=3.099+.327*Math.sin(j*1.324);
          const ridge=-3.322+.004*(j+side*.31),peak=[x,h,ridge];
          quad([Math.max(-4.151,x-1.021),base,ridge],[Math.min(4.151,x+1.021),base,ridge],peak,peak,teal);
        }
        for(let j=0;j<13;j++){
          const x=side*(.546+.282*j),h=.145+.531*Math.abs(Math.sin(j*1.635+side))*(.5+j/20);
          const z=-3.271+.003*j,tip=[x,base+h,z];
          quad([x-.173,base,z],[x+.173,base,z],tip,tip,j%2?0x175152:0x113d40);
        }
        box(0,3.217+side*.509,-3.202,8.404,.063,.112,cream);
      }
      for(let j=0;j<10;j++)box((j-4.5)*.926,3.217,-3.209,.039,1.043,.074,oak);
    }
    function repairs(){
      drawers(left,-1.745,1.728,teal);
      // The clinic doubles as a roof repair station. Shingles and a hammer
      // stay on the rolling bench alongside the first-aid case.
      box(left-.373,.944,-1.769,.629,.402,.363,teal);
      box(left-.373,1.169,-1.769,.243,.072,.061,iron);
      box(left-.373,.951,-1.573,.218,.071,.035,white);
      box(left-.373,.951,-1.57,.072,.216,.035,white);
      for(let i=0;i<4;i++)box(left+.347,.766+i*.048,-1.883+i*.041,.535,.043,.352,i%2?0x5f7176:iron);
      box(left+.272,.77,-1.469,.537,.048,.062,oak);
      box(left+.503,.778,-1.469,.107,.072,.223,iron);
      // An extension ladder propped in the corner.
      for(const k of sides)beam([-3.773+k*.209,.035,-1.205],[-3.773+k*.209,2.476,-2.359],.041,ochre);
      for(let i=0;i<8;i++){
        const y=.274+i*.289,z=-1.195-y*.471;
        beam([-3.981,y,z],[-3.565,y,z],.031,cream);
      }
    }
    function housing(){
      // Leave the open book on the desk, with extra key hooks as housing grows.
      box(0,1.502,-3.319,2.031,1.861,.191,walnut);
      box(0,1.53,-3.21,1.918,1.469,.062,oak);
      sign(0,2.186,-3.106,1.712,.359,'HOUSING',teal,white);
      for(let i=0;i<level+1;i++){
        const x=(i%3-1)*.519,y=i<3?1.866:1.419;
        box(x,y,-3.158,.316,.092,.057,cream);
        beam([x,y-.039,-3.141],[x,y-.257,-3.033],.021,ochre);
        box(x,y-.212,-3.062,.162,.159,.063,i%2?teal:ruby);
      }
      box(0,.751,-1.8,.583,.03,.349,ruby);
      for(const k of sides)box(k*.133,.784,-1.8,.252,.049,.32,white);
      pot(.687,.741,-1.88,.133);
    }
    function bunks(){
      const x=right,z=-1.917;
      const top=level>=3?1.814:1.016;
      shade(x,z,1.676,1.188);
      for(const k of sides)for(const d of sides){
        const u=x+k*1.009,v=z+d*.503;
        box(u,top/2,v,.073,top,.071,iron);
        box(u,top,v,.089,.089,.089,cream);
      }
      for(let i=0;i<(level>=3?2:1);i++){
        const y=.423+i*.859;
        box(x,y,z,2.059,.102,1.038,iron);
        box(x,y+.132,z,1.973,.164,.957,white);
        box(x+.708,y+.281,z,.39,.119,.791,cream);
        box(x-.268,y+.238,z,1.486,.052,1.056,teal);
        box(x-.268,y+.097,z+.506,1.486,.281,.052,teal);
        for(const offset of [.196,.262]){
          box(x+offset,y+.268,z,.037,.018,1.061,white);
          box(x+offset,y+.101,z+.541,.037,.296,.023,white);
        }
        beam([x+.994,y+.359,z+.502],[x+.994,y+.359,z-.502],.029,iron);
      }
      if(level>=3){
        for(const k of sides)beam([x-.586+k*.181,.019,-1.117],[x-.586+k*.181,1.632,-1.356],.032,ochre);
        for(let i=0;i<5;i++){
          const y=.228+i*.292,b=-1.118-y*.144;
          beam([x-.768,y,b],[x-.404,y,b],.024,cream);
        }
      }else sign(x,1.394,-3.311,1.141,.244,'QUIET',iron,white);
      // The old motel extractor fan still turns above the clinic bunks.
      const blade=[1,x,2.151,-3.164];
      box(x,2.151,-3.339,.929,.941,.154,teal);
      tube([x,2.151,-3.29],[x,2.151,-3.229],.393,.393,ink,12);
      for(const k of sides){
        box(x+k*.19,2.151,-3.173,.332,.108,.055,chrome,0,open?blade:kit.still);
        box(x,2.151+k*.19,-3.173,.108,.332,.055,chrome,0,open?blade:kit.still);
      }
      tube([x,2.151,-3.162],[x,2.151,-3.076],.082,.082,ochre);
      for(let i=-2;i<=2;i++)box(x+i*.143,2.151,-3.059,.019,.77,.023,iron);
    }
    function bench(side){
      const x=3.884*side;
      for(const k of sides)box(x,.218,.235+k*.724,.652,.423,.125,walnut);
      box(x+.324*side,.704,.235,.101,.69,1.883,teal);
      for(let j=-1;j<=1;j++)box(x+j*.257,.467,.235,.23,.109,1.869,oak);
      box(x,.665,.77,.429,.284,.4,cream);
      box(x,.857,.788,.424,.11,.423,mint);
      pot(x,0,1.907,.269);
    }

    cabinet();
    counter();
    pendant(-1.394,2.474,-1.386);
    pendant(1.336,2.475,-1.424);
    if(diner){
      coffeeSign();
      pantry();
      bar();
      range();
      sides.forEach(booth);
    }else{
      mural();
      repairs();
      housing();
      bunks();
      sides.forEach(bench);
    }
  }
  window.VacancyWalkWard={build};
})();
