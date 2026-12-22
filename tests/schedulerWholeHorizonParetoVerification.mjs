import assert from "node:assert/strict";

// Test-only reference models for the proposed whole-horizon allocation search.
// These deliberately use tiny integer work units so exhaustive enumeration is
// practical and can serve as an oracle for the pruned dynamic programme.

function capacityOn(problem, dayIndex) {
  return problem.capacities?.[dayIndex] ?? problem.capacity;
}

function allocationsForDay(remaining, capacity) {
  const allocations = [];
  const current = Array(remaining.length).fill(0);

  function visit(index, unused) {
    if (index === remaining.length) {
      allocations.push([...current]);
      return;
    }
    const maximum = Math.min(remaining[index], unused);
    for (let amount = 0; amount <= maximum; amount += 1) {
      current[index] = amount;
      visit(index + 1, unused - amount);
    }
    current[index] = 0;
  }

  visit(0, capacity);
  return allocations;
}

function advance(state, allocation, dayIndex, capacity) {
  const remaining = state.remaining.map((amount, i) => amount - allocation[i]);
  for (let i = 0; i < remaining.length; i += 1) {
    if (state.deadlines[i] === dayIndex && remaining[i] > 0) return null;
  }

  const load = allocation.reduce((sum, amount) => sum + amount, 0);
  const currentFullRun = capacity > 0 && load === capacity ? state.currentFullRun + 1 : 0;
  const completionDays = state.completionDays.map((value, i) =>
    value === null && remaining[i] === 0 ? dayIndex : value
  );
  const learningDelayCosts = state.learningDelayCosts.map((cost, i) =>
    state.remaining[i] > 0 &&
    state.learningWindowEnds[i] !== null &&
    dayIndex > state.learningWindowEnds[i]
      ? cost + state.delayCostRates[i] +
        state.delayCostGrowthRates[i] *
          (dayIndex - state.learningWindowEnds[i] - 1)
      : cost
  );

  return {
    remaining,
    deadlines: state.deadlines,
    learningWindowEnds: state.learningWindowEnds,
    delayCostRates: state.delayCostRates,
    delayCostGrowthRates: state.delayCostGrowthRates,
    learningDelayCosts,
    currentFullRun,
    completionDays,
    peakLoad: Math.max(state.peakLoad, load),
    maximumFullRun: Math.max(state.maximumFullRun, currentFullRun)
  };
}

function outcome(state) {
  // The final frontier contains only completed schedules.
  return [...state.completionDays, ...state.learningDelayCosts, state.peakLoad, state.maximumFullRun];
}

function dominates(left, right) {
  let strictlyBetter = false;
  for (let i = 0; i < left.length; i += 1) {
    if (left[i] > right[i]) return false;
    if (left[i] < right[i]) strictlyBetter = true;
  }
  return strictlyBetter;
}

function frontier(outcomes) {
  const unique = [...new Map(outcomes.map(value => [value.join(","), value])).values()];
  return unique.filter(candidate =>
    !unique.some(other => other !== candidate && dominates(other, candidate))
  ).sort((a, b) => a.join(",").localeCompare(b.join(","), undefined, { numeric: true }));
}

function exhaustive(problem) {
  const initial = {
    remaining: problem.jobs.map(job => job.units),
    deadlines: problem.jobs.map(job => job.deadline),
    learningWindowEnds: problem.jobs.map(job => job.learningWindowEnd ?? null),
    delayCostRates: problem.jobs.map(job => job.delayCostPerLateDay ?? 0),
    delayCostGrowthRates: problem.jobs.map(job => job.delayCostGrowth ?? 0),
    learningDelayCosts: problem.jobs.map(() => 0),
    currentFullRun: 0,
    completionDays: problem.jobs.map(() => null),
    peakLoad: 0,
    maximumFullRun: 0
  };
  let complete = [];

  function visit(dayIndex, state) {
    if (dayIndex === problem.days) {
      if (state.remaining.every(amount => amount === 0)) complete.push(outcome(state));
      return;
    }

    const capacity = capacityOn(problem, dayIndex);
    for (const allocation of allocationsForDay(state.remaining, capacity)) {
      const next = advance(state, allocation, dayIndex, capacity);
      if (next) visit(dayIndex + 1, next);
    }
  }

  visit(0, initial);
  return frontier(complete);
}

