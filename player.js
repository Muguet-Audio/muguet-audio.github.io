const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const players = [...document.querySelectorAll(".track audio")];
function drawWave(canvas, peaks, color, progress, spectrum) {
  const { width, height } = canvas.getBoundingClientRect();
  if (!width || !height) return;
  const ratio = window.devicePixelRatio || 1;
  const pixelWidth = Math.round(width * ratio);
  const pixelHeight = Math.round(height * ratio);
  if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
  }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, width, height);
  if (spectrum) {
    ctx.drawImage(spectrum, 0, 0, width, height);
    if (progress > 0 && progress < 1) {
      ctx.fillStyle = "#07111d3d";
      ctx.fillRect(width * progress, 0, width * (1 - progress), height);
    }
  } else {
    const middle = height / 2;
    const step = width / peaks.length;
    const barWidth = Math.max(0.75, step * 0.68);
    ctx.fillStyle = color;
    for (const [index, peak] of peaks.entries()) {
      ctx.globalAlpha = index / peaks.length <= progress ? 1 : 0.43;
      const barHeight = Math.max(1, peak / 100 * (height - 5));
      ctx.fillRect(index * step, middle - barHeight / 2, barWidth, barHeight);
    }
  }
  ctx.globalAlpha = 1;
  if (progress > 0 && progress < 1) {
    const x = width * progress;
    const light = ctx.createLinearGradient(x - 25, 0, x + 6, 0);
    light.addColorStop(0, "transparent");
    light.addColorStop(.8, color);
    light.addColorStop(1, "transparent");
    ctx.fillStyle = light;
    ctx.globalAlpha = .25;
    ctx.fillRect(x - 25, 0, 31, height);
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#fff";
    ctx.fillRect(x, 0, 1.5, height);
  }
}

function pauseOthers(current) {
  for (const audio of players) {
    if (audio !== current && !audio.paused) audio.pause();
  }
}
for (const audio of players) {
  audio.addEventListener("play", () => {
    if (!audio.paused) pauseOthers(audio);
  });
}

const categories = [...document.querySelectorAll(".categories a")];
const sections = [...document.querySelectorAll(".modality")];
// Reuse the credited names and icons from the listening section.
const authors = new Map([...document.querySelectorAll(".authors > span")].map(el =>
  [el.firstChild.textContent.trim(), el]
));
for (const category of categories) {
  const roster = document.getElementById(category.getAttribute("aria-describedby"));
  for (const member of roster.querySelectorAll("span")) {
    const name = member.textContent.trim();
    const author = authors.get(name);
    if (!author) continue;
    const label = category.textContent.trim();
    const icon = document.createElement("a");
    icon.className = "author-demo";
    icon.href = category.hash;
    icon.dataset.label = label;
    icon.setAttribute("aria-label", name + " · " + label + " demos");
    icon.append(category.querySelector("svg").cloneNode(true));
    author.append(icon);
  }
}

const defaultCategory = document.getElementById("sound");
let activeCategory = defaultCategory;
function showCategory({ scroll = true } = {}) {
  const target = document.getElementById(location.hash.slice(1));
  const section = target?.closest(".modality") || (target ? activeCategory : defaultCategory);
  const demos = document.getElementById("demos");
  const previousY = window.scrollY;
  activeCategory = section;
  for (const item of sections) {
    item.hidden = item !== section;
    if (item.hidden) item.querySelectorAll("audio").forEach(audio => {
      if (!audio.paused) audio.pause();
    });
  }
  for (const link of categories) {
    if (link.hash === "#" + section.id) link.setAttribute("aria-current", "true");
    else link.removeAttribute("aria-current");
  }
  const index = sections.indexOf(section);
  document.querySelector(".categories").style.setProperty("--tab-x", index * 100 + "%");
  document.querySelectorAll(".credits > div").forEach((el, i) => el.classList.toggle("chosen", i === index));
  // When the new list is shorter, keep just enough room below it for the current viewport.
  demos.style.minHeight = "";
  if (!scroll) {
    if (previousY > 0) {
      const needed = previousY + window.innerHeight - demos.offsetTop;
      if (needed > demos.offsetHeight) demos.style.minHeight = needed + "px";
      if (window.scrollY !== previousY) window.scrollTo(0, previousY);
    }
    return;
  }
  if (target === section) demos.scrollIntoView();
  else if (target?.matches(".example")) target.scrollIntoView();
}
for (const link of document.querySelectorAll(".categories a, .author-demo")) {
  link.addEventListener("click", event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (location.hash !== link.hash) history.pushState(null, "", link.hash);
    showCategory({ scroll: link.classList.contains("author-demo") });
  });
}
window.addEventListener("resize", () => { document.getElementById("demos").style.minHeight = ""; });
window.addEventListener("hashchange", () => showCategory());
showCategory();

