// Keep IDs and route order stable. The motel archives each ending by call ID and route.
globalThis.VacancyCalls = [
  {
    id:'lunchpail', faction:'town-0', title:'The lunch pail', caller:'Inez Vale',
    intro:'That blue lunch pail’s on my last boat again. Ride over with it, will you? Yesterday it came back with eleven spoons.',
    first:['Ride the last crossing','Composure','Dexterity','A girl takes the pail to a stranded road crew. Her dad needs a cook to keep the men working or a boat big enough to haul the grader home.'],
    routes:[
      ['Bring the diner out','Strength','Charisma','Carry a stove across and put the coffee on while the crew lays gravel.','By supper there’s a table on the new stretch of road. The blue pail comes back full of dumplings.','food'],
      ['Borrow the cattle scow','Charisma','Intelligence','Ask the stockmen to take the crew and their grader instead of cattle.','Inez photographs eleven men in identical coats as the scow docks. The girl picks out her dad before the picture’s dry.','favor']
    ]
  },
  {
    id:'doublebill', faction:'mutant-2', title:'A wedding on reel three', caller:'Dot Bell',
    intro:'I put on a western and there I was, getting married in my good shoes. Can you find the rest of that film?',
    first:['Search the cutting room','Intelligence','Dexterity','Under the workbench, Dot finds a box of home movies. The rest of her wedding is wound onto a reel with half the county’s birthdays.'],
    routes:[
      ['Put on a midnight show','Composure','Charisma','Keep the projector running while Dot calls out the names.','Three rows of parked cars blink their lights when the bride comes on. Dot sends the spare projector belts home with the crew.','parts'],
      ['Splice the films by hand','Dexterity','Intelligence','Cut a reel for each family. Dot still has their addresses on file.','A baker watches his mother teach him to braid a loaf. By morning there’s a warm one on the motel counter.','food']
    ]
  },
  {
    id:'shoes', faction:'enclave-0', title:'Left feet only', caller:'Eddie Knox',
    intro:'Forty left boots on the floor at Vale’s. I’ve counted twice. Would you have a look up the chute before the dead bring any more?',
    first:['Follow the shoe chute','Dexterity','Composure','Forty right boots are wedged in the grille. Some of the soles are coming loose. Eddie listens for the closing chime. Until then, nothing leaves.'],
    routes:[
      ['Sort the pairs at closing','Intelligence','Composure','Match the sizes after the chime, before the clerks return.','A market porter tries on his first dry pair in weeks. He offers the motel the use of his cart anytime.','favor'],
      ['Roll up the good leather','Strength','Dexterity','Take the good leather to the market cobbler at closing.','The cobbler fits a patch to every leaky boot in line. Eddie cuts himself a belt and rolls the rest up for Bob.','materials']
    ]
  },
  {
    id:'foulball', faction:'enclave-2', title:'Rain delay', caller:'Lu Reyes',
    intro:'The Home Nine are ankle-deep in water. If the dead can’t make their rounds tonight, who’s going to keep thieves out of Bea’s hives?',
    first:['Walk the diamond','Composure','Intelligence','A spring has opened under the mound. Lu draws two lines in the mud, one to the orchard and one to the old drinking fountain.'],
    routes:[
      ['Dig a ditch to left field','Strength','Intelligence','Drain the infield into the orchard behind the park.','The pitcher toes the damp clay. Out past left field, Bea hears the crack of a bat and fills a sack with apples for the motel.','food'],
      ['Reconnect the fountain','Dexterity','Strength','Run the spring through the ballpark’s old drinking line.','Water arcs over the little porcelain basin again. A dead shortstop waits his turn behind the crew.','water']
    ]
  },
  {
    id:'duet', faction:'enclave-1', title:'One note short', caller:'Nora Pike',
    intro:'East Terminal here. The Choir’s still on the tracks. Take my tuning fork up to the clock and tell me what’s gone flat.',
    first:['Climb the station clock','Dexterity','Strength','A crack in the bell has cost the chime its last note. Nora knows a boy who can sing it and a chapel with a bell to spare.'],
    routes:[
      ['Rehearse with the boy','Charisma','Composure','Stand beside the boy on the platform until he finds his pitch.','He holds the note long enough for the dead to part and the train to pull in. By the third train he’s taking requests.','favor'],
      ['Hang the church bell','Dexterity','Strength','Offer the chapel a month of clock repairs for its little brass bell.','The first clear chime sends a hundred pairs of shoes shuffling back. Nora saves the old fittings for Bob.','parts']
    ]
  },
  {
    id:'drip', faction:'wild-2', title:'The mill weather report', caller:'Otis Green',
    intro:'My weatherman whistles six notes and then he gives the forecast. He’s been whistling twenty minutes. Will somebody check on him at the mill?',
    first:['Trace the open microphone','Intelligence','Composure','He’s sound asleep. His microphone has slipped down a burrow. A litter of Whistlebacks is taking turns at the theme tune.'],
    routes:[
      ['Give the litter a slot','Intelligence','Charisma','Talk Otis into airing the pups just before the morning forecast.','They miss the last note every time. A listener sends a tin of peaches to the motel for whoever taught them the first five.','food'],
      ['Lift the microphone out','Dexterity','Composure','Pull the cable clear before the cold-store keepers find the den.','Otis drops the mill address from his sign-off. Anyone asking where the motel is gets a remarkably long forecast.','quiet']
    ]
  },
  {
    id:'saucers', faction:'mutant-0', title:'Blue willow', caller:'Pearl Moss',
    intro:'I’ve got a stack of saucers fresh out of the kiln with your motel sign on them. Bring me a cup, would you?',
    first:['Match the old china','Intelligence','Charisma','The stamps match right down to the bent arrow. Pearl turns up the old molds and enough wet clay for one last firing.'],
    routes:[
      ['Make a breakfast set','Dexterity','Composure','Help Pearl fire a matching cup for every chair at the diner.','The first guest turns his cup over to check the stamp. He used to wash these for a living. He offers to cover Sundays.','favor'],
      ['Throw the big jars','Strength','Dexterity','Use the tall molds for a row of covered rain jars.','On the belly of a jar the motel sign stretches to twice its height. The potters fill the first one from their cistern.','water']
    ]
  },
  {
    id:'wakecall', faction:'strand-2', title:'A wake-up call for nobody', caller:'Rae Sutton',
    intro:'Room twelve wants a wake-up call. I helped brick up that door last winter. Could you trace the wire for me?',
    first:['Follow the telephone wire','Intelligence','Dexterity','Three runaway guests tapped the line aboard the hotel laundry boat. They’re afraid they’ll sleep through the collectors’ change of shift.'],
    routes:[
      ['Take the desk shift','Composure','Charisma','Call the boat the moment the last handbell falls silent.','At breakfast three wet coats hang by the stove in the ferry café. The keeper crosses the crew’s fare off his slate.','favor'],
      ['Move the line to the dock','Dexterity','Strength','Give the laundry crew a private line to the ferry office.','A whisper from the ferry office gets the boat out between shifts. At the hotel, the little bulb for room twelve stays dark.','quiet']
    ]
  },
  {
    id:'afloat', faction:'mutant-1', title:'A house with a porch light', caller:'Sid Lowe',
    intro:'Our kitchen just sailed past the church with the soup still on. Get a line on that porch before it rounds the bend.',
    first:['Catch the drifting kitchen','Strength','Dexterity','The rope comes up with half a rotten post on the end. The neighbors wave from the landing. Downstream, the hungry survey crew can smell supper.'],
    routes:[
      ['Tow it back for supper','Strength','Composure','Tow the kitchen to the pilots’ landing while the neighbors set a new post.','Sid ladles out supper through the kitchen window. The last pot goes up the hill to the motel.','food'],
      ['Float down to the survey','Intelligence','Dexterity','Steer the kitchen alongside the beached survey vessel.','The surveyors eat sitting on the porch steps with their feet in the cut. They trade a coil of good line for seconds.','materials']
    ]
  },
  {
    id:'linen', faction:'hive-1', title:'The sleeping car', caller:'Willa Price',
    intro:'The sleeper’s stuck on the bridge by the dye works. Blue silk on every window. Have a look before the rail crew takes a broom to it.',
    first:['Open a skylight','Composure','Dexterity','Each fold in the curtains holds a row of moth eggs. The crew needs the bridge clear by dawn. Willa gets them to put down the brooms.'],
    routes:[
      ['Move the whole sleeper','Strength','Charisma','Ease the car onto a sheltered siding with the curtains still up.','By first light the curtains are trembling. A conductor leaves the motel a bundle of unused berth blankets.','materials'],
      ['Hang a nursery at the mill','Dexterity','Intelligence','Take the curtains to the dye works on a baggage cart.','The first moth opens its wings over a vat of blue. The rail crew sends a box of window latches from the empty car.','parts']
    ]
  },
  {
    id:'knuckles', faction:'town-1', title:'A thumb on the scale', caller:'Mrs Finch',
    intro:'I buy a pound of beans at one end of the market and get home with twelve ounces. Bring me something you know the weight of.',
    first:['Weigh the diner kettle','Intelligence','Charisma','The kettle weighs the same at every stall. While Mrs Finch checks the dial, a boy palms a handful of her beans for the soup pot.'],
    routes:[
      ['Find him a stall','Charisma','Strength','Ask the vendors for a corner where the boy can take donations openly.','His first customer pays with an onion. At closing Mrs Finch comes by for a bowl. “Little light on the beans,” she says.','food'],
      ['Settle up after hours','Composure','Dexterity','Let him work off the beans unloading carts before the clerks hear.','Mrs Finch calls it square. She pulls the kettle slip off the hook before the clerks can see the motel’s name on it.','quiet']
    ]
  },
  {
    id:'stars', faction:'wild-1', title:'The balcony seats', caller:'Alma Reed',
    intro:'The crows watch every picture from the courthouse roof. When the credits roll, something up there shines. Can you get a look?',
    first:['Cross the courthouse roof','Dexterity','Composure','The crows have made a rooftop screen out of silver ticket clips. The Pavilion ushers want them back. Alma wants seats for kids with no ticket.'],
    routes:[
      ['Give the flock a curtain','Charisma','Intelligence','Trade the flock a silver curtain for the missing clips.','As the house lights dim, a crow tugs the curtain open. The ushers count their clips and leave the extra fabric at the motel.','materials'],
      ['Build a rooftop box office','Strength','Dexterity','Build a ticket booth for Alma and bolt down a row of benches.','The front row pays in buttons. A crow drops a brass hinge in the till and hops over to watch the previews.','parts']
    ]
  },
  {
    id:'static', faction:'insurgent-0', title:'A hundred feet of rain', caller:'Annika West',
    intro:'I’ve got a downpour on the survey band and I can see every star in the sky. Listen in from the bridge for me.',
    first:['Tune in from the bridge','Intelligence','Strength','A pilot’s radio is live under a leaky water tower. The rain drowns out the surveyors. It also keeps the toll clerk from hearing the families.'],
    routes:[
      ['Get the tower crew down','Charisma','Strength','Catch the leak in a drum so the survey boat can hear its pilots.','The hiss dies away. Annika can hear the pilot snoring. The tower crew rolls the full drum down to the motel.','water'],
      ['Keep the rain on the air','Composure','Intelligence','Move the surveyors to a clear channel. Let the families keep their cover.','The pilots talk their passengers all the way home. At the toll office a man leans closer to his radio and hears only rain.','quiet']
    ]
  },
  {
    id:'glove', faction:'hive-2', title:'The catcher’s mitt', caller:'Bea Gill',
    intro:'One of the dead walked off with my best queen. Look for a catcher’s mitt hanging in the pear trees behind the ballpark.',
    first:['Find the missing queen','Composure','Intelligence','Bea spots the queen in the thumb of the mitt. The catcher leaves his glove here after every game. He’ll be back for it at dusk.'],
    routes:[
      ['Offer him a new glove','Charisma','Composure','Ask Lu to set out a fresh mitt so the bees can keep the old one.','He spends an inning working the leather soft. Bea brings a jar of pale pear honey to the diner.','food'],
      ['Give the queen a box','Dexterity','Strength','Fit a hive beside the mitt and give the swarm time to move.','By the ninth inning the catcher has his glove back. Bea leaves the spare cedar boards on Bob’s step.','materials']
    ]
  },
  {
    id:'greenrow', faction:'hive-0', title:'The green bottles', caller:'Toby Marsh',
    intro:'Green light going round the bottleworks tower again. I lock up myself every night. Who keeps clocking in after me?',
    first:['Take the spiral stairs','Strength','Composure','Wind turns a rack of green bottles around a glowing wasp nest. A potter from Kiln Row is watching the glass shake. A storm’s coming.'],
    routes:[
      ['Shelter the turning rack','Intelligence','Strength','Help the potter rig a roof over the nest and the glass.','Rain runs off the roof into a line of clean crocks. By the third full crock Toby can read his watch in the green light.','water'],
      ['Lower the rack to the floor','Composure','Dexterity','Take the loose glass down. Leave the wasps under the tower cap.','The light goes from green to gold. Toby oils the old bearings and sends them over in a tobacco tin.','parts']
    ]
  },
  {
    id:'forward', faction:'bandit-0', title:'Return to sender', caller:'Marion Keyes',
    intro:'Carbon Copy wants a forwarding address for every guest we’ve ever had. Come see what they’re holding in the annex mailroom.',
    first:['Visit the annex mailroom','Charisma','Intelligence','A father has sent a card for every birthday he missed. His daughter works the hotel switchboard under another name. She’d like to keep it.'],
    routes:[
      ['Set up a blind address','Intelligence','Charisma','Arrange for a market stall to take her mail without giving her name.','The next card is addressed to the lady who sells onions. The daughter sends back a drawing of her new kitten.','quiet'],
      ['Put her father on the line','Composure','Strength','Carry the annex phone into a private room and let her decide what to say.','“Dad?” By the time they hang up, the clerk’s gone home. Marion pencils her private number inside the motel phone book.','favor']
    ]
  },
  {
    id:'ashes', faction:'insurgent-1', title:'Breakfast express', caller:'Ben Ames',
    intro:'There’s a flour train in the sheds and every sack smells like toast. Could you come give the engine a sniff?',
    first:['Look under the flour car','Intelligence','Composure','Rail families bake in an oven built into the ash pit. Tomorrow’s engine inspection falls right in the middle of the morning bake.'],
    routes:[
      ['Ask for a baker’s shift','Charisma','Dexterity','Ask the foreman for the hours between trains to bake in the pit.','Ben chalks the bread schedule under the departures. The first loaf arrives at the motel four minutes early.','food'],
      ['Move the oven to a flatcar','Strength','Intelligence','Build a traveling bakery the rail families can take with them.','A line forms at the first stop before the wheels are still. Ben sends the crew home with a set of casters.','parts']
    ]
  },
  {
    id:'bushel', faction:'regime-1', title:'The swollen floor', caller:'Jo North',
    intro:'The floor’s gone soft under stall six. Send somebody who can lift a sack before we lose a winter’s flour.',
    first:['Clear the lower stalls','Strength','Charisma','A spring wells up between the boards at Jo’s feet. Stall six is hers. She’d move for a public tap if somebody found her another spot.'],
    routes:[
      ['Put the market on stilts','Intelligence','Strength','Raise the floor over the spring so Jo can keep her stall.','The old floor dries out in the sun. Jo sends the straight boards to the motel for the next roof job.','materials'],
      ['Open a public tap','Charisma','Dexterity','Find Jo a spot by the door and run a pipe up through the floor.','Jo slips a cup into every bag of flour. The first person in line fills a jug for the motel.','water']
    ]
  },
  {
    id:'regatta', faction:'insurgent-2', title:'The paper fleet', caller:'Kitty Lark',
    intro:'Our customs forms are sailing back to the island in a fleet of little paper boats. Find out where they’re coming from before my boss does.',
    first:['Walk up the island bank','Composure','Strength','The night ferrymen’s kids are racing boats made from old permits. Each one carries a parent’s name downstream toward the curfew gate.'],
    routes:[
      ['Trade for blank paper','Charisma','Composure','Swap blank sheets for the permits. Give the names back to the pilots.','A girl asks Kitty to judge the final. The winning boat carries a perfect little drawing of a ferry and no names at all.','quiet'],
      ['Move the race indoors','Dexterity','Intelligence','Move the race to the customs trough where Kitty can collect every boat.','The judges call a tie when the plug comes out. A laughing ferryman tops off the motel’s water cans from the island well.','water']
    ]
  },
  {
    id:'pearbell', faction:'wild-0', title:'A bell in the antlers', caller:'Flo Ames',
    intro:'I can hear the orchard bell halfway up the gravel shelf. See if that big buck’s got himself into trouble again.',
    first:['Follow the ringing herd','Composure','Dexterity','The buck’s fine. The bell hangs from a shed antler caught in a pear tree. It rings every time a cart scatters the herd at the new gate.'],
    routes:[
      ['Strike a deal at the gate','Charisma','Intelligence','Get the gate crew to stop the carts whenever the bell rings.','The buck walks through at his own pace. A grateful driver offers the motel first pick of his next delivery route.','favor'],
      ['Fence a lane for the deer','Strength','Charisma','Fence off the old deer path and move the carts to the far side of the pears.','The fawns come through two abreast. Flo takes down the old gate and bundles the long rails for the motel.','materials']
    ]
  },
  {
    id:'porch', faction:'regime-2', title:'The last porch light', caller:'Edna Shaw',
    intro:'They’ve ordered me to turn off a street that hasn’t been there for years. Come up to the lighting tower and have a look.',
    first:['Find the old street grid','Intelligence','Strength','One porch light still burns above the flood. Edna points out a family steering home by it. Their boat turns when the light slips behind the church.'],
    routes:[
      ['Retire the old meter','Dexterity','Intelligence','Give the family a boat lamp so Edna can close out the street.','A little circle of light follows the boat home. Edna brings Bob a crate of switches from the retired panel.','parts'],
      ['Keep the address alive','Charisma','Composure','Help Edna register the porch as an official channel marker.','The command puts the lamp on its own books. The family can come and go without anyone asking who paid the bill.','quiet']
    ]
  },
  {
    id:'caption', faction:'bandit-1', title:'Notes from the cheap seats', caller:'Vi Finch',
    intro:'Somebody’s writing the end of every picture on the backs of our tickets. Come sit in the cheap seats and catch them at it.',
    first:['Sit through the serial','Composure','Charisma','The speaker upstairs is dead. Every night an usher writes out the last scene on ticket stubs and passes them up the rows.'],
    routes:[
      ['Hire the usher as narrator','Composure','Charisma','Give her a stool by the screen and a chance to tell the whole story.','When the sheriff opens his mouth, out comes the ticket boss’s voice. The last row stamps its feet for an encore.','favor'],
      ['Run a caption curtain','Intelligence','Strength','Rig a roll of cloth beneath the picture for her handwritten lines.','Somebody yells “Slower!” and the usher writes it down. Vi sends the spare canvas back with the crew.','materials']
    ]
  },
  {
    id:'halftime', faction:'town-2', title:'Half-time at Mercy Hill', caller:'Lenny Price',
    intro:'The girl in bed six says she hears the school team on the radio. They haven’t played in years. Will you come listen with her?',
    first:['Share the headphones','Charisma','Dexterity','A retired coach is playing old tapes from the gym office. His players phone in after each game. A few are hiding from the cold-store keepers.'],
    routes:[
      ['Host a reunion on the air','Composure','Intelligence','Let the players call in under their old jersey numbers.','Number Four remembers every foul he ever drew. The girl in bed six knows his voice. She keeps his name to herself.','quiet'],
      ['Bring the games to the ward','Strength','Charisma','Wheel the tapes to the ward and ask the coach to call the game in person.','He gets a standing ovation from everyone allowed out of bed. Lenny fills the crew’s water cans from the gym cooler.','water']
    ]
  },
  {
    id:'icebox', faction:'strand-1', title:'Honeymoon ice', caller:'Sal Kim',
    intro:'Six years since we had a bride. Now the cold store’s sending ice to the honeymoon suite. Meet me at the loading dock. There’s something in it.',
    first:['Melt a corner of the block','Strength','Composure','The brass number from the hotel’s old staff lounge slips free of the ice. Wrapped around it, a note. “We’d like our lunchroom back.”'],
    routes:[
      ['Hand over the suite','Charisma','Strength','Talk the hotel owner into letting the ice crew take their breaks upstairs.','By noon six pairs of socks are drying on the balcony. Sal saves the clean meltwater in the hotel’s silver pitchers.','water'],
      ['Reopen the staff lounge','Dexterity','Charisma','Fit the brass number back on the lounge door and get the fan going.','The fan still ticks once per turn. The ice crew leaves a spare motor on the motel counter with a bow tied around it.','parts']
    ]
  }
];
