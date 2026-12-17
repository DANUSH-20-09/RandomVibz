import { Link } from 'react-router-dom';

const lastUpdated = 'December 15, 2026';
const effectiveDate = 'December 15, 2026';

export function PrivacyPage() {
  return (
    <div className="max-w-4xl mx-auto space-y-10">
      {/* Header */}
      <div className="text-center space-y-4">
        <h1 className="font-display text-4xl sm:text-5xl font-bold">
          Privacy <span className="text-gradient">Policy</span>
        </h1>
        <p className="text-dark-100 text-lg">
          Last updated: {lastUpdated} | Effective: {effectiveDate}
        </p>
      </div>

      {/* Table of Contents */}
      <nav className="card p-6" aria-label="Table of Contents">
        <h2 className="font-semibold mb-4">Table of Contents</h2>
        <ul className="grid sm:grid-cols-2 gap-2 text-sm">
          {[
            '1. Information We Collect',
            '2. How We Use Your Information',
            '3. Information Sharing & Disclosure',
            '4. Data Security',
            '5. Your Rights & Choices',
            '6. International Data Transfers',
            '7. Data Retention',
            '8. Children\'s Privacy',
            '9. Changes to This Policy',
            '10. Contact Us',
          ].map((item, index) => (
            <li key={index}>
              <a href={`#section-${index + 1}`} className="text-primary-400 hover:underline flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-primary-500/20 flex items-center justify-center text-xs font-medium">{index + 1}</span>
                {item}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      {/* Sections */}
      <section id="section-1" className="space-y-6">
        <h2 className="font-display text-2xl font-bold flex items-center gap-2">
          <span className="w-8 h-8 rounded-full bg-primary-500/20 flex items-center justify-center text-primary-400 text-sm font-medium">1</span>
          Information We Collect
        </h2>

        <h3 className="font-semibold text-lg">Account Information</h3>
        <p className="text-dark-100">When you create an account, we collect:</p>
        <ul className="list-disc list-inside text-dark-100 space-y-1 ml-4">
          <li>Email address</li>
          <li>Username</li>
          <li>Password hash (bcrypt, never stored in plaintext)</li>
          <li>Date of birth (for 18+ verification)</li>
          <li>Country and language preferences</li>
          <li>Profile picture (optional, stored in Cloud Storage)</li>
        </ul>

        <h3 className="font-semibold text-lg">Usage Data</h3>
        <p className="text-dark-100">We automatically collect:</p>
        <ul className="list-disc list-inside text-dark-100 space-y-1 ml-4">
          <li>IP address (for geolocation and security)</li>
          <li>Device information (browser, OS, device type)</li>
          <li>Connection timestamps and duration</li>
          <li>Chat session metadata (partner IDs, duration, type)</li>
          <li>Report and block actions</li>
        </ul>

        <h3 className="font-semibold text-lg">Chat Content</h3>
        <p className="text-dark-100">
          <strong>Text messages:</strong> Stored temporarily for delivery and moderation. Deleted 30 days after session ends.
        </p>
        <p className="text-dark-100">
          <strong>Video/audio streams:</strong> Never recorded, stored, or accessible by us. WebRTC provides peer-to-peer encrypted streams (DTLS-SRTP).
        </p>

        <h3 className="font-semibold text-lg">Third-Party Data</h3>
        <p className="text-dark-100">If you sign in with Google, we receive your Google ID, email, name, and profile picture (per your Google permissions).</p>
      </section>

      <section id="section-2" className="space-y-6">
        <h2 className="font-display text-2xl font-bold flex items-center gap-2">
          <span className="w-8 h-8 rounded-full bg-primary-500/20 flex items-center justify-center text-primary-400 text-sm font-medium">2</span>
          How We Use Your Information
        </h2>

        <ul className="space-y-4">
          <li className="card p-4">
            <h3 className="font-semibold mb-1">Provide Core Services</h3>
            <p className="text-dark-100">Match you with other users, deliver messages, establish video calls, enforce preferences.</p>
          </li>
          <li className="card p-4">
            <h3 className="font-semibold mb-1">Safety & Moderation</h3>
            <p className="text-dark-100">Detect abuse, enforce blocks, review reports, verify age, prevent spam and fake profiles.</p>
          </li>
          <li className="card p-4">
            <h3 className="font-semibold mb-1">Improve Experience</h3>
            <p className="text-dark-100">Analyze usage patterns (aggregated, anonymized) to optimize matching, performance, and features.</p>
          </li>
          <li className="card p-4">
            <h3 className="font-semibold mb-1">Legal Compliance</h3>
            <p className="text-dark-100">Respond to legal requests, enforce Terms, comply with GDPR/CCPA, protect rights and safety.</p>
          </li>
          <li className="card p-4">
            <h3 className="font-semibold mb-1">Communications</h3>
            <p className="text-dark-100">Send service notifications (security alerts, policy changes). Marketing emails only with consent.</p>
          </li>
        </ul>
      </section>

      <section id="section-3" className="space-y-6">
        <h2 className="font-display text-2xl font-bold flex items-center gap-2">
          <span className="w-8 h-8 rounded-full bg-primary-500/20 flex items-center justify-center text-primary-400 text-sm font-medium">3</span>
          Information Sharing & Disclosure
        </h2>

        <p className="text-dark-100">We do not sell your personal data. We share only as follows:</p>

        <ul className="space-y-4">
          <li className="card p-4">
            <h3 className="font-semibold mb-1">Chat Partners</h3>
            <p className="text-dark-100">Your username, country, language, and profile picture (if set) are visible to matched users during chat.</p>
          </li>
          <li className="card p-4">
            <h3 className="font-semibold mb-1">Service Providers</h3>
            <p className="text-dark-100">Google Cloud (hosting, database, storage), Cloudflare (CDN, DDoS), SendGrid (transactional email). All under DPAs.</p>
          </li>
          <li className="card p-4">
            <h3 className="font-semibold mb-1">Legal Requirements</h3>
            <p className="text-dark-100">When required by law, court order, or to protect rights/safety. We notify users unless legally prohibited.</p>
          </li>
          <li className="card p-4">
            <h3 className="font-semibold mb-1">Business Transfers</h3>
            <p className="text-dark-100">In a merger, acquisition, or asset sale, your data transfers under the same privacy commitments.</p>
          </li>
        </ul>
      </section>

      <section id="section-4" className="space-y-6">
        <h2 className="font-display text-2xl font-bold flex items-center gap-2">
          <span className="w-8 h-8 rounded-full bg-primary-500/20 flex items-center justify-center text-primary-400 text-sm font-medium">4</span>
          Data Security
        </h2>

        <div className="grid md:grid-cols-2 gap-4">
          <div className="card p-4">
            <h3 className="font-semibold mb-2">Encryption</h3>
            <ul className="list-disc list-inside text-dark-100 space-y-1">
              <li>TLS 1.3 for all HTTP/WebSocket traffic</li>
              <li>AES-256 for data at rest (Cloud SQL, Cloud Storage)</li>
              <li>DTLS-SRTP for WebRTC media streams</li>
              <li>bcrypt (cost 12) for password hashing</li>
            </ul>
          </div>
          <div className="card p-4">
            <h3 className="font-semibold mb-2">Access Controls</h3>
            <ul className="list-disc list-inside text-dark-100 space-y-1">
              <li>Least-privilege IAM for all services</li>
              <li>Secrets in Secret Manager (rotated regularly)</li>
              <li>Database access via Cloud SQL Proxy only</li>
              <li>Admin actions logged and auditable</li>
            </ul>
          </div>
          <div className="card p-4">
            <h3 className="font-semibold mb-2">Monitoring</h3>
            <ul className="list-disc list-inside text-dark-100 space-y-1">
              <li>24/7 security monitoring (Cloud Logging)</li>
              <li>Automated vulnerability scanning</li>
              <li>Annual penetration testing</li>
              <li>Incident response plan</li>
            </ul>
          </div>
          <div className="card p-4">
            <h3 className="font-semibold mb-2">WebRTC Security</h3>
            <ul className="list-disc list-inside text-dark-100 space-y-1">
              <li>Ephemeral TURN credentials per session</li>
              <li>ICE candidate filtering</li>
              <li>No media relay through our servers</li>
              <li>Perfect forward secrecy</li>
            </ul>
          </div>
        </div>
      </section>

      <section id="section-5" className="space-y-6">
        <h2 className="font-display text-2xl font-bold flex items-center gap-2">
          <span className="w-8 h-8 rounded-full bg-primary-500/20 flex items-center justify-center text-primary-400 text-sm font-medium">5</span>
          Your Rights & Choices
        </h2>

        <p className="text-dark-100">Under GDPR, CCPA, and other laws, you have the right to:</p>

        <ul className="space-y-3">
          {[
            ['Access', 'Request a copy of your personal data'],
            ['Rectification', 'Correct inaccurate or incomplete data'],
            ['Erasure', 'Delete your account and data (Settings → Danger Zone)'],
            ['Portability', 'Export your data in machine-readable format'],
            ['Restriction', 'Limit processing of your data'],
            ['Objection', 'Object to processing for direct marketing'],
            ['Withdraw Consent', 'Revoke consent for optional processing at any time'],
          ].map(([right, desc], index) => (
            <li key={index} className="card p-4 flex gap-4">
              <span className="w-8 h-8 rounded-full bg-primary-500/20 flex items-center justify-center text-primary-400 text-sm font-medium flex-shrink-0">{index + 1}</span>
              <div>
                <h3 className="font-semibold">{right}</h3>
                <p className="text-dark-100 text-sm">{desc}</p>
              </div>
            </li>
          ))}
        </ul>

        <div className="card-neon p-4">
          <h3 className="font-semibold mb-2">Exercise Your Rights</h3>
          <p className="text-dark-100 mb-3">Email <a href="mailto:privacy@randomvibz.com" className="text-primary-400 hover:underline">privacy@randomvibz.com</a> or use the in-app export/delete tools in Settings.</p>
          <p className="text-dark-100 text-sm">We respond within 30 days (GDPR) or 45 days (CCPA). Identity verification required.</p>
        </div>
      </section>

      <section id="section-6" className="space-y-4">
        <h2 className="font-display text-2xl font-bold flex items-center gap-2">
          <span className="w-8 h-8 rounded-full bg-primary-500/20 flex items-center justify-center text-primary-400 text-sm font-medium">6</span>
          International Data Transfers
        </h2>
        <p className="text-dark-100">
          Our servers are in the United States (Google Cloud regions: us-central1, us-east1). If you're outside the US,
          your data transfers to the US under Standard Contractual Clauses (SCCs) and Google's GDPR commitments.
          Cloud Storage and Cloud SQL are SOC 2, ISO 27001, and GDPR compliant.
        </p>
      </section>

      <section id="section-7" className="space-y-4">
        <h2 className="font-display text-2xl font-bold flex items-center gap-2">
          <span className="w-8 h-8 rounded-full bg-primary-500/20 flex items-center justify-center text-primary-400 text-sm font-medium">7</span>
          Data Retention
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-dark-300">
                <th className="pb-2 font-semibold">Data Type</th>
                <th className="pb-2 font-semibold">Retention Period</th>
              </tr>
            </thead>
            <tbody className="text-dark-100">
              {[
                ['Account data', 'Until account deletion + 30 days'],
                ['Chat messages', '30 days after session ends'],
                ['Video/audio streams', 'Never stored (peer-to-peer only)'],
                ['Session metadata', '1 year (for safety/moderation)'],
                ['Reports & blocks', '2 years (for pattern detection)'],
                ['Login/logs', '90 days'],
                ['Marketing consent', 'Until withdrawn'],
              ].map(([type, period], index) => (
                <tr key={index} className="border-b border-dark-300/50">
                  <td className="py-3">{type}</td>
                  <td className="py-3">{period}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section id="section-8" className="space-y-4">
        <h2 className="font-display text-2xl font-bold flex items-center gap-2">
          <span className="w-8 h-8 rounded-full bg-primary-500/20 flex items-center justify-center text-primary-400 text-sm font-medium">8</span>
          Children's Privacy
        </h2>
        <p className="text-dark-100">
          Random Vibz is strictly for users 18 and older. We do not knowingly collect data from minors.
          Date of birth is required at registration. Suspected underage accounts are immediately suspended
          and deleted pending age verification. If you believe a minor has created an account, contact
          <a href="mailto:safety@randomvibz.com" className="text-primary-400 hover:underline">safety@randomvibz.com</a>.
        </p>
      </section>

      <section id="section-9" className="space-y-4">
        <h2 className="font-display text-2xl font-bold flex items-center gap-2">
          <span className="w-8 h-8 rounded-full bg-primary-500/20 flex items-center justify-center text-primary-400 text-sm font-medium">9</span>
          Changes to This Policy
        </h2>
        <p className="text-dark-100">
          We may update this policy. Material changes will be notified via email and in-app banner 30 days before
          taking effect. Continued use after changes constitutes acceptance. Check this page periodically.
        </p>
      </section>

      <section id="section-10" className="space-y-4">
        <h2 className="font-display text-2xl font-bold flex items-center gap-2">
          <span className="w-8 h-8 rounded-full bg-primary-500/20 flex items-center justify-center text-primary-400 text-sm font-medium">10</span>
          Contact Us
        </h2>
        <div className="card p-6">
          <p className="text-dark-100 mb-4">Questions about this policy or your data?</p>
          <div className="space-y-2">
            <p className="text-dark-100"><strong>Email:</strong> <a href="mailto:privacy@randomvibz.com" className="text-primary-400 hover:underline">privacy@randomvibz.com</a></p>
            <p className="text-dark-100"><strong>Postal:</strong> Random Vibz Privacy Team, 123 Mission St, San Francisco, CA 94105, USA</p>
            <p className="text-dark-100"><strong>DPO:</strong> <a href="mailto:dpo@randomvibz.com" className="text-primary-400 hover:underline">dpo@randomvibz.com</a> (Data Protection Officer)</p>
          </div>
        </div>
      </section>

      {/* Footer Links */}
      <div className="pt-8 border-t border-dark-300 flex flex-col sm:flex-row gap-4 justify-center text-sm text-dark-100">
        <Link to="/terms" className="hover:text-primary-400">Terms of Service</Link>
        <Link to="/guidelines" className="hover:text-primary-400">Community Guidelines</Link>
        <Link to="/safety" className="hover:text-primary-400">Safety Center</Link>
        <Link to="/help" className="hover:text-primary-400">Help</Link>
      </div>
    </div>
  );
}