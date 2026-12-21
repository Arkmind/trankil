export const TRACK_URL = "https://www.flightradar24.com/data/flights/";
export const DELAY_MIN = 5;
export const PRE_DEPARTURE = new Set(["Unknown", "Expected", "CheckIn", "Boarding", "GateClosed", "Delayed"]);
export const AIRBORNE = new Set(["Departed", "EnRoute", "Approaching"]);
const STOPPED = new Set(["Canceled", "CanceledUncertain"]);
const LANDED_LATE_MIN = 15;

export const minutes = (a, b) => (a !== null && b !== null ? Math.round((a - b) / 60000) : 0);

export const statusOf = (leg) => {
  const depDelay = minutes(leg.dep.at, leg.dep.scheduled);
  const arrDelay = minutes(leg.arr.at, leg.arr.scheduled);
  if (STOPPED.has(leg.status)) return { key: "cancelled", warm: true };
  if (leg.status === "Diverted") return { key: "diverted", warm: true };
  if (leg.status === "Arrived") return arrDelay >= LANDED_LATE_MIN ? { key: "landedLate", vars: { min: arrDelay }, warm: true } : { key: "landed" };
  if (leg.status === "Approaching") return { key: "approaching" };
  if (AIRBORNE.has(leg.status)) return { key: "inFlight" };
  if (depDelay >= DELAY_MIN) return { key: "delayedBy", vars: { min: depDelay }, warm: true };
  if (leg.status === "Delayed") return { key: "delayed", warm: true };
  if (leg.status === "Boarding") return { key: "boarding" };
  if (leg.status === "GateClosed") return { key: "gateClosed" };
  if (leg.status === "CheckIn") return { key: "checkIn" };
  if (leg.dep.live) return { key: "onTime" };
  return { key: "scheduled", plain: true };
};
