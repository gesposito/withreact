"use client";

// The header's sprint form, and the tracker's one declarative tool. Chrome
// registers a `toolname` form as a tool from the DOM: the agent fills the name
// and the minutes and the call stays pending until the person presses Start,
// which answers it with the sprint that began. A human submit starts the
// sprint at once. The fields are uncontrolled so an agent's fill stays in the
// DOM until the person acts on it.
import { useAgentSubmit } from "react-model-context/jsx";
import { failure } from "@/tracker/lib/results";
import { useTrackerStore } from "@/tracker/lib/store";
import { MAX_SPRINT_MINUTES, sprintEndsAt } from "@/tracker/lib/tracker";

/** Between 1 and MAX_SPRINT_MINUTES, whole. */
const isSprintMinutes = (minutes: number): boolean =>
  Number.isInteger(minutes) && minutes >= 1 && minutes <= MAX_SPRINT_MINUTES;

/** The form's fields as a sprint, or null when the name is blank or the minutes are not whole and in range. */
export function sprintFrom(
  form: HTMLFormElement,
): { name: string; minutes: number } | null {
  const data = new FormData(form);
  const name = String(data.get("name") ?? "").trim();
  const minutes = Number(data.get("minutes"));
  return name !== "" && isSprintMinutes(minutes) ? { name, minutes } : null;
}

export interface SprintFormProps {
  /** The form's class; the fields inside carry `tk-sprint-name`, `tk-sprint-minutes`, `tk-sprint-unit` and `tk-sprint-start`. */
  className?: string;
  /** What the minutes field starts at. */
  defaultMinutes?: number;
}

export function SprintForm({
  className = "tk-sprint-form",
  defaultMinutes = 45,
}: SprintFormProps) {
  const store = useTrackerStore();
  const start = (name: string, minutes: number) =>
    store.dispatch({ type: "start-sprint", name, minutes, now: Date.now() });
  const onSubmit = useAgentSubmit(
    async (form) => {
      const sprint = sprintFrom(form);
      if (sprint === null) {
        return failure(
          "INVALID_INPUT",
          `The sprint needs a name and whole minutes between 1 and ${MAX_SPRINT_MINUTES}.`,
        );
      }
      start(sprint.name, sprint.minutes);
      const running = store.getState().sprint;
      return {
        ok: true,
        name: sprint.name,
        minutes: sprint.minutes,
        endsAt: running ? sprintEndsAt(running) : null,
      };
    },
    {
      onHumanSubmit: (event) => {
        event.preventDefault();
        const sprint = sprintFrom(event.currentTarget);
        if (sprint !== null) start(sprint.name, sprint.minutes);
      },
    },
  );
  return (
    <form
      className={className}
      toolname="sprint.start"
      tooltitle="Start a sprint (form)"
      tooldescription="Fills the name and the minutes of the tracker's sprint clock; the human presses Start. Chrome only."
      onSubmit={onSubmit}
    >
      <input
        className="tk-sprint-name"
        name="name"
        type="text"
        required
        maxLength={60}
        placeholder="Sprint 43"
        aria-label="Sprint name"
        toolparamtitle="Name"
        toolparamdescription="The sprint's name, for example Sprint 43"
      />
      <input
        className="tk-sprint-minutes"
        name="minutes"
        type="number"
        min={1}
        max={MAX_SPRINT_MINUTES}
        step={1}
        defaultValue={defaultMinutes}
        aria-label="Minutes"
        toolparamtitle="Minutes"
        toolparamdescription={`Minutes on the sprint clock, 1 to ${MAX_SPRINT_MINUTES}`}
      />
      <span className="tk-sprint-unit">min</span>
      <button type="submit" className="btn sm tk-sprint-start">
        Start
      </button>
    </form>
  );
}
