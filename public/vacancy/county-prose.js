// Old reports can outlive their leads. Recognize the released lines exactly,
// never infer an old choice from current standing or from another visit.
(() => {
  'use strict';
  const W = globalThis.VacancyWorld;
  const county = globalThis.VacancyCounty;
  const prior = {
    'lead-enclave-0':{
      lead:'Find the school satchel that went through the returns hatch. Decide whether to open the envelope addressed to the manager.',
      end:'The returns clerk turns the satchel inside out. Three pencils, a house key and a dry envelope tumble into the tray.',
      decisions:['The clerk remembers that the seal was intact.','The map leads to a stocked delivery van. Someone has noted its new visitors.']
    },
    'lead-enclave-1':{
      lead:'A stranded traveler says one voice in the chorus just spoke her name. Bring her back to hear the next chime.',
      end:'The next chime sounds. The traveler answers in harmony. For one whole verse, every voice in the station sings her part.'
    },
    'lead-enclave-2':{
      lead:'Recover the groundskeeper’s cassette before a tow crew empties the clubhouse.',
      end:'The last play on the groundskeeper’s tape is a rain delay that has lasted eleven years. Someone recorded the names of the shelters over the commercials.'
    },
    'lead-mutant-0':{
      lead:'Identify who scratched the makers’ marks off a shipment of filters meant for the motel.',
      end:'A red thumbprint survives beneath the last filter. The apprentice points out her own mark and the freight tag pasted over it.'
    },
    'lead-mutant-1':{
      lead:'Sound a new ferry channel with a pilot whose missing brother appears in a stranger’s debt book.',
      end:'The pilot names the new channel for his brother. He gives the motel the first chart and keeps the one with the coffee ring.'
    },
    'lead-mutant-2':{
      lead:'Deliver a pair of ground lenses to a clinic patient in time to see Friday’s show.',
      end:'With the new lenses in place, the patient laughs before the rest of the room. He can finally see the man holding up the moon.'
    },
    'lead-wild-0':{
      lead:'Follow the herd through a flood to mark a high route for the motel’s van.',
      end:'The herd climbs single file, stopping at every flooded turn until the crew has tied another strip of cloth to a branch.'
    },
    'lead-wild-1':{
      lead:'Trace a missing equipment-locker tag to a courthouse gutter. Bring a trade the flock will take.'
    },
    'lead-wild-2':{
      lead:'Learn which whistle means rising water before sending a crew into a culvert for salvage.'
    },
    'lead-hive-0':{
      lead:'Collect shed comb to seal the clinic roof. The sample in the potters’ shed shows which cells have already been abandoned.',
      end:'A strip of empty comb seals the seam above bed six. Even in the rain it casts honey-colored squares across the blanket.'
    },
    'lead-hive-1':{
      lead:'Retrieve a length of shed silk for a torn rescue sling before the water reaches the dye floor.',
      end:'The sling comes out of the dye house a violent pink. The clinic votes to keep it that way.'
    },
    'lead-hive-2':{
      lead:'Find out why half the orchard has fallen silent before the next blossom opens.',
      end:'The hives are quiet because the workers have moved below the frost line. Warm air rises from a hundred pinholes around the roots.'
    },
    'lead-insurgent-0':{
      lead:'Carry their tide log inland. Decide whether the copy you leave at the motel should include the names of their local pilots.',
      end:'A pilot delivers the tide log in a bread tin. The tide marks are in pencil. The names are written in ink.',
      decisions:['The pilots agree to guide future visits.','The buyer pays in full. A patrol is already asking about the pilot list.']
    },
    'lead-insurgent-1':{
      lead:'Find an accessible station shelter before the next family train comes through.'
    },
    'lead-insurgent-2':{
      lead:'A passenger arrived without the suitcase containing her papers. Find out who claimed it at customs.',
      end:'The customs clerk finds the suitcase in the lost property office. Someone has been signing out the papers one page at a time.'
    },
    'lead-regime-0':{
      lead:'Escort a family to a hearing and discover whose seal the gate will honor.',
      end:'The gate clerk accepts a county library stamp. For the first time in weeks, the whole family walks through together.'
    },
    'lead-regime-1':{
      lead:'Two households have the same ration number. Find the original ledger before one allocation disappears.',
      end:'A stain joins two pages of the ledger. In the steam from a tea kettle, the second household gets its number back.'
    },
    'lead-regime-2':{
      lead:'Get a feverish traveler to Mercy Hill before curfew and learn what a lit clinic window costs its neighbors.'
    },
    'lead-town-0':{
      lead:'Inez slides two brass passes across the bar. A collector bearing a road seal came for a ferry passenger. Find the damp passbook and ask who sent him.'
    },
    'lead-town-1':{
      lead:'Return a missing prescription case to the right stallholder before the Saturday board gets washed.'
    },
    'lead-town-2':{
      lead:'Follow a patient’s directions to a hidden equipment cabinet at the fairground first-aid stand.'
    },
    'lead-bandit-0':{
      lead:'Bring back both copies of a toll receipt and choose who gets the evidence.',
      end:'The carbon paper is still good. Held against the motel sign, the copies show two different tolls for the same crossing.',
      decisions:['The drivers agree to carry news for the motel.','The office pays to bury its mistake. A clerk copies the motel address.']
    },
    'lead-bandit-1':{
      lead:'A sold-out matinee has an empty front row. Follow the usher who kept the ticket stubs.',
      end:'Every seat in the front row was sold to a single gentleman. He brings a different neighbor to the pictures every week.'
    },
    'lead-bandit-2':{
      lead:'Prove the motel’s van belongs to the colony before the tow-yard auction.'
    },
    'lead-strand-0':{
      lead:'A boat pilot asks for the original record that could clear her brother’s name. Ask him first what he wants done with it.',
      end:'The pilot’s brother asks for his own page back. He folds it into a boat and sets it on the river himself.'
    },
    'lead-strand-1':{
      lead:'A refrigeration worker wants safe passage for her shift and has a plan for keeping the clinic’s medicines cold.'
    },
    'lead-strand-2':{
      lead:'A former guest wants to return for the names in her room register. Let her choose who receives the copy.',
      end:'The former guest picks the recipients herself. The last envelope goes to a room at the motel that nobody knew was occupied.'
    }
  };

  // A printed note in ten of the original records ran into the next column.
  // Match both complete notes before dropping the unrelated third group.
  function cleanNote(faction, text, other, kind) {
    for (const link of faction.links) {
      if ((other && other !== link.name) || (kind && kind !== link.kind)) continue;
      if (text === link.note || text === link.note.replace('tow-yard', 'tow- yard')) return link.note;
      for (const next of faction.links) {
        if (next !== link && text === link.note + ' ' + next.name + '. ' + next.note) return link.note;
      }
    }
  }

  function evidence(item) {
    // A return visit from the opposite end can update the text but leave
    // the pair's original from/to order intact.
    for (const f of county) {
      if (f.name !== item.from && f.name !== item.to) continue;
      const clean = cleanNote(f, item.note, f.name === item.from ? item.to : item.from, item.kind);
      if (clean) return clean;
    }
    return item.note;
  }

  function token(r, text) {
    if (r.outcome !== 'Overheard') return text;
    const f = county.find(group => 'lead-' + group.id === r.missionId);
    return f ? cleanNote(f, text) ?? text : text;
  }

  function decision(r) {
    if (r.title === 'The passenger list' && r.outcome === 'Returned' &&
        r.story === 'The ferryman tucks the list under his coat. “You ever need a hand, just ask.”') return W.reportText.list;
    if (r.outcome !== 'Decision') return r.story;
    for (const [id, row] of Object.entries(W.decisions)) {
      if (row[0] !== r.title) continue;
      const choice = prior['lead-' + id]?.decisions?.indexOf(r.story);
      if (choice >= 0) return row[3 + choice];
    }
    return r.story;
  }

  function report(r) {
    if (r.missionId === 'town') return decision(r);
    const m = W.missions.find(mission => mission.id === r.missionId);
    if (!m || !r.story) return r.story;
    const f = county.find(group => group.id === m.faction);
    const old = prior[m.id];
    if (r.outcome === 'Overheard') {
      const at = ' at The Ice Machine · ';
      const [source, lead] = r.story.split(at);
      if (old?.lead && lead === old.lead && r.story === source + at + lead) return source + at + m.description;
      return r.story;
    }
    if (r.outcome === 'Failure' && r.story === 'A second set of tracks follows the crew into ' + f.place +
        '. An unfamiliar voice calls the motel’s room numbers over the radio. The crew turns back before the next roll call.') return W.reportText.failure;
    if (!['Costly success','Clean success','Exceptional success'].includes(r.outcome)) return r.story;
    const clear = r.outcome !== 'Costly success';
    if (m.id === 'waterway' && r.story === 'A chalk mark on the water can reads MOTEL. The ferry keeper waves as the crew takes the path home.') return W.reportText.water;
    if (m.id === 'lead-town-0') {
      if (clear && r.story === 'The ferryman identifies a Tally House collector. A Turnpike officer honors the seal. The crew recovers the passenger list.') return W.reportText.clearFerry;
      if (!clear && r.story === 'The crew dries the passbook by the stove. The collector was gone before anyone could identify him.') return W.reportText.costlyFerry;
      return r.story;
    }
    const start = (old?.end || m.ending) + (clear ? ' The crew verifies a connection. ' : ' One witness offers a secondhand account. ');
    if (!r.story.startsWith(start)) return r.story;
    const note = cleanNote(f, r.story.slice(start.length));
    return note ? W.fieldReport(m, clear, note) : r.story;
  }

  globalThis.VacancyCountyProse = { evidence, report, token };
})();
