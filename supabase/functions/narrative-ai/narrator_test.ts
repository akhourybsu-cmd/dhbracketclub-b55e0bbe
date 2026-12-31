// Optional gateway smoke check. Uses fictional fixtures only, no DB or member credentials.
// deno run --allow-env=LOVABLE_API_KEY --allow-net=ai.gateway.lovable.dev narrator_test.ts
import { narratorCompletion,narratorContext,narratorReply,type RecordView } from "./narrator.ts";

if(import.meta.main){
  const key=Deno.env.get("LOVABLE_API_KEY");
  if(!key)throw Error("The managed gateway is not configured here.");
  const view:RecordView={
    id:"fixture",revision:2,mine:"gm",earlier:false,chapters:[],
    scene:{place:"The Gilded Horn",opening:"A phone rings.",question:"Who picks up?",focus:"boilon",cast:["boilon","klassic"]},
    parts:[{name:"StayKlassic",id:"klassic",about:"Filmmaker"},{name:"Boilón",id:"boilon",about:"His friend"}],
    cards:[{id:"tony",stage:"seen",kind:"Person",name:"Tony Madone",text:"The host at the table."},
      {id:"darla",stage:"seen",kind:"Person",name:"Darla",text:"The waitress."}],
    messages:[{seq:2,speaker:"Game master",kind:"gm_narration",body:"Darla leaves for the night. Tony stays at the table."}],
  };
  const directions=[
    "ok so um have tony ask boilon if he'll answer the phone don't have him pick it up yet",
    "Darla has been sitting here the entire time. She reaches for the phone.",
  ];
  for(const [index,input] of directions.entries()){
    const context=narratorContext(view,input,"boilon",[]);
    const response=await fetch("https://ai.gateway.lovable.dev/v1/chat/completions",{
      method:"POST",headers:{Authorization:"Bearer "+key,"Content-Type":"application/json"},
      body:JSON.stringify(narratorCompletion(context,input)),signal:AbortSignal.timeout(22000),
    });
    if(!response.ok)throw Error("Gateway HTTP "+response.status);
    const review=narratorReply((await response.json())?.choices?.[0]?.message?.content,input,context);
    if(!review)throw Error("Unusable narration");
    if(!index && (!review.draft.includes("Boilón") || !/Tony/i.test(review.draft)))throw Error("Lost name or intent");
    if(index && !review.issues.length && !review.clarify)throw Error("Missed a direct contradiction");
    console.log("Synthetic narrator check",index+1,review.draft,review.issues.map(i=>i.message),review.clarify);
  }
}
