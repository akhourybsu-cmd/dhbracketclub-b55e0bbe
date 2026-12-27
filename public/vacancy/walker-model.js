// A single district-scale traveller, rigged in the shared street vertex buffer.
// The camera controller supplies ground distance as a phase in radians. One
// cycle covers 1.32 metres with a short supporting phase and a running lift.
(() => {
  'use strict';

  const shader = `
    float pace=clamp(walking,0.,1.);
    float stride=walker.w;
    float stepCos=cos(stride);
    float drop=pace*(.009+.088*stepCos*stepCos);
    float sway=.012*pace*sin(stride);
    float breathe=.004*(1.-pace)*sin(time*2.);
    float side=pivot.x<0.?-1.:1.;
    if(joint<12.5){
      // Shadow follows the root rather than bobbing with the coat.
      p.x+=sway;
    }else if(joint<15.5){
      // Plant the boot in world space for part of a cycle. Lift it on the
      // return stroke. Equal thigh and shin lengths give a closed-form
      // two-link solution whose knee always folds toward the forward axis.
      float cycle=fract(stride*.159154943+step(0.,side)*.5+.5);
      float air=max(0.,(cycle-.4)/.6);
      float lift=sin(air*3.14159265)*pace;
      float reach=cycle<.4?cycle/.4:1.-air*air*(3.-2.*air);
      vec2 foot=vec2(.12+.137*lift,(reach-.5)*.528*pace);
      vec2 hip=vec2(.52-drop,0.);
      vec2 halfLeg=(foot-hip)*.5;
      float d2=dot(halfLeg,halfLeg);
      vec2 bend=vec2(-halfLeg.y,halfLeg.x)*sqrt(max(0.,.04/d2-1.));
      vec2 knee=hip+halfLeg+bend;
      bool thigh=joint<13.5;
      vec2 leg=(thigh?knee-hip:foot-knee)*5.;
      mat2 jointTurn=mat2(-leg.x,-leg.y,leg.y,-leg.x);
      vec2 origin=thigh?hip:knee;
      if(joint>14.5){
        origin=foot;
        jointTurn=rotate(-.30*lift*cos(air*3.14159265));
      }
      p.yz=origin+jointTurn*(p.yz-pivot.yz);
      n.yz=jointTurn*n.yz;
      p.x+=sway*clamp((p.y-.12)*2.5,0.,1.);
    }else{
      float swing=side*stepCos*pace;
      float turn=.13*pace*stepCos;
      if(joint<17.5){
        // Counter-swing at the shoulder, with a softer bend at the elbow.
        if(joint>16.5){
          vec2 elbow=vec2(.602,0.);
          mat2 hinge=rotate(.135*pace-.105*swing);
          p.yz=elbow+hinge*(p.yz-elbow);
          n.yz=hinge*n.yz;
        }
        mat2 shoulder=rotate(-.62*swing+.021*sin(time*2.3+side)*(1.-pace));
        p.yz=pivot.yz+shoulder*(p.yz-pivot.yz);
        n.yz=shoulder*n.yz;
      }else if(joint>19.5){
        turn=.067*sin(time*1.27)*(1.-pace)+.026*pace*stepCos;
        p.y+=breathe*.42;
      }else if(joint>18.5){
        p.y+=.007*pace*sin(2.*stride-.53);
      }
      mat2 twist=rotate(turn);
      p.xz=twist*p.xz;
      n.xz=twist*n.xz;
      p.y+=breathe-drop;
      p.x+=sway;
      p.z-=max(0.,p.y-.52)*.062*pace;
    }
    mat2 heading=rotate(walker.z);
    p.xz=heading*p.xz+walker.xy;
    n.xz=heading*n.xz;`;

  function build({box,tube,beam,quad},{coat=0xe8a039}={}) {
    const sole=0x18262a, denim=0x385563, iron=0x263c3c, skin=0xb5754a;
    const hide=0x683820, saddle=0x99502d, brass=0xf4aa38, tape=0xffedaa;
    const scarf=0x9f3523, olive=0x396755;
    const torso=[18,0,0,0], pack=[19,0,0,0], head=[20,0,0,0];
    const sides=[-1,1];

    // A low, faceted contact patch clears the highest painted stripe at .068.
    const shadow=[12,0,0,0], center=[0,.071,0];
    const rim=i=>[.262*Math.sin(i*Math.PI/6),.071,.22*Math.cos(i*Math.PI/6)];
    for(let i=0;i<12;i++)quad(center,rim(i),rim(i+1),center,0x253434,1,shadow,undefined,[0,1,0]);

    for(const side of sides){
      const x=side*.078;
      const thigh=[13,x,.52,0],shin=[14,x,.32,0],foot=[15,x,.12,0];
      tube([x,.306,0],[x,.544,0],.061,.078,denim,7,0,thigh);
      tube([x,.11,0],[x,.33,0],.054,.06,denim,7,0,shin);
      // Rubber gaiters, pull tabs, tread, toe cap and ankle strapping.
      tube([x,.111,0],[x,.246,0],.06,.069,iron,7,0,shin);
      tube([x,.227,0],[x,.253,0],.072,.073,hide,7,0,shin);
      box(x,.243,.067,.031,.058,.019,brass,0,shin);
      box(x,.092,-.036,.129,.036,.199,sole,0,foot);
      box(x,.137,-.017,.126,.076,.159,hide,0,foot);
      box(x,.124,-.099,.129,.058,.066,iron,0,foot);
      box(x,.158,-.063,.129,.026,.026,brass,0,foot);

      const a=.176*side, arm=[16,a,.747,0], hand=[17,a,.747,0];
      tube([a,.591,0],[a,.747,0],.061,.074,coat,7,0,arm);
      tube([a,.747,0],[a,.793,0],.074,.032,coat,7,0,arm);
      tube([a,.658,0],[a,.684,0],.071,.073,tape,7,0,arm);
      tube([a,.601,0],[a,.471,-.039],.06,.053,coat,7,0,hand);
      tube([a,.467,-.042],[a,.495,-.032],.055,.056,iron,7,0,hand);
      tube([a,.407,-.063],[a,.466,-.044],.041,.049,hide,6,0,hand);
      box(a-side*.033,.446,-.084,.044,.047,.039,saddle,0,hand);
    }

    // Oilskin shell with separate storm flap, high-vis tape and brass snaps.
    tube([0,.418,0],[0,.579,0],.194,.139,coat,10,0,torso);
    tube([0,.445,0],[0,.473,0],.188,.18,tape,10,0,torso);
    tube([0,.571,0],[0,.741,0],.14,.163,coat,10,0,torso);
    tube([0,.733,0],[0,.808,0],.17,.109,coat,10,0,torso);
    tube([0,.542,0],[0,.58,0],.161,.149,hide,10,0,torso);
    box(0,.561,-.152,.061,.047,.019,brass,0,torso);
    beam([0,.591,-.144],[0,.756,-.166],.012,saddle,torso);
    for(const y of [.616,.674,.729])box(0,y,-.168,.017,.017,.011,brass,0,torso);
    for(const side of sides){
      const x=side*.111;
      beam([x,.571,-.097],[x,.765,-.128],.031,hide,torso);
      beam([x,.765,-.128],[x,.789,.126],.032,hide,torso);
      box(x,.671,-.136,.045,.044,.025,brass,0,torso);
      box(x,.66,-.151,.027,.02,.009,iron,0,torso);
    }
    tube([0,.765,0],[0,.831,0],.127,.14,scarf,9,0,torso);
    tube([0,.816,0],[0,.843,0],.141,.117,0xe46836,9,0,torso);
    beam([-.041,.796,-.123],[-.079,.709,-.155],.035,scarf,torso);

    // Weathered canvas pack with a rolled blanket, twin straps and a
    // shuttered storm lantern clipped to the outside for the walk at night.
    box(0,.623,.174,.273,.286,.148,saddle,0,pack);
    box(0,.607,.249,.236,.184,.059,hide,0,pack);
    box(0,.674,.265,.257,.079,.054,0xca7643,0,pack);
    tube([-.182,.779,.179],[.182,.779,.179],.066,.066,olive,8,0,pack);
    for(const side of sides){
      const x=.081*side;
      tube([x-.015,.779,.179],[x+.015,.779,.179],.071,.071,hide,8,0,pack);
      box(x,.617,.293,.032,.198,.018,hide,0,pack);
      box(x,.594,.306,.043,.046,.014,brass,0,pack);
      box(x,.594,.316,.024,.02,.011,hide,0,pack);
    }
    box(0,.659,.295,.082,.038,.016,tape,0,pack);
    box(.142,.557,.237,.078,.151,.074,iron,0,pack);
    box(.147,.559,.242,.084,.079,.087,0xffc252,1,pack);
    box(.147,.61,.242,.094,.024,.097,brass,0,pack);
    box(.147,.56,.289,.011,.089,.009,iron,0,pack);

    // Tapered cheeks and ears under a wide storm brim. The head follows
    // the heading independently so it stays level above the moving pack.
    tube([0,.824,-.017],[0,.937,-.014],.094,.125,skin,10,0,head);
    tube([0,.932,-.014],[0,1.002,-.01],.125,.115,skin,10,0,head);
    box(0,.931,.063,.199,.144,.119,0x44281e,0,head);
    for(const side of sides){
      box(side*.108,.909,-.013,.043,.066,.049,skin,0,head);
      box(side*.099,.953,-.047,.037,.091,.051,0x44281e,0,head);
      box(side*.046,.927,-.128,.023,.031,.017,sole,0,head);
      box(side*.046,.948,-.127,.044,.011,.017,hide,0,head);
    }
    box(0,.9,-.133,.031,.03,.033,0xc98858,0,head);
    tube([0,.959,.007],[0,1.001,-.006],.197,.151,coat,12,0,head);
    tube([0,.962,.007],[0,.976,.003],.198,.192,hide,12,0,head);
    tube([0,.993,0],[0,1.087,0],.15,.122,coat,12,0,head);
    tube([0,1.085,0],[0,1.125,0],.124,.071,coat,12,0,head);
    tube([0,1.006,0],[0,1.044,0],.152,.142,iron,12,0,head);
    box(0,1.026,-.145,.093,.063,.045,iron,0,head);
    box(0,1.026,-.172,.068,.039,.017,0xffebaa,1,head);
    box(0,1.027,.148,.075,.022,.014,tape,0,head);
  }
  window.VacancyWalkerModel={build,shader};
})();
