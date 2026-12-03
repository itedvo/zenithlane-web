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
