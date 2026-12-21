export interface Note {
  text: string;
}

export const GENERATED_COUNT = 1947;

export const INDEX_DEFS: ReadonlyArray<readonly [label: string, addr: string]> = [
  ["Communication", "1"],
  ["Institutions", "1a2a"],
  ["Power & trust", "2"],
  ["Observation", "3"],
  ["Media & notes", "1b"],
  ["Evolution", "4"],
  ["Markets", "5"],
  ["Cities", "6"],
  ["Language", "7"],
  ["Math & logic", "8"],
  ["Music", "9"],
  ["Computing", "10"],
];

const CURATED_ENTRIES: ReadonlyArray<readonly [string, string]> = [
  [
    "1",
    "Communication, not people or their thoughts, is the operating unit of a social system: a system exists only as long as one communication connects to a further one. [[1a]] [[3]]",
  ],
  [
    "1a",
    "A system reproduces itself by connecting each communication to a next one; break the chain and the system, not just the conversation, ends. [[1a1]] [[1b]]",
  ],
  [
    "1a1",
    "Understanding a message is different from agreeing with it. A system only needs the former to keep running — which is why arguments extend a conversation and agreement often ends it. [[3a]]",
  ],
  [
    "1a2",
    "Silence is not the absence of communication. Refusing to reply is read as an answer, so within a system there is no way not to communicate. [[2a]]",
  ],
  [
    "1a2a",
    "Institutions exist to absorb the need to negotiate the same question twice: a queue, a price, a court ruling are all ways of not re-arguing a settled point. [[2b]] [[3a1]]",
  ],
  [
    "1a2a1",
    "A queue is a miniature institution [[1a2a]]: it settles ‘who goes next’ once, so the question doesn’t reopen with each new arrival.",
  ],
  [
    "1a2b",
    "Once an expectation is institutionalised, breaking it costs more than following it — which is exactly what makes it stick without anyone enforcing it directly. [[2]]",
  ],
  [
    "1a3",
    "Trust is a way of reducing the complexity of another person’s freedom: you act as if they will behave predictably, so you don’t have to plan for every way they might not. [[2a1]]",
  ],
  [
    "1b",
    "Media — writing, print, a card index — let a communication outlast the moment it was spoken in, so it can be answered by someone who wasn’t there to hear it. [[1b1]]",
  ],
  [
    "1b1",
    "A note written to be understood in ten years is already a small institution [[1a2a]]: it has settled, in advance, the question of what it meant.",
  ],
  [
    "2",
    "Power is a communication medium, the same way money is: both move a decision through a system without requiring fresh persuasion each time. [[2a]] [[1a2b]]",
  ],
  [
    "2a",
    "A threat that is never carried out is still doing communicative work — the same way a coin nobody spends is still buying trust in the system that issued it. [[1a2]]",
  ],
  [
    "2a1",
    "The credibility of power, like the credibility of money, depends on people not testing it too often; constant verification is what breaks both. [[1a3]]",
  ],
  [
    "2b",
    "Law freezes certain expectations so that a disappointment doesn’t force the whole relationship to be renegotiated from nothing. [[1a2a]]",
  ],
  [
    "3",
    "Every observation draws a distinction: you see one side of it, and the side you used to see with goes unmarked, in the blind spot behind the looking. [[1]] [[3a]] [[8]]",
  ],
  [
    "3a",
    "A system cannot observe the operation that is currently observing — only the one just before it, which is why insight always arrives a step late. [[1a1]]",
  ],
  [
    "3a1",
    "This is why institutions look irrational up close and coherent only in hindsight: the observer inside the moment can’t see the distinction they are currently making. [[1a2a]] [[6c]]",
  ],
  [
    "4",
    'Natural selection doesn\'t design toward a goal; it filters whatever variation already exists against the immediate environment, favouring survival-to-reproduction over any particular "better" form. [[4a]] [[5a]]',
  ],
  [
    "4a",
    "A trait doesn't have to be optimal to spread — only better than the alternatives on offer in that generation. Evolution optimises **locally**, against current competitors, not globally against some absolute ideal. [[4a1]] [[8b]]",
  ],
  [
    "4a1",
    "This is why vestigial structures persist: a trait that no longer helps also doesn't have to be actively harmful to stick around — selection only removes what actively costs reproductive success.",
  ],
  [
    "4a2",
    "Sexual selection can push a trait in a direction survival selection would never allow, because the two pressures are judged by different audiences — predators versus potential mates. [[9a]]",
  ],
  [
    "4b",
    "Symbiosis complicates the idea of the organism as the unit of selection: a lichen is two species that have made it not worth asking where one ends and the other begins. [[1a]] [[6b]]",
  ],
  [
    "4b1",
    "Mitochondria still carry their own DNA because they were once free-living bacteria — an ancient merger so complete it reads, to a casual observer, as a single organism.",
  ],
  [
    "4c",
    "Extinction is rarely a failure to adapt to yesterday's conditions; it's a failure to have already adapted to conditions that hadn't arrived yet when the adapting needed to happen. [[5c]]",
  ],
  [
    "5",
    "A price is a compressed message: it tells a stranger how much a good is worth to other strangers, without either party needing to know why. [[1]] [[5a]]",
  ],
  [
    "5a",
    "Competition doesn't require every competitor to be trying to win — a market can be efficient purely because enough participants are trying not to lose, which prunes the worst options just as effectively. [[4]]",
  ],
  [
    "5b",
    "A sunk cost only exists in the mind of whoever refuses to stop counting it; the market clears at what something is worth **going forward**, not at what was once paid for it.",
  ],
  [
    "5c",
    "A firm exists, in one telling, only where the cost of coordinating inside a hierarchy is lower than the cost of coordinating the same work through a series of contracts in the open market. [[1a]] [[4c]]",
  ],
  [
    "5c1",
    "This is also why firms [[5c]] have edges: they grow until the next unit of coordination would be cheaper to buy from a stranger than to manage from inside.",
  ],
  [
    "5d",
    "Inflation is less a change in what things are worth and more a change in what the unit measuring worth is worth — the ruler shrinks, not the shelf. [[10c]]",
  ],
  [
    "6",
    "A city is not a plan; it's a record of thousands of overlapping decisions, most made by people who never saw each other's blueprints. [[1a]] [[6a]]",
  ],
  [
    "6a",
    "A grid street pattern optimises for the traffic of a city that doesn't exist yet; an organic street pattern is the fossil of traffic patterns that already happened.",
  ],
  [
    "6b",
    "Density is not the opposite of green space — it's what makes protecting a large green space affordable, since fewer people are each claiming a small private one. [[4b]]",
  ],
  [
    "6c",
    "Zoning promises predictability to whoever arrived first and unpredictability to whoever wants to arrive next; every city's housing politics is a fight over which side of that line you're on. [[5a]] [[2b]]",
  ],
  [
    "7",
    'A language changing is not a language decaying — every "correct" form in a grammar book was itself once somebody\'s mistake that enough other people started repeating. [[1]] [[7a]]',
  ],
  [
    "7a",
    "Meaning doesn't live in a word; it lives in the gap between what a word could mean and what the listener assumes, given everything said just before it. [[1a1]]",
  ],
  [
    "7a1",
    "This is why translation is never really substitution — the same sentence in another language draws its distinctions in slightly different places, so something is always lost or added at the seam. [[3]]",
  ],
  [
    "7b",
    "A dialect is a language with an army and a navy, and a language is a dialect that got lucky with a printing press — the boundary is political as much as linguistic. [[1b]]",
  ],
  [
    "7c",
    'Children don\'t learn grammar rules; they learn a pattern of exceptions and generalise past them, which is why their errors are so regular — "goed" is not a mistake, it\'s a hypothesis.',
  ],
  [
    "8",
    "A proof doesn't discover that something is true; it discovers that something follows inevitably from premises already accepted — change the premises and the same proof can support the opposite conclusion. [[3]]",
  ],
  [
    "8a",
    "Gödel's incompleteness result doesn't say mathematics is broken; it says any system rich enough to describe arithmetic will always contain true statements it cannot prove from within itself. [[8a1]]",
  ],
  [
    "8a1",
    "This puts a hard ceiling on any dream of a single closed system that settles every question from its own axioms — completeness and consistency cannot both be had for free. [[1a2]]",
  ],
  [
    "8b",
    "Infinity is not one size; some infinities can be counted one-by-one against the whole numbers and some cannot, and the gap between those two kinds is itself a kind of number. [[4a]]",
  ],
  [
    "8c",
    "A statement can be undecidable — neither provable nor disprovable inside a given system — without being meaningless; it just means the system wasn't strong enough to reach it.",
  ],
  [
    "9",
    "A scale is a constraint invented before the music that uses it — composers didn't discover which notes sound good together so much as agree, culturally, on which constraints to write inside of. [[7]]",
  ],
  [
    "9a",
    "Dissonance isn't a mistake in the harmony; it's tension the ear expects to resolve — remove all dissonance and a piece of music has nowhere left to go. [[4a2]]",
  ],
  [
    "9b",
    "A rhythm is felt as much by the beat that's implied and skipped as by the beat that's played — syncopation works because the listener's own expectation is doing half the work. [[1a2]]",
  ],
  [
    "9c",
    "Perfect pitch is less impressive to a musician than relative pitch, because almost all music is defined by the relationships between notes, not their position against an absolute physical frequency.",
  ],
  [
    "10",
    'A computer doesn\'t process meaning, only pattern — everything a machine appears to "understand" is meaning we supplied at the boundary, going in and coming back out. [[1]] [[8]]',
  ],
  [
    "10a",
    "Compression works because most messages are less surprising than they look; a good compressor is really a good model of what you were already likely to say next. [[7a]]",
  ],
  [
    "10b",
    "A cache is a bet that the near future will resemble the recent past closely enough that fetching something again will be cheaper than computing it fresh — it fails exactly when that bet is wrong.",
  ],
  [
    "10c",
    "Encryption doesn't hide that a message was sent, only what it says — traffic analysis on the unhidden half can leak almost as much as the plaintext would have. [[5d]]",
  ],
  [
    "10d",
    "A bug and a feature are the same behaviour described from two different sets of expectations; the code never disagrees with itself, only with whoever assumed something else. [[8c]]",
  ],
];

