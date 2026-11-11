import type { Metadata } from "next";
import { LegalPage } from "@/components/legal";

export const metadata: Metadata = { title: "Terms of Service" };

export default function TermsPage() {
  return (
    <LegalPage title="Terms of Service" updated="11 November 2026">
      <p>
        Social Video Agent is an internal tool for the ReStructure AI team. Access is by invitation from the workspace
        owner only.
      </p>
      <h2>Use</h2>
      <p>
        Team members may use the tool to prepare and approve videos about ReStructure AI products. Every video must be
        approved by a person before it is published. Content must be truthful and must follow the{" "}
        <a className="text-accent underline" href="https://www.youtube.com/t/terms">YouTube Terms of Service</a> and
        community guidelines.
      </p>
      <h2>Availability</h2>
      <p>The tool is provided as is, without guarantees of availability. Access may be removed at any time.</p>
      <h2>Contact</h2>
      <p>Questions about these terms go to the ReStructure AI team.</p>
    </LegalPage>
  );
}
