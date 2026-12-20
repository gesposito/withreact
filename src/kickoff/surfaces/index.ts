// The panes this build ships, in the order the room lays them out. A surface
// is a module of its own — its tools, its editor, its summary and its catalog
// rows — and adding one here is all the room needs to show it.
import type { Surface } from "@/kickoff/lib/surface";
import { briefSurface } from "./brief";
import { diagramSurface } from "./diagram";
import { pageSurface } from "./page";
import { planSurface } from "./plan";

export const SURFACES: readonly Surface[] = [
  briefSurface,
  diagramSurface,
  pageSurface,
  planSurface,
];
