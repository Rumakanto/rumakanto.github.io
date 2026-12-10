document.documentElement.classList.add("js");

// 1. Mobile menu
const menuBtn = document.getElementById("menuBtn");
const menu = document.getElementById("menu");
menuBtn.addEventListener("click", () => {
  const open = menu.classList.toggle("open");
  menuBtn.setAttribute("aria-expanded", open);
});
menu.querySelectorAll("a").forEach((a) => a.addEventListener("click", () => {
  menu.classList.remove("open");
  menuBtn.setAttribute("aria-expanded", "false");
}));

// 2. Sections fade in when you scroll to them
const observer = new IntersectionObserver((entries) => {
  entries.forEach((e) => {
    if (!e.isIntersecting) return;
    e.target.classList.add("show");
    observer.unobserve(e.target);
  });
}, { threshold: 0.1 });
document.querySelectorAll(".reveal").forEach((s) => observer.observe(s));

// 3. Publications: "See more" / "See less"
const moreBtn = document.getElementById("moreBtn");
const extra = document.querySelectorAll("#pubList li[hidden]");
let expanded = false;
moreBtn.addEventListener("click", () => {
  expanded = !expanded;
  document.querySelectorAll("#pubList li").forEach((li, i) => { if (i >= 2) li.hidden = !expanded; });
  moreBtn.textContent = expanded ? "See less" : "See more";
  moreBtn.setAttribute("aria-expanded", expanded);
});
if (extra.length === 0) moreBtn.style.display = "none";

// 4. Gallery: numbered photos, "See more", tap to open larger
// To add a photo, upload TWO files into the "gallery" folder of the GitHub repository (no code to edit):
//   1. the photo, named with its date:   2026-10-15.jpg
//   2. a text file with the same name:   2026-10-15.txt   (2-5 lines about the photo)
// Two photos on one day? Add a letter:   2026-10-15-a.jpg  and  2026-10-15-a.txt
// If there is no .txt file, only the date is shown. Newest photo comes first.
const GH_USER = "Rumakanto";
const GH_REPO = "rumakanto.github.io";
const GH_DIR = "gallery"; // the folder that holds the photos and .txt files
const HERO_DIR = "hero";  // the folder for the photos in the top slider
const PHOTO_RE = /^(\d{4})-(\d{2})-(\d{2})(?:[-_ ].*)?\.(jpe?g|png|webp|gif)$/i;

const gal = document.getElementById("galGrid");
const galMore = document.getElementById("galMore");
let galExpanded = false;

// Two full rows show before "See more". The number depends on the screen width:
// 6 photos on a laptop (3 per row), 4 on a phone.
function showFirst() {
  const cols = getComputedStyle(gal).gridTemplateColumns.split(" ").length || 1;
  return Math.max(cols * 2, 4);
}

function refreshGallery() {
  const figs = [...gal.querySelectorAll("figure")];
  const limit = showFirst();
  figs.forEach((fig, i) => {
    fig.querySelector(".num").textContent = i + 1;
    fig.hidden = !galExpanded && i >= limit;
  });
  galMore.hidden = figs.length <= limit;
  galMore.textContent = galExpanded ? "See less" : "See more (" + (figs.length - limit) + ")";
  galMore.setAttribute("aria-expanded", galExpanded);
}
window.addEventListener("resize", () => { if (gal.querySelector("figure")) refreshGallery(); });

function galleryMessage(text) {
  const msg = document.createElement("p");
  msg.className = "intro";
  msg.style.gridColumn = "1 / -1";
  msg.textContent = text;
  gal.append(msg);
}

