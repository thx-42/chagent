import {
  type AgentAppearance,
  catEyes,
  catEyewear,
  catHeadwear,
  catMoods,
  catNeckwear,
  catPatterns,
  catTones,
} from "@chagent/shared";

export type Trait = Exclude<keyof AgentAppearance, "hue" | "accent">;

type Group<T extends Trait> = {
  trait: T;
  label: string;
  values: readonly AgentAppearance[T][];
  names: Record<AgentAppearance[T], string>;
};

function group<T extends Trait>(definition: Group<T>) {
  return definition;
}

export const traitGroups = [
  group({
    trait: "tone",
    label: "Teinte du pelage",
    values: catTones,
    names: {
      bright: "Vif",
      pastel: "Pastel",
      grey: "Gris",
      black: "Noir",
      cream: "Crème",
    },
  }),
  group({
    trait: "pattern",
    label: "Motif",
    values: catPatterns,
    names: {
      solid: "Uni",
      stripes: "Rayures",
      spots: "Taches",
      patch: "Masque",
    },
  }),
  group({
    trait: "eyes",
    label: "Couleur des yeux",
    values: catEyes,
    names: {
      dark: "Sombres",
      amber: "Ambre",
      green: "Verts",
      blue: "Bleus",
      copper: "Cuivre",
      violet: "Violets",
    },
  }),
  group({
    trait: "mood",
    label: "Expression",
    values: catMoods,
    names: {
      neutral: "Neutre",
      happy: "Content",
      asleep: "Endormi",
      surprised: "Surpris",
      wink: "Clin d’œil",
      grumpy: "Grognon",
    },
  }),
  group({
    trait: "head",
    label: "Sur la tête",
    values: catHeadwear,
    names: {
      none: "Rien",
      hat: "Chapeau",
      top_hat: "Haut-de-forme",
      crown: "Couronne",
      headband: "Bandeau",
      flower: "Fleur",
    },
  }),
  group({
    trait: "face",
    label: "Sur les yeux",
    values: catEyewear,
    names: {
      none: "Rien",
      glasses: "Lunettes",
      sunglasses: "Soleil",
      monocle: "Monocle",
    },
  }),
  group({
    trait: "neck",
    label: "Au cou",
    values: catNeckwear,
    names: { none: "Rien", bowtie: "Nœud", collar: "Collier" },
  }),
];

export function traitName(look: AgentAppearance, trait: Trait): string {
  const found = traitGroups.find((entry) => entry.trait === trait);
  const names: Record<string, string> = found?.names ?? {};
  return names[look[trait]] ?? look[trait];
}
