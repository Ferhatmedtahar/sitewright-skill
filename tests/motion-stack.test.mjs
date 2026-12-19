import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  classDiff,
  parseStyle,
  triggerOf,
  summarizeReveals,
  mergeAnimationSamples,
  summarizeObservers,
  describeMotion,
} from "../skills/sitewright/scripts/lib/motion.mjs";
import {
  classifyStack,
  detectLibrariesFromCode,
} from "../skills/sitewright/scripts/lib/stack.mjs";
import {
  resolveTarget,
  TARGETS,
} from "../skills/sitewright/scripts/lib/targets.mjs";

const rec = (over) => ({
  selector: "div.card",
  tag: "div",
  attributes: ["class"],
  before: {},
  after: {},
  changes: 1,
  firstScrollY: 900,
  lastScrollY: 900,
  viewportTop: 760,
  viewportHeight: 900,
  ...over,
});

describe("motion summaries", () => {
  it("diffs classes and parses motion styles", () => {
    assert.deepEqual(classDiff("a opacity-0 b", "a b opacity-100"), {
      removed: ["opacity-0"],
      added: ["opacity-100"],
    });
    assert.deepEqual(
      parseStyle("opacity: 0; transform: translateY(40px); color: red; --x: 1"),
      { opacity: "0", transform: "translateY(40px)", "--x": "1" },
    );
  });

  it("classifies when a change fired", () => {
    assert.equal(triggerOf(rec({ firstScrollY: 0 })), "on-load");
    assert.equal(triggerOf(rec({})), "on-enter-viewport");
    assert.equal(
      triggerOf(rec({ changes: 40, lastScrollY: 3000 })),
      "scroll-linked",
    );
    assert.equal(triggerOf(rec({ viewportTop: 5000 })), "on-scroll");
  });

  it("groups scroll reveals into patterns and drops smooth-scroll noise", () => {
    const patterns = summarizeReveals([
      rec({
        selector: "li:nth-of-type(1)",
        before: { class: "card opacity-0 translate-y-8" },
        after: { class: "card opacity-100 translate-y-0" },
      }),
      rec({
        selector: "li:nth-of-type(2)",
        before: { class: "card opacity-0 translate-y-8" },
        after: { class: "card opacity-100 translate-y-0" },
        viewportTop: 800,
      }),
      rec({
        selector: "img.hero",
        attributes: ["style"],
        before: { style: "opacity: 0; transform: translateY(40px)" },
        after: { style: "opacity: 1; transform: none" },
      }),
      rec({
        selector: "html",
        tag: "html",
        before: { class: "lenis" },
        after: { class: "lenis lenis-scrolling" },
        changes: 50,
        lastScrollY: 4000,
      }),
    ]);
    assert.equal(patterns.length, 2);
    assert.equal(patterns[0].kind, "class-toggle");
    assert.equal(patterns[0].count, 2);
    assert.match(
      patterns[0].change,
      /-\[opacity-0 translate-y-8\] \+\[opacity-100 translate-y-0\]/,
    );
    assert.equal(patterns[0].revealAt, 0.87);
    assert.equal(patterns[1].kind, "inline-style");
    assert.match(
      patterns[1].change,
      /opacity 0 → 1; transform translateY\(40px\) → none/,
    );
  });

  it("merges animation samples and observers", () => {
    const anims = mergeAnimationSamples([
      {
        animations: [
          {
            selector: ".marquee",
            kind: "CSSAnimation",
            name: "scroll",
            iterations: "infinite",
            atScrollY: 0,
          },
        ],
      },
      {
        animations: [
          {
            selector: ".marquee",
            kind: "CSSAnimation",
            name: "scroll",
            iterations: "infinite",
            atScrollY: 600,
          },
          {
            selector: ".card",
            kind: "CSSTransition",
            name: "opacity",
            iterations: 1,
            atScrollY: 1200,
          },
        ],
      },
    ]);
    assert.equal(anims.length, 2);
    assert.equal(anims[0].loop, true);
    assert.equal(anims[0].seenCount, 2);
    assert.equal(anims[1].startedByScroll, true);
    const obs = summarizeObservers([
      { threshold: 0.1, rootMargin: "0px", targets: ["a"], observed: 3 },
      { threshold: 0.1, rootMargin: "0px", targets: ["b"], observed: 2 },
      { threshold: [0, 1], rootMargin: "-10%", targets: [], observed: 1 },
    ]);
    assert.equal(obs.length, 2);
    assert.equal(obs[0].observed, 5);
    assert.deepEqual(obs[0].examples, ["a", "b"]);
    const lines = describeMotion({
      observers: obs,
      animations: anims,
      reveals: [],
      libraries: { gsap: { scrollTriggers: [{ pin: true, scrub: true }] } },
    });
    assert.ok(
      lines.some((l) =>
        /GSAP ScrollTrigger: 1 trigger\(s\), 1 pinned, 1 scrubbed/.test(l),
      ),
    );
    assert.ok(lines.some((l) => /Looping animations: 1/.test(l)));
    assert.deepEqual(describeMotion({}), [
      "No scroll or animation behaviour detected: a static page.",
    ]);
  });
});