function parsePhotos(files, dir) {
  const names = {}; // lower-case name -> real name, to find the matching .txt
  files.forEach((f) => { if (f.type === "file") names[f.name.toLowerCase()] = f.name; });
  return files
    .filter((f) => f.type === "file" && PHOTO_RE.test(f.name))
    .map((f) => {
      const m = f.name.match(PHOTO_RE);
      const d = new Date(+m[1], +m[2] - 1, +m[3]);
      const base = f.name.replace(/\.[^.]+$/, "");
      const txt = names[(base + ".txt").toLowerCase()];
      return {
        name: f.name,
        key: m[1] + m[2] + m[3],
        src: dir + "/" + encodeURIComponent(f.name),
        txt: txt ? dir + "/" + encodeURIComponent(txt) : "",
        date: d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })
      };
    })
    .sort((a, b) => b.key.localeCompare(a.key) || a.name.localeCompare(b.name)); // newest first
}

function renderGallery(list) {
  if (list.length === 0) { galleryMessage("Photos coming soon."); return; }
  list.forEach((p) => {
    const fig = document.createElement("figure");
    const ph = document.createElement("div");
    ph.className = "ph";
    const img = document.createElement("img");
    img.src = p.src;
    img.alt = "Photo from " + p.date;
    img.loading = "lazy";
    img.addEventListener("error", () => { img.remove(); }); // photo file not reachable: keep the date and text, show an empty box
    const num = document.createElement("span");
    num.className = "num";
    ph.append(img, num);
    const cap = document.createElement("figcaption");
    const dateEl = document.createElement("strong");
    dateEl.className = "cap-date";
    dateEl.textContent = p.date;
    const textEl = document.createElement("span");
    textEl.className = "cap-text";
    cap.append(dateEl, textEl);
    fig.append(ph, cap);
    gal.append(fig);
    if (p.txt) {
      fetch(p.txt)
        .then((r) => (r.ok ? r.text() : ""))
        .then((t) => { textEl.textContent = t.trim(); })
        .catch(() => {});
    }
  });
  refreshGallery();
}

