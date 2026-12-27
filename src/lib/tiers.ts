/**
 * Tier ladder used to organise the catalog by information depth.
 *
 * The ladder is deliberately explicit: a tier is a claim about how far a source
 * sits from the well-trodden path, and every catalog entry must state the
 * reasoning for its placement in `tierNote`. Tiers are not quality scores. A
 * tier-1 source can be more reliable than a tier-10 source; it is simply easier
 * to find. Depth and reliability are different axes and the ledger keeps them
 * separate.
 */

export type TierId = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;

export interface TierDefinition {
  id: TierId;
  /** Short machine-friendly label, used in manifests and filters. */
  slug: string;
  /** Human label following the catalog's mainstream→frontier ladder. */
  name: string;
  /** What a reader must already know to use sources at this tier. */
  prerequisite: string;
  /** What tends to be true about retrieval at this tier. */
  retrievalProfile: string;
}

export const tiers: TierDefinition[] = [
  {
    id: 1,
    slug: "mainstream",
    name: "Mainstream",
    prerequisite: "General engineering literacy.",
    retrievalProfile: "Indexed by every major search engine and summarised by tutorials.",
  },
  {
    id: 2,
    slug: "mainstream-niche",
    name: "Mainstream-Niche",
    prerequisite: "One specialised subfield.",
    retrievalProfile: "Indexed, but results assume subfield vocabulary and rarely appear on page one.",
  },
  {
    id: 3,
    slug: "mainstream-hidden",
    name: "Mainstream-Hidden",
    prerequisite: "Subfield vocabulary plus the will to read a repository.",
    retrievalProfile: "Search snippets exist; the operative detail lives only in the tree or the paper body.",
  },
  {
    id: 4,
    slug: "mainstream-actual-hidden-niche",
    name: "Mainstream-Actual-Hidden-Niche",
    prerequisite: "Subfield vocabulary plus reproduction habits.",
    retrievalProfile: "Indexed only as a record; the value is in artifacts (data, runs, notebooks) that no summary contains.",
  },
  {
    id: 5,
    slug: "mainstream-advanced",
    name: "Mainstream-Advanced",
    prerequisite: "Protocol or system design experience.",
    retrievalProfile: "Primary specifications, readable but long, and routinely summarised incorrectly.",
  },
  {
    id: 6,
    slug: "mainstream-advanced-niche",
    name: "Mainstream-Advanced-Niche",
    prerequisite: "Cryptographic or protocol implementation experience.",
    retrievalProfile: "Reference code and parameter tables; snippets omit the constants that decide correctness.",
  },
  {
    id: 7,
    slug: "mainstream-advanced-hidden-niche",
    name: "Mainstream-Advanced-Hidden-Niche",
    prerequisite: "Implementation experience plus constant-time or leakage awareness.",
    retrievalProfile: "Constant-time code, garbling stacks and negative results; almost never summarised accurately.",
  },
  {
    id: 8,
    slug: "mainstream-actual-advanced-hidden-niche",
    name: "Mainstream-Actual-Advanced-Hidden-Niche",
    prerequisite: "Ability to rebuild an exotic primitive from its specification and code.",
    retrievalProfile: "Primitive internals (DPF, PIR services, MPC runtimes) where the only usable ground truth is source.",
  },
  {
    id: 9,
    slug: "actual-advanced-hidden-niche",
    name: "Actual-Advanced-Hidden-Niche",
    prerequisite: "Research-grade reading plus proof-engineering skills.",
    retrievalProfile: "New constructions and their reference provers; no tutorial layer exists yet.",
  },
  {
    id: 10,
    slug: "actual-actual-advanced-hidden-niche",
    name: "Actual-Actual-Advanced-Hidden-Niche",
    prerequisite: "Research reading, verification tooling and deployment judgement together.",
    retrievalProfile: "Frontier constructions fused with the deployed or verified artifacts that constrain them.",
  },
];

export const tierCount = tiers.length;

const tierById = new Map<number, TierDefinition>(tiers.map((tier) => [tier.id, tier]));

export function tierDefinition(id: number): TierDefinition {
  return tierById.get(id) ?? tiers[0];
}

export function isTierId(value: number): value is TierId {
  return tierById.has(value);
}
