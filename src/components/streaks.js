// Wind streaks: thin trails drifting with the current forecast wind over Ireland, drawn
// on a canvas behind the home page's introduction. The wind is real: the same Open-Meteo
// forecast grid as the Wind map (components/weather.js), at the current hour.
//
// It stays still for anyone whose device asks for less motion (one settled frame is
// drawn instead), pauses while it's scrolled out of view or the tab is hidden, and uses
// fewer streaks on small screens.
//
// Movement is timed by the clock, not by frames, so it keeps its speed when a phone slows
// animation down (an iPhone in Low Power Mode draws 30 frames a second, not 60). And it
// restarts whenever the page comes back into view, rather than trusting the browser to
// resume a frame it had queued: iPhone Safari sometimes drops that frame, which left the
// streaks frozen.

import {ROWS, COLUMNS} from "./weather.js";

/**
 * The wind at the grid points as east and south components, in m/s, from speeds and
 * directions the wind comes FROM (degrees, meteorological). South rather than north
 * because a canvas's y runs downwards.
 */
export function windVectors(speeds, directions) {
  return speeds.map((s, i) => {
    const from = (directions[i] * Math.PI) / 180;
    return {east: -s * Math.sin(from), south: s * Math.cos(from)};
  });
}

/**
 * Wind at a point of the canvas, blended from the four grid points around it. The grid
 * (north to south, west to east) is stretched over the whole canvas: the streaks show the
 * wind's pattern, not a map.
 */
export function windAt(x, y, width, height, vectors) {
  const r = Math.max(0, Math.min(ROWS - 1, (y / height) * ROWS - 0.5));
  const c = Math.max(0, Math.min(COLUMNS - 1, (x / width) * COLUMNS - 0.5));
  const r0 = Math.floor(r);
  const c0 = Math.floor(c);
  const r1 = Math.min(ROWS - 1, r0 + 1);
  const c1 = Math.min(COLUMNS - 1, c0 + 1);
  const fr = r - r0;
  const fc = c - c0;
  const at = (row, col) => vectors[row * COLUMNS + col];
  const blend = (key) =>
    (at(r0, c0)[key] * (1 - fc) + at(r0, c1)[key] * fc) * (1 - fr) + (at(r1, c0)[key] * (1 - fc) + at(r1, c1)[key] * fc) * fr;
  return {east: blend("east"), south: blend("south")};
}

/**
 * Start the streaks on `canvas` (which should fill its parent). Returns a function that
 * stops them. `colour` is any CSS colour; `vectors` comes from windVectors.
 */
export function startStreaks(canvas, vectors, {colour = "#0e8fb0", bySpeed = null} = {}) {
  // With `bySpeed` (a list of [m/s, colour], slowest first), each streak takes the colour
  // of the fastest band its wind reaches: calm air pale, strong wind deep.
  const bands = bySpeed ?? [[0, colour]];
  const context = canvas.getContext("2d");
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let width = 0;
  let height = 0;
  let particles = [];
  let frame = null;
  let last = 0; // time of the previous frame, ms
  let visible = true;

  // Pixels moved per 60th of a second for each m/s: a 10 m/s wind crosses a wide screen
  // in ~8 s.
  const pace = 0.22;
  const spawn = (p = {}) =>
    Object.assign(p, {x: Math.random() * width, y: Math.random() * height, age: 0, life: 80 + Math.random() * 140});

  function resize() {
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    // About one streak per 1,500 square pixels, fewer on a phone.
    const count = Math.round((width * height) / (width < 640 ? 2600 : 1500));
    particles = Array.from({length: count}, () => spawn());
    particles.forEach((p) => (p.age = Math.random() * p.life)); // not all born at once
  }

  // `ticks` is the time since the last frame in 60ths of a second (1 at 60 frames a second).
  function step(ticks = 1) {
    // Fade what's there a little, so each streak leaves a short tail.
    context.globalCompositeOperation = "destination-out";
    context.fillStyle = `rgb(0 0 0 / ${1 - Math.pow(0.94, ticks)})`;
    context.fillRect(0, 0, width, height);
    context.globalCompositeOperation = "source-over";
    context.lineWidth = 1.1;
    const paths = bands.map(() => new Path2D());
    for (const p of particles) {
      const wind = windAt(p.x, p.y, width, height, vectors);
      const nx = p.x + wind.east * pace * ticks;
      const ny = p.y + wind.south * pace * ticks;
      const speed = Math.hypot(wind.east, wind.south);
      let band = 0;
      while (band + 1 < bands.length && speed >= bands[band + 1][0]) band++;
      paths[band].moveTo(p.x, p.y);
      paths[band].lineTo(nx, ny);
      p.x = nx;
      p.y = ny;
      p.age += ticks;
      if (p.age > p.life || p.x < -5 || p.x > width + 5 || p.y < -5 || p.y > height + 5) spawn(p);
    }
    paths.forEach((path, i) => {
      context.strokeStyle = bands[i][1];
      context.stroke(path);
    });
  }

  function loop(now) {
    // A long gap (the tab was away, or the phone was busy) moves on by one frame, not a jump.
    const ticks = last ? Math.min(3, Math.max(0, (now - last) / (1000 / 60))) : 1;
    last = now;
    step(ticks);
    frame = visible && !document.hidden ? requestAnimationFrame(loop) : null;
  }
  // Start (or restart) the loop. Any frame already queued is replaced, so a frame the
  // browser never delivers can't keep the streaks stopped.
  const play = () => {
    if (still || width === 0 || !visible || document.hidden) return;
    if (frame !== null) cancelAnimationFrame(frame);
    last = 0;
    frame = requestAnimationFrame(loop);
  };

  // Size the canvas whenever it gets a size (it may not be on the page yet when this
  // starts) or the window changes. Still mode draws one settled picture each time.
  const sized = new ResizeObserver(() => {
    if (canvas.clientWidth === width && canvas.clientHeight === height) return;
    resize();
    if (still) for (let i = 0; i < 60; i++) step();
    else play();
  });
  sized.observe(canvas);
  const onVisibility = () => play();
  // Only believe "out of view" once the canvas is on the page and has a size: Safari can
  // report a canvas that hasn't been placed yet as out of view, and not correct it later.
  const observer = new IntersectionObserver(([entry]) => {
    const placed = canvas.isConnected && entry.boundingClientRect.width > 0;
    visible = entry.isIntersecting || !placed;
    play();
  });
  observer.observe(canvas);
  document.addEventListener("visibilitychange", onVisibility);
  window.addEventListener("pageshow", onVisibility); // back to the page from another one

  return () => {
    if (frame !== null) cancelAnimationFrame(frame);
    observer.disconnect();
    sized.disconnect();
    document.removeEventListener("visibilitychange", onVisibility);
    window.removeEventListener("pageshow", onVisibility);
  };
}
