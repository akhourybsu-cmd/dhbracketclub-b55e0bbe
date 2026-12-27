// Three useful objects in each room. These only route to existing screens.
// Joining, spending or trading still needs the usual explicit action there.
(() => {
  'use strict';
  const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
  const titles={'Motel office':'Office',Diner:'Diner',Clinic:'Clinic',Garage:'Garage',Courtyard:'Bob’s depot'};
  const stations={
    'Motel office':[
      ['Board','board','nav','board'],
      ['Front desk','radio','desk'],
      ['Journal','journal','nav','journal']
    ],
    Diner:[
      ['Pantry','crate','mission','pantry'],
      ['Counter','meal','hub-place','bar'],
      ['Cook','meal','mission','meal']
    ],
    Clinic:[
      ['Roof','tool','mission','clinic'],
      ['Housing','home','hub-place','housing'],
      ['Crew','users','nav','survivors']
    ],
    Garage:[
      ['Battery','bolt','mission','install'],
      ['Armory','shield','hub-place','armory'],
      ['Trade','crate','hub-place','trade']
    ],
    Courtyard:[
      ['Garden','leaf','mission','garden'],
      ['Depot','crate','hub-place','depot'],
      ['Cistern','wave','mission','cistern']
    ]
  };
  function actions(room,state){
    return stations[room].map(([label,icon,action,id])=>{
      if(action==='mission'){
        const c=state.colony;
        // Keep the van useful throughout its story and after the repair.
        if(id==='install'){
          if(c.van)return {label:'Ferry run',icon:'crate',action:'mission',id:'ferry',name:'Trade at the ferry'};
          if(!c.battery)id='depot';
        }
        if(id==='garden'&&c.garden>=2)return {label:'Stores',icon,action:'ledger',id:'stores',name:'Check the stores'};
        const job=window.ColonyEngine.MISSIONS.find(m=>m.id===id);
        if(!job||!window.VacancyWorld.visible(state,job))return {label:'Shifts',icon,action:'place',id:room};
        return {label,icon,action,id,name:job.name};
      }
      return {label,icon,action,id,name:action==='hub-place'?window.VacancyWorld.place(id).name:label};
    });
  }
  function move(p,dx,dz){
    return {x:clamp(p.x+dx,-2.9,2.9),z:clamp(p.z+dz,-.55,3.1)};
  }
  function enter(p,place){
    const door=window.VacancyMotelPaths.stops.find(s=>s.place===place);
    if(!door)return;
    const outside=window.VacancyWalk.start();
    const fromDoor=p&&!p.room&&window.VacancyWalk.near(p)?.place===place;
    outside.x=fromDoor?p.x:door.x;
    outside.z=fromDoor?p.z:door.z;
    outside.yaw=Math.PI;
    return {...window.VacancyWalk.start(),room:place,x:0,z:2.5,outside};
  }
  function build(place,kit,snapshot){
    window.VacancyWalkLobby.build(place,kit,snapshot);
    if(place==='Garage'||place==='Courtyard')window.VacancyWalkDepot.build(place,kit,snapshot);
    if(place==='Diner'||place==='Clinic')window.VacancyWalkWard.build(place,kit,snapshot);
  }
  window.VacancyWalkRooms={titles,actions,move,enter,build};
})();
