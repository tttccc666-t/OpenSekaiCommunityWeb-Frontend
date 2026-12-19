export type Tempo = { tick: number; bpm: number };
export type Meter = { measure: number; numerator: number; denominator: number };
export type Clock = { seconds(tick: number): number; tick(seconds: number): number };
export type Attack = { time: number; strength: number };
export interface Chart {
  metadata: {
    title: string;
    artist: string;
    designer: string;
    offset_ms: number;
    music_id: number;
  };
  bpms: Tempo[];
  meters: Meter[];
  notes: { tick: number }[];
}
export interface ChartFile {
  chart: Chart;
  kind: string;
}
export function blankChart(title?: string): Chart;
export function meterGrid(meters?: Meter[]): {
  atMeasure(measure: number): { start: number; length: number; beatLength: number };
  atTick(tick: number): { measure: number; offset: number; length: number; beatLength: number };
  beatAt(tick: number): { start: number; next: number; downbeat: boolean };
};
export function chartPoints(chart: Chart): number[];
export function gridClock(bpms: Tempo[], offset: number): Clock;
export function readChart(file: File): Promise<ChartFile>;
export function writeSus(chart: Chart): string;
export function writeMaker(chart: Chart): string;
export function withPreroll(chart: Chart, padding: number): { chart: Chart; shift: number };
export function silenceAtStart(audio: AudioBuffer): number;
export type ArchiveChoice = 'auto' | 'none' | 'add';
export interface ArchiveFields {
  title: string;
  score: string;
  user: string;
  composer: string;
  difficulty: string;
  level: number;
}
interface Plan {
  padding: number;
  filler: number;
  seconds: number;
  cut: number;
}
export function archiveTiming(
  state: { audio: AudioBuffer; chart: Chart; leading: number },
  choice: ArchiveChoice,
): Plan;
export function communityScore(source: Chart, plan: Plan, id: string): unknown;
export function communityId(): string;
export function archiveManifest(
  fields: ArchiveFields,
  plan: Plan,
  id: string,
): { fillerSec: number };
export function makeArchive(files: [string, Blob][], check?: () => void): Promise<Blob>;
export type Mode = 'swing' | 'gaps' | 'shift';
type Step = { tick: number; active: boolean };
export type Candidate = {
  tick: number;
  cycle?: number;
  split?: number;
  mask?: boolean[];
  kind?: string;
  ms?: number;
};
export function rhythmSteps(
  tick: number,
  mode: Mode,
  options: { cycle: number; split: number; div: number; mask: boolean[] },
): Step[];
export function rhythmPreset(preset: string, div: number): boolean[];
export function rhythmEvidence(clock: Clock, hits: Attack[], heads: number[]): unknown;
export function rhythmFindings(data: unknown, clock: Clock): Record<Mode, Candidate[]>;
export function rhythmBridge(
  bpms: Tempo[],
  offset: number,
  start: number,
  ms: number,
): { bpms: Tempo[]; clock: Clock };
export function rhythmMoves(
  chart: Chart,
  clock: Clock,
  mode: Mode,
  steps: Step[],
): { moves: { notes: { tick: number }[]; to: number }[]; blocked: number };
