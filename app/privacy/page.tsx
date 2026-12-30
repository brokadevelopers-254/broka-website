import type { Metadata } from "next";
import type { ReactNode } from "react";
import { PageHero } from "@/components/sections/PageHero";
import { pageMetadata } from "@/lib/seo";
import { privacyPolicyText } from "./policy-content";

export const metadata: Metadata = pageMetadata({
  title: "BROKA Privacy Policy",
  description:
    "Learn how BROKA collects, uses, stores, shares and protects personal information across its mobile app, website, online storefronts and related services.",
  path: "/privacy",
});

const sectionHeadings = new Set([
  "1. Introduction",
  "2. Who We Are",
  "3. Personal Information We Collect",
  "4. How We Use Your Personal Information",
  "5. Lawful Basis for Processing",
  "6. How We Share Personal Information",
  "7. International Data Transfers",
  "8. Data Retention",
  "9. Account Deletion and Personal Data Removal",
  "10. Your Data Protection Rights",
  "11. Direct Marketing and Notifications",
  "12. Cookies and Similar Technologies",
  "13. Security of Personal Information",
  "14. Children and Age Restrictions",
  "15. Third-Party Services and External Websites",
  "16. Changes to This Privacy Policy",
  "17. Contact Us",
]);

function richText(text: string): ReactNode[] {
  const tokens = text.split(/(https?:\/\/[^\s]+|[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,})/gi);
  return tokens.map((token, index) => {
    if (/^https?:\/\//i.test(token)) {
      return (
        <a key={index} href={token} target="_blank" rel="noreferrer noopener">
          {token}
        </a>
      );
    }
    if (/^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(token)) {
      return (
        <a key={index} href={`mailto:${token}`}>
          {token}
        </a>
      );
    }
    return token;
  });
}

function renderPolicy() {
  const blocks = privacyPolicyText
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter((block) => block && block !== "---");

  return blocks.map((block, index) => {
    const lines = block.split("\n").map((line) => line.trim()).filter(Boolean);
    const firstLine = lines[0];

    if (firstLine === "BROKA PRIVACY POLICY") return null;

    if (firstLine.startsWith("Effective date:")) {
      return (
        <div className="privacy-policy-meta" key="policy-meta">
          {lines.map((line, lineIndex) => <p key={lineIndex}>{richText(line)}</p>)}
        </div>
      );
    }

    if (sectionHeadings.has(firstLine)) {
      const sectionNumber = firstLine.match(/^\d+/)?.[0] ?? String(index);
      return (
        <h2 id={`section-${sectionNumber}`} key={`section-${sectionNumber}`}>
          {firstLine}
        </h2>
      );
    }

    if (/^\d+\.\d+\s/.test(firstLine)) {
      const id = firstLine.match(/^\d+\.\d+/)?.[0].replace(".", "-");
      return <h3 id={`section-${id}`} key={`subsection-${id}`}>{firstLine}</h3>;
    }

    if (lines.every((line) => line.startsWith("- "))) {
      return (
        <ul key={`list-${index}`}>
          {lines.map((line, itemIndex) => (
            <li key={itemIndex}>{richText(line.slice(2))}</li>
          ))}
        </ul>
      );
    }

    if (lines.every((line) => /^\d+\.\s/.test(line))) {
      return (
        <ol key={`ordered-list-${index}`}>
          {lines.map((line, itemIndex) => (
            <li key={itemIndex}>{richText(line.replace(/^\d+\.\s/, ""))}</li>
          ))}
        </ol>
      );
    }

    return <p key={`paragraph-${index}`}>{richText(lines.join(" "))}</p>;
  });
}

export default function Privacy() {
  return (
    <>
      <PageHero
        eyebrow="Legal"
        headline="Privacy Policy"
        sub="How BROKA handles personal information across our app, website, storefronts and related services."
      />
      <section className="sec-sm bg-1" aria-label="BROKA Privacy Policy">
        <div className="wrap">
          <article className="legal privacy-policy">
            {renderPolicy()}
          </article>
        </div>
      </section>
    </>
  );
}