function paretoDynamicProgramme(problem) {
  const initial = {
    remaining: problem.jobs.map(job => job.units),
    deadlines: problem.jobs.map(job => job.deadline),
    learningWindowEnds: problem.jobs.map(job => job.learningWindowEnd ?? null),
    delayCostRates: problem.jobs.map(job => job.delayCostPerLateDay ?? 0),
    delayCostGrowthRates: problem.jobs.map(job => job.delayCostGrowth ?? 0),
    learningDelayCosts: problem.jobs.map(() => 0),
    currentFullRun: 0,
    completionDays: problem.jobs.map(() => null),
    peakLoad: 0,
    maximumFullRun: 0
  };

  // A state key contains every future-relevant state variable in this model.
  // Only outcomes at an identical key may be compared and pruned.
  let states = new Map([[stateKey(initial, 0), [initial]]]);

  for (let dayIndex = 0; dayIndex < problem.days; dayIndex += 1) {
    const nextStates = new Map();
    for (const entries of states.values()) {
      for (const state of entries) {
        const capacity = capacityOn(problem, dayIndex);
        for (const allocation of allocationsForDay(state.remaining, capacity)) {
          const next = advance(state, allocation, dayIndex, capacity);
          if (!next) continue;
          const key = stateKey(next, dayIndex + 1);
          const existing = nextStates.get(key) ?? [];
          insertNonDominated(existing, next);
          nextStates.set(key, existing);
        }
      }
    }
    states = nextStates;
  }

  const complete = [];
  for (const entries of states.values()) {
    for (const state of entries) {
      if (state.remaining.every(amount => amount === 0)) complete.push(outcome(state));
    }
  }
  return frontier(complete);
}

function stateKey(state, nextDay) {
  return [nextDay, state.remaining.join(","), state.currentFullRun].join("|");
}

function insertNonDominated(existing, candidate) {
  const candidateOutcome = [
    ...candidate.completionDays.map(value => value ?? Number.POSITIVE_INFINITY),
    candidate.peakLoad,
    candidate.maximumFullRun
  ];
  for (const item of existing) {
    const itemOutcome = [
      ...item.completionDays.map(value => value ?? Number.POSITIVE_INFINITY),
      item.peakLoad,
      item.maximumFullRun
    ];
    if (itemOutcome.every((value, i) => value <= candidateOutcome[i])) return;
  }

  for (let i = existing.length - 1; i >= 0; i -= 1) {
    const item = existing[i];
    const itemOutcome = [
      ...item.completionDays.map(value => value ?? Number.POSITIVE_INFINITY),
      item.peakLoad,
      item.maximumFullRun
    ];
    if (candidateOutcome.every((value, j) => value <= itemOutcome[j]) &&
        candidateOutcome.some((value, j) => value < itemOutcome[j])) {
      existing.splice(i, 1);
    }
  }
  existing.push(candidate);
}

function countCompleteSchedules(problem) {
  const initial = {
    remaining: problem.jobs.map(job => job.units),
    deadlines: problem.jobs.map(job => job.deadline),
    learningWindowEnds: problem.jobs.map(job => job.learningWindowEnd ?? null),
    delayCostRates: problem.jobs.map(job => job.delayCostPerLateDay ?? 0),
    delayCostGrowthRates: problem.jobs.map(job => job.delayCostGrowth ?? 0),
    learningDelayCosts: problem.jobs.map(() => 0),
    currentFullRun: 0,
    completionDays: problem.jobs.map(() => null),
    peakLoad: 0,
    maximumFullRun: 0
  };
  let count = 0;
  function visit(dayIndex, state) {
    if (dayIndex === problem.days) {
      if (state.remaining.every(amount => amount === 0)) count += 1;
      return;
    }
    const capacity = capacityOn(problem, dayIndex);
    for (const allocation of allocationsForDay(state.remaining, capacity)) {
      const next = advance(state, allocation, dayIndex, capacity);
      if (next) visit(dayIndex + 1, next);
    }
  }
  visit(0, initial);
  return count;
}

function makeRandom(seed) {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 0x100000000;
  };
}

function generatedProblems(count, seed) {
  const random = makeRandom(seed);
  const problems = [];
  for (let index = 0; index < count; index += 1) {
    const days = 2 + Math.floor(random() * 3);
    const jobCount = 2 + Math.floor(random() * 2);
    const jobs = Array.from({ length: jobCount }, () => ({
      units: 1 + Math.floor(random() * 3),
      deadline: Math.floor(random() * days)
    }));
    problems.push({
      days,
      capacity: 2 + Math.floor(random() * 3),
      jobs
    });
  }
  return problems;
}