const FILLER_FRAGMENTS: readonly string[] = [
  "A boundary is not a wall but a filter, deciding what counts as inside and what stays out.",
  "Every rule quietly manufactures the exception that will later be used to rewrite it.",
  "Redundancy is what a system spends in calm times to buy resilience for the storm.",
  "A map that never disagreed with the territory would be as useless as the territory itself.",
  "Feedback turns a straight line of cause into a loop that can surprise the one who started it.",
  "What a group measures becomes what it optimises, whether or not that was ever the point.",
  "Coordination is expensive; most institutions are just cheaper ways of not deciding twice.",
  "A shortcut taken often enough stops being a shortcut and becomes the road.",
  "Scarcity is less a fact about the world than a fact about which desires arrived first.",
  "The cost of reversing a decision is usually paid by whoever wasn't in the room when it was made.",
  "A signal only carries meaning against the background of the signals it could have been instead.",
  "Trust compounds slowly and collapses quickly, which is why it behaves nothing like a stock.",
  "Every abstraction leaks precisely where the assumption that justified it stops holding.",
  "A queue is a promise that order will substitute for strength when the room gets crowded.",
  "Growth hides mistakes; only a plateau forces a system to notice what it has been carrying.",
  "The exception proves the rule only in the older sense of testing it to the point of breaking.",
  "A habit is a decision that has stopped asking to be reconsidered each morning.",
  "Distance in a network is measured in trust, not in kilometres or hops.",
  "What looks like inertia up close is often a slower feedback loop seen from too near.",
  "The first draft of any system encodes the org chart of whoever built it.",
  "A margin of error is really a margin of humility budgeted in advance.",
  "Optimising a part past a point starves the whole it was meant to serve.",
  "Memory is not storage but reconstruction, which is why it can be edited without anyone lying.",
  "A deadline converts an open question into a closed one by fiat rather than by insight.",
  "The road that everyone agrees is fastest is, for that reason, rarely the fastest.",
  "Every layer added for safety becomes a new surface for failure to hide behind.",
  "Consensus is cheapest exactly when it matters least, and dearest when it matters most.",
  "A tool reshapes the hand that holds it long before it reshapes the work.",
  "Noise is only noise relative to the pattern you had already decided to listen for.",
  "The slack in a system is the part you resent in good years and pray for in bad ones.",
];

