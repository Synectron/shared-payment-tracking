import type { Metadata } from "next";
import { LegalPage, LegalSection } from "@/components/legal-page";

export const metadata: Metadata = {
  title: "Terms of Use",
  description: "Terms for using Settora shared expense tracking.",
};

export default function TermsPage() {
  return (
    <LegalPage title="Terms of Use" updated="1 December 2026">
      <LegalSection title="Agreement">
        <p>
          By using Settora (the “Service”), operated by OpusKiln, you agree to
          these Terms. If you do not agree, do not use the Service.
        </p>
      </LegalSection>

      <LegalSection title="What Settora is">
        <p>
          Settora helps friend groups log shared spends, track who paid, and
          record paybacks that need approval. It is a coordination tool —{" "}
          <strong>not a bank, payment processor, escrow, or money
          transmitter</strong>. Actual transfers (UPI, cash, etc.) happen
          outside Settora between you and your group.
        </p>
      </LegalSection>

      <LegalSection title="Accounts">
        <p>
          You must provide accurate account information and keep your login
          secure. You are responsible for activity under your account. You must
          be old enough to form a binding contract in your region.
        </p>
      </LegalSection>

      <LegalSection title="Acceptable use">
        <p>You agree not to:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>Use Settora for fraud, harassment, or illegal activity</li>
          <li>Upload malware or abuse storage/email features</li>
          <li>Attempt to access other users’ data without authorization</li>
          <li>Scrape, reverse engineer, or disrupt the Service</li>
        </ul>
      </LegalSection>

      <LegalSection title="Your content">
        <p>
          You retain rights to the expense notes and bills you upload. You grant
          OpusKiln a limited license to host and display that content so the
          Service works for your groups. Do not upload content you do not have
          the right to share.
        </p>
      </LegalSection>

      <LegalSection title="Disclaimers">
        <p>
          The Service is provided “as is.” We do not guarantee uninterrupted
          availability or that balances will match real-world payments. Always
          verify amounts with your group before transferring money.
        </p>
      </LegalSection>

      <LegalSection title="Limitation of liability">
        <p>
          To the fullest extent permitted by law, OpusKiln is not liable for
          indirect, incidental, or consequential damages, or for disputes
          between group members about money owed. Our total liability for any
          claim relating to the Service is limited to the greater of (a) fees
          you paid us for Settora in the prior 12 months (if any) or (b) INR
          1,000.
        </p>
      </LegalSection>

      <LegalSection title="Termination">
        <p>
          You may stop using Settora at any time. We may suspend or terminate
          access if you breach these Terms or if we discontinue the Service.
        </p>
      </LegalSection>

      <LegalSection title="Changes">
        <p>
          We may update these Terms. Continued use after changes means you
          accept the updated Terms. The “last updated” date on this page will
          change when we publish revisions.
        </p>
      </LegalSection>

      <LegalSection title="Contact">
        <p>
          Questions:{" "}
          <a href="mailto:hello@opuskiln.com">hello@opuskiln.com</a>. Privacy
          details are in our{" "}
          <a href="/privacy">Privacy Policy</a>.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
