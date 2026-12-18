const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const players = [...document.querySelectorAll(".track audio, .cinema video")];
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
  let aim = 0, lift = 0, drift = 0, reach = 0;
  function paint(now) {
    if (!width || !height) return;
    const t = reducedMotion.matches ? 0 : now * .00057;
    lift += (aim - lift) * .08; drift += (reach - drift) * .085;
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
          const phase = 8.8 * u - t * 1.5 + side * (.7 + drift * .48) + offset * 2.6;
          const undulation = .64 * Math.sin(phase) + .36 * Math.sin(13 * u + t - offset * 1.5);
          const y = (height * .31 * undulation + lift * (9 + 5 * side * drift)) * envelope;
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
  const header = document.querySelector(".signature");
  header.addEventListener("pointermove", e => {
    const bounds = canvas.getBoundingClientRect();
    reach = Math.max(-1, Math.min(1, (e.clientX - bounds.left) / bounds.width * 2 - 1));
    aim = Math.max(-1, Math.min(1, (e.clientY - bounds.top) / bounds.height * 2 - 1));
  });
  header.addEventListener("pointerleave", () => { aim = reach = 0; });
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

// Synthesize one glass bell at A5. Each strike uses a fresh source with its own tail.
function glassVoice() {
  const rate = 32000;
  const wave = new Float32Array(rate * 1.86);
  const modes = [
    [1,.81,.32,.3], [1.0031,.21,.39,1.4], [2.004,.23,.145,.4],
    [2.688,.103,.082,-.72], [3.987,.076,.069,1.6],
    [5.46,.054,.041,-.3], [6.31,.035,.031,1.2], [8.07,.014,.019,.6]
  ];
  let seed = 3221;
  for (let i=0;i<wave.length;i++) {
    const t = i/rate;
    const phase = 2*Math.PI*880*(t+.000034*(1-Math.exp(-t/.004)));
    let s = .08*Math.sin(.5*phase)*Math.exp(-t/.052);
    for(const [ratio,level,decay,p] of modes) {
      if(t < decay*7) s += level*Math.sin(phase*ratio+p)*Math.exp(-t/decay);
    }
    seed = (seed*16807)%2147483647;
    s += .12*(seed/1073741824-1)*Math.exp(-t/.004);
    wave[i] = s*(1-Math.exp(-t/.00093))*Math.min(1,(wave.length-i)/2400);
  }
  // Short, quiet reflections keep a dry attack and a soft, airy decay.
  for (let i=wave.length-1;i>=0;i--) {
    for(const [delay,gain] of [[563,.082],[1189,.059],[2011,-.064],[3167,.039],[4549,-.024]]) {
      if(i>delay) wave[i] += wave[i-delay]*gain*Math.min(1,(wave.length-i)/2400);
    }
  }
  return {wave,rate};
}
const bellMotif = [[0,78,.12],[.148,85,.087],[.39,90,.061],[.488,97,.013],[.71,93,.021]];
// Match the first pitch to the edge of entry; continue with the gesture inside the flower.
function flowerGesture(button) {
  const img=button.querySelector("img");
  let x=0,y=0,dx=0,dy=0,travel=0,rest;
  function point(e) {
    const r=button.getBoundingClientRect();
    return {u:Math.max(-1,Math.min(1,(e.clientX-r.left)/r.width*2-1)),
            v:Math.max(-1,Math.min(1,(e.clientY-r.top)/r.height*2-1))};
  }
  function bend(vx,vy) {
    if(reducedMotion.matches)return;
    img.style.setProperty("--lean",(vx*2.45+vy*.46).toFixed(2)+"deg");
    img.style.setProperty("--bob",(vy*1.7).toFixed(2)+"%");
  }
  function settle() {
    clearTimeout(rest);bend(0,0);
  }
  function follow(vx,vy) {
    bend(vx,vy);
    clearTimeout(rest);rest=setTimeout(settle,420);
  }
  function enter(e) {
    x=e.clientX;y=e.clientY;dx=dy=travel=0;
    const {u,v}=point(e);
    const length=Math.hypot(u,v);
    if(length<.28)return bellMotif;
    const h=-u/length, k=-v/length;
    follow(h,k);
    // Eight related motifs, clockwise from a rightward sweep.
    const sector=(Math.round(Math.atan2(k,h)*4/Math.PI)+8)%8;
    const pitches=[[78,81,85],[81,85,83],[88,85,81],[88,83,78],
                   [85,81,78],[83,81,85],[81,85,88],[78,83,88]][sector];
    return pitches.map((m,i)=>[
      i*(.123+Math.abs(k)*.025)+(i===2?.044:0),
      m,[.101,.081,.057][i]*(1-(m-78)*.014),
      (i-1)*h*.24
    ]);
  }
  function move(e,elapsed) {
    const sx=e.clientX-x,sy=e.clientY-y;
    x=e.clientX;y=e.clientY;
    dx+=sx;dy+=sy;travel+=Math.hypot(sx,sy);
    if(travel<10 || elapsed<66)return;
    const len=Math.hypot(dx,dy)||1;
    const vx=dx/len,vy=dy/len;
    follow(vx,vy);
    dx=dy=travel=0;
    const {u,v}=point(e);
    const axis=Math.abs(vx)+Math.abs(vy)||1;
    const step=(u*Math.abs(vx)-v*Math.abs(vy))/axis;
    const scale=[78,81,83,85,88];
    const pitch=scale[Math.round((step+1)*2)]+(vx-vy)*.043;
    return [pitch,.084*(1-(pitch-78)*.022),u*.25];
  }
  return {enter,move,settle};
}
function setupFlowers() {
  const Context = window.AudioContext || window.webkitAudioContext;
  let ctx, sample, bus, phrase = 0, lastHit = -Infinity;
  const tails = new Set();
  const fallback = new Audio("chime.wav");
  const occupied = () => document.hidden || players.some(p => !p.paused);
  function prepare() {
    if (!Context) return;
    if (!ctx) {
      ctx = new Context({latencyHint:"interactive"});
      bus = ctx.createGain();
      bus.connect(ctx.destination);
    }
    if (ctx.state !== "running") ctx.resume().catch(()=>{});
  }
  // This silent gesture unlocks hover audio in browsers with autoplay restrictions.
  for (const event of ["pointerdown","keydown"]) {
    document.addEventListener(event,prepare,{once:true,capture:true,passive:true});
  }
  function stopBells() {
    ++phrase;
    fallback.pause();
    if (!ctx) return;
    const now = ctx.currentTime;
    bus.gain.cancelScheduledValues(now);
    bus.gain.setTargetAtTime(0,now,.007);
    for (const src of tails) src.stop(now+.04);
  }
  for (const player of players) player.addEventListener("play",stopBells);
  document.addEventListener("visibilitychange",()=>{if(document.hidden)stopBells()});
  function strike(note,level,pan) {
    if (occupied() || ctx.state !== "running") return;
    if (!sample) {
      const {wave,rate} = glassVoice();
      sample = ctx.createBuffer(1,wave.length,rate);
      sample.copyToChannel(wave,0);
    }
    const now=ctx.currentTime;
    bus.gain.cancelScheduledValues(now);
    bus.gain.setValueAtTime(1,now);
    const src=ctx.createBufferSource(), gain=ctx.createGain();
    src.buffer=sample;
    src.playbackRate.value=2**((note-81)/12);
    const gap=performance.now()-lastHit;
    gain.gain.value=level*(gap < 95 ? .53 : gap < 145 ? .78 : 1);
    src.connect(gain);
    if(ctx.createStereoPanner) {
      const pos=ctx.createStereoPanner();
      pos.pan.value=pan;
      gain.connect(pos).connect(bus);
    } else gain.connect(bus);
    src.onended=()=>{tails.delete(src);src.disconnect();gain.disconnect()};
    tails.add(src);
    src.start();
    lastHit=performance.now();
  }
  for (const button of document.querySelectorAll(".lily,.film-bell")) {
    const help=document.createElement("span");
    help.className="chime-hint";
    help.setAttribute("role","status");
    button.append(help);
    button.removeAttribute("title");
    let entered=-Infinity;
    const gesture=flowerGesture(button);
    const playMotif=(notes=bellMotif)=>{
      if(occupied())return;
      const id=++phrase;
      help.textContent="";
      if(!Context) {
        fallback.currentTime=0;
        fallback.play().catch(()=>{help.textContent="Click to hear the chime"});
        return;
      }
      notes.forEach(([at,note,amp],i)=>{
        const ding=()=>{if(id===phrase)strike(note,amp,(i-1)*.11)};
        if(at===0)ding();else setTimeout(ding,at*1000);
      });
    };
    const hover=e=> e.pointerType==="mouse" || (e.pointerType==="pen"&&!e.buttons);
    button.addEventListener("pointerenter",e=>{
      if(!hover(e))return;
      const notes=gesture.enter(e);
      if(occupied())return;
      if(Context && !ctx)prepare();
      if(Context && ctx.state!=="running") {
        help.textContent="Click to hear the chime";
        return;
      }
      entered=performance.now();
      const gap=entered-lastHit;
      if(gap>330 || !Context)playMotif(notes);
      else if(gap>=66) {
        ++phrase;
        strike(...notes[0].slice(1));
      }
    });
    button.addEventListener("pointermove",e=>{
      if(!hover(e))return;
      const note=gesture.move(e,performance.now()-lastHit);
      if(!note||occupied()||ctx?.state!=="running")return;
      ++phrase;
      help.textContent="";
      strike(...note);
    });
    button.addEventListener("pointerleave",()=>{
      gesture.settle();
      help.textContent="";
    });
    button.addEventListener("click",()=>{
      if(occupied())pauseOthers(null);
      if(!Context){playMotif();return}
      prepare();
      const play=()=>{
        if(performance.now()-entered<160 && performance.now()-lastHit<160)return;
        playMotif();
      };
      if (ctx.state==="running")play();
      else ctx.resume().then(play).catch(()=>{help.textContent="Enable sound to listen"});
    });
  }
}
setupFlowers();

// The film and the listening comparisons share one playback channel.
const movie = document.querySelector(".cinema video");
const playCover = document.querySelector(".cover");
const jumps = [...document.querySelectorAll(".chapters button")];
const cueTimes = jumps.map(b => Number(b.dataset.start));
playCover.hidden = false;
movie.controls = false;
function openFilm() {
  playCover.hidden = true;
  movie.controls = true;
}
function playFilm(at) {
  openFilm();
  if (at !== undefined) movie.currentTime = at;
  movie.play().catch(() => { movie.controls = true; });
}
playCover.addEventListener("click", event => {
  if (event.target.closest(".film-bell")) return;
  playFilm(0);
  movie.focus({preventScroll:true});
});
movie.addEventListener("play", openFilm);
jumps.forEach((btn, i) => btn.addEventListener("click", () => {
  playFilm(cueTimes[i]);
  const box = movie.getBoundingClientRect();
  if (box.top < 0 || box.bottom > window.innerHeight) movie.scrollIntoView({block:"center"});
}));
function updateChapter() {
  const t = movie.currentTime;
  jumps.forEach((b, i) => {
    if (t >= cueTimes[i] && t < (cueTimes[i+1] ?? 118.56)) b.setAttribute("aria-current","true");
    else b.removeAttribute("aria-current");
  });
}
movie.addEventListener("timeupdate", updateChapter);
movie.addEventListener("seeked", updateChapter);
movie.addEventListener("ended", () => {
  movie.controls = false;
  playCover.hidden = false;
  updateChapter();
});

// A loop of harmonics. Each fibre follows a different phase around the same orbit.
function resonance(ctx,t,ax=0,ay=0,signal=1) {
 const {sin,cos,PI}=Math, tau=PI*2;
 ctx.save();ctx.scale(ctx.canvas.width/1280,ctx.canvas.height/720);
 const X=915+ax*10,Y=358+ay*9;
 const wash=(x,y,r,color,strength)=>{
   const g=ctx.createRadialGradient(x,y,0,x,y,r);
   g.addColorStop(0,color);g.addColorStop(1,color+'00');
   ctx.fillStyle=g;ctx.globalAlpha=strength;ctx.fillRect(x-r,y-r,r*2,r*2);
 };
 ctx.fillStyle='#060d1c';ctx.fillRect(0,0,1280,720);
 ctx.globalCompositeOperation='lighter';
 wash(200,110,670,'#133b5a',.42);
 wash(540,820,700,'#1c2a74',.3);
 wash(730,295,475,'#07568b',.47);
 wash(1100,445,470,'#5333ae',.48);
 wash(980,185,280,'#3241af',.29);
 let seed=904;
 function rnd(){seed=(seed*16807)%2147483647;return seed/2147483647}
 ctx.fillStyle='#badbff';
 for(let k=0;k<630;k++){
   const x=235+1100*rnd(),y=rnd()*720,s=rnd()**4*1.7+.3;
   ctx.globalAlpha=(.14+.38*rnd())*Math.min(1,(x-235)/300)*(.76+.24*cos(y+t));
   ctx.fillRect(x,y+s*3*sin(t*.65+x),s,s);
 }
 const spectrum=ctx.createLinearGradient(640,220,1150,485);
 ['#2d9dff','#46eeff','#447aff','#6341ff','#b284ff','#e6b5ff'].forEach((c,i)=>spectrum.addColorStop(i/5,c));
 ctx.strokeStyle=spectrum;
 // A narrow, low amplitude wave threading behind the main form.
 for(let j=0;j<16;j++){
  ctx.beginPath();ctx.lineWidth=.9;ctx.globalAlpha=.09;
  for(let x=0;x<=1280;x+=4){
   let p=x/1280;
   let y=458+135*cos(4*p-.44)+(32+40*sin(5*p+j*.08))*sin(p*15+1.1+j*.15+t*.48)+40*sin(p*7+j*.12);
   ctx.lineTo(x,y);
  }
  ctx.stroke();
 }
 const count=92,N=320;
 const ct=new Float32Array(N),st=new Float32Array(N);
 for(let i=0;i<N;i++){ct[i]=cos(i*tau/N);st[i]=sin(i*tau/N)}
 ctx.lineJoin='round';
 for(let j=0;j<count;j++){
   const f=j/(count-1),q=(f-.5)*3.9;
   const phi=q+.71+t*.39;
   ctx.beginPath();
   for(let i=0;i<N;i++){
     const a=i*tau/N,c=ct[i],s=st[i];
     const v=3*a+phi-.53+.24*sin(2*a-t*.44);
     const r=195+46*cos(v)+21*cos(2*a-q+t*.24)+10*cos(5*a+.4*t+q*.5)+24*sin(q*.92);
     const z=73*sin(v)+48*sin(2*a-phi*.85)+48*cos(q*1.26);
     const sc=1060/(1060-z);
     const x=(r*c+z*(.33+ax*.26))*sc;
     const y=(r*s*.91+z*(-.26+ay*.18))*sc;
     ctx.lineTo(X+x*.96+y*.28,Y+y*.96-x*.28);
   }
   ctx.closePath();
   ctx.globalAlpha=.32+.31*cos(q*.98)+.12*sin(11*q);
   ctx.lineWidth=(j%11===0?2.2:1.06);
   ctx.stroke();
 }
 const gx=X+ax*8,gy=Y+ay*10;
 wash(gx,gy,143,'#5267ff',.29);
 const levels=[7,15,28,17,42,64,32,49,24,13,21,10,5];
 ctx.lineCap='round';ctx.lineWidth=6;
 const ice=ctx.createLinearGradient(gx-73,gy,gx+73,gy);
 ice.addColorStop(0,'#5fe4ff');ice.addColorStop(.48,'#efffff');ice.addColorStop(1,'#b79aff');
 ctx.strokeStyle=ice;
 levels.forEach((a,k)=>{
   const h=(.8+.2*cos(k*1.7+4*t))*a*.92*signal;
   const x=gx+(k-6)*12.4;
   ctx.globalAlpha=.96;ctx.beginPath();ctx.moveTo(x,gy-h);ctx.lineTo(x,gy+h);ctx.stroke();
 });
 ctx.restore();
}

// Only render while the cover is being explored. The poster handles touch and reduced motion.
function setupCover() {
  const canvas = playCover.querySelector("canvas");
  const ctx = canvas.getContext("2d", {alpha:false});
  if (!ctx) return;
  let x=0, y=0, targetX=0, targetY=0, raf=0, start=0, last=0;
  function stop() {
    cancelAnimationFrame(raf);
    raf=0;
    canvas.classList.remove("active");
  }
  function tick(now) {
    if (playCover.hidden || document.hidden || reducedMotion.matches) return stop();
    if (now-last>32) {
      last=now;
      const sec=(now-start)/1000;
      x+=(targetX-x)*.14;
      y+=(targetY-y)*.14;
      resonance(ctx,4-1.05*Math.sin(sec*.62),x*.65,y*.7,1+.13*Math.sin(sec*4.7));
      canvas.classList.add("active");
    }
    raf=requestAnimationFrame(tick);
  }
  function begin() {
    if (raf || reducedMotion.matches || playCover.hidden) return;
    canvas.width=Math.round(Math.min(1600,Math.max(960,canvas.clientWidth*devicePixelRatio)));
    canvas.height=Math.round(canvas.width*9/16);
    start=performance.now();
    x=y=targetX=targetY=0;
    raf=requestAnimationFrame(tick);
  }
  playCover.addEventListener("pointerenter",e=>{if(e.pointerType!=="touch")begin()});
  playCover.addEventListener("pointermove",e=>{
    const rect=playCover.getBoundingClientRect();
    targetX=(e.clientX-rect.left)/rect.width-.5;
    targetY=(e.clientY-rect.top)/rect.height-.5;
  });
  playCover.addEventListener("pointerleave",stop);
  playCover.querySelector(".film-action").addEventListener("focus",begin);
  playCover.querySelector(".film-action").addEventListener("blur",stop);
  movie.addEventListener("play",stop);
  document.addEventListener("visibilitychange",()=>{if(document.hidden)stop()});
}
setupCover();

// Show the live destination in the current example; use the existing same-time switch.
function setupComparisonHint(tracks) {
  const ours = tracks.querySelector(".ours");
  const label = ours.querySelector("button.track-label");
  const target = ours.querySelector("input");
  const marker = document.createElement("span");
  marker.className = "compare-marker";
  marker.setAttribute("aria-hidden","true");
  ours.querySelector(".seek").append(marker);
  const tip = document.createElement("button");
  tip.type = "button";
  tip.className = "compare-tip";
  tip.hidden = true;
  tip.innerHTML = '<span>Tap <strong>Ours</strong> to continue at </span><span class="compare-clock" aria-hidden="true"></span>';
  tip.setAttribute("aria-label", "Continue with Ours at the current playback position");
  const clock = tip.lastElementChild;
  ours.append(tip);
  tip.addEventListener("click", () => {
    if (!tip.hidden) {
      label.focus({preventScroll:true});
      label.click();
    }
  });
  let shown = "";
  function hide() {
    tip.hidden = true;
    ours.classList.remove("compare-ready");
    shown = "";
  }
  for (const clip of tracks.querySelectorAll(".input audio, .baseline audio")) {
    const update = () => {
      const t = clip.currentTime;
      if (clip.paused || clip.error || clip.ended || t >= Number(target.max) - .01) return hide();
      const next = t.toFixed(1) + "s";
      if (next !== shown) {
        clock.textContent = next;
        shown = next;
      }
      marker.style.left = (100 * t / Number(target.max)) + "%";
      if (tip.hidden) {
        ours.classList.add("compare-ready");
        tip.hidden = false;
      }
    };
    let frame;
    function drawHint() {
      update();
      if (!clip.paused && !clip.error && !clip.ended) frame = requestAnimationFrame(drawHint);
    }
    clip.addEventListener("playing", () => {
      cancelAnimationFrame(frame);
      if (!clip.paused) drawHint();
    });
    for (const event of ["pause","ended","error"]) clip.addEventListener(event, () => {
      cancelAnimationFrame(frame);
      if (!tracks.querySelector(".input.playing, .baseline.playing")) hide();
    });
  }
}
for (const tracks of document.querySelectorAll(".enhanced .tracks")) setupComparisonHint(tracks);