const CURATED_ROOTS: readonly string[] = [
  "1",
  "3",
  "5",
  "2",
  "8",
  "6",
  "7",
  "4",
  "10",
  "9",
];

function childAddrs(addr: string): string[] {
  const last = addr[addr.length - 1] ?? "";
  const lastIsDigit = last >= "0" && last <= "9";
  return lastIsDigit
    ? [addr + "a", addr + "b", addr + "c"]
    : [addr + "1", addr + "2", addr + "3"];
}

function genAddresses(target: number): string[] {
  const queue: string[] = [];
  for (let n = 11; n <= 40; n++) {
    queue.push(String(n));
  }
  const acc: string[] = [];
  let head = 0;
  while (acc.length < target && head < queue.length) {
    const addr = queue[head++]!;
    acc.push(addr);
    for (const child of childAddrs(addr)) {
      queue.push(child);
    }
  }
  return acc.slice(0, target);
}

function genLinks(i: number, self: string, addrs: readonly string[]): string[] {
  const len = addrs.length;
  const candidates = [
    len > 0 ? (addrs[(i * 7 + 3) % len] ?? "1") : "1",
    len > 0 ? (addrs[(i * 13 + 5) % len] ?? "1") : "1",
    CURATED_ROOTS[i % 10] ?? "1",
  ];
  const out: string[] = [];
  for (const c of candidates) {
    if (c !== self && !out.includes(c)) {
      out.push(c);
    }
  }
  return out;
}

function fillerText(i: number): string {
  const n = FILLER_FRAGMENTS.length;
  const first = FILLER_FRAGMENTS[i % n] ?? "";
  const second = FILLER_FRAGMENTS[(Math.floor(i / n) + i + 1) % n] ?? "";
  return `${first} ${second}`;
}

export function createSeedNotes(generatedCount = GENERATED_COUNT): Record<string, Note> {
  const notes: Record<string, Note> = {};

  for (const [addr, text] of CURATED_ENTRIES) {
    notes[addr] = { text };
  }

  const addrs = genAddresses(generatedCount);
  for (let i = 0; i < addrs.length; i++) {
    const addr = addrs[i]!;
    if (Object.hasOwn(notes, addr)) continue;
    const refs = genLinks(i, addr, addrs)
      .map((a) => ` [[${a}]]`)
      .join("");
    notes[addr] = { text: fillerText(i) + refs };
  }

  return notes;
}
