import majorBlues from "../data/wjd_maj_blues.json";
import minorBlues from "../data/wjd_minor_blues.json";
import bodyAndSoul from "../data/wjd_body_and_soul.json";
import rhythmChanges from "../data/wjd_rhythm_changes.json";
import standards from "../data/wjd_standards.json";
import measureGroups from "../data/measure_groups.json";
import recordingData from "../data/wjd_recordings.json";
import type { ExcerptTonality } from "./tonalScore";

export type JazzSolo = typeof majorBlues[number];
export const bluesSolos: JazzSolo[] = [...majorBlues, ...minorBlues].sort((a, b) => a.melid - b.melid);
export const bodyAndSoulSolos: JazzSolo[] = bodyAndSoul;
export const rhythmChangesSolos: JazzSolo[] = rhythmChanges;
const standardSolos: JazzSolo[] = standards;
const standardTitles = ["A Night in Tunisia", "JuJu"];
export const standardCatalogues = standardTitles.map((label) => ({
  label,
  solos: standardSolos.filter(({ title }) => title.toLowerCase() === label.toLowerCase()),
}));
export const solos = [...bluesSolos, ...bodyAndSoulSolos, ...rhythmChangesSolos, ...standardSolos];
export const bodyAndSoulSoloIds = new Set(bodyAndSoulSolos.map(({ melid }) => melid));
export const rhythmChangesSoloIds = new Set(rhythmChangesSolos.map(({ melid }) => melid));
export const standardById = new Map(standardSolos.map((solo) => [solo.melid, solo]));
export const annotatedSoloIds = new Set([...minorBlues, ...bodyAndSoulSolos, ...rhythmChangesSolos, ...standardSolos]
  .map(({ melid }) => melid));
export const barsPerMeasureBySolo: Partial<Record<number, number>> = measureGroups;

// Source event IDs for pickups into either half of the bridge and the return to A.
const modulationPickups: Partial<Record<number, Record<number, number>>> = {
  85: { 17: 37272, 25: 37326 },
  86: { 5: 37427 },
  96: { 17: 41893, 49: 42221 },
  118: { 21: 54439, 25: 54497 },
  140: { 21: 62768, 25: 62823, 53: 63160 },
  206: { 17: 90360, 49: 90870, 53: 90951 },
  220: { 33: 99617, 49: 99723 },
  393: { 25: 174819 },
  398: { 25: 176981, 41: 177149 },
};

// Audited approaches to ii in the fourth bar of an A section.
const aSectionApproaches: Partial<Record<number, { bar: number; beat?: number; pickupEvent?: number }[]>> = {
  118: [{ bar: 4, beat: 3 }],
  140: [{ bar: 12, beat: 3 }, { bar: 28, beat: 3 }, { bar: 36 }, { bar: 44, beat: 3 }],
  206: [{ bar: 36, beat: 2, pickupEvent: 90660 }], // D natural at the start of the chromatic approach.
  393: [{ bar: 12, beat: 3 }],
  398: [{ bar: 28, beat: 3 }],
};

type RelativeMinorPassage = { bar: number; beat?: number; returnBar?: number; returnBeat?: number; returnMeasureBar?: number };

// Source bars for A-section cadences into the relative minor, including repeats.
const relativeMinorPassages: Partial<Record<number, (number | RelativeMinorPassage)[]>> = {
  85: [6, 14, 30],
  96: [6, 14, 38, 46],
  118: [6, 14, 30],
  140: [6, 14, 30, 38, 46, 62],
  206: [6, 14, 30, 38, 46, 62],
  207: [14],
  279: [6, 14, { bar: 30, beat: 3 }], // A diminished follows the opening A-flat dominant.
  367: [6, 14, 30],
  393: [6, 14, { bar: 30, returnBar: 35, returnBeat: 1 }], // D-flat returns after the closing break.
  398: [6, 14, 30, { bar: 46, returnMeasureBar: 47 }], // The cadenza resolves inside the final bar.
};

type FormStart = { bar: number; form: string | null };
const bridgeForm = /^\*?B\d+$/;

