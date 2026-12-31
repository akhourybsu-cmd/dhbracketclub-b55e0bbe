// Explicit provider smoke test. Run only in the managed, secret-bearing
// test environment. No real scenes, auth credentials or game state involved.
import { editCompletion, editLine, npcCompletion, npcLine, perspective } from "./flamingo.ts";

async function complete(payload: ReturnType<typeof npcCompletion | typeof editCompletion>) {
  const key = Deno.env.get("LOVABLE_API_KEY");
  if (!key) throw Error("LOVABLE_API_KEY unavailable in test runtime");
  const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
    method:"POST", headers:{Authorization:"Bearer " + key, "Content-Type":"application/json"},
    body:JSON.stringify(payload), signal:AbortSignal.timeout(22000),
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw Error("AI gateway HTTP " + response.status);
  }
  const result = await response.json();
  console.log(response.status, result.model ?? payload.model);
  return result.choices?.[0]?.message?.content;
}

if (import.meta.main) {
  for (const [id,name,description] of [
    ["tony","Tony","Host deciding whether to risk his people."],
    ["darla","Darla","Waitress closing the restaurant."],
    ["catalina","Catalina","Studio negotiator speaking by phone."],
    ["slick","Slick","Nervous broker who never saw the film."],
    ["donnie","Donnie","Recorded warning about a bad deal at a studio. No live contact."],
  ] as const) {
    const scene = perspective({person:{name,description}, place:"The Gilded Horn",
      opening:"The projector is broken and a film can rests on the table.",
      question:"Who can vouch for the film?", recent:[{speaker:"Guest",kind:"player",body:"Did you see that film yourself?"}]},id);
    const request = npcCompletion(scene,id);
    const line = npcLine(await complete(request),scene);
    if (!line) throw Error("Invalid reply for " + id);
    console.log(id,line);
  }
  for (const [mode,text] of [["narrate","the lights go out the phone keeps ringing"],["say","nah nah im good"]]) {
    const line = editLine(await complete(editCompletion(text,mode)),text,2500);
    if (!line || line===text) throw Error("No safe improvement for " + mode);
    console.log(mode,line);
  }
}
