const players = [...document.querySelectorAll(".track audio")];
function drawWave(canvas, peaks, color, progress) {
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
  const middle = height / 2;
  const step = width / peaks.length;
  const barWidth = Math.max(0.75, step * 0.68);
  ctx.fillStyle = color;
  for (const [index, peak] of peaks.entries()) {
    ctx.globalAlpha = index / peaks.length <= progress ? 1 : 0.43;
    const barHeight = Math.max(1, peak / 100 * (height - 5));
    ctx.fillRect(index * step, middle - barHeight / 2, barWidth, barHeight);
  }
  ctx.globalAlpha = 1;
  if (progress > 0 && progress < 1) {
    ctx.fillRect(width * progress, 2, 1.2, height - 4);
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
function showCategory() {
  const target = document.getElementById(location.hash.slice(1));
  const section = target?.closest(".modality") || sections.find(s => !s.hidden);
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
  if (target === section) document.getElementById("demos").scrollIntoView();
  else if (target?.matches(".example")) target.scrollIntoView();
}
for (const link of categories) {
  link.addEventListener("click", event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (location.hash !== link.hash) history.pushState(null, "", link.hash);
    showCategory();
  });
}
window.addEventListener("hashchange", showCategory);
showCategory();

function setupExample(example) {
  const globalEdit = example.dataset.scope === "global";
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
    const range = track.querySelector("input");
    const time = track.querySelector(".timestamp");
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
      drawWave(canvas, peaks, color, position / duration());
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
      select(cue);
      seek(cue === -1 ? pos : regions[cue][0]);
      play();
    });
    range.addEventListener("lostpointercapture", () => { pointer = null; });
    range.addEventListener("pointerleave", () => hoverRegion(-1));
    if (globalEdit) range.setAttribute("title", "Full-track edit · Tap to play from the start or drag to seek");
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
    new ResizeObserver(paint).observe(canvas);
    paint();
  }
}
if ("ResizeObserver" in window && document.createElement("canvas").getContext("2d")) {
  document.documentElement.classList.add("enhanced");
  document.querySelectorAll(".example").forEach(setupExample);
}