// One request lists every file of the repository, so the gallery and the top slider use only ONE GitHub request.
// The list is saved in the visitor's browser for 3 minutes, and the last saved list is used if GitHub is busy.
let repoFilesPromise;
function repoFiles() {
  if (repoFilesPromise) return repoFilesPromise;
  const KEY = "repoFiles";
  let cached = null;
  try { cached = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
  if (cached && Date.now() - cached.t < 180000) return (repoFilesPromise = Promise.resolve(cached.list));
  repoFilesPromise = fetch("https://api.github.com/repos/" + GH_USER + "/" + GH_REPO + "/git/trees/main?recursive=1")
    .then((res) => { if (!res.ok) throw new Error("GitHub " + res.status); return res.json(); })
    .then((data) => {
      const list = data.tree.filter((x) => x.type === "blob").map((x) => x.path);
      try { localStorage.setItem(KEY, JSON.stringify({ t: Date.now(), list })); } catch (e) {}
      return list;
    })
    .catch((err) => { if (cached) return cached.list; throw err; });
  return repoFilesPromise;
}
function filesIn(list, dir) {
  return list
    .filter((p) => p.startsWith(dir + "/") && !p.slice(dir.length + 1).includes("/"))
    .map((p) => ({ name: p.slice(dir.length + 1), type: "file" }));
}

// The list of photos is read from the repository itself, so uploading a photo is enough.
repoFiles()
  .then((list) => renderGallery(parsePhotos(filesIn(list, GH_DIR), GH_DIR)))
  .catch(() => galleryMessage("Photos could not be loaded right now. Please try again later."));

galMore.addEventListener("click", () => { galExpanded = !galExpanded; refreshGallery(); });

const lb = document.getElementById("lb");
gal.addEventListener("click", (e) => {
  const fig = e.target.closest("figure");
  if (!fig) return;
  const img = fig.querySelector("img");
  if (!img) return; // no photo to enlarge
  lb.querySelector("img").src = img.src;
  lb.querySelector("img").alt = img.alt;
  document.getElementById("lbCap").textContent = fig.querySelector(".num").textContent + ". " + fig.querySelector(".cap-date").textContent + "\n" + fig.querySelector(".cap-text").textContent;
  lb.showModal();
});
document.getElementById("lbClose").addEventListener("click", () => lb.close());
lb.addEventListener("click", (e) => { if (e.target === lb) lb.close(); });

// 4b. Hero slider: newest photo first, arrows, dots and swipe.
// To add a photo to the top slider, upload it to the "hero" folder, named by date (2026-12-10.jpg).
// An optional 2026-12-10.txt file with the same name gives a short caption.
const track = document.getElementById("slides");
const sPrev = document.getElementById("sPrev");
const sNext = document.getElementById("sNext");
const sDots = document.getElementById("sDots");
const firstSlide = document.getElementById("firstSlide"); // the original photo.jpg stays last

const slideIndex = () => Math.round(track.scrollLeft / track.clientWidth);
const goSlide = (i) => track.scrollTo({ left: i * track.clientWidth, behavior: "smooth" });
function markDots() {
  const now = slideIndex();
  [...sDots.children].forEach((d, i) => d.setAttribute("aria-current", i === now));
}
function setupSlider() {
  const count = track.children.length;
  sDots.innerHTML = "";
  for (let i = 0; i < count; i++) {
    const d = document.createElement("button");
    d.type = "button";
    d.className = "dot";
    d.setAttribute("aria-label", "Show photo " + (i + 1));
    d.addEventListener("click", () => goSlide(i));
    sDots.append(d);
  }
  sPrev.hidden = sNext.hidden = sDots.hidden = count < 2;
  markDots();
}
sPrev.addEventListener("click", () => goSlide(Math.max(slideIndex() - 1, 0)));
sNext.addEventListener("click", () => goSlide(Math.min(slideIndex() + 1, track.children.length - 1)));
track.addEventListener("scroll", markDots, { passive: true });
window.addEventListener("resize", markDots);

repoFiles()
  .then((list) => {
    parsePhotos(filesIn(list, HERO_DIR), HERO_DIR).forEach((p) => {
      const fig = document.createElement("figure");
      fig.className = "slide";
      const img = document.createElement("img");
      img.src = p.src;
      img.alt = "Photo from " + p.date;
      img.addEventListener("error", () => { fig.remove(); setupSlider(); });
      const cap = document.createElement("p");
      cap.className = "s-cap";
      cap.textContent = p.date;
      fig.append(img, cap);
      track.insertBefore(fig, firstSlide);
      if (p.txt) {
        fetch(p.txt)
          .then((r) => (r.ok ? r.text() : ""))
          .then((t) => { if (t.trim()) cap.textContent = p.date + " · " + t.trim().replace(/\s*\n+\s*/g, " "); })
          .catch(() => {});
      }
    });
    track.scrollLeft = 0; // start on the newest photo
    setupSlider();
  })
  .catch(() => {});

// 5. Contact form opens the visitor's email app
document.getElementById("contactForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const name = document.getElementById("cName").value;
  const msg = document.getElementById("cMsg").value;
  window.location.href = "mailto:royrumakanto@gmail.com?subject=" + encodeURIComponent("Portfolio message from " + name) + "&body=" + encodeURIComponent(msg);
});

// 6. Footer year
document.getElementById("year").textContent = new Date().getFullYear();

// 7. Time in Bangladesh, next to the name
function showTime() {
  const t = new Date().toLocaleTimeString("en-US", { timeZone: "Asia/Dhaka", hour: "numeric", minute: "2-digit" });
  document.querySelectorAll(".clock").forEach((c) => { c.textContent = "Gazipur, Bangladesh · " + t; });
}
showTime();
setInterval(showTime, 20000);

// 8. Light / dark theme (remembered in the visitor's browser)
const themeBtn = document.getElementById("themeBtn");
function showTheme() {
  const dark = document.documentElement.dataset.theme === "dark";
  themeBtn.textContent = dark ? "☀" : "☾";
  themeBtn.setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
}
themeBtn.addEventListener("click", () => {
  const dark = document.documentElement.dataset.theme !== "dark";
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  try { localStorage.setItem("theme", dark ? "dark" : "light"); } catch (e) {}
  showTheme();
});
showTheme();
