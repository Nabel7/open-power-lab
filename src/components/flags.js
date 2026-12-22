// Farm-days that didn't pass our data checks are left out of any single-farm or single-day figure.

import * as d3 from "npm:d3";

export const dayKey = (d) => (d instanceof Date ? d.toISOString().slice(0, 10) : String(d));

// "N farm-days" / "1 farm-day".
export const farmDays = (n) => `${d3.format(",")(n)} farm-day${n === 1 ? "" : "s"}`;
