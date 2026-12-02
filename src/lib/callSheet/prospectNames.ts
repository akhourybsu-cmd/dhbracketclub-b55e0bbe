import { stream } from "../../../supabase/functions/_shared/call-sheet/state";

// Human recruiting uses its own pool. Published film and legacy CPU rosters
// continue to resolve through their original rules version.
const givenNames = [
  "Adrian", "Akira", "Alec", "Amari", "Amir", "Andrés", "Anton", "Arjun", "Asa", "August",
  "Bennett", "Blake", "Boden", "Braylon", "Caleb", "Cameron", "Cassius", "Cedric", "Chase", "Cruz",
  "Dakota", "Damian", "Darius", "DeAndre", "Desmond", "Devin", "Diego", "Dominic", "Donovan", "Drew",
  "Eli", "Emerson", "Emil", "Emmett", "Enzo", "Ezra", "Felix", "Finn", "Francisco", "Gabriel",
  "Grant", "Griffin", "Hassan", "Hector", "Henry", "Hugo", "Ian", "Isaac", "Isaiah", "Ismael",
  "Jabari", "Jace", "Jalen", "Jamal", "Jasper", "Javier", "Jin", "Joel", "Jonah", "Jordan",
  "Josiah", "Julian", "Kai", "Keaton", "Kenji", "Khalil", "Kieran", "Lachlan", "Landon", "Leandro",
  "Levi", "Luca", "Malachi", "Malcolm", "Malik", "Manuel", "Marco", "Mateo", "Matthias", "Micah",
  "Miles", "Nathan", "Nico", "Noah", "Noel", "Omar", "Orlando", "Oscar", "Owen", "Parker",
  "Preston", "Quincy", "Rafael", "Reese", "Remy", "Rhys", "Roman", "Ronan", "Samir", "Sebastian",
  "Silas", "Simone", "Solomon", "Tariq", "Tavon", "Theo", "Tobias", "Tristan", "Tyrell", "Victor",
  "Warren", "Wesley", "Xavier", "Yusuf", "Zane",
];
const surnames = [
  "Abbott", "Adebayo", "Aguilar", "Ahmad", "Alston", "Álvarez", "Archer", "Atkinson", "Bailey", "Baker",
  "Baptiste", "Barrett", "Beckett", "Bennett", "Bishop", "Boudreaux", "Bradley", "Brennan", "Brooks", "Burgess",
  "Caldwell", "Campbell", "Carlsen", "Castillo", "Chan", "Chandler", "Coleman", "Collier", "Corbett", "Costa",
  "Crawford", "Cruz", "Davenport", "Dawson", "Delgado", "Del Rosario", "DiMarco", "Dorsey", "Dubois", "Duncan",
  "Edwards", "Ellison", "Escobar", "Faumuina", "Ferguson", "Ferris", "Fletcher", "Flores", "Ford", "Foster",
  "Francis", "Freeman", "Gallagher", "Garza", "Gibson", "Goodwin", "Gordon", "Grant", "Graves", "Green",
  "Haddad", "Hartley", "Hayes", "Hernández", "Holloway", "Hughes", "Ibrahim", "Ingram", "Ito", "Jackson",
  "Jensen", "Kaur", "Keller", "Kim", "King", "Knight", "Lawson", "Lee", "Leung", "Lewis",
  "Liu", "Madden", "Manning", "Marin", "McBride", "McKinley", "Mensah", "Mercado", "Miles", "Mitchell",
  "Monroe", "Moreno", "Morgan", "Murphy", "Nakamura", "Navarro", "Ndour", "Nguyen", "Nolan", "O’Brien",
  "Ogawa", "Okafor", "Olsson", "Ortega", "Owens", "Park", "Patel", "Pearce", "Pierre", "Porter",
  "Prescott", "Price", "Quintero", "Reed", "Reyes", "Rhodes", "Ribeiro", "Rivera", "Roberts", "Rosario",
  "Russell", "Santos", "Sato", "Shaw", "Sinclair", "Singh", "Sorensen", "St. Clair", "Stewart", "Sutton",
  "Tagaloa", "Tanaka", "Tejada", "Thompson", "Torres", "Tran", "Turner", "Underwood", "Vasquez", "Walker",
  "Walsh", "Washington", "Westbrook", "Whitaker", "Williams", "Wong", "Wright", "Yates", "Zhang",
];

export function cleanPlayerName(name: string) {
  return name.trim().replace(/\s+/g, " ");
}

export function playerNameKey(name: string) {
  return cleanPlayerName(name).toLowerCase();
}

function shuffle(values: string[], draw: () => number) {
  const names = values.slice();
  for (let i = names.length - 1; i > 0; i--) {
    const j = Math.floor(draw() * (i + 1));
    [names[i], names[j]] = [names[j], names[i]];
  }
  return names;
}

/** The same slot keeps the same offer across reloads and partial signings. */
export function scoutingClassNames(
  teamId: string,
  slots: readonly { id: string }[],
  signed: readonly { id: string; name: string }[],
) {
  let seed = 2166136261;
  for (let i = 0; i < teamId.length; i++) seed = Math.imul(seed ^ teamId.charCodeAt(i), 16777619);
  const first = shuffle(givenNames, stream(seed, 0, 1));
  const last = shuffle(surnames, stream(seed, 0, 2));
  const names = slots.map((_, i) => first[i] + " " + last[i]);
  const occupied = new Set(signed.map((p) => p.id));
  const taken = new Set(signed.map((p) => playerNameKey(p.name)));
  const reserved = new Set([...taken, ...names.map(playerNameKey)]);
  return names.map((name, i) => {
    if (occupied.has(slots[i].id) || !taken.has(playerNameKey(name))) return name;
    const replacement = availableProspectName(reserved, stream(seed, i, 3));
    reserved.add(playerNameKey(replacement));
    return replacement;
  });
}

/** Probe the whole name pool without replacement if a roll hits a signed player. */
export function availableProspectName(unavailable: Set<string>, draw: () => number) {
  const size = givenNames.length * surnames.length;
  const start = Math.floor(draw() * size);
  for (let i = 0; i < size; i++) {
    const index = (start + i) % size;
    const first = index % givenNames.length;
    const last = (Math.floor(index / givenNames.length) + first) % surnames.length;
    const name = givenNames[first] + " " + surnames[last];
    if (!unavailable.has(playerNameKey(name))) return name;
  }
  throw new Error("The scouting name pool is exhausted.");
}