export async function run() {
  let passed = 0;
  let failed = 0;
  const check = (name, fn) => {
    try {
      fn();
      passed += 1;
      console.log("[PASS] " + name);
    } catch (error) {
      failed += 1;
      console.error("[FAIL] " + name + ": " + error.message);
    }
  };

  check("pruned DP matches exhaustive enumeration for a hand-worked mixed-deadline case", () => {
    const problem = {
      days: 4,
      capacity: 3,
      jobs: [
        { units: 3, deadline: 1 },
        { units: 2, deadline: 2 },
        { units: 2, deadline: 3 }
      ]
    };
    assert.deepEqual(paretoDynamicProgramme(problem), exhaustive(problem));
  });

  check("current full-day run is retained as future-relevant state", () => {
    const problem = {
      days: 3,
      capacity: 2,
      jobs: [
        { units: 2, deadline: 2 },
        { units: 2, deadline: 2 }
      ]
    };
    assert.deepEqual(paretoDynamicProgramme(problem), exhaustive(problem));
  });

  check("100 deterministic generated cases match exhaustive Pareto frontiers", () => {
    const problems = generatedProblems(100, 0x4e657572);
    for (let index = 0; index < problems.length; index += 1) {
      assert.deepEqual(
        paretoDynamicProgramme(problems[index]),
        exhaustive(problems[index]),
        "frontier mismatch in generated case " + index + ": " + JSON.stringify(problems[index])
      );
    }
  });

  check("infeasible deadline cases return an empty frontier in both algorithms", () => {
    const problem = {
      days: 2,
      capacity: 1,
      jobs: [{ units: 3, deadline: 0 }]
    };
    assert.deepEqual(paretoDynamicProgramme(problem), []);
    assert.deepEqual(exhaustive(problem), []);
  });

  check("post-shock replanning preserves early optionality when only remaining work is rescheduled", () => {
    // The project reservation has already been removed from these capacities.
    // These are remaining-work snapshots after Wednesday's disruption:
    // A completed the assignment/consolidation early and has 3 reading units;
    // B has 4 assignment and 4 reading units still outstanding.
    const allocationA = {
      days: 3,
      capacities: [0, 4, 4],
      jobs: [{ units: 3, deadline: 2 }]
    };
    const allocationB = {
      days: 3,
      capacities: [0, 4, 4],
      jobs: [
        { units: 4, deadline: 2 },
        { units: 4, deadline: 2 }
      ]
    };
    assert.ok(paretoDynamicProgramme(allocationA).length > 0);
    assert.ok(paretoDynamicProgramme(allocationB).length > 0);

    // A further Friday disruption removes the final recovery window.
    const allocationAAfterSecondShock = { ...allocationA, capacities: [0, 4, 0] };
    const allocationBAfterSecondShock = { ...allocationB, capacities: [0, 4, 0] };
    assert.ok(paretoDynamicProgramme(allocationAAfterSecondShock).length > 0);
    assert.deepEqual(paretoDynamicProgramme(allocationBAfterSecondShock), []);
  });

  check("source-defined learning-window delay remains a separate accumulated outcome", () => {
    const problem = {
      days: 3,
      capacity: 1,
      jobs: [
        { units: 1, deadline: 0 },
        { units: 1, deadline: 1 },
        { units: 1, deadline: 2, learningWindowEnd: 0, delayCostPerLateDay: 2, delayCostGrowth: 1 }
      ]
    };
    const exhaustiveFrontier = exhaustive(problem);
    assert.deepEqual(paretoDynamicProgramme(problem), exhaustiveFrontier);
    assert.ok(exhaustiveFrontier.length > 0);
    assert.ok(exhaustiveFrontier.every(result => result[5] === 5),
      "the learning item should incur two late days with marginal costs of two then three");
  });

  check("fixed reservations are represented as unavailable daily capacity", () => {
    const problem = {
      days: 3,
      capacity: 2,
      capacities: [2, 0, 2],
      jobs: [{ units: 2, deadline: 2 }]
    };
    assert.deepEqual(paretoDynamicProgramme(problem), exhaustive(problem));
    assert.ok(countCompleteSchedules(problem) <= countCompleteSchedules({
      ...problem,
      capacities: [2, 2, 2]
    }));
  });

  check("increasing suitable capacity cannot reduce the feasible schedule set", () => {
    const problem = {
      days: 3,
      capacity: 1,
      jobs: [
        { units: 2, deadline: 1 },
        { units: 1, deadline: 2 }
      ]
    };
    const increased = { ...problem, capacity: 2 };
    assert.ok(countCompleteSchedules(increased) >= countCompleteSchedules(problem));
    assert.deepEqual(paretoDynamicProgramme(increased), exhaustive(increased));
  });

  check("tightening a hard deadline cannot increase the feasible schedule set", () => {
    const problem = {
      days: 3,
      capacity: 2,
      jobs: [
        { units: 2, deadline: 2 },
        { units: 1, deadline: 2 }
      ]
    };
    const tightened = {
      ...problem,
      jobs: [{ units: 2, deadline: 0 }, problem.jobs[1]]
    };
    assert.ok(countCompleteSchedules(tightened) <= countCompleteSchedules(problem));
    assert.deepEqual(paretoDynamicProgramme(tightened), exhaustive(tightened));
  });

  check("identical snapshots produce an identical ordered frontier", () => {
    const problem = {
      days: 4,
      capacity: 3,
      jobs: [
        { units: 3, deadline: 1 },
        { units: 2, deadline: 2 },
        { units: 2, deadline: 3 }
      ]
    };
    assert.deepEqual(paretoDynamicProgramme(problem), paretoDynamicProgramme(problem));
  });

  check("componentwise comparison preserves incomparable outcomes", () => {
    const left = [0, 2, 3];
    const right = [1, 1, 3];
    assert.equal(dominates(left, right), false);
    assert.equal(dominates(right, left), false);
    assert.deepEqual(frontier([left, right]), [left, right]);
  });

  console.log("Scheduler whole-horizon Pareto verification: " + passed +
    " passed, " + failed + " failed.");
  if (failed) throw new Error("Scheduler Pareto verification failed.");
  return { passed, failed };
}
