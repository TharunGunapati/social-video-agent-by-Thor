import type { Metadata } from "next";
import { LegalPage } from "@/components/legal";

export const metadata: Metadata = { title: "Privacy Policy" };

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy" updated="11 November 2026">
      <p>
        Social Video Agent is an internal tool used by the ReStructure AI team to write, review and publish short
        videos about its own products to its own YouTube channel. It is not offered to the public.
      </p>
      <h2>What we collect</h2>
      <p>
        The email address of each team member who signs in, the product descriptions, scripts, captions and videos
        the team creates, and a record of who approved what and when.
      </p>
      <h2>Google and YouTube data</h2>
      <p>
        With the channel owner&apos;s permission, the app uses the YouTube Data API to upload approved videos and to
        read the titles of videos already on the channel, so it does not repeat topics. It does not read, store or share
        any other Google account data. Access can be removed at any time from{" "}
        <a className="text-accent underline" href="https://myaccount.google.com/permissions">Google account permissions</a>.
        Use of YouTube is subject to the{" "}
        <a className="text-accent underline" href="https://www.youtube.com/t/terms">YouTube Terms of Service</a> and the{" "}
        <a className="text-accent underline" href="https://policies.google.com/privacy">Google Privacy Policy</a>.
      </p>
      <h2>How data is stored</h2>
      <p>
        Data is stored in Supabase. Videos are kept in private storage. Login tokens are stored as encrypted secrets
        and are never shown in the app or in the browser.
      </p>
      <h2>Sharing</h2>
      <p>We do not sell or share personal data. Content is published only after a team member approves it.</p>
      <h2>Contact</h2>
      <p>For questions or to have your data removed, contact the ReStructure AI team.</p>
    </LegalPage>
  );
}