function bodyAndSoulTonality(melid: number, sections: FormStart[]): ExcerptTonality {
  const barsPerMeasure = barsPerMeasureBySolo[melid] ?? 1;
  const pickups = modulationPickups[melid];
  const modulations: ExcerptTonality["modulations"] = sections.flatMap(({ bar, form }) => {
    if (!bridgeForm.test(form ?? "")) return [];
    const midpointBar = bar + 4 * barsPerMeasure;
    const returnBar = bar + 8 * barsPerMeasure;
    return [
      { bar, offset: 1, pickupEvent: pickups?.[bar] },
      { bar: midpointBar, offset: -1, pickupEvent: pickups?.[midpointBar] },
      { bar: returnBar, offset: 0, pickupEvent: pickups?.[returnBar] },
    ];
  });
  for (const approach of aSectionApproaches[melid] ?? []) {
    // The next bar owns the return, so the approach is editable from this bar.
    modulations.push({ ...approach, offset: 2 }, { bar: approach.bar + barsPerMeasure, offset: 0 });
  }
  for (const passage of relativeMinorPassages[melid] ?? []) {
    const { bar, beat, returnBar, returnBeat = 3, returnMeasureBar }: RelativeMinorPassage =
      typeof passage === "number" ? { bar: passage } : passage;
    const returnOnsetBar = returnBar ?? bar + 1;
    modulations.push(
      { bar, beat, offset: -3, measureBar: beat === undefined ? undefined : bar + 1 },
      { bar: returnOnsetBar, beat: returnBeat, offset: 0,
        measureBar: returnBeat === 1 ? undefined : returnMeasureBar ?? returnOnsetBar + 1 },
    );
  }
  return {
    // An excerpt starting with B can include its ii–V pickup.
    openingOffset: bridgeForm.test(sections[0]?.form ?? "") ? 1 : 0,
    modulations: modulations.sort((a, b) => a.bar - b.bar || (a.beat ?? 1) - (b.beat ?? 1)),
  };
}

export function excerptTonalityForSolo(melid: number, sections: FormStart[]): ExcerptTonality | undefined {
  if (bodyAndSoulSoloIds.has(melid)) return bodyAndSoulTonality(melid, sections);
  // Weimar composition 76 is A Night in Tunisia.
  if (standardById.get(melid)?.compid !== 76) return;

  return {
    openingOffset: 0,
    modulations: sections.flatMap(({ bar, form }) => bridgeForm.test(form ?? "") ? [
      { bar, offset: 5 },          // Aø–D7 leads to G minor.
      { bar: bar + 4, offset: 3 }, // The second phrase leads to F major.
      { bar: bar + 7, offset: 0 }, // Eø–A7 returns to D minor before A3.
    ] : []),
  };
}

export type WeimarRecording = typeof recordingData[keyof typeof recordingData];
const weimarRecordings: Record<string, WeimarRecording | undefined> = recordingData;

export function recordingForSolo(melid: number) {
  const recording = weimarRecordings[melid];
  if (melid !== 398 || !recording) return recording;
  // Bill Crow's discography and the matched Verve recording date the session.
  return { ...recording, recordingdate: "1952-12-12", recordingdate_precision: "day", recording_year: 1952 };
}

const correctedKeys: Partial<Record<number, string>> = {
  // Berry's second excerpt returns to D-flat at A3, following its D and C bridge.
  86: "Db-maj",
  // Redman's 12-bar progression uses D7#9 as I and A7#9 as V.
  245: "D-blues",
};

export function soloKey(solo: JazzSolo) {
  return correctedKeys[solo.melid] ?? solo.key;
}

const instruments: Record<string, string> = {
  arr: "arranger",
  as: "alto saxophone",
  b: "bass",
  bc: "bass clarinet",
  bcl: "bass clarinet",
  bjo: "banjo",
  bs: "baritone saxophone",
  cga: "congas",
  cl: "clarinet",
  cor: "cornet",
  dr: "drums",
  fl: "flute",
  flgn: "flugelhorn",
  g: "guitar",
  key: "keyboards",
  p: "piano",
  ss: "soprano saxophone",
  tb: "trombone",
  tp: "trumpet",
  ts: "tenor saxophone",
  vc: "cello",
  vib: "vibraphone",
  voc: "vocals",
};

export const instrumentName = (code: string) => instruments[code.trim().toLowerCase()] ?? code.trim();
