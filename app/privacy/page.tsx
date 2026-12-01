import type { Metadata } from "next";
import { LegalPage, LegalSection } from "@/components/legal-page";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description:
    "How Settora collects, uses, and protects your account and group expense data.",
};

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy" updated="1 December 2026">
      <LegalSection title="Who we are">
        <p>
          Settora is a shared expense and payback product operated by{" "}
          <strong>OpusKiln</strong> (Opus Kiln). Contact:{" "}
          <a href="mailto:hello@opuskiln.com">hello@opuskiln.com</a>. Website:{" "}
          <a
            href="https://settora.opuskiln.com"
            rel="noopener noreferrer"
          >
            settora.opuskiln.com
          </a>
          .
        </p>
      </LegalSection>

      <LegalSection title="What we collect">
        <p>Depending on how you use Settora, we may process:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <strong>Account data</strong> — email address, display name, and
            authentication identifiers from our auth provider (Supabase).
          </li>
          <li>
            <strong>Profile payment hints</strong> — optional UPI ID and phone
            number you add so friends know where to repay you.
          </li>
          <li>
            <strong>Group &amp; expense data</strong> — group membership,
            spends, shares, claims, settlements, notes, and uploaded bill
            images.
          </li>
          <li>
            <strong>Technical data</strong> — basic device/browser information
            needed to run the app securely (sessions, cookies, security logs).
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="How we use data">
        <p>We use this information to:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>Create and authenticate your account</li>
          <li>Power shared ledgers, tabs, claims, and settlements</li>
          <li>Show payback contact details you chose to share with your group</li>
          <li>Send transactional email (invites, password reset) when requested</li>
          <li>Keep the service secure and reliable</li>
        </ul>
        <p>We do not sell your personal data. We do not show third-party ads.</p>
      </LegalSection>

      <LegalSection title="Sharing">
        <p>
          Group members you invite can see shared expense and settlement data
          inside that group, including payment hints you publish on your
          profile. We use infrastructure providers (for example hosting and
          database) only to operate Settora. They process data under our
          instructions.
        </p>
      </LegalSection>

      <LegalSection title="Retention">
        <p>
          We keep account and ledger data while your account is active and as
          needed for the groups you belong to. You can ask us to delete your
          account and associated personal data by emailing{" "}
          <a href="mailto:hello@opuskiln.com">hello@opuskiln.com</a>. Some
          records may remain briefly in backups or where we must retain them for
          security or legal reasons.
        </p>
      </LegalSection>

      <LegalSection title="Security">
        <p>
          Access is protected with authenticated sessions. Bill files are stored
          in restricted storage. No method of transmission or storage is 100%
          secure; use Settora with that in mind for sensitive financial notes.
        </p>
      </LegalSection>

      <LegalSection title="Children">
        <p>
          Settora is not directed at children under 13 (or the minimum age
          required in your region). Do not create an account if you are under
          that age.
        </p>
      </LegalSection>

      <LegalSection title="Your choices">
        <p>
          You can update profile payment info in the app, leave groups, and
          request account deletion. For privacy questions or data requests,
          contact <a href="mailto:hello@opuskiln.com">hello@opuskiln.com</a>.
        </p>
      </LegalSection>

      <LegalSection title="Changes">
        <p>
          We may update this policy as Settora evolves. Material changes will be
          reflected on this page with a new “last updated” date.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
