// Nav background once the hero is scrolled past a little.
const nav = document.querySelector(".nav");
const onScroll = () => nav.classList.toggle("is-solid", window.scrollY > 40);
onScroll();
window.addEventListener("scroll", onScroll, { passive: true });

// Teaser language switch: swaps the source, keeps the position if it was playing.
const video = document.getElementById("teaser-video");
document.querySelectorAll(".seg button").forEach((btn) => {
  btn.addEventListener("click", () => {
    if (btn.getAttribute("aria-pressed") === "true") return;
    document.querySelectorAll(".seg button").forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
    const t = video.currentTime, playing = !video.paused;
    video.querySelector("source").src = `/assets/video/teaser-${btn.dataset.lang}.mp4`;
    video.load();
    if (t > 0) video.addEventListener("loadedmetadata", () => { video.currentTime = t; if (playing) video.play(); }, { once: true });
  });
});

// Lightbox for the gallery.
const box = document.getElementById("lightbox");
const links = [...document.querySelectorAll(".gallery a")];
const img = box.querySelector("img"), cap = box.querySelector("figcaption");
let index = 0;
const show = (i) => {
  index = (i + links.length) % links.length;
  img.src = links[index].href;
  img.alt = links[index].querySelector("img").alt;
  cap.textContent = links[index].dataset.caption || "";
};
links.forEach((a, i) => a.addEventListener("click", (e) => { e.preventDefault(); show(i); box.showModal(); }));
box.querySelector(".lightbox__nav--prev").addEventListener("click", () => show(index - 1));
box.querySelector(".lightbox__nav--next").addEventListener("click", () => show(index + 1));
box.addEventListener("click", (e) => { if (e.target === box) box.close(); });
box.addEventListener("keydown", (e) => {
  if (e.key === "ArrowLeft") show(index - 1);
  if (e.key === "ArrowRight") show(index + 1);
});

// Fade sections in as they come into view.
if ("IntersectionObserver" in window) {
  const io = new IntersectionObserver((entries) => entries.forEach((en) => {
    if (en.isIntersecting) { en.target.classList.add("is-in"); io.unobserve(en.target); }
  }), { rootMargin: "0px 0px -10% 0px" });
  document.querySelectorAll(".section__head, .video, .split > *, .card, .gallery li, .timeline li").forEach((el) => {
    el.classList.add("reveal");
    io.observe(el);
  });
}

// Devlog: the YouTube playlist, copied into /videos.json and /assets/videos/ at build time.
const PLAYLIST = "PLdDxsyLXzZHs";
const SHOWN = 8;
const DE = document.documentElement.lang === "de";
const fmt = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
fetch("/videos.json")
  .then((r) => (r.ok ? r.json() : []))
  .then((videos) => {
    if (!videos.length) return;
    const list = document.getElementById("videos");
    videos.slice().reverse().forEach((v, i) => {
      const li = document.createElement("li");
      if (i >= SHOWN) li.className = "is-extra";
      const a = document.createElement("a");
      a.className = "vid";
      a.href = `https://www.youtube.com/watch?v=${encodeURIComponent(v.id)}&list=${PLAYLIST}`;
      a.rel = "noopener";
      const thumb = document.createElement("span");
      thumb.className = "vid__thumb";
      const img = document.createElement("img");
      Object.assign(img, { src: `/assets/videos/${encodeURIComponent(v.id)}.webp`, alt: "", loading: "lazy", width: 640, height: 360 });
      const dur = document.createElement("span");
      dur.className = "vid__dur";
      dur.textContent = fmt(v.duration);
      const play = document.createElement("span");
      play.className = "vid__play";
      play.setAttribute("aria-hidden", "true");
      thumb.append(img, dur, play);
      const ep = document.createElement("span");
      ep.className = "vid__ep";
      ep.textContent = v.episode != null ? `Devlog ${String(v.episode).padStart(3, "0")}` : "Devlog";
      const title = document.createElement("span");
      title.className = "vid__title";
      title.textContent = v.title;
      a.append(thumb, ep, title);
      a.setAttribute("aria-label", `${ep.textContent}: ${v.title} (${fmt(v.duration)}, ${DE ? "öffnet YouTube" : "opens YouTube"})`);
      li.append(a);
      list.append(li);
    });
    list.hidden = false;
    if (videos.length > SHOWN) {
      list.classList.add("is-collapsed");
      const more = document.getElementById("videos-more");
      more.textContent = DE ? `Alle ${videos.length} anzeigen` : `Show all ${videos.length}`;
      more.hidden = false;
      more.addEventListener("click", () => { list.classList.remove("is-collapsed"); more.hidden = true; });
    }
  })
  .catch(() => {});
