// Keep IDs and route order stable. The motel archives each ending by call ID and route.
globalThis.VacancyCalls = [
  {
    id:'lunchpail', faction:'town-0', title:'The lunch pail', caller:'Inez Vale',
    intro:'Someone keeps sending a blue lunch pail across on the last boat. Ride along and see who picks it up.',
    first:['Ride the last crossing','Composure','Dexterity','A girl takes the pail to a stranded road crew. Her dad asks for a cook or a boat big enough to get them home.'],
    routes:[
      ['Bring the diner out','Strength','Charisma','Carry a stove across so the crew can finish the road.','By supper there’s a table on the new stretch of gravel. The blue pail comes back full of dumplings.','food'],
      ['Borrow the cattle scow','Charisma','Intelligence','Ask the stockmen to make one trip without the cattle.','The girl has to pick her dad out of eleven men in identical coats. She gets it in one.','favor']
    ]
  },
  {
    id:'doublebill', faction:'mutant-2', title:'A wedding on reel three', caller:'Dot Bell',
    intro:'I put on a western and there I was, getting married in my good shoes. Can you find the rest of that film?',
    first:['Search the cutting room','Intelligence','Dexterity','There’s a box of home movies under the bench. Dot can run them for the county or cut a little reel for each family.'],
    routes:[
      ['Put on a midnight show','Composure','Charisma','Keep the projector running while Dot calls out the names.','Three rows of parked cars blink their lights when the bride comes on. Dot sends the spare projector belts home with the crew.','parts'],
      ['Splice the films by hand','Dexterity','Intelligence','Match each strip to an address in Dot’s booking book.','A baker watches his mother teach him to braid a loaf. By morning there’s a warm one under the motel desk.','food']
    ]
  },
  {
    id:'shoes', faction:'enclave-0', title:'Left feet only', caller:'Eddie Knox',
    intro:'Vale’s has forty left boots on the floor and the dead keep bringing more. Check the shoe chute for me, would you?',
    first:['Follow the shoe chute','Dexterity','Composure','The right boots are jammed behind a stockroom grille. Eddie can save the pairs or salvage the leather before the next load falls.'],
    routes:[
      ['Sort the pairs at closing','Intelligence','Composure','Wait for the chime and match the sizes before the clerks return.','A porter tries on his first dry pair in weeks. He offers the motel the use of his cart anytime.','favor'],
      ['Roll up the good leather','Strength','Dexterity','Pull out the sound uppers for the market cobbler.','The cobbler patches every leaking boot in the queue. Eddie keeps a strip for his belt and sends the rest to Bob.','materials']
    ]
  },
  {
    id:'foulball', faction:'enclave-2', title:'Rain delay', caller:'Lu Reyes',
    intro:'The Home Nine quit running the bases. Come look at the pitcher’s mound before the bees figure out they’ve lost their night watch.',
    first:['Walk the diamond','Composure','Intelligence','A spring has opened under the mound. Lu draws two lines in the mud, one to the orchard and one to the old drinking fountain.'],
    routes:[
      ['Dig a ditch to left field','Strength','Intelligence','Give the apple trees a good soaking and drain the infield.','The pitcher steps up as the last puddle drains. Lu hands over a sack of windfalls on the way out.','food'],
      ['Reconnect the fountain','Dexterity','Strength','Run the spring through the ballpark’s old drinking line.','Water arcs over the little porcelain basin again. A dead shortstop waits his turn behind the crew.','water']
    ]
  },
  {
    id:'duet', faction:'enclave-1', title:'One note short', caller:'Nora Pike',
    intro:'The Choir won’t part for the morning train. Take my tuning fork up to the clock and see what’s gone flat.',
    first:['Climb the station clock','Dexterity','Strength','A cracked bell has dropped the last note from the chime. Nora knows a boy who can sing it and a church with a spare bell.'],
    routes:[
      ['Rehearse with the boy','Charisma','Composure','Stand beside him on the platform until he finds his pitch.','The whole Choir turns to listen, then steps aside. By the third train he’s taking requests.','favor'],
      ['Hang the church bell','Dexterity','Strength','Offer the chapel a month of clock repairs for its little brass bell.','The first clear chime sends a hundred pairs of shoes shuffling back. Nora saves the old fittings for Bob.','parts']
    ]
  },
  {
    id:'drip', faction:'wild-2', title:'The mill weather report', caller:'Otis Green',
    intro:'My weather man’s been whistling for twenty minutes. Will somebody get down to the mill and see if he’s all right?',
    first:['Trace the open microphone','Intelligence','Composure','The weather man is asleep. His microphone has slipped into a burrow where a litter of Whistlebacks is practicing his theme tune.'],
    routes:[
      ['Give the litter a slot','Intelligence','Charisma','Talk Otis into airing the morning chorus before the forecast.','The pups get the last note wrong every time. Listeners send enough tins of peaches to keep the show on the air.','food'],
      ['Lift the microphone out','Dexterity','Composure','Free the cable without giving away the den to the cold-store keepers.','Otis cuts the mill address from his sign-off. Anyone asking about the motel gets a remarkably long forecast.','quiet']
    ]
  },
  {
    id:'saucers', faction:'mutant-0', title:'Blue willow', caller:'Pearl Moss',
    intro:'A whole stack of saucers came out of the kiln with the motel sign on them. Bring one of your cups and meet me under the chimney.',
    first:['Match the old china','Intelligence','Charisma','The stamps match. Pearl finds the motel’s original molds beside a last batch of wet clay, enough for cups or rain jars.'],
    routes:[
      ['Make a breakfast set','Dexterity','Composure','Help Pearl fire a cup for every chair at the diner.','The first guest turns his cup over to check the stamp. He used to wash these for a living, and he offers to cover Sundays.','favor'],
      ['Throw the big jars','Strength','Dexterity','Use the tall molds for a row of covered rain jars.','The motel sign comes out stretched to twice its height. The potters fill the first jar from their cistern.','water']
    ]
  },
  {
    id:'wakecall', faction:'strand-2', title:'A wake-up call for nobody', caller:'Rae Sutton',
    intro:'We bricked up room twelve last winter, but it keeps asking for a wake-up call. Can you trace the extension?',
    first:['Follow the telephone wire','Intelligence','Dexterity','The wire runs to the laundry boat. Three runaway guests need to know when the collectors go off duty.'],
    routes:[
      ['Take the desk shift','Composure','Charisma','Call the boat the moment the last handbell goes quiet.','Three wet coats turn up at breakfast in the ferry café. The ferry keeper puts the crew’s next crossing on the house.','favor'],
      ['Move the line to the dock','Dexterity','Strength','Give the laundry crew a private extension to the ferry office.','The boat slips out between shifts. The hotel switchboard never shows a call from the motel.','quiet']
    ]
  },
  {
    id:'afloat', faction:'mutant-1', title:'A house with a porch light', caller:'Sid Lowe',
    intro:'Our kitchen just sailed past the church with the soup still on. Get a line on that porch before it rounds the bend.',
    first:['Catch the drifting kitchen','Strength','Dexterity','The mooring post has rotted through. Sid can tie up at the pilots’ landing or let the kitchen drift down to the hungry survey crew.'],
    routes:[
      ['Tow it back for supper','Strength','Composure','Bring the stove home while the neighbors set a new post.','Sid ladles out supper through the kitchen window. The last pot goes up the hill to the motel.','food'],
      ['Float down to the survey','Intelligence','Dexterity','Steer the kitchen alongside the beached survey vessel.','The surveyors eat sitting on the porch steps with their feet in the cut. They trade a coil of good line for seconds.','materials']
    ]
  },
  {
    id:'linen', faction:'hive-1', title:'The sleeping car', caller:'Willa Price',
    intro:'There’s blue silk over all the windows of the sleeper. Have a look inside before the rail company takes a broom to it.',
    first:['Open a skylight','Composure','Dexterity','The moths have laid eggs in the curtains. The car needs to move, but the rail crew can spare either a siding or a baggage cart.'],
    routes:[
      ['Move the whole sleeper','Strength','Charisma','Help the crew ease the car onto the sheltered siding.','By first light the curtains are trembling. A conductor leaves the motel a bundle of unused berth blankets.','materials'],
      ['Hang a nursery at the mill','Dexterity','Intelligence','Take the curtains back to the dye works on the baggage cart.','The first moth opens its wings over a vat of blue. The rail crew sends a box of window latches from the empty car.','parts']
    ]
  },
  {
    id:'knuckles', faction:'town-1', title:'A thumb on the scale', caller:'Mrs Finch',
    intro:'A pound of beans keeps getting lighter as I walk down the aisle. Bring me something you know the weight of.',
    first:['Weigh the diner kettle','Intelligence','Charisma','The scales are true. A boy with a hole in his apron has been slipping handfuls into the soup line’s pot.'],
    routes:[
      ['Find him a stall','Charisma','Strength','Get the vendors to give the soup line a corner and the boy an apron.','His first customer pays with an onion. By closing time he’s got enough for a second pot.','food'],
      ['Settle up after hours','Composure','Dexterity','Help him work off the beans unloading carts before the clerks hear.','Mrs Finch balances the books with a stub of chalk. The page with the motel kettle on it goes into the stove.','quiet']
    ]
  },
  {
    id:'stars', faction:'wild-1', title:'The balcony seats', caller:'Alma Reed',
    intro:'The crows have taken to watching the show from the courthouse. See what they’ve got up there that glitters every time the credits roll.',
    first:['Cross the courthouse roof','Dexterity','Composure','The flock has built a second screen out of silver ticket clips. The ushers want their clips back, and Alma wants an outdoor matinee.'],
    routes:[
      ['Give the flock a curtain','Charisma','Intelligence','Get the ushers to swap a silver curtain for their missing clips.','A crow tugs the curtain open as the house lights dim. The ushers leave a roll of spare fabric at the desk.','materials'],
      ['Build a rooftop box office','Strength','Dexterity','Give Alma a place to seat the kids who can’t afford the Pavilion.','The first row pays in buttons. A crow drops a brass hinge in the till and hops over to watch the previews.','parts']
    ]
  },
  {
    id:'static', faction:'insurgent-0', title:'A hundred feet of rain', caller:'Annika West',
    intro:'We’re getting a downpour on the survey band and I can see every star in the sky. Listen in from the bridge for me.',
    first:['Tune in from the bridge','Intelligence','Strength','A pilot has left his set running under a leaking water tower. The sound covers every word the boat families say on their private channel.'],
    routes:[
      ['Get the tower crew down','Charisma','Strength','Call the tower crew to catch the leak and give the survey boat its channel back.','Annika hears the pilot snore for the first time in hours. The tower crew fills a drum for the motel.','water'],
      ['Keep the rain on the air','Composure','Intelligence','Give the surveyors another frequency and leave the rain for the families.','The pilots talk their passengers all the way home. At the toll office a man leans closer to his radio and hears only rain.','quiet']
    ]
  },
  {
    id:'glove', faction:'hive-2', title:'The catcher’s mitt', caller:'Bea Gill',
    intro:'One of the dead walked off with my best queen. Look for a catcher’s mitt hanging in the pear trees.',
    first:['Find the missing queen','Composure','Intelligence','The swarm has settled in the mitt. Every night the catcher hangs it here, and every morning he takes it out to the diamond.'],
    routes:[
      ['Offer him a new glove','Charisma','Composure','Get Lu to set out a fresh mitt so the bees can keep the old one.','He spends an inning working the leather soft. Bea brings a jar of pale pear honey to the diner.','food'],
      ['Give the queen a box','Dexterity','Strength','Fit a hive beside the mitt and let the swarm move over on its own.','By the ninth inning the catcher has his glove back. Bea leaves the spare cedar boards on Bob’s step.','materials']
    ]
  },
  {
    id:'greenrow', faction:'hive-0', title:'The green bottles', caller:'Toby Marsh',
    intro:'A green light keeps going round the bottleworks tower after dark. Tell me who’s still clocking in up there.',
    first:['Take the spiral stairs','Strength','Composure','The wind turns a rack of green bottles around a bright wasp nest. A potter wants a closer look, but a storm is coming.'],
    routes:[
      ['Shelter the turning rack','Intelligence','Strength','Work with the potter to rig a glass roof over the nest.','Rain runs off the roof into a line of clean crocks. By the third full crock Toby can read his watch in the green light.','water'],
      ['Lower the rack to the floor','Composure','Dexterity','Take the loose glass down and leave the wasps under the tower cap.','The light goes from green to gold. Toby oils the old bearings and sends them over in a tobacco tin.','parts']
    ]
  },
  {
    id:'forward', faction:'bandit-0', title:'Return to sender', caller:'Marion Keyes',
    intro:'Carbon Copy wants a forwarding address for every guest we’ve ever had. Come see the letters they’re holding over us.',
    first:['Visit the annex mailroom','Charisma','Intelligence','The envelopes hold a year of birthday cards from one father. His daughter works the hotel switchboard under a different name.'],
    routes:[
      ['Set up a blind address','Intelligence','Charisma','Arrange for the cards to go through a market stall with no guest names attached.','The next card is addressed to the lady who sells onions. The daughter sends back a drawing of her new kitten.','quiet'],
      ['Put her father on the line','Composure','Strength','Carry the annex phone to a private room and let her decide what to say.','They talk until the clerk has to go home. Marion gives the motel her private extension.','favor']
    ]
  },
  {
    id:'ashes', faction:'insurgent-1', title:'Breakfast express', caller:'Ben Ames',
    intro:'There’s a flour train in the sheds and every bag smells like toast. Could you come give the engine a sniff?',
    first:['Look under the flour car','Intelligence','Composure','Somebody built a bread oven into the old ash pit. The rail families want to bake here, but the pit is due for an engine inspection.'],
    routes:[
      ['Ask for a baker’s shift','Charisma','Dexterity','Persuade the foreman to give the oven the hours between trains.','Ben chalks the bread schedule under the departures. The first loaf arrives at the motel four minutes early.','food'],
      ['Move the oven to a flatcar','Strength','Intelligence','Build a traveling bakery the rail families can take with them.','A line forms at the first stop before the wheels are still. Ben sends the crew home with a set of casters.','parts']
    ]
  },
  {
    id:'bushel', faction:'regime-1', title:'The swollen floor', caller:'Jo North',
    intro:'The grain exchange floor’s gone soft under stall six. Get somebody here who can lift a sack before we lose a winter’s flour.',
    first:['Clear the lower stalls','Strength','Charisma','A buried spring has lifted the floorboards. The stallholders can build over it or give up stall six for a public tap.'],
    routes:[
      ['Put the market on stilts','Intelligence','Strength','Set a raised platform over the spring so Jo can keep her stall.','The old floor dries out in the sun. Jo sends the straight boards to the motel for the next roof job.','materials'],
      ['Open a public tap','Charisma','Dexterity','Find Jo a spot by the door and run a pipe up through the floor.','Jo slips a cup into every bag of flour. The first person in line fills a jug for the motel.','water']
    ]
  },
  {
    id:'regatta', faction:'insurgent-2', title:'The paper fleet', caller:'Kitty Lark',
    intro:'Our customs forms keep floating back to us as little boats. Please follow one upstream before my boss finds out.',
    first:['Walk up the island bank','Composure','Strength','The night ferrymen’s kids are racing boats made from old crossing permits. The last batch still has their parents’ names on it.'],
    routes:[
      ['Trade for blank paper','Charisma','Composure','Swap fresh paper for the permits and bring the names home to the pilots.','A girl asks Kitty to judge the final. The winning boat carries a perfect little drawing of a ferry and no names at all.','quiet'],
      ['Move the race indoors','Dexterity','Intelligence','Set up a race in the customs trough where Kitty can collect the boats herself.','The judges call a tie when the plug comes out. A laughing ferryman tops off the motel’s water cans from the island well.','water']
    ]
  },
  {
    id:'pearbell', faction:'wild-0', title:'A bell in the antlers', caller:'Flo Ames',
    intro:'I can hear the orchard bell halfway up the gravel shelf. See if that big buck’s got himself into trouble again.',
    first:['Follow the ringing herd','Composure','Dexterity','A little bell hangs from a shed antler in a pear tree. The herd brushes past it every time the gate crew sends a cart through.'],
    routes:[
      ['Strike a deal at the gate','Charisma','Intelligence','Get the gate crew to pause cart traffic whenever the bell rings.','The buck walks through at his own pace. A grateful driver offers the motel first pick of his next delivery route.','favor'],
      ['Fence a lane for the deer','Strength','Charisma','Move the cart lane to the far side of the pears.','The fawns come through two abreast. Flo takes down the old gate and bundles the long rails for the motel.','materials']
    ]
  },
  {
    id:'porch', faction:'regime-2', title:'The last porch light', caller:'Edna Shaw',
    intro:'They’ve ordered me to turn off a street that hasn’t been there for years. Come up to the lighting tower and have a look.',
    first:['Find the old street grid','Intelligence','Strength','A single porch light still glows in the flooded block. From the tower Edna can see a family taking a boat home by it.'],
    routes:[
      ['Retire the old meter','Dexterity','Intelligence','Give the family a boat lamp so Edna can close out the street.','A little circle of light follows the boat home. Edna brings Bob a crate of switches from the retired panel.','parts'],
      ['Keep the address alive','Charisma','Composure','Help Edna register the porch as an official channel marker.','The command puts the lamp on its own books. The family can come and go without anyone asking who paid the bill.','quiet']
    ]
  },
  {
    id:'caption', faction:'bandit-1', title:'Notes from the cheap seats', caller:'Vi Finch',
    intro:'Somebody’s been writing the end of every picture on the back of our tickets. Come sit in the cheap seats and catch them at it.',
    first:['Sit through the serial','Composure','Charisma','The speaker above the balcony is dead. An usher has been writing out the dialogue for the folks upstairs, one ticket at a time.'],
    routes:[
      ['Hire the usher as narrator','Composure','Charisma','Give her the stool beside the screen and a chance to tell the whole story.','She gives the sheriff a voice just like the ticket boss. By the encore the entire balcony owes the crew a good turn.','favor'],
      ['Run a caption curtain','Intelligence','Strength','Rig a roll of cloth under the picture for the usher’s handwritten lines.','The audience shouts when the letters scroll too fast. Vi sends the spare canvas back with the crew.','materials']
    ]
  },
  {
    id:'halftime', faction:'town-2', title:'Half-time at Mercy Hill', caller:'Lenny Price',
    intro:'The little girl in bed six says she can still hear the school team on the radio. Will you come listen with her?',
    first:['Share the headphones','Charisma','Dexterity','A retired coach is replaying old games from the gym office. His players call in after each one, including a few who fled the cold store.'],
    routes:[
      ['Host a reunion on the air','Composure','Intelligence','Let the players use their old jersey numbers in place of names.','Number Four remembers every foul he ever drew. Even the girl in bed six keeps his name to herself.','quiet'],
      ['Bring the games to the ward','Strength','Charisma','Move the tapes to the ward and ask the coach to call the games in person.','He gets a standing ovation from everyone allowed out of bed. Lenny fills the crew’s cans from the gym cooler.','water']
    ]
  },
  {
    id:'icebox', faction:'strand-1', title:'Honeymoon ice', caller:'Sal Kim',
    intro:'We haven’t had a bride in six years, and the cold store just sent ice to the honeymoon suite. Come see what’s frozen inside.',
    first:['Melt a corner of the block','Strength','Composure','It’s the brass number from a hotel door, packed beside a note from the ice crew. They’d like their old break room back.'],
    routes:[
      ['Hand over the suite','Charisma','Strength','Talk the owner into letting the ice crew spend their breaks upstairs.','By noon there are six pairs of socks drying on the balcony. Sal saves the clean meltwater in the hotel’s silver pitchers.','water'],
      ['Reopen the staff lounge','Dexterity','Charisma','Fit the brass number to the old lounge and get the fan going again.','The fan still ticks once per turn. The ice crew leaves a spare motor under the motel desk with a bow tied around it.','parts']
    ]
  }
];
