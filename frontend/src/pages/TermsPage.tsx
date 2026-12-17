import { Link } from 'react-router-dom';

const lastUpdated = 'December 15, 2026';
const effectiveDate = 'December 15, 2026';

export function TermsPage() {
  return (
    <div className="max-w-4xl mx-auto space-y-10">
      {/* Header */}
      <div className="text-center space-y-4">
        <h1 className="font-display text-4xl sm:text-5xl font-bold">
          Terms of <span className="text-gradient">Service</span>
        </h1>
        <p className="text-dark-100 text-lg">
          Last updated: {lastUpdated} | Effective: {effectiveDate}
        </p>
      </div>

      {/* Acceptance */}
      <div className="card-neon p-6 rounded-2xl">
        <h2 className="font-semibold mb-3">Acceptance of Terms</h2>
        <p className="text-dark-100">
          By accessing or using Random Vibz ("the Service"), you agree to be bound by these Terms of Service ("Terms").
          If you disagree with any part, you may not use the Service.
        </p>
        <p className="text-dark-100 mt-2">
          These Terms constitute a legally binding agreement between you and Random Vibz Inc. ("Company", "we", "us", "our").
        </p>
      </div>

      {/* Sections */}
      <section className="space-y-6">
        <h2 className="font-display text-2xl font-bold">1. Eligibility</h2>
        <ul className="list-disc list-inside text-dark-100 space-y-2">
          <li>You must be <strong>18 years or older</strong> to use this Service.</li>
          <li>You must provide accurate registration information and keep it updated.</li>
          <li>You may not use the Service if previously suspended or banned.</li>
          <li>You are responsible for maintaining the confidentiality of your account credentials.</li>
        </ul>
      </section>

      <section className="space-y-6">
        <h2 className="font-display text-2xl font-bold">2. Service Description</h2>
        <p className="text-dark-100">Random Vibz provides random one-to-one text and video chat matching services including:</p>
        <ul className="list-disc list-inside text-dark-100 space-y-2 ml-4">
          <li>Random text chat with anonymous users worldwide</li>
          <li>Random video chat with WebRTC peer-to-peer connections</li>
          <li>Country and language preference filtering</li>
          <li>Safety tools: report, block, skip/next</li>
          <li>User profiles and preferences</li>
        </ul>
        <p className="text-dark-100 mt-2">We reserve the right to modify, suspend, or discontinue any feature at any time.</p>
      </section>

      <section className="space-y-6">
        <h2 className="font-display text-2xl font-bold">3. User Conduct</h2>
        <p className="text-dark-100">You agree NOT to:</p>
        <ul className="list-disc list-inside text-dark-100 space-y-2 ml-4">
          <li>Share or request personally identifiable information (address, phone, financial details)</li>
          <li>Harass, threaten, bully, or intimidate other users</li>
          <li>Post or transmit hate speech, extremist content, or illegal material</li>
          <li>Display nudity, sexual content, or sexually explicit behavior</li>
          <li>Impersonate others or create fake profiles</li>
          <li>Record, screenshot, or distribute chat content without consent</li>
          <li>Spam, advertise, or promote commercial activities</li>
          <li>Use automated scripts, bots, or scrapers</li>
          <li>Attempt to reverse engineer, hack, or disrupt the Service</li>
          <li>Violate any applicable laws or regulations</li>
        </ul>
      </section>

      <section className="space-y-6">
        <h2 className="font-display text-2xl font-bold">4. Content & Intellectual Property</h2>
        <ul className="list-disc list-inside text-dark-100 space-y-2">
          <li>You retain ownership of content you create. By using the Service, you grant us a worldwide, royalty-free license to use, display, and distribute your content solely for providing the Service.</li>
          <li>The Service's code, design, trademarks ("Random Vibz", logos) are our exclusive property.</li>
          <li>You may not copy, modify, distribute, or create derivative works of the Service.</li>
          <li>Feedback you provide becomes our property without compensation.</li>
        </ul>
      </section>

      <section className="space-y-6">
        <h2 className="font-display text-2xl font-bold">5. Privacy & Data</h2>
        <p className="text-dark-100">Your use of the Service is governed by our <Link to="/privacy" className="text-primary-400 hover:underline">Privacy Policy</Link>. Key points:</p>
        <ul className="list-disc list-inside text-dark-100 space-y-2 ml-4">
          <li>Video/audio streams are peer-to-peer encrypted; we never record or access them</li>
          <li>Text messages stored temporarily for delivery and moderation (30 days)</li>
          <li>We use cookies and similar technologies for authentication and analytics</li>
          <li>You can request data export or deletion in Settings</li>
        </ul>
      </section>

      <section className="space-y-6">
        <h2 className="font-display text-2xl font-bold">6. Safety & Moderation</h2>
        <ul className="list-disc list-inside text-dark-100 space-y-2">
          <li>We employ automated and human moderation. Reports are reviewed within 24 hours.</li>
          <li>Violations may result in warnings, temporary suspension, or permanent ban.</li>
          <li>Severe violations (child exploitation, violence, illegal acts) result in immediate permanent ban and law enforcement notification.</li>
          <li>You can appeal moderation decisions via <a href="mailto:appeals@randomvibz.com" className="text-primary-400 hover:underline">appeals@randomvibz.com</a>.</li>
          <li>We are not liable for user-generated content or conduct.</li>
        </ul>
      </section>

      <section className="space-y-6">
        <h2 className="font-display text-2xl font-bold">7. Subscriptions & Payments (Future)</h2>
        <p className="text-dark-100">Premium features are not yet available. When launched:</p>
        <ul className="list-disc list-inside text-dark-100 space-y-2 ml-4">
          <li>Subscriptions auto-renew unless cancelled 24+ hours before period ends</li>
          <li>Prices may change with 30 days' notice</li>
          <li>Refunds per platform policy (Apple/Google) or our discretion</li>
          <li>No refunds for banned accounts</li>
        </ul>
      </section>

      <section className="space-y-6">
        <h2 className="font-display text-2xl font-bold">8. Disclaimers</h2>
        <p className="text-dark-100">THE SERVICE IS PROVIDED "AS IS" AND "AS AVAILABLE" WITHOUT WARRANTIES OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO:</p>
        <ul className="list-disc list-inside text-dark-100 space-y-2 ml-4">
          <li>Merchantability, fitness for a particular purpose, non-infringement</li>
          <li>Uninterrupted, secure, or error-free operation</li>
          <li>Accuracy, reliability, or completeness of content</li>
          <li>Correction of defects</li>
        </ul>
      </section>

      <section className="space-y-6">
        <h2 className="font-display text-2xl font-bold">9. Limitation of Liability</h2>
        <p className="text-dark-100">TO THE MAXIMUM EXTENT PERMITTED BY LAW:</p>
        <ul className="list-disc list-inside text-dark-100 space-y-2 ml-4">
          <li>We are not liable for indirect, incidental, special, consequential, or punitive damages</li>
          <li>Total liability limited to $100 or fees paid in last 12 months</li>
          <li>Not liable for user conduct, third-party actions, or service interruptions</li>
          <li>Some jurisdictions don't allow these limitations; they apply to max extent permitted</li>
        </ul>
      </section>

      <section className="space-y-6">
        <h2 className="font-display text-2xl font-bold">10. Indemnification</h2>
        <p className="text-dark-100">You agree to indemnify and hold harmless Random Vibz, its officers, employees, and agents from any claims, damages, or expenses arising from your use of the Service, violation of these Terms, or violation of any rights of another.</p>
      </section>

      <section className="space-y-6">
        <h2 className="font-display text-2xl font-bold">11. Termination</h2>
        <ul className="list-disc list-inside text-dark-100 space-y-2">
          <li>You may delete your account anytime in Settings (irreversible).</li>
          <li>We may suspend or terminate your access for Terms violations.</li>
          <li>Upon termination, your license ends, but provisions 4, 5, 8, 9, 10, 11, 12 survive.</li>
        </ul>
      </section>

      <section className="space-y-6">
        <h2 className="font-display text-2xl font-bold">12. Governing Law & Disputes</h2>
        <ul className="list-disc list-inside text-dark-100 space-y-2">
          <li>Governing law: State of California, USA</li>
          <li>Exclusive venue: Federal/state courts in San Francisco County, California</li>
          <li>Arbitration: Disputes under $10,000 resolved by binding arbitration (AAA rules)</li>
          <li>Class action waiver: You agree to resolve disputes individually, not as a class</li>
        </ul>
      </section>

      <section className="space-y-6">
        <h2 className="font-display text-2xl font-bold">13. General</h2>
        <ul className="list-disc list-inside text-dark-100 space-y-2">
          <li>Entire agreement: These Terms + Privacy Policy + Guidelines constitute the entire agreement</li>
          <li>Severability: If any provision is unenforceable, the rest remains in effect</li>
          <li>No waiver: Failure to enforce a right doesn't waive it</li>
          <li>Assignment: We may assign these Terms; you may not</li>
          <li>Force majeure: Not liable for delays due to events beyond our control</li>
        </ul>
      </section>

      <section className="space-y-6">
        <h2 className="font-display text-2xl font-bold">14. Contact</h2>
        <div className="card p-6">
          <p className="text-dark-100 mb-2"><strong>Random Vibz Inc.</strong></p>
          <p className="text-dark-100">123 Mission Street, San Francisco, CA 94105, USA</p>
          <p className="text-dark-100 mt-2">Questions about these Terms?</p>
          <p className="text-dark-100"><a href="mailto:legal@randomvibz.com" className="text-primary-400 hover:underline">legal@randomvibz.com</a></p>
        </div>
      </section>

      {/* Footer Links */}
      <div className="pt-8 border-t border-dark-300 flex flex-col sm:flex-row gap-4 justify-center text-sm text-dark-100">
        <Link to="/privacy" className="hover:text-primary-400">Privacy Policy</Link>
        <Link to="/guidelines" className="hover:text-primary-400">Community Guidelines</Link>
        <Link to="/safety" className="hover:text-primary-400">Safety Center</Link>
        <Link to="/help" className="hover:text-primary-400">Help</Link>
      </div>
    </div>
  );
}