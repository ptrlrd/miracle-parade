import { describe, expect, it } from "vitest";
import { faqPageData, guideImageSrc, headingId, splitFaq, splitQa, splitSections, tableOfContents } from "./markdown";

describe("markdown helpers", () => {
  it("shows only guide pictures hosted on our own CDN", () => {
    const own = "https://cdn.miracleparade.com/icons/guides/how-to-optimize-your-planet/plan-full.png";
    expect(guideImageSrc(own)).toBe(own);
    expect(guideImageSrc("https://example.com/guides/a.png")).toBeNull();
    expect(guideImageSrc("https://cdn.miracleparade.com/icons/currency/dough.webp")).toBeNull();
    expect(guideImageSrc("https://cdn.miracleparade.com/icons/guides/../x.png")).toBeNull();
    expect(guideImageSrc("https://cdn.miracleparade.com/icons/guides/a.gif")).toBeNull();
  });

  it("makes anchors from headings, Japanese included", () => {
    expect(headingId("Where to fish?")).toBe("where-to-fish");
    expect(headingId("釣れる場所")).toBe("釣れる場所");
  });

  it("lists top-level headings and skips code fences", () => {
    const text = "# One\n\n```\n## not a heading\n```\n\n## Two **bold**\n### Deeper";
    expect(tableOfContents(text)).toEqual([
      { id: "one", title: "One" },
      { id: "two-bold", title: "Two bold" },
    ]);
  });

  it("splits a text into an intro and one section per heading", () => {
    const text = "A tip.\n\n## Best spots\n\n- Pond\n- River\n\n### Detail\n\nMore.\n\n## Trivia\n\nIt glows.";
    expect(splitSections(text)).toEqual({
      intro: "A tip.",
      sections: [
        { id: "best-spots", title: "Best spots", body: "- Pond\n- River\n\n### Detail\n\nMore." },
        { id: "trivia", title: "Trivia", body: "It glows." },
      ],
    });
    expect(splitSections("Just a note.")).toEqual({ intro: "Just a note.", sections: [] });
  });

  it("leaves a text without a FAQ section untouched", () => {
    const text = "Intro.\n\n## Steps\n\n### One\n\nDo it.\n\n## Can I ask?\n\nYes.";
    expect(splitFaq(text)).toEqual({ before: text, faq: null, after: "" });
  });

  it("reads the questions and answers of a FAQ section and keeps the text around it", () => {
    const text = [
      "Intro.",
      "",
      "## Steps",
      "",
      "### One",
      "",
      "Do it.",
      "",
      "## FAQ",
      "",
      "Short answers.",
      "",
      "### When does it **open**?",
      "",
      "At [level 23](/data/luca-arbor).",
      "",
      "- One",
      "- Two",
      "",
      "### Is it free?",
      "Yes.",
      "",
      "#### Detail",
      "",
      "Always.",
      "",
      "### Unanswered?",
      "",
      "## After",
      "",
      "### Not a question",
      "",
      "Tail.",
    ].join("\n");
    expect(splitFaq(text)).toEqual({
      before: "Intro.\n\n## Steps\n\n### One\n\nDo it.",
      faq: {
        id: "faq",
        title: "FAQ",
        intro: "Short answers.",
        items: [
          {
            question: "When does it open?",
            answer: "At [level 23](/data/luca-arbor).\n\n- One\n- Two",
          },
          { question: "Is it free?", answer: "Yes.\n\n#### Detail\n\nAlways." },
        ],
      },
      after: "## After\n\n### Not a question\n\nTail.",
    });
  });

  it("recognizes the FAQ headings in any case and at either top level", () => {
    for (const heading of ["## faq", "# FAQ", "## Questions", "## Frequently Asked Questions ##"]) {
      expect(splitFaq(`${heading}\n\n### Q?\n\nA.`).faq?.items).toEqual([
        { question: "Q?", answer: "A." },
      ]);
    }
    expect(splitFaq("### FAQ\n\nText.").faq).toBeNull();
    expect(splitFaq("## Questions about fish\n\n### Q?\n\nA.").faq).toBeNull();
  });

  it("takes any level-2 heading that ends with the marker and hides the marker", () => {
    const text = "## よくある質問 {#faq}\n\n### いつ?\n\n朝。";
    expect(splitFaq(text).faq).toEqual({
      id: "よくある質問",
      title: "よくある質問",
      intro: "",
      items: [{ question: "いつ?", answer: "朝。" }],
    });
    expect(tableOfContents(text)).toEqual([{ id: "よくある質問", title: "よくある質問" }]);
    expect(splitSections(text).sections[0].title).toBe("よくある質問");
    expect(splitFaq("### Deep {#faq}\n\nText.").faq).toBeNull();
  });

  it("ignores headings inside code fences and only takes the first FAQ section", () => {
    const text = "```\n## FAQ\n```\n\n## FAQ\n\n### Q?\n\n```\n### not a question\n## nor a heading\n```\n\n## Questions\n\n### Later?\n\nNo.";
    const split = splitFaq(text);
    expect(split.before).toBe("```\n## FAQ\n```");
    expect(split.faq?.items).toEqual([
      { question: "Q?", answer: "```\n### not a question\n## nor a heading\n```" },
    ]);
    expect(split.after).toBe("## Questions\n\n### Later?\n\nNo.");
  });

  it("builds FAQPage data with plain-text answers", () => {
    expect(
      faqPageData([{ question: "When?", answer: "At **dawn**, see [the table](/data/x).\n\n- Daily" }]),
    ).toEqual({
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: [
        {
          "@type": "Question",
          name: "When?",
          acceptedAnswer: { "@type": "Answer", text: "At dawn, see the table. Daily" },
        },
      ],
    });
  });

  it("folds a long run of questions into sections of answers", () => {
    const questions = Array.from({ length: 12 }, (_, at) => `### Question ${at + 1}?\n\nAnswer ${at + 1}.`);
    const text = ["Intro line.", "", "## Basics", "", "Start here.", "", ...questions.slice(0, 6), "## Farming", "", ...questions.slice(6)].join("\n");
    const split = splitQa(text);
    expect(split?.before).toBe("Intro line.");
    expect(split?.sections.map((section) => [section.title, section.intro, section.items.length])).toEqual([
      ["Basics", "Start here.", 6],
      ["Farming", "", 6],
    ]);
    expect(split?.sections[0].items[0]).toEqual({ question: "Question 1?", answer: "Answer 1." });
    expect(splitQa(questions.slice(0, 3).join("\n"))).toBeNull();
  });
});
