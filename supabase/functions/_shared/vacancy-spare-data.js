// Spare Keys field guide and interactive preview, edition 4. Static content only.
globalThis.VacancySpareData = {
  "homecoming": {
    "version": 4,
    "story": "north-road-01",
    "opening": {
      "ordinary": "A ferry schedule hangs from a nail by the phone. Beside the last crossing, Inez Vale has written, “Play the tape all the way through. Even the quiet bits.”",
      "kitchen": "Someone has written a bus number on the back of the supper list. Inez left a recording for the desk.",
      "radio": "Your operator has marked the spot on Inez’s tape. Between two weather reports, a woman gives the number of the shelter at Mile 9.",
      "scout": "Your scout found a fare under the bench at Mile 9. The number along the fold belongs to the motel.",
      "free": "Inez Vale sends a blue lunch pail over from the ferry. A cassette rattles inside. On the label she’s written, “Find out where this woman’s calling from.”",
      "firstWords": "We’re at the shelter, nine miles north of the ferry. Are you still taking people in?",
      "formerLunch": [
        "Inside the lid there’s a dumpling recipe in eleven different hands. Each man on the road crew wrote down one step.",
        "In Inez’s photograph the girl’s dad is the one with a pink mitten. She tells you she’s still knitting the other one."
      ],
      "formerHill": [
        "Lenny Price marks the cots with jersey numbers. “Worked on the radio, didn’t it? Nobody has to give a name.”",
        "The coach brings the tape player down from the ward. By lights out the whole gym is arguing with a referee from last winter."
      ],
      "baseLunch": "A blue lunch pail sits underneath the ferry counter. Today there’s a cassette in it.",
      "baseHill": "Lenny Price has opened the school gym at Mercy Hill. The last row of cots is still folded up.",
      "routeSlip": "The ink has run on the fare. One line is clear. “North shelter • Mile 9.”",
      "saveCall": "The clerk rests a thumb on the recorder. “Take your time. I can play it back.”",
      "after": "The last bus pulled in at the lay-by. The clerk saved Della’s message and the roll call that followed it."
    },
    "middle": [
      {
        "id": "table",
        "day": 1,
        "label": "A place at breakfast",
        "voice": "Della Shaw",
        "body": "We had a vote about the last bag of flour. Pancakes won, eleven to two. Both votes against were mine. I’m the one who has to make them.",
        "prompt": "What would you send back?",
        "choices": [
          [
            "The diner’s pancake recipe.",
            "The recipe comes back with a floury thumbprint. Della has crossed out “Serves twenty” and written “Twelve, if you watch them.”"
          ],
          [
            "A list of people willing to wash up.",
            "Della sends back a clean plate. Somebody has written your name on a strip of tape underneath."
          ]
        ]
      },
      {
        "id": "carbon",
        "day": 3,
        "label": "The second copy",
        "voice": "Inez Vale",
        "body": "I’ve got both halves of a fare here. Even the coffee ring joins up. The passenger’s half came today in the blue pail. The driver’s came yesterday.",
        "prompt": "Where should Inez put the ticket?",
        "choices": [
          [
            "Pin it to the register.",
            "Inez brings the two halves to the desk. The coffee ring dries across the spine of the register."
          ],
          [
            "Let Inez keep it in the pail.",
            "The latch clicks twice. Inez opens the pail again, just to be certain the ticket is still there."
          ]
        ]
      },
      {
        "id": "still",
        "day": 5,
        "label": "The first frost",
        "voice": "Della Shaw",
        "body": "We had ice on the inside of the glass this morning. We’ve taken the panes out at the back, where the footpath starts. If the bus doesn’t come, we can get everybody out that way.",
        "prompt": "What do you ask her to bring?",
        "choices": [
          [
            "Something still growing.",
            "Della sends a seedling in a paper cup. You set it in the one warm spot, on top of the radio."
          ],
          [
            "The list of who’s on foot.",
            "She sends a strip of adding-machine paper. Eight family names. A ninth line left blank."
          ]
        ]
      }
    ],
    "outcome": {
      "allied": {
        "place": "Behind the diner",
        "action": "Match the repair",
        "line": "The laundry cart came back from the yard with scraps of uniforms caught in its wheels. Della spreads three pieces on the counter. “Eddie mends his pockets in blue. Says he can find the old stitches that way.”",
        "options": [
          "An intact grey cuff",
          "A blue-stitched pocket",
          "A plain brass button"
        ],
        "right": 1,
        "hint": "Find the patch held by blue thread.",
        "keepsake": "Greenhouse pane",
        "visit": "Della gives you a square of glass she saved from the nursery. Outside, Eddie is darning a sock in blue.",
        "morning": "By the coffee, a sign in Della’s hand reads “Please take a plant.” The last one sits in a syrup tin, its roots already poking through the holes."
      },
      "wary": {
        "place": "The lay-by",
        "action": "Trace the parcel",
        "line": "Nell unties a parcel of coats. “The market keeps the white slip. The customer gets the yellow. I want the copy that tells us where to send these back.”",
        "options": [
          "White · Market",
          "Yellow · Customer",
          "Blue · Return"
        ],
        "right": 2,
        "hint": "The blue copy is the only one marked Return.",
        "keepsake": "Stamped docket",
        "visit": "Nell hands you the docket. “Keep it dry. It’s the only address we’ve got.”",
        "morning": "Nell sends back the empty milk bottles with the ferry crew. In the last one there’s a note for the cook. “How much flour for twelve?”"
      },
      "hostile": {
        "place": "Outside the motel gate",
        "action": "Read the spare line",
        "line": "A marigold marks a page in the passenger book. Two entries have been crossed out. Whose room is Eddie still holding?",
        "options": [
          "The motel · Room held",
          "The mill · Moved",
          "The farm · Moved"
        ],
        "right": 0,
        "hint": "Read the line for your own motel.",
        "keepsake": "Pressed marigold",
        "visit": "Lenny at Mercy Hill slips the flower into an envelope for the motel. A petal comes loose when you open it.",
        "morning": "The gym calls in the breakfast count. The night clerk writes it down, then adds one more. “In case anybody from here goes up to see them.”"
      }
    },
    "closing": {
      "safe": "All eight families got out on foot. Eddie walked at the back. On the night crew’s roll, one name is still circled in pencil.",
      "news": "The clerk turns up the volume. In the background, someone at the nursery says, “They’re taking coats.”",
      "witness": "We thought ours was the last one. They’re sending an empty bus to every address in the book.",
      "coat": "Eddie turns the scrap over in his hands. “They took my coat off the peg. It didn’t matter to them that I wasn’t in it.”",
      "help": "Read the account at the desk any time. The raid is optional.",
      "apology": "You write beneath the seat numbers. “I’m sorry I asked you to hand over their names.”",
      "relief": "A reply from Mercy Hill comes on school stationery. “Send whatever you can. We’ll leave the side door open.” The motel’s vote still stands."
    },
    "aid": [
      "A name is pencilled onto the motel copy of the roll. You know who received the crate.",
      "The desk returns the original crate. Della’s trust stays where it was.",
      "Your crate is back in your pack. The clerk crossed out the promise on both copies."
    ],
    "volunteer": [
      "I can’t offer a room, but I’ll get this letter to the gym.",
      "Lenny writes back on the reverse. “We’ve got it. We’re here if you need us.”"
    ],
    "gift": {
      "allied": "pane",
      "wary": "docket",
      "hostile": "bloom"
    },
    "references": {
      "lunchpail": "colony.line.album.lunchpail.ends",
      "halftime": "colony.line.album.halftime.ends",
      "passbook": "colony.town.passbook",
      "factionIds": [
        "town-0",
        "town-1",
        "town-2"
      ]
    }
  },
  "tune": {
    "version": 4,
    "provisions": [
      "food",
      "water"
    ],
    "limits": {
      "rooms": 3,
      "posts": 3,
      "fieldParties": 1,
      "elapsedGapMinutes": 720,
      "dutiesPerPersonPerDate": 1,
      "platesPerMotel": 1,
      "offerRefreshPerDate": 1,
      "newApplicantsPerSlate": 3,
      "retainedReports": 30,
      "interviewPins": 1
    },
    "keys": [
      {
        "level": 2,
        "housing": 1,
        "duties": 0,
        "scrap": 0
      },
      {
        "level": 3,
        "housing": 2,
        "duties": 2,
        "scrap": 3
      },
      {
        "level": 5,
        "housing": 3,
        "duties": 6,
        "scrap": 6
      }
    ],
    "duties": [
      {
        "id": "supper",
        "trade": "Cook",
        "specialistMinutes": 60,
        "otherMinutes": 90,
        "slot": "home",
        "alsoOpen": "bar"
      },
      {
        "id": "radio",
        "trade": "Radio operator",
        "specialistMinutes": 60,
        "otherMinutes": 90,
        "slot": "home",
        "alsoOpen": "news"
      },
      {
        "id": "walk",
        "trade": "Scout",
        "specialistMinutes": 90,
        "otherMinutes": 120,
        "slot": "field",
        "alsoOpen": null
      },
      {
        "id": "repair",
        "trade": "Mechanic",
        "specialistMinutes": 90,
        "otherMinutes": 120,
        "slot": "home",
        "alsoOpen": "depot"
      },
      {
        "id": "recover",
        "trade": "Nurse",
        "specialistMinutes": 60,
        "otherMinutes": 90,
        "slot": "home",
        "alsoOpen": null
      },
      {
        "id": "hold",
        "trade": "Porter",
        "specialistMinutes": 60,
        "otherMinutes": 90,
        "slot": "home",
        "alsoOpen": "trade"
      },
      {
        "id": "stay",
        "trade": "by-task",
        "specialistMinutes": 60,
        "otherMinutes": 90,
        "slot": "home",
        "alsoOpen": null
      },
      {
        "id": "parcel",
        "trade": "Scout",
        "specialistMinutes": 90,
        "otherMinutes": 120,
        "slot": "field",
        "alsoOpen": null
      },
      {
        "id": "lot",
        "trade": "Scout",
        "specialistMinutes": 120,
        "otherMinutes": 150,
        "slot": "field",
        "alsoOpen": null
      }
    ],
    "risk": {
      "faces": 12,
      "redWithdrawMinutes": 5,
      "restMinutes": 1440,
      "minimumRestAfterCare": 120,
      "careLimit": 360,
      "keysRequired": 2,
      "priorSafeWalks": 3,
      "uncertainAttemptsPerChapter": 1,
      "redSuccessfulKeepsakeLimit": 1
    },
    "contact": {
      "chapter": "north-road-01",
      "quoteMinutes": 60,
      "extraHoldMinutes": 1440,
      "exchangesPerDate": 1,
      "exchangesLifetime": 2,
      "bondRange": [
        -2,
        2
      ],
      "pledges": 1,
      "trustAwardsSharedByTradeAndAid": 1,
      "daysAfterNextNoon": 7,
      "mailDays": [
        1,
        3,
        5
      ],
      "chapterCheck": "allSix",
      "calendarAnchor": "first_noon_strictly_after_first_answer",
      "chronicleContactPerMember": 1
    },
    "yard": {
      "id": "yard-17",
      "stat": "Intelligence",
      "target": 10,
      "signup": 60,
      "lock": 1440,
      "launchCost": 1,
      "energyPerRaider": 1,
      "lossNotoriety": 1,
      "rewardOnce": 4,
      "files": 9
    },
    "market": {
      "level": 2,
      "hours": 24,
      "outgoingPerLeader": 1,
      "lockerSlots": 6,
      "existingGoodsCapPerKind": 20,
      "existingScrapCap": 99
    },
    "stock": [
      {
        "id": "pencil",
        "name": "Route pencil",
        "ask": 3,
        "buyback": 1,
        "charges": 2,
        "description": "Adjust one empty or injured face. You see the odds before committing."
      },
      {
        "id": "cart",
        "name": "Folding handcart",
        "ask": 5,
        "buyback": 2,
        "charges": 2,
        "description": "Save 20 minutes on a route walk or parcel hold. Minimum 30 minutes."
      },
      {
        "id": "carrier",
        "name": "Insulated carrier",
        "ask": 4,
        "buyback": 1,
        "charges": 2,
        "description": "Finish supper in 60 minutes even without a cook."
      },
      {
        "id": "punch",
        "name": "Brass ticket punch",
        "ask": 6,
        "buyback": 2,
        "charges": 3,
        "description": "Uncover an extra sentence when a matching witness card is available."
      },
      {
        "id": "nightwatch",
        "name": "Night Watch sidearm",
        "ask": 8,
        "buyback": 3,
        "charges": null,
        "description": "One additional contribution point in the Yard 17 gear slot."
      },
      {
        "id": "signalstaff",
        "name": "Signal staff",
        "ask": 8,
        "buyback": 3,
        "charges": null,
        "description": "One additional contribution point in the Yard 17 gear slot."
      }
    ],
    "recurringNames": {
      "first": [
        "Miriam",
        "Len",
        "Maris",
        "Drew",
        "Hazel",
        "Casey",
        "Dina",
        "Evan",
        "Imani",
        "Sol",
        "Mina",
        "Oren",
        "Jo",
        "Vic",
        "Em",
        "Avery",
        "Pia",
        "Eliot",
        "Sasha",
        "Cam",
        "Bree",
        "Finn",
        "Ola",
        "Zev"
      ],
      "last": [
        "Hall",
        "March",
        "Dunn",
        "Rivers",
        "Grant",
        "Snow",
        "Gale",
        "Woods",
        "Fisk",
        "May",
        "Parks",
        "Cohen",
        "Liu",
        "James",
        "Hill",
        "Duarte",
        "Miles",
        "Brooks",
        "Santos",
        "Patel",
        "Lane",
        "Keane",
        "Banks",
        "Vega"
      ]
    }
  },
  "sound": {
    "version": 4,
    "renderer": "VacancyAudio",
    "rows": "delaySeconds, frequencyHz, seconds, level, optionalEndHz",
    "groups": [
      "ui",
      "rewards"
    ],
    "settings": "Use VacancyAudio.play only on a new committed transition with sound enabled. Do not replay on re-render. Render captions even when silent.",
    "cues": {
      "skKey": {
        "group": "ui",
        "when": "resident signed",
        "caption": "A key taps the counter.",
        "notes": [
          [
            0,
            -980,
            0.066,
            0.097
          ],
          [
            0.022,
            988,
            0.19,
            0.063
          ],
          [
            0.036,
            1510,
            0.124,
            0.025
          ],
          [
            0.097,
            659,
            0.33,
            0.069
          ],
          [
            0.114,
            1323,
            0.18,
            0.026
          ]
        ]
      },
      "skReceipt": {
        "group": "ui",
        "when": "register slip opened for the first time",
        "caption": "Paper slides under the bell.",
        "notes": [
          [
            0,
            -670,
            0.22,
            0.115
          ],
          [
            0.08,
            -1800,
            0.12,
            0.055
          ],
          [
            0.18,
            392,
            0.19,
            0.019
          ]
        ]
      },
      "skBell": {
        "group": "ui",
        "when": "bus arrives in the deliberate reveal",
        "caption": "Two bells. The doors open.",
        "notes": [
          [
            0,
            659,
            0.77,
            0.071
          ],
          [
            0.007,
            1324,
            0.38,
            0.027
          ],
          [
            0.016,
            1762,
            0.21,
            0.016
          ],
          [
            0.56,
            494,
            0.98,
            0.081
          ],
          [
            0.563,
            996,
            0.45,
            0.031
          ],
          [
            0.57,
            1318,
            0.24,
            0.013
          ],
          [
            1.12,
            -650,
            0.6,
            0.071
          ]
        ]
      },
      "skAir": {
        "group": "ui",
        "when": "clerk plays the saved call",
        "caption": "A voice comes through the static.",
        "notes": [
          [
            0,
            -1900,
            0.31,
            0.088
          ],
          [
            0.116,
            614,
            0.26,
            0.027
          ],
          [
            0.236,
            806,
            0.14,
            0.021
          ],
          [
            0.346,
            -1080,
            0.35,
            0.051
          ]
        ]
      },
      "skHome": {
        "group": "rewards",
        "when": "new page added to the register",
        "caption": "The desk bell rings once.",
        "notes": [
          [
            0,
            330,
            0.52,
            0.046
          ],
          [
            0.056,
            494,
            0.71,
            0.036
          ],
          [
            0.118,
            659,
            0.8,
            0.061
          ],
          [
            0.121,
            1322,
            0.42,
            0.019
          ]
        ]
      }
    }
  },
  "inn": {
    "version": 4,
    "title": "One room held",
    "saveCall": {
      "clerk": "Somebody at the north shelter knows our room numbers. Want me to keep the line open?",
      "choices": [
        {
          "line": "Take her name if she calls again.",
          "response": "I’ll keep a pencil by the phone."
        },
        {
          "line": "Save the recording for me.",
          "response": "I put it under your key."
        }
      ]
    },
    "tenDutyScenes": {
      "cora": [
        "What’s that extra place for?",
        "You. You can put the book down long enough to eat."
      ],
      "rafi": [
        "Is the old frequency clear?",
        "Listen. That’s the night clerk at the other end saying my name."
      ],
      "juneau": [
        "Is that squeak coming from the bus?",
        "No. I put the bell from the door over the office window. Now I know when you get back."
      ],
      "alma": [
        "Who’s the cot for tonight?",
        "Nobody yet. That’s the best night I’ve had here."
      ],
      "kitani": [
        "Did you ever find the corner of the atlas?",
        "We’ve got a better map now. Everyone’s written on it."
      ],
      "nico": [
        "That same suitcase again?",
        "For the last time. The owner came by to borrow the cart."
      ]
    },
    "stays": [
      {
        "id": "quiet-end",
        "title": "The room at the quiet end",
        "letter": "I’m expecting a letter. I’d rather the sender didn’t find out where I put my head down.",
        "staff": [
          [
            "Nurse",
            "Turn down the cot"
          ],
          [
            "Porter",
            "Move the case quietly"
          ]
        ],
        "human": "Complete a clinic or cistern shift.",
        "humanIds": [
          "clinic",
          "cistern"
        ],
        "answers": [
          [
            "Leave no address.",
            "The page is blank. She turns it over and draws a little door on the other side."
          ],
          [
            "I’ll hold the letter at the desk.",
            "When the envelope comes, she opens it in the sun."
          ]
        ],
        "keepsake": "Folding screen"
      },
      {
        "id": "breakfast",
        "title": "The breakfast sitting",
        "letter": "Save me a chair by the window. The driver of the first bus used to come in for tea.",
        "staff": [
          [
            "Cook",
            "Pack a tray"
          ],
          [
            "Radio operator",
            "Call the driver"
          ]
        ],
        "human": "Return successfully from the ferry.",
        "humanIds": [
          "ferry"
        ],
        "answers": [
          [
            "I’ll sit with you.",
            "The traveler tells you how a blind passenger taught him the whole route by counting turns."
          ],
          [
            "I’ll leave breakfast outside.",
            "A note under the plate reads, “I had no idea how much I missed eating alone.”"
          ]
        ],
        "keepsake": "Breakfast tray"
      },
      {
        "id": "second-ticket",
        "title": "The man with two tickets",
        "letter": "If the driver asks, there are two of us. He won’t let me keep both tickets otherwise.",
        "staff": [
          [
            "Scout",
            "Walk the verge"
          ],
          [
            "Mechanic",
            "Read the luggage label"
          ]
        ],
        "human": "Complete a Night Line ending.",
        "humanIds": [
          "night-line-ending"
        ],
        "answers": [
          [
            "Who sat next to you?",
            "He writes Marian on the ticket. On the next call he says, “Marian used to love that bend in the road.”"
          ],
          [
            "Leave the second ticket intact.",
            "On the next call the clerk says, “I’ve saved the seat next to yours.”"
          ]
        ],
        "keepsake": "Ticket on the wall"
      }
    ],
    "witness": [
      {
        "id": "marta",
        "name": "Marta Bell",
        "item": "A green mitten",
        "line": "Marta leaves a green mitten for Eddie. He always drives with his left elbow out the window."
      },
      {
        "id": "eli",
        "name": "Eli Nash",
        "item": "A chipped blue mug",
        "line": "Eli recognizes his mug by the handle. He glued it back on upside down."
      },
      {
        "id": "tessera",
        "name": "Tessa Reed",
        "item": "A paper greenhouse",
        "line": "Tessa folds six paper greenhouses as she waits. One for each bench at the shelter."
      }
    ],
    "followUp": {
      "question": "I kept the radio on. I thought you should know.",
      "choices": [
        [
          "Good. Tell me who called.",
          "I wrote down every word. The first one was your name."
        ],
        [
          "I need you to tell me next time.",
          "I waited. We can listen together."
        ],
        [
          "Write down the names and leave the line open.",
          "A whole page now. I’ve put it under your key."
        ]
      ]
    },
    "relief": [
      [
        "I’m sorry I asked you for their names.",
        "Keep the names I give you. Leave the others to me."
      ],
      [
        "Let me carry a message instead.",
        "It’s for Mercy Hill. Don’t seal it. Everyone has a right to read that one."
      ]
    ],
    "names": {
      "first": "A row of lunch tins sits on the sill. Two names have worn off, but the clerk still knows the handwriting.",
      "second": "The clerk checks the bus book. Which name should go back to the family first?",
      "reply": "The clerk puts the envelope on the first bus out. The other letters go in the same bag."
    },
    "parcel": {
      "id": "lost-luggage",
      "name": "A case in the rain",
      "description": "A suitcase has caught under the shelter bench. You may come back empty-handed. Nobody can be hurt here.",
      "empty": "The water came up to the seat. We turned back together.",
      "success": "A paper greenhouse sits inside the lid. Somebody has drawn the motel behind it."
    },
    "red": {
      "id": "coat-check",
      "name": "The condemned bus lot",
      "description": "The driver’s coat is still hanging behind the wheel. You can recover it over two safe visits, send a pair now or sign a solo risk.",
      "first": "There is a room tag stitched inside the sleeve.",
      "second": "Your clerk matches the number to the book and returns the coat.",
      "lost": "The desk clerk turns the tag over and writes down the last thing you remember.",
      "hurt": "The clerk puts a blanket on the chair beside the cot. The coat can wait.",
      "success": "They found an extra button in the pocket. It goes in the register with your name."
    },
    "roleNotes": {
      "Cook": {
        "memory": "Someone has scratched an extra mark into the measuring cup. It’s exactly enough for one more bowl.",
        "patch": "The kitchen sends the first plate out with your name stitched on the napkin."
      },
      "Radio operator": {
        "memory": "The operator taught the night clerk to leave a breath between names.",
        "patch": "The desk has a new call sign. Everybody in the room chose it."
      },
      "Mechanic": {
        "memory": "There is a paper label tied to the good drawer. Nobody remembers who started it.",
        "patch": "A row of tiny stitches follows the seam on the canvas tool roll."
      },
      "Nurse": {
        "memory": "One corner of the cot always catches the early sun.",
        "patch": "The first person to sit up this morning asked for the needle and thread."
      },
      "Scout": {
        "memory": "The quickest way home goes past the blackberry patch.",
        "patch": "Someone embroidered a tiny bend in the road on the patch."
      },
      "Porter": {
        "memory": "A little brass bell under the cart tells you who has arrived.",
        "patch": "The parcel came with its own patch. Someone across the river remembered the name."
      }
    }
  },
  "map": {
    "id": "north-road",
    "parent": "region",
    "viewBox": [
      640,
      365
    ],
    "map": "assets/spare/north-road.svg",
    "nodes": [
      {
        "id": "ferry",
        "label": "Six Bells",
        "at": [
          63,
          292
        ],
        "labelAt": [
          114,
          332
        ],
        "unlock": "signal",
        "action": "existingFerry"
      },
      {
        "id": "mile-nine",
        "label": "Mile 9",
        "at": [
          210,
          188
        ],
        "labelAt": [
          194,
          143
        ],
        "unlock": "signal",
        "action": "ticket"
      },
      {
        "id": "marigold",
        "label": "Marigold",
        "at": [
          360,
          90
        ],
        "labelAt": [
          350,
          42
        ],
        "unlock": "discovery",
        "action": "contact",
        "after": "Ruins"
      },
      {
        "id": "lay-by",
        "label": "Lay-by",
        "at": [
          445,
          244
        ],
        "labelAt": [
          455,
          292
        ],
        "unlock": "reveal",
        "action": "testimony"
      },
      {
        "id": "yard-17",
        "label": "Yard 17",
        "at": [
          544,
          101
        ],
        "labelAt": [
          560,
          144
        ],
        "unlock": "evidence",
        "action": "yard"
      }
    ]
  },
  "chapter": {
    "version": 4,
    "story": {
      "id": "north-road-01",
      "name": "The Last Bus from Marigold",
      "representative": "Della Shaw",
      "intro": "A woman asks the night clerk which turn leads to the motel. “You can’t get across,” he tells her. “The river’s over the bridge.”",
      "call": "We know. We’re on your side of it.",
      "ticket": "A corner of the fare has come unstuck. Underneath, a child has printed MARIGOLD in the little box for a destination.",
      "meeting": "How many empty rooms have you got? I know what the sign says. I’m asking how many doors you’d open.",
      "last": "Don’t tell me you can see the bus. Tell me you can see the driver.",
      "loss": "The bus pulls up to the curb. The doors fold open. Every seat is empty. So is the one behind the wheel.",
      "reveal": "The families saw it from the footpath. The county’s recovery machines, the ones they call Sweepers, killed members of the nursery’s night crew. Then they hung the empty coats on a rack, in order by number.",
      "yard": "Behind the fence at Yard 17, every bus has a different town on the board. The night clerk plays the rest of the tape. It’s a roll call. From one of those towns, people are answering."
    },
    "people": [
      {
        "id": "cora",
        "name": "Cora Venn",
        "trade": "Cook",
        "interview": "I need the kitchen key. If I’m starting breakfast at five, I’m not knocking on your door.",
        "benefit": "Emergency meals in 60 minutes.",
        "memory": "My father always set one more place than we had chairs.",
        "apprenticeships": [
          "Porter",
          "Nurse"
        ],
        "returnLine": "Cora flattens an old cafeteria invoice. “See the number up there? Seventeen. The driver ate here on Thursdays.”"
      },
      {
        "id": "rafi",
        "name": "Rafi Cole",
        "trade": "Radio operator",
        "interview": "An empty frequency has a sound of its own. This one’s got someone breathing.",
        "benefit": "Trace calls in 60 minutes.",
        "memory": "I used to record the roll call just to hear my brother say here.",
        "apprenticeships": [
          "Scout",
          "Mechanic"
        ],
        "returnLine": "Rafi taps out a short rhythm with the end of his pencil. “Hear that? It was on the first tape, too.”"
      },
      {
        "id": "juneau",
        "name": "Juneau Moss",
        "trade": "Mechanic",
        "interview": "A dry drawer for the little parts. I can work with anything else.",
        "benefit": "Sort the tool cart in 90 minutes when a scouting tool needs a charge.",
        "memory": "I remember the squeak of that bus door better than my own school song.",
        "apprenticeships": [
          "Radio operator",
          "Porter"
        ],
        "returnLine": "Juneau peels the corner of a city sticker back. “That’s our old luggage label underneath. I drew that little bell.”"
      },
      {
        "id": "alma",
        "name": "Alma Cruz",
        "trade": "Nurse",
        "interview": "Leave the cot by the window free. The last one home gets it.",
        "benefit": "Reduce another colonist’s rest by up to 6 hours.",
        "memory": "There’s a name he’ll answer to. His mother told me to save it for emergencies.",
        "apprenticeships": [
          "Cook",
          "Radio operator"
        ],
        "returnLine": "Alma cups a hand around the receiver and tries the name his mother gave her. At the other end, somebody laughs."
      },
      {
        "id": "kitani",
        "name": "Kitani Rowe",
        "trade": "Scout",
        "interview": "I could use that atlas with the corner missing. I know what was on it.",
        "benefit": "Walk a route in 90 minutes.",
        "memory": "We used to call this road the long way because we wanted the ride to last.",
        "apprenticeships": [
          "Mechanic",
          "Nurse"
        ],
        "returnLine": "Kitani puts the torn corner back in the county atlas. A pencil line runs from the ferry to the north road."
      },
      {
        "id": "nico",
        "name": "Nico Park",
        "trade": "Porter",
        "interview": "A cart with four good wheels would be nice. I’ll take three.",
        "benefit": "Secure an open trade quote in 60 minutes.",
        "memory": "That’s the third time I’ve carried that suitcase. I’ve never seen its owner.",
        "apprenticeships": [
          "Scout",
          "Cook"
        ],
        "returnLine": "Nico sets the case under the counter. “Three buses now. If the owner comes looking for it, you wake me up.”"
      }
    ],
    "answers": [
      {
        "id": "listen",
        "line": "Tell me who needs a room.",
        "bond": 1,
        "reply": "Eddie. He drove the early bus. He’ll sleep outside, mind you. He just likes to know somebody made up a bed.",
        "fact": "driver_name",
        "callback": "Under the awning, Eddie finds a cot made up with two flat sheets, the way he likes it."
      },
      {
        "id": "terms",
        "line": "Let’s start with one crate each.",
        "bond": 0,
        "reply": "I can do that. You’ll see what’s in my crate before you part with yours.",
        "fact": "trade_hint",
        "callback": "Della sends a price list with everything crossed out except food and water. At the bottom, in pencil, “A fair start.”"
      },
      {
        "id": "demand",
        "line": "Give me your passenger list or turn around.",
        "bond": -1,
        "reply": "You’ve got the route. I’m keeping their names.",
        "fact": "closed_counter",
        "callback": "Della has covered the names on her copy with a strip of paper. All you can see are the seat numbers."
      },
      {
        "id": "count",
        "line": "Let both crews count the seats together.",
        "bond": 1,
        "reply": "Eddie can help you there. He’ll tell you which seat to skip unless you want to spend the trip sitting on a spring.",
        "fact": "witness",
        "skill": "Charisma",
        "minimum": 2,
        "callback": "Two counts in the margin, yours and Della’s. For the first time today the numbers agree."
      },
      {
        "id": "times",
        "line": "Why are there two departure times on one ticket?",
        "bond": 0,
        "reply": "Eddie drove the early bus. When we heard the second one leave, he was sitting right here beside me.",
        "fact": "timetable",
        "skill": "Intelligence",
        "minimum": 2.25,
        "orFact": "ledger",
        "callback": "Della has put a ring around the later time. Whoever filled it in used the space for the driver’s signature."
      },
      {
        "id": "bench",
        "line": "I can get that bench out of the rain.",
        "bond": 1,
        "reply": "Take that end. Eddie got it out of the return yard. Said he’d sat on it half his life and knew just which leg would go.",
        "fact": "yard_worker",
        "skill": "Strength",
        "minimum": 2,
        "callback": "There’s a brick under the short leg now. At the lay-by a woman sits down to change her shoes."
      },
      {
        "id": "peel",
        "line": "The back of this ticket comes away.",
        "bond": 0,
        "reply": "There’s a stop underneath. The lay-by. They took it off the timetable years ago. That’s where the last bus is due.",
        "fact": "lay_by",
        "skill": "Dexterity",
        "minimum": 2.25,
        "orFact": "ticket",
        "callback": "You smooth out the strip of paper. The lay-by is still there, between two stops the river took."
      },
      {
        "id": "wait",
        "line": "We can sit here until you’re ready.",
        "bond": 1,
        "reply": "The man down for the late run? I went to his funeral on Tuesday. They’re still sending his pay to the house.",
        "fact": "silent_driver",
        "skill": "Composure",
        "minimum": 2,
        "callback": "A whole minute of quiet at the end of the recording. This time you let it play."
      }
    ],
    "votes": [
      {
        "id": "shelter",
        "label": "Offer shelter",
        "help": "Welcome families and share the route home."
      },
      {
        "id": "trade",
        "label": "Keep it to trade",
        "help": "Exchange goods and keep separate quarters."
      },
      {
        "id": "close",
        "label": "Close the gate",
        "help": "Decline shelter and send people a different way."
      }
    ],
    "endings": {
      "allied": {
        "name": "Allied",
        "title": "Someone left a light on",
        "first": "The clerk said there’d be a bed. I didn’t think he’d put my name on the door.",
        "body": "Della and the families walked the last mile to the motel. The clerk pulled the diner tables together for supper. By morning someone had washed every cup.",
        "task": "Count the coats",
        "evidence": "The tag inside Eddie’s pocket reads “Returned from Municipal Return Yard 17.” His coat went all that way without him.",
        "permanent": "Della fitted a pane from the nursery into the diner window. There’s a pot of marigolds on the sill.",
        "speaker": "Della Shaw",
        "art": "allied"
      },
      "wary": {
        "name": "Wary",
        "title": "A delivery with no address",
        "first": "I’ve signed for the coats. Will you help me find the people they belong to?",
        "body": "The families slept above Union Market. Nell Ward, a porter, brought a parcel down to the lay-by for the motel’s first trade. It was full of coats from Marigold.",
        "task": "Forwarding address",
        "evidence": "The blue slip carries a return stamp. Yard 17. Nell circles it with the pencil she keeps in her braid.",
        "permanent": "Nell has set up a counter at the lay-by. Every evening Della calls to ask which coats are left.",
        "speaker": "Nell Ward, Union Market porter",
        "art": "wary"
      },
      "hostile": {
        "name": "Hostile",
        "title": "The room we kept empty",
        "first": "Back when the river came up, we set a room aside for the folks at the motel. You’ll find it on the last page.",
        "body": "The families walked on to the school gym at Mercy Hill. Eddie slipped Marigold’s passenger book under the locked motel gate. He’d underlined one entry.",
        "task": "A name in the margin",
        "evidence": "Beneath the motel’s entry, in tiny print, “Return blank forms to Yard 17.” Mercy Hill has the other copy.",
        "permanent": "A pressed marigold marks the page. The night clerk keeps the book beside the keys.",
        "speaker": "Eddie, in the margin",
        "art": "hostile"
      }
    },
    "personal": {
      "0": "The clerk leaves a copy of the public roll call under your key.",
      "1": "Della says your name on the tape. “I heard what you said. Thank you.”",
      "2": "Della has written on the back of your ticket. “Come for breakfast. Just you.”",
      "-2": "Della’s envelope holds a strip of paper torn from the roll. The space for a name is blank.",
      "-1": "The envelope comes without a return address. Inside is the motel’s copy of the ledger, folded shut."
    },
    "history": {
      "returned": "The ferry keeper’s initials are on the stub. Inez smiles. “He still talks about the day your crew gave him his list back.”",
      "kept": "The fare bears the same series of numbers as the ferry list the motel kept.",
      "unknown": "Inez has circled a second set of punch marks. The same ticket has been used twice."
    }
  },
  "art": {
    "cora": {
      "width": 504,
      "height": 504,
      "focus": [
        50,
        43
      ],
      "alt": "Cora Venn, a cook wearing an ochre headscarf.",
      "bytes": 90808,
      "sha256": "62f3b89f5bbc27479559a50132182f4bf4b532765a2a043a18366b44ce797774",
      "url": "assets/spare/cora.webp"
    },
    "rafi": {
      "width": 504,
      "height": 504,
      "focus": [
        50,
        44
      ],
      "alt": "Rafi Cole, a radio operator with headphones around his neck.",
      "bytes": 79068,
      "sha256": "a63aeb95669624ba26da218110327ad67ec22107c89458d6bb3d713f1bba5021",
      "url": "assets/spare/rafi.webp"
    },
    "juneau": {
      "width": 504,
      "height": 504,
      "focus": [
        50,
        44
      ],
      "alt": "Juneau Moss in garage overalls.",
      "bytes": 86676,
      "sha256": "9ebf27243b1d887cbe3d625e6c2211f31921cc597821c7c74cef298218bab4eb",
      "url": "assets/spare/juneau.webp"
    },
    "alma": {
      "width": 504,
      "height": 504,
      "focus": [
        50,
        43
      ],
      "alt": "Alma Cruz, a nurse in a sage cardigan.",
      "bytes": 97448,
      "sha256": "60c00033c616d63af7fc50b4d4de6c425e60b99eac189553ebb3bd81a0fa9d29",
      "url": "assets/spare/alma.webp"
    },
    "kitani": {
      "width": 504,
      "height": 504,
      "focus": [
        54,
        46
      ],
      "alt": "Kitani Rowe, a scout with tied braids and a raised collar.",
      "bytes": 89174,
      "sha256": "cc48671e367054e095a68aedb76de83147fa9cf09da63aad9ec264966f4775d3",
      "url": "assets/spare/kitani.webp"
    },
    "nico": {
      "width": 504,
      "height": 504,
      "focus": [
        50,
        43
      ],
      "alt": "Nico Park, a porter with a blue cap and rust jacket.",
      "bytes": 93322,
      "sha256": "b25e5b93c89716b9a85b19cd3ed490e919f560cdab178dfd787349a674927f3d",
      "url": "assets/spare/nico.webp"
    },
    "diner": {
      "width": 760,
      "height": 504,
      "focus": [
        18,
        1
      ],
      "alt": "A covered bowl, a brass key and a handwritten ticket on the diner counter.",
      "bytes": 141402,
      "sha256": "8a00a8b9476325d29d66a298466602c6a27d9a38e528b110ef272bba93fcbb0d",
      "url": "assets/spare/diner.webp"
    },
    "mile-nine": {
      "width": 760,
      "height": 504,
      "focus": [
        43,
        64
      ],
      "alt": "A bus ticket on a bench beside the rain-soaked county road.",
      "bytes": 157046,
      "sha256": "7dde7c21e99df2ba7353a51b8b38a627d36cc64c3d2c8a74b970f9d168344cb4",
      "url": "assets/spare/mile-nine.webp"
    },
    "marigold": {
      "width": 760,
      "height": 504,
      "focus": [
        50,
        62
      ],
      "alt": "Yellow school buses surround rows of glasshouses and orange flowers.",
      "bytes": 179394,
      "sha256": "3ea5f42da6887489075279b1ae96f3d7290bdadfa25e83af5f4a07e26e18d39a",
      "url": "assets/spare/marigold.webp"
    },
    "della": {
      "width": 760,
      "height": 504,
      "focus": [
        49,
        2
      ],
      "alt": "Della Shaw, red scarf at her collar, holds bus tickets at the folding door.",
      "bytes": 133312,
      "sha256": "558d639f19a62d0bfe0035b33ff23af179933864c34eff30f3befaae3336ce5b",
      "url": "assets/spare/della.webp"
    },
    "last-bus": {
      "width": 760,
      "height": 504,
      "focus": [
        49,
        54
      ],
      "alt": "An empty school bus sits at dusk with its headlights on and its door open.",
      "bytes": 151186,
      "sha256": "e5266191823da5b3882306682eb568c778717ad9da81d3e592431b6bdc18a1d4",
      "url": "assets/spare/last-bus.webp"
    },
    "ruins": {
      "width": 760,
      "height": 504,
      "focus": [
        48,
        58
      ],
      "alt": "Broken greenhouse roofs above surviving marigolds.",
      "bytes": 171590,
      "sha256": "9b22548a58326e8c171193c8e78a5b8347b0b8fb38e457add15aef22ceb47068",
      "url": "assets/spare/ruins.webp"
    },
    "sweeper": {
      "width": 760,
      "height": 504,
      "focus": [
        44,
        49
      ],
      "alt": "A yellow recovery machine wheels away a rack of empty coats.",
      "bytes": 138522,
      "sha256": "ff5befced1865a07fd59e7e9a857f03f3f889f34c8be119b46674cfdbfc56adf",
      "url": "assets/spare/sweeper.webp"
    },
    "yard": {
      "width": 760,
      "height": 504,
      "focus": [
        50,
        54
      ],
      "alt": "Rows of school buses face the single lit bay at Yard 17.",
      "bytes": 133716,
      "sha256": "9f992d14950ff52a7b34fc5f84177e6613c3392f99dc483c684c67110497176b",
      "url": "assets/spare/yard.webp"
    },
    "register": {
      "width": 760,
      "height": 504,
      "focus": [
        50,
        68
      ],
      "alt": "A red fob and brass room key rest on an open register beneath the desk lamp.",
      "bytes": 154306,
      "sha256": "4c1d04f6981925467458f78f06d530ee8ec438c256735b8d664f13ab3303438d",
      "url": "assets/spare/register.webp"
    },
    "allied": {
      "width": 760,
      "height": 504,
      "focus": [
        54,
        19
      ],
      "alt": "Della sets a pot of marigolds in the new window by the motel.",
      "bytes": 165574,
      "sha256": "a7a8b641f0d52d394e4480dc0245590149fd0b313674ee591c6735728416d479",
      "url": "assets/spare/allied.webp"
    },
    "wary": {
      "width": 760,
      "height": 504,
      "focus": [
        50,
        23
      ],
      "alt": "The Union Market porter waits behind a parcel at the rain shelter.",
      "bytes": 165862,
      "sha256": "ee020c1554499a3eb265b3124c6aacfd880059ffd54b7140c4e06b92ebe45c4b",
      "url": "assets/spare/wary.webp"
    },
    "hostile": {
      "width": 760,
      "height": 504,
      "focus": [
        47,
        67
      ],
      "alt": "A marigold lies across a passenger book outside the locked motel gate.",
      "bytes": 146708,
      "sha256": "f43e9fa6788c01840f6afb287dc3c7670791712baf1078d150ed62f08d37a268",
      "url": "assets/spare/hostile.webp"
    },
    "motel": {
      "width": 1086,
      "height": 1448,
      "alt": "The motel courtyard beside the old pool, seen from the road.",
      "focus": [
        52,
        54
      ],
      "url": "assets/motel.webp"
    },
    "ferry": {
      "width": 1672,
      "height": 941,
      "alt": "A boat tied up on the river at Six Bells Ferry.",
      "focus": [
        52,
        54
      ],
      "url": "assets/ferry.webp"
    }
  },
  "copy": {
    "intro": {
      "kind": "one_time",
      "surface": "Crew",
      "title": "Someone needs a key",
      "body": "You still lead your own trips. A staff key lets a colonist work while you’re away. An idle room costs nothing.",
      "button": "Meet the applicants",
      "destination": "crew.people",
      "slots": []
    },
    "oldSave": {
      "kind": "one_time",
      "surface": "Crew",
      "title": "A new hook at the desk",
      "body": "Your survivor, gear and current trips carry over. A separate staff key becomes available at level 2 with Housing I open.",
      "button": "View room",
      "destination": "crew.people",
      "slots": []
    },
    "vote": {
      "kind": "guide",
      "surface": "Ballot",
      "title": "How the club decides",
      "body": "Shelter or closure needs more than half the votes cast. If at least two people were eligible at the start, two votes must also agree. Every other result keeps the motel open for trade.",
      "button": "View choices",
      "destination": "ballot",
      "slots": []
    },
    "solo": {
      "kind": "guide",
      "surface": "Ballot",
      "title": "Your call",
      "body": "You were the only eligible voter when the question opened. Your ballot decides the result. Without a ballot the motel keeps trading.",
      "button": "View choices",
      "destination": "ballot",
      "slots": []
    },
    "closedVote": {
      "kind": "gate",
      "surface": "Ballot",
      "title": "The decision is final",
      "body": "The deadline passed. Your club’s decision is in the Journal. Play the recording whenever you’re ready.",
      "button": "Open recording",
      "destination": "journal.story",
      "slots": []
    },
    "aid": {
      "kind": "confirm",
      "surface": "Town",
      "title": "Deliver the crate?",
      "body": "This uses the crate on hold. The passenger’s name will appear in the evacuation ledger. This delivery cannot be undone.",
      "button": "Deliver aid",
      "destination": "aid.commit",
      "slots": []
    },
    "yard": {
      "kind": "confirm",
      "surface": "Board",
      "title": "Launch the Yard 17 raid?",
      "body": "Launching spends 1 shared supply even if everyone leaves. At the end of the hour each remaining raider spends 1 energy. A loss adds 1 notoriety. The first win earns 4 supplies. Yard routes add no extra loot.",
      "button": "Review crew",
      "destination": "raid.preview",
      "slots": []
    },
    "replay": {
      "kind": "confirm",
      "surface": "Board",
      "title": "Archive trip only",
      "body": "Spend 1 shared supply and 1 energy per remaining raider. A loss adds 1 notoriety. Only missing story entries remain. No loot or extra reward for all three routes.",
      "button": "Review archive trip",
      "destination": "raid.preview",
      "slots": []
    },
    "redLocked": {
      "kind": "gate",
      "surface": "Road",
      "title": "Before the bus lot",
      "body": "Open two keys and complete three safe road duties. You can still recover the evidence at the desk.",
      "button": "Read the safe lead",
      "destination": "road.desk",
      "slots": []
    },
    "lateJoin": {
      "kind": "guide",
      "surface": "Journal",
      "title": "While you were away",
      "body": "The club has made its decision. Read the record and meet a witness. You can still follow the same road.",
      "button": "Read the account",
      "destination": "journal.story",
      "slots": []
    },
    "break": {
      "kind": "confirm",
      "surface": "Town",
      "title": "Break your promise?",
      "body": "You get the crate back. Della’s trust falls by one point. You can still finish this chapter.",
      "button": "Break promise",
      "destination": "aid.break",
      "slots": []
    },
    "lateVoter": {
      "kind": "gate",
      "surface": "Ballot",
      "title": "You arrived after the first answer",
      "body": "The group’s voting list was already set. You can still talk to Della and help a passenger while the window is open.",
      "button": "Visit Marigold",
      "destination": "dialogue.options",
      "slots": []
    },
    "clubScope": {
      "kind": "guide",
      "surface": "Ballot",
      "title": "What does shelter cost?",
      "body": "This vote decides where the families can stay. It adds no daily bill, takes no guest rooms and spends no crates. Any aid you give is a separate choice.",
      "button": "Review the vote",
      "destination": "ballot.preview",
      "slots": []
    },
    "archiveMail": {
      "kind": "inline",
      "surface": "Journal",
      "title": "Your letters are here",
      "body": "You can read the originals and any notes you sent. The reply window has closed. Nothing was sent for you.",
      "button": "Read the letters",
      "destination": "journal.mail",
      "slots": []
    }
  },
  "yard": {
    "intro": "The last bus is back in its bay. There are more hooks than coats.",
    "won": "The clerk lays the route book open on the counter. A dot of wet ink still shines on the last name.",
    "lost": "The light in the office goes out. Somebody is still turning pages.",
    "routes": [
      {
        "name": "Bus office",
        "encounters": [
          {
            "title": "Ten past twelve",
            "scene": "Every clock stopped at noon. A driver has drawn the next ten minutes in pencil.",
            "choices": [
              {
                "label": "Read the time sheet",
                "end": "Three shifts had the same driver."
              },
              {
                "label": "Trust the margin",
                "end": "He drew the last clock from the passenger seat."
              }
            ]
          },
          {
            "title": "The punch",
            "scene": "A blue ticket is stuck in an old brass punch. The driver signed both sides.",
            "choices": [
              {
                "label": "Check the signature",
                "end": "Eddie writes his E backward. This one is straight."
              },
              {
                "label": "Hold it to the lamp",
                "end": "The two names belong to two different years."
              }
            ]
          },
          {
            "title": "Lunch for two",
            "scene": "There are two thermoses under the counter. One still smells of chicory.",
            "choices": [
              {
                "label": "Read the lids",
                "end": "Both are marked for the night shift."
              },
              {
                "label": "Count the cups",
                "end": "Somebody came back for a third cup after the last departure."
              }
            ]
          }
        ]
      },
      {
        "name": "Lost property",
        "encounters": [
          {
            "title": "The blue coat",
            "scene": "A triangular weight is sewn into the hem of a blue coat.",
            "choices": [
              {
                "label": "Read the room tag",
                "end": "The key belonged to a family on the Mercy Hill list."
              },
              {
                "label": "Check the lining",
                "end": "A little paper house has been folded into the seam."
              }
            ]
          },
          {
            "title": "Handle with care",
            "scene": "The same blue suitcase appears three times in the returns book.",
            "choices": [
              {
                "label": "Match the initials",
                "end": "Each time it came back with somebody new."
              },
              {
                "label": "Look under the handle",
                "end": "Somebody drew the road to Mercy Hill in white ink."
              }
            ]
          },
          {
            "title": "Seven umbrellas",
            "scene": "Seven umbrellas stand in a milk churn. It hasn’t rained here for a week.",
            "choices": [
              {
                "label": "Count the initials",
                "end": "Six drivers shared them. One was for the clerk."
              },
              {
                "label": "Look at the floor",
                "end": "A wet ring marks the spot where an eighth one stood."
              }
            ]
          }
        ]
      },
      {
        "name": "Route archive",
        "encounters": [
          {
            "title": "The missing fold",
            "scene": "The county map ends in a neat tear. The road carries on across the wallpaper.",
            "choices": [
              {
                "label": "Trace the pencil line",
                "end": "It goes north beyond the washout."
              },
              {
                "label": "Match the torn edge",
                "end": "Another map has been pinned behind the first."
              }
            ]
          },
          {
            "title": "No passengers",
            "scene": "An empty manifest has a full column of arrival times.",
            "choices": [
              {
                "label": "Read the dates",
                "end": "The route carried on after the driver died."
              },
              {
                "label": "Read the last stop",
                "end": "Someone crossed out a town and wrote HOME."
              }
            ]
          },
          {
            "title": "The last voice",
            "scene": "The clerk’s recorder clicks to life. Someone is still answering the roll call.",
            "choices": [
              {
                "label": "Listen for a name",
                "end": "A quiet voice answers twice. The second time it is laughing."
              },
              {
                "label": "Wait until the end",
                "end": "Before the tape runs out you hear an entire room settle down to breakfast."
              }
            ]
          }
        ]
      }
    ]
  }
};