function setupExample(example) {
  const globalEdit = example.dataset.scope === "global";
  const guides = [];
  const images = [];
  const redraw = [];
  const operation = example.querySelector(".operation");
  const tools = document.createElement("div");
  tools.className = "example-tools";
  operation.before(tools);
  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "spectrum-toggle";
  toggle.setAttribute("aria-pressed", "false");
  toggle.setAttribute("aria-label", "Spectrogram for " + example.querySelector("h4").textContent);
  toggle.innerHTML = `<svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round">
    <path class="bars" d="M2 5v2m0 4v4m4-12v7m0 3v4m4-12v1m0 3v7m4-13v3m0 3v4m0 3v1m4-12v5m0 3v2"/>
    <path class="wave" d="M2 9v2m4-6v10m4-13v16m4-12v8m4-6v4"/>
  </svg><span>Spectrogram</span>`;
  tools.append(operation, toggle);
  let spectral = false;
  toggle.addEventListener("click", async () => {
    const caption = toggle.querySelector("span");
    if (!spectral) {
      toggle.disabled = true;
      caption.textContent = "Loading…";
      try {
        await Promise.all(images.map(({image, src}) => {
          if (!image.naturalWidth) image.src = src;
          return image.decode();
        }));
      } catch {
        caption.textContent = "Retry spectrogram";
        return;
      } finally {
        toggle.disabled = false;
      }
    }
    spectral = !spectral;
    example.classList.toggle("spectral", spectral);
    toggle.setAttribute("aria-pressed", String(spectral));
    caption.textContent = spectral ? "Waveform" : "Spectrogram";
    redraw.forEach(paint => paint());
  });
  const tracks = example.querySelector(".tracks");
  function preview(seconds, source) {
    tracks.classList.add("previewing");
    for (const { guide, range } of guides) {
      const fraction = Math.min(1, seconds / Number(range.max));
      guide.style.left = fraction * 100 + "%";
      if (range === source) {
        guide.dataset.tip = seconds.toFixed(2) + "s";
        guide.style.setProperty("--tip-offset", fraction < .17 ? "0%" : fraction > .83 ? "-100%" : "-50%");
      } else delete guide.dataset.tip;
    }
  }
  function clearPreview() {
    tracks.classList.remove("previewing");
  }
  for (const track of example.querySelectorAll(".track")) {
    let selected = -1;
    function select(index) {
      selected = index;
      track.querySelectorAll(".region").forEach((span, i) => {
        span.classList.toggle("selected", index === i);
      });
    }
    const audio = track.querySelector("audio");
    const button = track.querySelector(".play");
    const canvas = track.querySelector("canvas");
    const image = new Image();
    const src = audio.getAttribute("src").replace(/^audio\//,"spectra/").replace(/\.wav$/, ".png");
    images.push({image, src});
    const scale = document.createElement("span");
    scale.className = "freq-scale";
    scale.setAttribute("aria-hidden", "true");
    scale.innerHTML = "<span>8 kHz</span><span>1 kHz</span><span>0 Hz</span>";
    canvas.after(scale);
    const range = track.querySelector("input");
    const time = track.querySelector(".timestamp");
    const guide = document.createElement("span");
    guide.className = "seek-guide";
    guide.setAttribute("aria-hidden", "true");
    range.before(guide);
    guides.push({ guide, range });
    const labelElement = track.querySelector(".track-label");
    const swap = document.createElement("button");
    swap.type = "button";
    swap.className = "track-label";
    swap.textContent = labelElement.textContent;
    swap.title = "Switch to " + swap.textContent + " at the same point";
    swap.setAttribute("aria-label", swap.title);
    labelElement.replaceWith(swap);
    const error = track.querySelector(".audio-error");
    const peaks = JSON.parse(canvas.dataset.peaks);
    const color = getComputedStyle(track).getPropertyValue("--role").trim();
    const label = audio.getAttribute("aria-label");
    const duration = () => Number(range.max);
    const regions = globalEdit ? [[0, duration()]] : JSON.parse(example.dataset.regions);
    let frame;
    let pending = null;

    for (const [start, end] of regions) {
      const span = document.createElement("span");
      span.className = "region";
      span.style.left = 100 * start / duration() + "%";
      span.style.width = 100 * (Math.min(end, duration()) - start) / duration() + "%";
      canvas.before(span);
    }
    function paint() {
      const position = pending ?? audio.currentTime;
      range.value = position;
      range.setAttribute("aria-valuetext", position.toFixed(2) + " of " + duration().toFixed(2) + " seconds");
      time.textContent = position.toFixed(1) + " / " + duration().toFixed(1) + "s";
      const progress = position / duration();
      if (!audio.paused && !reducedMotion.matches) {
        const level = peaks[Math.floor(progress * peaks.length)] || 0;
        button.style.setProperty("--pulse", 1 + level / 650);
      }
      drawWave(canvas, peaks, color, progress, spectral ? image : null);
    }
    function seek(seconds) {
      if (audio.readyState > 0) {
        audio.currentTime = seconds;
        pending = null;
      } else {
        pending = seconds;
        if (audio.networkState !== HTMLMediaElement.NETWORK_LOADING) audio.load();
      }
      paint();
    }
    function checkEnd() {
      const region = regions[selected];
      if (!globalEdit && region && !audio.paused && pending === null && audio.currentTime >= region[1]) {
        audio.pause();
        audio.currentTime = region[1];
      }
    }
    function animate() {
      checkEnd();
      paint();
      if (!audio.paused) frame = requestAnimationFrame(animate);
    }
    function sync() {
      const playing = !audio.paused && !audio.error;
      button.setAttribute("aria-pressed", String(playing));
      button.setAttribute("aria-label", (playing ? "Pause " : "Play ") + label);
      track.classList.toggle("playing", playing);
      cancelAnimationFrame(frame);
      if (playing) animate();
      else paint();
    }
    async function play() {
      pauseOthers(audio);
      error.hidden = true;
      try {
        await audio.play();
      } catch (e) {
        if (e.name !== "AbortError") error.hidden = false;
        sync();
      }
    }
    audio.addEventListener("loadedmetadata", () => {
      range.max = audio.duration;
      if (pending !== null) seek(Math.min(pending, duration()));
      else paint();
    });
    audio.addEventListener("timeupdate", checkEnd);
    for (const event of ["play", "pause", "ended"]) audio.addEventListener(event, sync);
    audio.addEventListener("error", () => {
      error.hidden = false;
      sync();
    });
    button.addEventListener("click", () => {
      if (!audio.paused) {
        audio.pause();
        return;
      }
      if (!globalEdit && selected !== -1) {
        select(-1);
        seek(0);
      }
      play();
    });
    swap.addEventListener("click", () => {
      const active = [...tracks.querySelectorAll("audio")].find(other => !other.paused);
      if (!active || active === audio) {
        button.click();
        return;
      }
      const currentTrack = active.closest(".track");
      const cue = [...currentTrack.querySelectorAll(".region")].findIndex(el => el.classList.contains("selected"));
      const time = Math.min(active.currentTime, duration() - .01);
      select(cue);
      seek(time);
      play();
    });
    range.addEventListener("input", () => {
      pauseOthers(audio);
      if (selected !== -1) select(-1);
      seek(Number(range.value));
    });
    // A tap auditions the marked passage. A drag always uses the release point.
    let pointer = null;
    const positionAt = x => {
      const bounds = range.getBoundingClientRect();
      const fraction = Math.max(0, Math.min(1, (x - bounds.left) / bounds.width));
      return Math.min(duration() - .01, fraction * duration());
    };
    const hit = seconds => regions.findIndex(([a, b]) => a <= seconds && seconds <= b);
    function hoverRegion(index) {
      track.querySelectorAll(".region").forEach((span, i) => {
        span.classList.toggle("hover", index === i);
      });
    }
    range.addEventListener("pointerdown", event => {
      if (!event.isPrimary || event.button !== 0) return;
      event.preventDefault();
      range.setPointerCapture(event.pointerId);
      pointer = { id: event.pointerId, x: event.clientX, dragging: false };
    });
    range.addEventListener("pointermove", event => {
      const pos = positionAt(event.clientX);
      if (event.pointerType === "mouse" || pointer) preview(pos, range);
      if (!pointer || pointer.id !== event.pointerId) {
        if (event.pointerType === "mouse") hoverRegion(hit(pos));
        return;
      }
      if (!pointer.dragging && Math.abs(event.clientX - pointer.x) < 5) return;
      if (!pointer.dragging) {
        pointer.dragging = true;
        pauseOthers(null);
        select(-1);
        hoverRegion(-1);
      }
      seek(pos);
    });
    range.addEventListener("pointerup", event => {
      if (pointer?.id !== event.pointerId) return;
      const pos = positionAt(event.clientX);
      const cue = pointer.dragging ? -1 : hit(pos);
      pointer = null;
      clearPreview();
      select(cue);
      seek(cue === -1 ? pos : regions[cue][0]);
      play();
    });
    range.addEventListener("lostpointercapture", () => { pointer = null; });
    range.addEventListener("pointerleave", () => {
      clearPreview();
      hoverRegion(-1);
    });
    range.addEventListener("pointercancel", clearPreview);
    const keys = regions.map((_, i) => String(i + 1));
    range.setAttribute("aria-keyshortcuts", keys.join(" "));
    range.setAttribute("aria-description", "Press " + keys.join(" or ") + " to play a marked passage. Use arrow keys to seek.");
    range.addEventListener("keydown", event => {
      if (keys.includes(event.key) && !event.metaKey && !event.altKey && !event.ctrlKey) {
        event.preventDefault();
        if (event.repeat) return;
        select(Number(event.key) - 1);
        seek(regions[selected][0]);
        play();
        return;
      }
      if (event.key === " " || event.key === "Enter") {
        event.preventDefault();
        if (!event.repeat) button.click();
      }
    });
    audio.hidden = true;
    track.querySelector(".transport").hidden = false;
    time.hidden = false;
    redraw.push(paint);
    new ResizeObserver(paint).observe(canvas);
    paint();
  }
}
if ("ResizeObserver" in window && document.createElement("canvas").getContext("2d")) {
  document.documentElement.classList.add("enhanced");
  document.querySelectorAll(".example").forEach(setupExample);
  if (new URLSearchParams(location.search).get("view") === "spectrum") {
    const example = document.getElementById(location.hash.slice(1));
    example?.querySelector(".spectrum-toggle")?.click();
  }
}

// Animate only examples entering the viewport, including after a tab change.
if ("IntersectionObserver" in window) {
  const observer = new IntersectionObserver(changes => {
    for (const change of changes) {
      const el = change.target;
      if (change.isIntersecting) el.classList.add("arrive");
      else if (el.closest(".modality").hidden) el.classList.remove("arrive");
    }
  });
  document.querySelectorAll(".modality").forEach(section => {
    section.querySelectorAll(".example").forEach((card, index) => {
      card.style.setProperty("--delay", (index % 4) * 48 + "ms");
      observer.observe(card);
    });
  });
}

// Tapered oscillating lines flank the wordmark. Pause outside the viewport.
function setupRibbons() {
  const canvas = document.querySelector(".swell");
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const title = document.querySelector(".signature h1");
  let width, height, span, frame, last = 0;
  let visible = true;
  let aim = 0, lift = 0;
  function paint(now) {
    if (!width || !height) return;
    const t = reducedMotion.matches ? 0 : now * .00057;
    lift += (aim - lift) * .13;
    ctx.clearRect(0, 0, width, height);
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(side === 1 ? width : 0, height / 2);
      if (side === 1) ctx.scale(-1, 1);
      const gradient = ctx.createLinearGradient(0, 0, span, 0);
      gradient.addColorStop(0, "rgba(132,164,244,0)");
      gradient.addColorStop(.36, "#8ab7ff");
      gradient.addColorStop(.7, "#bca8ff");
      gradient.addColorStop(1, "rgba(186,166,255,0)");
      ctx.strokeStyle = gradient;
      for (let n = 0; n < 18; n++) {
        const offset = n / 17;
        ctx.lineWidth = n % 6 === 0 ? 1.25 : .78;
        ctx.globalAlpha = n % 6 === 0 ? .52 : .23;
        ctx.beginPath();
        for (let x = 0; x <= span; x += 2) {
          const u = x / span;
          const envelope = Math.sin(Math.PI * u) ** 1.5;
          const phase = 8.8 * u - t * 1.5 + side * .7 + offset * 2.6;
          const undulation = .64 * Math.sin(phase) + .36 * Math.sin(13 * u + t - offset * 1.5);
          const y = (height * .31 * undulation + lift * 28) * envelope;
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.restore();
    }
  }
  function tick(now) {
    if (now - last > 32) { paint(now); last = now; }
    frame = requestAnimationFrame(tick);
  }
  function refresh() {
    cancelAnimationFrame(frame);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    if (!width || !visible || document.hidden) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    span = (width - title.offsetWidth) / 2 - 8;
    paint(performance.now());
    if (!reducedMotion.matches) frame = requestAnimationFrame(tick);
  }
  const header = document.querySelector(".masthead");
  header.addEventListener("pointermove", e => {
    const bounds = canvas.getBoundingClientRect();
    aim = Math.max(-1, Math.min(1, (e.clientY - bounds.top) / bounds.height * 2 - 1));
  });
  header.addEventListener("pointerleave", () => { aim = 0; });
  new IntersectionObserver(entries => {
    visible = entries[0].isIntersecting;
    refresh();
  }).observe(canvas);
  new ResizeObserver(refresh).observe(canvas);
  document.addEventListener("visibilitychange", refresh);
  reducedMotion.addEventListener("change", refresh);
  refresh();
}
if ("IntersectionObserver" in window && "ResizeObserver" in window) setupRibbons();

// A user click can start playback even if the browser blocked an initial hover.
const emblem = document.querySelector(".lily");
const chime = new Audio("chime.wav");
chime.preload = "auto";
const hint = document.createElement("span");
hint.className = "chime-hint";
hint.setAttribute("role", "status");
emblem.append(hint);
emblem.removeAttribute("title");
let lastStrike = -Infinity;
let requestId = 0;

async function ringBell(hover) {
  if (hover && (document.hidden || players.some(player => !player.paused))) return;
  // A pointer entering just before a click should trigger a single, complete chime.
  if (!chime.paused && performance.now() - lastStrike < 500) return;
  if (!hover) pauseOthers(null);
  const id = ++requestId;
  hint.textContent = "";
  lastStrike = performance.now();
  chime.currentTime = 0;
  try {
    await chime.play();
    if (id !== requestId) return;
    emblem.classList.remove("ringing");
    void emblem.offsetWidth;
    emblem.classList.add("ringing");
  } catch (error) {
    if (id !== requestId || error.name === "AbortError") return;
    hint.textContent = error.name === "NotAllowedError" ? "Click to enable sound" : "Chime unavailable";
  }
}

emblem.addEventListener("pointerenter", event => {
  if (event.pointerType === "mouse" || (event.pointerType === "pen" && !event.buttons)) ringBell(true);
});
emblem.addEventListener("pointerleave", () => { hint.textContent = ""; });
emblem.addEventListener("click", () => ringBell(false));
chime.addEventListener("pause", () => emblem.classList.remove("ringing"));
players.forEach(audio => audio.addEventListener("play", () => chime.pause()));