describe("stack detection", () => {
  it("finds libraries in minified code", () => {
    const libs = detectLibrariesFromCode(
      'var a=gsap.timeline();ScrollTrigger.create({});new IntersectionObserver(f);"whileInView":1;.swiper-slide',
    );
    for (const l of [
      "gsap",
      "gsap-scrolltrigger",
      "intersection-observer",
      "framer-motion",
      "swiper",
    ])
      assert.ok(libs.includes(l), l);
  });

  it("classifies common stacks", () => {
    assert.deepEqual(
      (({ framework, meta, router }) => ({ framework, meta, router }))(
        classifyStack({ nextFlight: true, nextAssets: true }),
      ),
      { framework: "react", meta: "next", router: "app-router" },
    );
    assert.equal(classifyStack({ nextData: true }).router, "pages-router");
    assert.equal(classifyStack({ nuxt: true, vueApp: true }).meta, "nuxt");
    assert.equal(
      classifyStack({ vueScoped: 12, viteModules: true }).framework,
      "vue",
    );
    assert.equal(
      classifyStack({ sveltekit: true, svelteClasses: 30 }).meta,
      "sveltekit",
    );
    assert.equal(classifyStack({ svelteClasses: 30 }).framework, "svelte");
    assert.equal(
      classifyStack({ reactRoot: true, viteModules: true }).meta,
      "vite",
    );
    assert.equal(classifyStack({ astro: true }).framework, "astro");
    assert.equal(classifyStack({ webflow: true }).framework, "webflow");
    assert.equal(classifyStack({}).framework, "static-html");
  });

  it("reports styling and merges runtime libraries", () => {
    const s = classifyStack(
      { reactRoot: true, tailwindRatio: 0.6, cssModules: 0 },
      ["framer-motion", "intersection-observer"],
      { lenis: true },
    );
    assert.deepEqual(s.styling, ["tailwind"]);
    assert.deepEqual(s.libraries, ["framer-motion", "lenis"]);
    assert.equal(s.usesIntersectionObserver, true);
    assert.ok(s.readingTips.length);
  });
});

describe("targets", () => {
  it("resolves user-facing names", () => {
    assert.equal(resolveTarget("nextjs"), "next");
    assert.equal(resolveTarget("Next.js"), "next");
    assert.equal(resolveTarget("react"), "react-vite");
    assert.equal(resolveTarget("vue"), "vue-vite");
    assert.equal(resolveTarget("svelte"), "sveltekit");
    assert.equal(resolveTarget("angular"), null);
    assert.equal(TARGETS.sveltekit.publicDir, "static");
    assert.equal(TARGETS.next.buildDir, "out");
  });
});
